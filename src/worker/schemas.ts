import { z } from 'zod'
import { statuses, priorities, events, scopes } from '../shared'
const name = z.string().trim().min(1).max(500)
const team = z.string().regex(/^[A-Z]{3}$/)
const ref = z.string().min(1).max(100)
const optionalId = ref.nullable().optional()
const markdown = z.string().max(200000)
const fields = {
  title: name,
  description: markdown.optional(),
  status: z.enum(statuses).optional(),
  priority: z.enum(priorities).optional(),
  gitBranchName: name.optional(),
  due_date: z.iso.date().nullable().optional(),
  parent_id: optionalId,
  assignee_id: optionalId,
  project_id: optionalId,
  label_ids: z.array(ref).max(80).optional(),
}
export const create = z.strictObject({
  ...fields,
  team_id: team,
  number: z.int().positive().optional().describe('Admin imports only. Omit for automatic numbering.'),
})
export const patch = z.strictObject(fields).partial()
export const filters = z.strictObject({
  team_id: team.optional(),
  status: z.enum(statuses).optional(),
  priority: z.enum(priorities).optional(),
  label_id: ref.optional(),
  assignee_id: ref.optional(),
  project_id: ref.optional(),
  parent_id: ref.optional(),
  q: z.string().max(500).optional(),
  limit: z.coerce.number().int().min(1).max(200).optional(),
  offset: z.coerce.number().int().min(0).optional(),
})
export const byIssue = z.strictObject({ issue: ref.describe('Issue key or UUID') })
export const comment = z.strictObject({
  body: markdown.refine((s) => !!s.trim()),
  author: name.optional(),
  created_at: z.iso.datetime({ offset: true }).optional(),
})
export const link = z.strictObject({ title: name, url: z.url({ protocol: /^https?$/ }).max(4096) })
const webhookUrl = z
  .url({ protocol: /^https$/ })
  .max(4096)
  .refine((raw) => {
    const u = new URL(raw)
    return (
      !u.username &&
      !u.password &&
      u.hostname.includes('.') &&
      !/^[\d.]+$/.test(u.hostname) &&
      !/(^|\.)(localhost|local|internal)\.?$/i.test(u.hostname)
    )
  }, 'Use a public HTTPS hostname without credentials')
export const config = {
  teams: z.strictObject({ id: team, name }),
  members: z.strictObject({ name, email: z.email().nullable().optional() }),
  projects: z.strictObject({
    name,
    description: markdown.optional(),
    status: name.optional(),
    lead_id: optionalId,
  }),
  label_groups: z.strictObject({
    name,
    selection: z.enum(['single', 'multiple']).default('single'),
    team_id: team.nullable().optional(),
  }),
  labels: z.strictObject({
    name,
    color: z
      .string()
      .regex(/^#[0-9a-f]{6}$/i)
      .default('#5e6ad2'),
    team_id: team.nullable().optional(),
    group_id: optionalId,
  }),
  tokens: z.strictObject({ name, scope: z.enum(scopes) }),
  webhooks: z.strictObject({
    url: webhookUrl,
    secret: z.string().max(1024).optional(),
    events: z.array(z.enum(events)).min(1),
  }),
}
