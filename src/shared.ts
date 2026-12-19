export const statuses = [
  'Backlog',
  'Todo',
  'In Progress',
  'In Review',
  'Done',
  'Canceled',
  'Duplicate',
] as const
export const priorities = ['Urgent', 'High', 'Medium', 'Low', 'None'] as const
export const events = ['issue.created', 'issue.updated', 'comment.created', 'comment.updated'] as const
export const scopes = ['read', 'write', 'admin'] as const
export type Scope = (typeof scopes)[number]
export const resources = [
  'teams',
  'members',
  'projects',
  'label_groups',
  'labels',
  'tokens',
  'webhooks',
] as const
export type Resource = (typeof resources)[number]
export interface Entry {
  id: string
  name: string
  email?: string
  description?: string
  status?: string
  lead_id?: string
  selection?: string
  color?: string
  team_id?: string
  group_id?: string
  scope?: Scope
  url?: string
  events?: string[]
}
export interface Issue {
  id: string
  key: string
  team_id: string
  number: number
  title: string
  description: string
  status: (typeof statuses)[number]
  priority: (typeof priorities)[number]
  gitBranchName: string
  due_date: string | null
  parent_id: string | null
  assignee_id: string | null
  project_id: string | null
  label_ids: string[]
  updated_at: string
  child_count: number
  parent_key: string | null
}
export interface Detail extends Issue {
  children: Issue[]
  links: { id: string; title: string; url: string }[]
  comments: { id: string; body: string; author: string; created_at: string }[]
}
export function slug(title: string) {
  return (
    title
      .normalize('NFKD')
      .replace(/\p{M}/gu, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .slice(0, 70)
      .replace(/^-|-$/g, '') || 'issue'
  )
}
