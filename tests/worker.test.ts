import { beforeAll, afterAll, describe, expect, it } from 'vitest'
import { Miniflare, convertV4MiniflareOptions, Response as WorkerResponse } from 'miniflare'
import { build } from 'esbuild'
import { readFileSync, mkdtempSync, rmSync } from 'node:fs'
import { createHash, createHmac, randomUUID } from 'node:crypto'

// Avoid filesystem journal latency on virtualized Linux CI. Keep real D1 and R2 bindings.
let storage: string | undefined
let mf: Miniflare
const base = 'http://localhost/api/v1/'
const deliveries: { signature: string | null; body: string }[] = []
beforeAll(async () => {
  try {
    storage = mkdtempSync('/dev/shm/keyline-')
  } catch {
    // Elsewhere use Miniflare's default temporary storage.
  }
  const bundle = await build({
    entryPoints: ['src/worker/index.ts'],
    bundle: true,
    format: 'esm',
    external: ['node:*'],
    conditions: ['workerd', 'worker', 'browser'],
    write: false,
  })
  mf = new Miniflare({
    ...convertV4MiniflareOptions({
      modules: true,
      script: bundle.outputFiles[0].text,
      compatibilityDate: '2026-06-01',
      compatibilityFlags: ['nodejs_compat'],
      bindings: { DEV_AUTH: 'true' },
      d1Databases: ['DB'],
      r2Buckets: ['FILES'],
      outboundService: async (req: {
        headers: { get: (key: string) => string | null }
        text: () => Promise<string>
      }) => {
        deliveries.push({ signature: req.headers.get('x-keyline-signature'), body: await req.text() })
        return new WorkerResponse('ok')
      },
    }),
    ...(storage ? { resourcePersistencePath: storage } : {}),
  })
  const db = await mf.getD1Database('DB')
  const sql = readFileSync('migrations/0001_init.sql', 'utf8')
  await db.batch(
    sql
      .trim()
      .split(/;\n(?=CREATE)/)
      .map((stmt) => db.prepare(stmt)),
  )
}, 60000)
afterAll(async () => {
  await mf?.dispose()
  if (storage) rmSync(storage, { recursive: true, force: true })
})

async function api(
  path: string,
  body?: object,
  method = body ? 'POST' : 'GET',
  status = body ? 201 : 200,
  token?: string,
) {
  const res = await mf.dispatchFetch(base + path, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: 'Bearer ' + token } : {}),
    },
    body: JSON.stringify(body),
  })
  const value = (await res.json()) as any
  expect(res.status, JSON.stringify(value)).toBe(status)
  return value
}
async function rpc(token: string, method: string, params: object = {}) {
  const res = await mf.dispatchFetch('http://localhost/mcp', {
    method: 'POST',
    headers: {
      Authorization: 'Bearer ' + token,
      'Content-Type': 'application/json',
      Accept: 'application/json, text/event-stream',
    },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
  })
  expect(res.status).toBe(200)
  const value = (await res.json()) as any
  expect(value.error).toBeUndefined()
  return value.result
}
describe('Keyline Worker', { timeout: 30000 }, () => {
  it('fails closed outside loopback, for foreign origins and for MCP without a token', async () => {
    expect(
      (
        await mf.dispatchFetch('https://example.org/api/v1/teams', {
          headers: { 'Cf-Access-Authenticated-User-Email': randomUUID() },
        })
      ).status,
    ).toBe(401)
    expect(
      (await mf.dispatchFetch(base + 'teams', { headers: { Origin: 'https://example.org' } })).status,
    ).toBe(403)
    expect((await mf.dispatchFetch('http://localhost/mcp')).status).toBe(401)
  })
  it('preserves imported keys and allocates new numbers atomically per team', async () => {
    await api('teams', { id: 'Eng', name: 'Invalid' }, 'POST', 400)
    await api('teams', { id: 'ENG', name: 'Engineering' })
    await api('teams', { id: 'OPS', name: 'Operations' })
    const create = (number?: number) => api('issues', { team_id: 'ENG', title: 'Fix login!', number })
    expect((await create(42)).gitBranchName).toBe('eng-42-fix-login')
    await create(3)
    const rows = await Promise.all([create(), create(), create()])
    expect(rows.map((i) => i.number).sort()).toEqual([43, 44, 45])
    expect((await api('issues', { team_id: 'OPS', title: 'Run' })).key).toBe('OPS-1')
    await api('issues', { team_id: 'ENG', title: 'Collision', number: 42 }, 'POST', 409)
  })
  it('enforces single selection, scope, hierarchy and rollback', async () => {
    const { id: group_id } = await api('label_groups', { name: 'Type' })
    const a = await api('labels', { name: 'Bug', group_id })
    const b = await api('labels', { name: 'Feature', group_id })
    const local = await api('labels', { name: 'Infra', team_id: 'OPS' })
    const parent = await api('issues/ENG-42')
    for (const label_ids of [[a.id, b.id], [local.id]])
      await api('issues', { team_id: 'ENG', title: 'Invalid', label_ids }, 'POST', 409)
    const child = await api('issues', {
      team_id: 'ENG',
      title: 'Child',
      parent_id: parent.id,
      label_ids: [a.id],
      status: 'Duplicate',
    })
    expect(child.key).toBe('ENG-46')
    expect((await api('issues/ENG-42')).children[0].key).toBe(child.key)
    await api('issues/ENG-42', { parent_id: child.id }, 'PATCH', 409)
    expect((await api('issues?status=Duplicate&label_id=' + a.id))[0].parent_key).toBe(parent.key)
    await api('issues/ENG-42', { due_date: '2026-02-30' }, 'PATCH', 400)
  })
  it('hashes and revokes tokens and applies the same scopes through MCP', async () => {
    const { id, token } = await api('tokens', { name: 'reader', scope: 'read' })
    expect(JSON.stringify(await api('tokens'))).not.toContain(token)
    const db = await mf.getD1Database('DB')
    expect(await db.prepare('select hash from tokens where id=?').bind(id).first('hash')).toBe(
      createHash('sha256').update(token).digest('hex'),
    )
    await api('issues', {}, 'POST', 403, token)
    await api('tokens', undefined, 'GET', 403, token)
    const init = await rpc(token, 'initialize', {
      protocolVersion: '2025-06-18',
      capabilities: {},
      clientInfo: { name: 'test', version: '1' },
    })
    expect(init.serverInfo.name).toBe('keyline')
    expect((await rpc(token, 'tools/list')).tools.map((t: { name: string }) => t.name)).toContain(
      'create_issue',
    )
    const call = { name: 'create_issue', arguments: { team_id: 'ENG', title: 'MCP issue' } }
    expect((await rpc(token, 'tools/call', call)).isError).toBe(true)
    const writer = await api('tokens', { name: 'writer', scope: 'write' })
    const created = await rpc(writer.token, 'tools/call', call)
    const { key: issue, title } = JSON.parse(created.content[0].text)
    expect(title).toBe('MCP issue')
    const callTool = async (name: string, args: object) => {
      const response = await rpc(writer.token, 'tools/call', { name, arguments: args })
      expect(response.isError, response.content[0].text).not.toBe(true)
      return JSON.parse(response.content[0].text)
    }
    expect((await callTool('search_issues', { q: 'MCP issue' }))[0].key).toBe(issue)
    await callTool('update_issue', { issue, status: 'In Review', gitBranchName: 'review/change' })
    await callTool('add_comment', { issue, body: 'Ready for review' })
    await callTool('add_link', { issue, url: 'https://example.org/pull/1', title: 'Changes' })
    const result = await callTool('get_issue', { issue })
    expect(result.gitBranchName).toBe('review/change')
    expect(result.comments[0].author).toBe('writer')
    expect(result.links[0].title).toBe('Changes')
    expect(result.status).toBe('In Review')
    await api('issues', { ...call.arguments, number: 94 }, 'POST', 403, writer.token)
    await api('tokens/' + id, undefined, 'DELETE')
    await api('teams', undefined, 'GET', 401, token)
  })
  it('manages workspace settings and applies multi-select labels', async () => {
    const member = await api('members', { name: 'Maintainer' })
    const project = await api('projects', { name: 'Keyline', lead_id: member.id })
    const group = await api('label_groups', { name: 'Area', selection: 'multiple', team_id: 'OPS' })
    const area = await api('labels', { name: 'Infra', group_id: group.id, team_id: 'OPS' })
    const second = await api('labels', { name: 'Cloud', group_id: group.id, team_id: 'OPS' })
    await api('labels', { name: 'Invalid', group_id: group.id }, 'POST', 400)
    const updated = await api(
      'issues/OPS-1',
      { assignee_id: member.id, project_id: project.id, label_ids: [area.id, second.id] },
      'PATCH',
      200,
    )
    expect(updated.label_ids).toHaveLength(2)
    expect(await api('issues?assignee_id=' + member.id + '&project_id=' + project.id)).toHaveLength(1)
    await api('members/' + member.id, { name: 'Lead' }, 'PUT', 200)
    expect((await api('members'))[0].name).toBe('Lead')
    await api('members/' + member.id, undefined, 'DELETE')
    expect((await api('issues/OPS-1')).assignee_id).toBeNull()
  })
  it('round trips authenticated R2 uploads', async () => {
    const form = new FormData()
    form.append('file', new Blob(['contents'], { type: 'text/html' }), 'sample.html')
    const encoded = new Response(form)
    const res = await mf.dispatchFetch(base + 'attachments', {
      method: 'POST',
      headers: { 'content-type': encoded.headers.get('content-type')! },
      body: await encoded.arrayBuffer(),
    })
    expect(res.status).toBe(201)
    const { url } = (await res.json()) as { url: string }
    expect((await mf.dispatchFetch('https://example.org' + url)).status).toBe(401)
    const file = await mf.dispatchFetch('http://localhost' + url)
    expect(file.headers.get('Content-Disposition')).toMatch(/^attachment/)
    expect(await file.text()).toBe('contents')
  })
  it('sends only subscribed events and signs the original payload', async () => {
    const secret = randomUUID()
    const hook = await api('webhooks', {
      url: 'https://example.org/events',
      secret,
      events: ['comment.updated'],
    })
    expect(hook.secret).toBeUndefined()
    await api('webhooks', { url: 'http://localhost', events: ['issue.updated'] }, 'POST', 400)
    const comment = await api('issues/ENG-42/comments', { body: 'Hello' })
    await api('issues/ENG-42/comments/' + comment.id, { body: 'Revised' }, 'PATCH', 200)
    await expect.poll(() => deliveries.length).toBe(1)
    const { body, signature } = deliveries[0]
    expect(JSON.parse(body).data.body).toBe('Revised')
    expect(signature).toBe('sha256=' + createHmac('sha256', secret).update(body).digest('hex'))
    await api('webhooks/' + hook.id + '/test', undefined, 'POST', 200)
    expect(JSON.parse(deliveries[1].body).event).toBe('test')
    await api('webhooks/' + hook.id, undefined, 'DELETE')
  })
  it('executes the published site REST snippet and Agent Feed MCP payloads against the real Worker', async () => {
    const appJs = readFileSync('site/app.js', 'utf8')
    const restMatch = appJs.match(/rest:\s*\[([\s\S]*?)\]\.join\("\\n"\)/)
    expect(restMatch).toBeTruthy()
    const restCurl = new Function(`return [${restMatch![1]}].join("\\n")`)() as string
    const bodyMatch = restCurl.match(/-d '([\s\S]*)'/)
    expect(bodyMatch).toBeTruthy()
    const restPayload = JSON.parse(bodyMatch![1]) as Record<string, unknown>

    // REST snippet must return 201 against the real Worker (not 409)
    const writer = await api('tokens', { name: 'site-snippet-writer', scope: 'write' })
    const created = await api('issues', restPayload, 'POST', 201, writer.token)
    expect(created.team_id).toBe('ENG')
    expect(created.title).toBe(restPayload.title)

    // Seed matching issue numbers so every Agent Feed MCP example executes cleanly
    await api('issues', { team_id: 'ENG', number: 142, title: 'Add streamable HTTP transport for /mcp endpoint' })
    await api('issues', { team_id: 'ENG', number: 139, title: 'HMAC-SHA256 signature verification for outbound webhooks' })
    await api('issues', {
      team_id: 'OPS',
      number: 41,
      title: 'Configure Cloudflare Access email One-Time PIN policy',
    })

    const feedMatch = appJs.match(/const AGENT_FEED = (\[[\s\S]*?\n  \]);/)
    expect(feedMatch).toBeTruthy()
    const agentFeed = new Function(`return ${feedMatch![1]}`)() as Array<{
      tool: string
      key: string
      payload: string
    }>
    expect(agentFeed.length).toBeGreaterThanOrEqual(4)

    for (const entry of agentFeed) {
      const toolName = entry.tool.replace(/^mcp\./, '')
      const args = JSON.parse(entry.payload) as Record<string, unknown>
      const response = await rpc(writer.token, 'tools/call', { name: toolName, arguments: args })
      expect(response.isError, `${entry.tool}: ${response.content[0].text}`).not.toBe(true)
      if (toolName === 'search_issues') {
        const results = JSON.parse(response.content[0].text) as Array<{ key: string }>
        expect(results.some((r) => r.key === entry.key)).toBe(true)
      }
    }
  })
})
