import { describe, it, expect, vi } from 'vitest'
import { migrate, readLinear, status } from '../scripts/import-linear'
import { slug } from '../src/shared'

describe('Linear migration', () => {
  it('generates stable ASCII slugs and preserves workflow states', () => {
    expect(slug(' Fix: café / HTTP 500! ')).toBe('fix-cafe-http-500')
    expect(slug('!')).toBe('issue')
    expect(status({ name: 'Duplicate', type: 'canceled' })).toBe('Duplicate')
    expect(status({ name: 'Code review', type: 'started' })).toBe('In Review')
    expect(status({ name: 'Queue', type: 'unstarted' })).toBe('Todo')
  })
  it('paginates GraphQL collections, validates a dry run and remaps forward references', async () => {
    const team = { id: 'team', name: 'Engineering', key: 'ENG' }
    const user = { id: 'user', name: 'Member', email: null }
    const group = { id: 'group', name: 'Type', isGroup: true, team: null }
    const label = {
      id: 'label',
      name: 'Bug',
      isGroup: false,
      team: null,
      parent: group,
      color: '#abcd00',
    }
    const project = {
      id: 'p',
      name: 'Site',
      description: 'new',
      status: { name: 'Started' },
      lead: user,
    }
    const issue = {
      id: 'a',
      team,
      number: 17,
      title: 'Child',
      description: 'desc',
      state: { name: 'Duplicate', type: 'canceled' },
      priority: 1,
      branchName: 'old/branch',
      dueDate: '2026-09-10',
      parent: { id: 'b' },
      project,
      assignee: user,
      labelIds: ['label'],
    }
    const first: Record<string, unknown[]> = {
      teams: [team],
      users: [user],
      issueLabels: [label, group],
      projects: [project],
      issues: [issue],
      attachments: [{ issue, title: 'QA', url: 'https://example.org/report' }],
      comments: [{ issue, body: 'First', user, createdAt: new Date().toISOString() }],
    }
    const fetcher = vi.spyOn(globalThis, 'fetch').mockImplementation(async (_url, init) => {
      const { query, variables } = JSON.parse(String(init?.body))
      const kind = query.match(/\{(\w+)\(first/)[1]
      const next = kind === 'issues' && !variables.after
      const nodes = variables.after ? [{ ...issue, id: 'b', number: 9, parent: null }] : first[kind]
      return Response.json({
        data: { [kind]: { nodes, pageInfo: { hasNextPage: next, endCursor: next ? 'more' : null } } },
      })
    })
    const source = await readLinear(crypto.randomUUID())
    expect(fetcher).toHaveBeenCalledTimes(8)
    expect((await migrate(source)).issues).toBe(2)
    expect(fetcher).toHaveBeenCalledTimes(8)
    fetcher.mockRestore()
    const write = vi.fn(async (path: string, data: object, _method: string) => ({
      id:
        path === 'teams'
          ? 'ENG'
          : path === 'issues'
            ? 'target' + ('number' in data ? data.number : '')
            : path,
    }))
    await migrate(source, write)
    expect(write).toHaveBeenCalledWith(
      'issues',
      expect.objectContaining({
        team_id: 'ENG',
        assignee_id: 'members',
        project_id: 'projects',
        label_ids: ['labels'],
        number: 17,
        priority: 'Urgent',
        status: 'Duplicate',
        gitBranchName: 'old/branch',
        due_date: '2026-09-10',
      }),
      'POST',
    )
    expect(write).toHaveBeenCalledWith('issues/target17', { parent_id: 'target9' }, 'PATCH')
    expect(write).toHaveBeenCalledWith(
      'issues/target17/links',
      expect.objectContaining({ title: 'QA' }),
      'POST',
    )
    expect(write).toHaveBeenCalledWith(
      'issues/target17/comments',
      expect.objectContaining({ author: 'Member' }),
      'POST',
    )
  })
})
