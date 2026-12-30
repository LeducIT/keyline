import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js'
import { z } from 'zod'
import type { Store } from './store'
import * as schema from './schemas'
import { failure } from './errors'

export async function mcp(request: Request, store: Store) {
  if (request.method !== 'POST') return new Response(null, { status: 405, headers: { Allow: 'POST' } })
  const server = new McpServer({ name: 'keyline', version: '1.0.0' })
  function tool<T extends z.ZodRawShape>(
    name: string,
    description: string,
    input: z.ZodObject<T>,
    run: (args: z.infer<typeof input>) => Promise<unknown>,
  ) {
    server.registerTool(
      name,
      { description, inputSchema: input.shape as z.ZodRawShape },
      async (args: unknown) => {
        try {
          const result = await run(input.parse(args))
          return { content: [{ type: 'text' as const, text: JSON.stringify(result) }] }
        } catch (error) {
          return { isError: true, content: [{ type: 'text' as const, text: failure(error).message }] }
        }
      },
    )
  }
  for (const kind of ['teams', 'projects', 'labels', 'members', 'label_groups'] as const) {
    tool('list_' + kind, 'List workspace ' + kind, z.object({}), () => store.list(kind))
  }
  tool(
    'list_issues',
    'List issues, newest changes first. Filter by IDs, status or priority.',
    schema.filters,
    (args) => store.issues(args),
  )
  tool(
    'search_issues',
    'Find issues by key or title',
    schema.filters.extend({ q: z.string().min(1) }),
    (args) => store.issues(args),
  )
  tool('get_issue', 'Read an issue with children, comments and links', schema.byIssue, (a) =>
    store.detail(a.issue),
  )
  tool(
    'create_issue',
    'Create an issue. Use the three-letter team prefix for team_id.',
    schema.create,
    (args) => store.saveIssue(args),
  )
  tool(
    'update_issue',
    'Change specified fields. Use null to clear a reference.',
    schema.patch.extend(schema.byIssue.shape),
    ({ issue, ...args }) => store.saveIssue(args, issue),
  )
  tool('delete_issue', 'Permanently delete an issue and its comments (admin)', schema.byIssue, (a) =>
    store.deleteIssue(a.issue),
  )
  tool(
    'add_comment',
    'Post a Markdown comment',
    schema.byIssue.extend({ body: schema.comment.shape.body }),
    ({ issue, ...args }) => store.comment(issue, args),
  )
  tool(
    'add_link',
    'Attach an external URL',
    schema.byIssue.extend(schema.link.shape),
    ({ issue, ...args }) => store.link(issue, args),
  )
  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
  })
  await server.connect(transport)
  return transport.handleRequest(request)
}
