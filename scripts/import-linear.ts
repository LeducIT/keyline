import { pathToFileURL } from 'node:url'
import { type Issue, priorities, statuses } from '../src/shared'
import { config, create, patch, comment, link } from '../src/worker/schemas'

interface Ref {
  id: string
}
interface Named extends Ref {
  name: string
}
interface Team extends Named {
  key: string
}
interface Member extends Named {
  email: string | null
}
interface Label extends Named {
  team: Ref | null
  parent: Ref | null
  color: string
  isGroup: boolean
  groupType?: string
}
interface Project extends Named {
  description: string
  status: { name: string }
  lead: Ref | null
}
interface State {
  name: string
  type: string
}
interface LinearIssue extends Ref {
  team: Ref
  number: number
  title: string
  description: string | null
  state: State
  priority: number
  dueDate: string | null
  branchName: string
  parent: Ref | null
  project: Ref | null
  assignee: Ref | null
  labelIds: string[]
}
interface Source {
  teams: Team[]
  users: Member[]
  issueLabels: Label[]
  projects: Project[]
  issues: LinearIssue[]
  comments: { issue: Ref | null; body: string; user: Named | null; createdAt: string }[]
  attachments: { issue: Ref; url: string; title: string }[]
}
const selections: Record<keyof Source, string> = {
  teams: 'id key name',
  users: 'id name email',
  issueLabels: 'id name isGroup groupType parent{id} team{id} color',
  projects: 'id name description status{name} lead{id}',
  issues:
    'id team{id} number title description state{name type} priority dueDate branchName parent{id} project{id} assignee{id} labelIds',
  attachments: 'issue{id} title url',
  comments: 'issue{id} body user{id name} createdAt',
}
export function status(state: State): Issue['status'] {
  const exact = statuses.find((s) => s.toLowerCase() === state.name.trim().toLowerCase())
  if (exact) return exact
  if (/duplicate/i.test(state.name)) return 'Duplicate'
  if (/review/i.test(state.name)) return 'In Review'
  const types: Record<string, Issue['status']> = {
    unstarted: 'Todo',
    started: 'In Progress',
    completed: 'Done',
    canceled: 'Canceled',
    duplicate: 'Duplicate',
  }
  return types[state.type] || 'Backlog'
}

type Page = { nodes: unknown[]; pageInfo: { endCursor: string | null; hasNextPage: boolean } }
export async function readLinear(key: string): Promise<Source> {
  const result = {} as Source
  for (const kind of Object.keys(selections) as (keyof Source)[]) {
    const rows: unknown[] = []
    let after: string | null = null
    const query = `query Import($after:String){${kind}(first:50, after:$after, includeArchived:true${kind === 'users' ? ', includeDisabled:true' : ''}){nodes{${selections[kind]}} pageInfo{hasNextPage endCursor}}}`
    while (true) {
      const response = await fetch('https://api.linear.app/graphql', {
        method: 'POST',
        headers: { Authorization: key, 'Content-Type': 'application/json' },
        body: JSON.stringify({ query, variables: { after } }),
      })
      if (!response.ok) throw Error('Linear ' + kind + ' HTTP ' + response.status)
      const { data, errors } = (await response.json()) as {
        data: Record<string, Page>
        errors?: { message: string }[]
      }
      if (errors?.length) throw Error(kind + ': ' + errors[0].message)
      const page: Page = data[kind]
      rows.push(...page.nodes)
      if (!page.pageInfo.hasNextPage) break
      if (!page.pageInfo.endCursor || after === page.pageInfo.endCursor)
        throw Error('Invalid Linear cursor')
      after = page.pageInfo.endCursor
    }
    Object.assign(result, { [kind]: rows })
  }
  return result
}
type Write = (path: string, data: object, method: 'POST' | 'PATCH') => Promise<Ref>
export async function migrate(source: Source, write?: Write) {
  const ids = new Map<string, string>()
  const counts: Record<string, number> = {}
  function resolve(ref: Ref | null) {
    if (!ref) return null
    const id = ids.get(ref.id)
    if (!id) throw Error('Missing Linear reference ' + ref.id)
    return id
  }
  async function send(path: string, data: object, sourceId?: string, method: 'POST' | 'PATCH' = 'POST') {
    const bucket = path.split('/').at(-1)!
    const category = method === 'PATCH' ? 'parents' : bucket
    counts[category] = (counts[category] || 0) + 1
    const result = write ? await write(path, data, method) : null
    if (sourceId) ids.set(sourceId, result?.id ?? ('id' in data ? String(data.id) : sourceId))
  }
  for (const t of source.teams)
    await send('teams', config.teams.parse({ id: t.key, name: t.name }), t.id)
  for (const m of source.users)
    await send('members', config.members.parse({ name: m.name, email: m.email }), m.id)
  for (const g of source.issueLabels.filter((l) => l.isGroup))
    await send(
      'label_groups',
      config.label_groups.parse({
        name: g.name,
        team_id: resolve(g.team),
        selection: g.groupType === 'multiSelect' ? 'multiple' : 'single',
      }),
      g.id,
    )
  for (const l of source.issueLabels.filter((l) => !l.isGroup))
    await send(
      'labels',
      config.labels.parse({
        name: l.name,
        color: l.color,
        team_id: resolve(l.team),
        group_id: resolve(l.parent),
      }),
      l.id,
    )
  for (const p of source.projects)
    await send(
      'projects',
      config.projects.parse({
        name: p.name,
        description: p.description,
        status: p.status.name,
        lead_id: resolve(p.lead),
      }),
      p.id,
    )
  for (const i of source.issues) {
    await send(
      'issues',
      create.parse({
        team_id: resolve(i.team),
        number: i.number,
        title: i.title,
        description: i.description ?? '',
        status: status(i.state),
        priority: priorities[i.priority === 0 ? 4 : i.priority - 1],
        due_date: i.dueDate,
        gitBranchName: i.branchName,
        assignee_id: resolve(i.assignee),
        project_id: resolve(i.project),
        label_ids: i.labelIds.map((id) => resolve({ id })),
      }),
      i.id,
    )
  }
  for (const i of source.issues)
    if (i.parent)
      await send(
        'issues/' + resolve(i),
        patch.parse({ parent_id: resolve(i.parent) }),
        undefined,
        'PATCH',
      )
  for (const a of source.attachments)
    await send(
      'issues/' + resolve(a.issue) + '/links',
      link.parse({ title: a.title || a.url, url: a.url }),
    )
  for (const c of source.comments)
    if (c.issue)
      await send(
        'issues/' + resolve(c.issue) + '/comments',
        comment.parse({ author: c.user?.name || 'Linear', body: c.body, created_at: c.createdAt }),
      )
  return counts
}
async function main() {
  const { LINEAR_API_KEY, KEYLINE_URL, KEYLINE_API_TOKEN } = process.env
  const dry = process.argv.includes('--dry-run')
  if (process.argv.slice(2).some((a) => a !== '--dry-run')) throw Error('Only --dry-run is supported')
  if (!LINEAR_API_KEY || (!dry && (!KEYLINE_URL || !KEYLINE_API_TOKEN)))
    throw Error('Set LINEAR_API_KEY, KEYLINE_URL and KEYLINE_API_TOKEN')
  const source = await readLinear(LINEAR_API_KEY)
  console.log('Validated import', await migrate(source))
  if (dry) return
  const target = new URL(KEYLINE_URL!)
  if (target.protocol !== 'https:' && !['127.0.0.1', 'localhost'].includes(target.hostname))
    throw Error('Use HTTPS for remote imports')
  const counts = await migrate(source, async (path, data, method) => {
    const res = await fetch(new URL('/api/v1/' + path, target), {
      method,
      redirect: 'error',
      headers: { Authorization: 'Bearer ' + KEYLINE_API_TOKEN, 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    })
    if (!res.ok) throw Error(path + ' HTTP ' + res.status + ' ' + (await res.text()))
    return (await res.json()) as Ref
  })
  console.log('Imported', counts)
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url)
  main().catch((e) => {
    console.error(e.message)
    process.exitCode = 1
  })
