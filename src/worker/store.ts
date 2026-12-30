import { HTTPException } from 'hono/http-exception'
import type { Context } from 'hono'
import { slug, type Resource, type Issue } from '../shared'
import { authorize, digest, hex, type Env } from './auth'
import { broadcast, deliver, type Hook } from './hooks'
import * as schema from './schemas'

const now = () => new Date().toISOString()
const columns = `i.*, (SELECT key FROM issues WHERE id=i.parent_id) parent_key,
 (SELECT count(*) FROM issues WHERE parent_id=i.id) child_count,
 (SELECT json_group_array(label_id) FROM issue_labels WHERE issue_id=i.id) label_ids`
function decode(row: Record<string, unknown>) {
  return { ...row, label_ids: JSON.parse(String(row.label_ids)) } as Issue
}
function required<T>(row: T | null): NonNullable<T> {
  if (!row) throw new HTTPException(404, { message: 'Not found' })
  return row
}
function invalid(message: string): never {
  throw new HTTPException(400, { message })
}
const visible = (kind: Resource) =>
  kind === 'tokens' ? 'id,name,scope,created_at' : kind === 'webhooks' ? 'id,url,events' : '*'

export class Store {
  constructor(private c: Context<Env>) {}
  get db() {
    return this.c.env.DB
  }
  get actor() {
    return this.c.get('actor')
  }
  sql(query: string, ...values: unknown[]) {
    return this.db.prepare(query).bind(...values)
  }
  // Column names only come from strict schemas or internal records.
  insert(table: string, row: Record<string, unknown>) {
    const keys = Object.keys(row)
    return this.sql(
      `INSERT INTO ${table} (${keys}) VALUES (${keys.map(() => '?')})`,
      ...Object.values(row),
    )
  }
  update(table: string, id: string, row: Record<string, unknown>) {
    return this.sql(
      `UPDATE ${table} SET ${Object.keys(row).map((k) => k + '=?')} WHERE id=?`,
      ...Object.values(row),
      id,
    )
  }
  async list(kind: Resource) {
    if (kind === 'tokens' || kind === 'webhooks') authorize(this.actor, 'admin')
    const { results } = await this.sql(`SELECT ${visible(kind)} FROM ${kind} ORDER BY rowid`).all()
    return kind === 'webhooks'
      ? results.map((h) => ({ ...h, events: JSON.parse(String(h.events)) }))
      : results
  }
  async save(kind: Resource, input: unknown, existing?: string) {
    authorize(this.actor, 'admin')
    let id: string = existing ?? crypto.randomUUID()
    let row: Record<string, unknown>, token: string | undefined
    if (kind === 'tokens') {
      if (existing) invalid('Revoke the token and issue a new one')
      token = 'kl_' + hex(crypto.getRandomValues(new Uint8Array(32)).buffer)
      row = { ...schema.config.tokens.parse(input), created_at: now(), hash: await digest(token) }
    } else if (kind === 'webhooks') {
      const data = schema.config.webhooks.parse(input)
      row = { ...data, events: JSON.stringify(data.events) }
    } else if (kind === 'teams') {
      const data = schema.config.teams.parse(input)
      if (existing && existing !== data.id) invalid('Team prefixes are immutable')
      id = data.id
      row = { name: data.name }
    } else {
      row = schema.config[kind].parse(input)
      if (kind === 'labels' && row.group_id) {
        const group = required(
          await this.sql('SELECT team_id FROM label_groups WHERE id=?', row.group_id).first<
            Record<string, unknown>
          >(),
        )
        if (group.team_id !== (row.team_id ?? null)) invalid('Label and group scopes must match')
      }
      if (existing && (kind === 'labels' || kind === 'label_groups')) {
        const prior = required(
          await this.sql(`SELECT * FROM ${kind} WHERE id=?`, id).first<Record<string, unknown>>(),
        )
        if (
          prior.selection !== row.selection ||
          prior.team_id !== (row.team_id ?? null) ||
          (prior.group_id ?? null) !== (row.group_id ?? null)
        )
          invalid('Scope and group are immutable')
      }
    }
    const stmt = existing ? this.update(kind, id, row) : this.insert(kind, { id, ...row })
    const [, result] = await this.db.batch<Record<string, unknown>>([
      stmt,
      this.sql(`SELECT ${visible(kind)} FROM ${kind} WHERE id=?`, id),
    ])
    const saved = required(result.results[0])
    if (kind === 'webhooks') saved.events = JSON.parse(String(saved.events))
    return token ? { ...saved, token } : saved
  }
  async remove(kind: Resource, id: string) {
    authorize(this.actor, 'admin')
    required(
      await this.sql(`DELETE FROM ${kind} WHERE id=? RETURNING id`, id).first<Record<string, unknown>>(),
    )
    return { id }
  }
  async testHook(id: string) {
    authorize(this.actor, 'admin')
    const hook = required(await this.sql('SELECT * FROM webhooks WHERE id=?', id).first<Hook>())
    try {
      await deliver(hook, 'test', {})
    } catch {
      throw new HTTPException(502, { message: 'Webhook delivery failed' })
    }
    return { ok: true }
  }
  async issues(input: unknown) {
    const { limit = 100, offset = 0, q, label_id, ...fields } = schema.filters.parse(input)
    const tests = ['1=1'],
      values: unknown[] = []
    for (const [key, value] of Object.entries(fields)) {
      if (value === 'unassigned' && key === 'assignee_id') {
        tests.push('i.assignee_id IS NULL')
        continue
      }
      tests.push('i.' + key + '=?')
      values.push(value)
    }
    if (q) {
      tests.push("instr(lower(i.key || ' ' || i.title),lower(?))>0")
      values.push(q)
    }
    if (label_id) {
      tests.push('EXISTS (SELECT 1 FROM issue_labels WHERE issue_id=i.id AND label_id=?)')
      values.push(label_id)
    }
    const rows = await this.sql(
      `SELECT ${columns} FROM issues i WHERE ${tests.join(' AND ')} ORDER BY updated_at DESC,id LIMIT ? OFFSET ?`,
      ...values,
      limit,
      offset,
    ).all()
    return rows.results.map(decode)
  }
  async issue(key: string) {
    return decode(
      required(
        await this.sql(`SELECT ${columns} FROM issues i WHERE i.id=? OR i.key=upper(?)`, key, key).first<
          Record<string, unknown>
        >(),
      ),
    )
  }
  async detail(key: string) {
    const issue = await this.issue(key)
    const [comments, links, children] = await this.db.batch<Record<string, unknown>>([
      this.sql('SELECT * FROM comments WHERE issue_id=? ORDER BY created_at', issue.id),
      this.sql('SELECT * FROM links WHERE issue_id=?', issue.id),
      this.sql(`SELECT ${columns} FROM issues i WHERE parent_id=? ORDER BY number`, issue.id),
    ])
    return {
      ...issue,
      comments: comments.results,
      links: links.results,
      children: children.results.map(decode),
    }
  }
  async saveIssue(input: unknown, key?: string) {
    authorize(this.actor, 'write')
    const id = key ? (await this.issue(key)).id : crypto.randomUUID()
    const timestamp = now()
    const batch: D1PreparedStatement[] = []
    let labels: string[] | undefined
    if (key) {
      const { label_ids, ...updates } = schema.patch.parse(input)
      labels = label_ids
      batch.push(this.update('issues', id, { ...updates, updated_at: timestamp }))
    } else {
      const data = schema.create.parse(input)
      if (data.number !== undefined) authorize(this.actor, 'admin')
      labels = data.label_ids
      const team = data.team_id
      // Allocation and insertion are one SQLite write. D1 rolls back the batch on label failure.
      batch.push(
        this.sql(
          `INSERT INTO issues
    (id,team_id,number,title,description,status,priority,gitBranchName,due_date,parent_id,assignee_id,project_id,created_at,updated_at)
    SELECT ?,?,n,?,?,?,?,coalesce(?,lower(?)||'-'||n||'-'||?),?,?,?,?,?,?
    FROM (SELECT cast(coalesce(?,max(number)+1,1) as integer) n FROM issues WHERE team_id=?)`,
          id,
          team,
          data.title,
          data.description ?? '',
          data.status ?? 'Todo',
          data.priority ?? 'None',
          data.gitBranchName ?? null,
          team,
          slug(data.title),
          data.due_date ?? null,
          data.parent_id ?? null,
          data.assignee_id ?? null,
          data.project_id ?? null,
          timestamp,
          timestamp,
          data.number ?? null,
          team,
        ),
      )
    }
    if (labels) {
      batch.push(
        this.sql('DELETE FROM issue_labels WHERE issue_id=?', id),
        this.sql(
          'INSERT INTO issue_labels SELECT ?,value FROM json_each(?)',
          id,
          JSON.stringify(labels),
        ),
      )
    }
    batch.push(this.sql(`SELECT ${columns} FROM issues i WHERE id=?`, id))
    const results = await this.db.batch<Record<string, unknown>>(batch)
    const issue = decode(required(results.at(-1)!.results[0]))
    this.c.executionCtx.waitUntil(broadcast(this.db, key ? 'issue.updated' : 'issue.created', issue))
    return issue
  }
  async deleteIssue(key: string) {
    authorize(this.actor, 'admin')
    const { id } = await this.issue(key)
    await this.sql('DELETE FROM issues WHERE id=?', id).run()
    return { id }
  }
  async comment(key: string, input: unknown, commentId?: string) {
    authorize(this.actor, 'write')
    const { id: issue_id } = await this.issue(key)
    const { body, created_at, author } = schema.comment.parse(input)
    if (author || created_at) authorize(this.actor, 'admin')
    const timestamp = now()
    const stmt = commentId
      ? this.sql(
          'UPDATE comments SET body=?,updated_at=? WHERE issue_id=? AND id=? RETURNING *',
          body,
          timestamp,
          issue_id,
          commentId,
        )
      : this.sql(
          'INSERT INTO comments VALUES (?,?,?,?,?,?) RETURNING *',
          crypto.randomUUID(),
          issue_id,
          author ?? this.actor.name,
          body,
          created_at ?? timestamp,
          timestamp,
        )
    const result = required(await stmt.first<Record<string, unknown>>())
    this.c.executionCtx.waitUntil(
      broadcast(this.db, commentId ? 'comment.updated' : 'comment.created', result),
    )
    return result
  }
  async link(key: string, input: unknown) {
    authorize(this.actor, 'write')
    const { id: issue_id } = await this.issue(key)
    const link = { id: crypto.randomUUID(), issue_id, ...schema.link.parse(input) }
    await this.insert('links', link).run()
    return link
  }
  async unlink(key: string, id: string) {
    authorize(this.actor, 'write')
    const issue = await this.issue(key)
    return required(
      await this.sql('DELETE FROM links WHERE id=? AND issue_id=? RETURNING id', id, issue.id).first<
        Record<string, unknown>
      >(),
    )
  }
}
