# Keyline

Keyline is an MIT-licensed issue tracker for autonomous agents and the people working alongside them. An agent can pick up an issue over MCP, use its Git branch name, attach a pull request and post a progress report. Teammates can triage the same work in a dark, keyboard-friendly list or drag cards between board columns.

One Cloudflare Worker serves the React dashboard through Workers Assets, a versioned REST API and a stateless Streamable HTTP MCP endpoint. D1 holds workspace data and R2 stores private files. Cloudflare Access handles human sign-in. There is no separate API server, vector database or required AI subscription.

Small teams can run within Cloudflare's free allowances. Check [Workers limits](https://developers.cloudflare.com/workers/platform/limits/), [D1 limits](https://developers.cloudflare.com/d1/platform/limits/), [R2 pricing](https://developers.cloudflare.com/r2/pricing/) and your Access plan before deployment. R2 requires activation and may require billing information. Usage beyond free allowances and domain registration can cost money.

## Local development

Use Node.js 24, npm and a POSIX shell. Wrangler is installed by the project.

```sh
npm ci
cp wrangler.toml.example wrangler.toml
cp .dev.vars.example .dev.vars
npx wrangler d1 migrations apply DB --local
npm run dev
```

Open the loopback URL printed by Wrangler. The dev command builds the SPA, checks the Worker bundle with a dry run and starts local D1 and R2 emulation. Run `npx vite build --watch` in another terminal for ongoing UI changes. No cloud account is required for local development.

With both Access variables empty, `DEV_AUTH=true` permits loopback hosts to use the `Cf-Access-Authenticated-User-Email` header, `DEV_EMAIL` or a local display name. Keep Wrangler bound to loopback. Never deploy this flag. Setting either Access variable disables this fallback. Invalid Bearer credentials always fail authentication.

1. In **Settings → Teams**, enter a three-letter uppercase prefix such as `ENG` and a team name. The prefix is also the team ID.
2. Add members and projects. Members are assignment records. Access controls who can log in.
3. Create a workspace label group named **Type** with single selection. Add Bug, Feature, Improvement, Chore and Research under it. A team-scoped label can only be used on that team's issues. Group and label scopes must match.
4. Press **C** to create an issue. Use **⌘ K**, **Ctrl K** or **/** to search by key or title, change views or create from the query. Use **J/K** or the arrow keys to move between focused rows and **Enter** to open one. **Esc** dismisses a dialog.
5. Edit fields in the drawer and save changes. Use **Add sub-issue** to create a child. Paste or drop files into descriptions and comments. Copy the branch name with the adjacent button. Dragging a board card changes status immediately and reloads the workspace on failure.

The workspace starts empty. Shared colors, typography and all seven status tokens live in [design/tokens.css](design/tokens.css). The dashboard [imports that file](src/ui/tokens.css) and serves Inter and JetBrains Mono locally.

## Deploy to Cloudflare

Each deployment serves one workspace. Use a Cloudflare-managed zone and a narrowly scoped Access allow policy. **Every allowed human has workspace administrator privileges**, including token and webhook management. Only admit trusted collaborators.

1. Copy the example configuration as above, sign in with `npx wrangler login` or supply Wrangler credentials through your environment. Choose your Worker, database and bucket names in the untracked `wrangler.toml`. Leave the binding names `DB` and `FILES` unchanged.
2. [Create D1](https://developers.cloudflare.com/d1/get-started/) with `npx wrangler d1 create keyline`. Replace the database ID placeholder in your local configuration with the returned ID. Keep one D1 binding. Apply the numbered schema with `npx wrangler d1 migrations apply DB --remote`.
3. [Activate R2](https://developers.cloudflare.com/r2/get-started/) and run `npx wrangler r2 bucket create keyline-files`. Keep public bucket access disabled. Adjust the commands if you changed resource names.
4. In Zero Trust, enable the [One-time PIN identity provider](https://developers.cloudflare.com/cloudflare-one/integrations/identity-providers/one-time-pin/). Create a [self-hosted Access application](https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/self-hosted-public-app/) covering the entire dashboard hostname. Select email PIN and allow only the intended users. Copy the team hostname without a scheme to `CF_ACCESS_TEAM_DOMAIN` and the application's Audience tag to `CF_ACCESS_AUD` under `[vars]`. The Worker [verifies Access JWTs](https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/authorization-cookie/validating-json/) using the team's JWKS, issuer, expiration, audience and email. Missing or invalid assertions fail closed.
5. Run `npm run build` then `npx wrangler deploy`. The build uses a temporary copy of the public example for its dry run. Deployment uses your local configuration. The example disables public workers.dev and preview URLs. In Workers & Pages, attach the protected [custom domain](https://developers.cloudflare.com/workers/configuration/routing/custom-domains/) to the Worker. Sign in by email and verify that the dashboard opens.
6. For Bearer-only clients, attach a separate hostname to the same Worker outside the interactive Access login policy. Point agents at that hostname. Keep the dashboard hostname protected, including its API paths. The agent hostname can serve the public SPA shell, but data and uploads require authentication and MCP always requires a Bearer token. Check that unauthenticated calls to `/api/v1/me` and `/mcp` there return HTTP 401. A redirect to a sign-in page means an interactive Access policy also covers your agent hostname.
7. For upgrades, back up D1 and R2, apply pending remote migrations, rebuild and redeploy. Keep local credentials, database identifiers, tokens and signing secrets out of Git and logs.

## Agent credentials

Create a token in **Settings → API tokens**. Save the one-time value in a secret manager. D1 retains its SHA-256 digest. Delete a token to revoke it immediately. CLI bootstrapping uses the same table and prints the credential once. The CLI targets local D1 by default.

```sh
npm run --silent token -- read
npm run --silent token -- write --remote
```

| Scope | Permissions |
| --- | --- |
| `read` | Read workspace data and attachments |
| `write` | Read, create and change issues, comments, links and uploads |
| `admin` | Write, delete issues, assign explicit numbers and import authors, manage all settings |

Scopes cover the workspace. Use a separate minimally scoped token per integration. Never place tokens in URLs or browser code.

## REST API

Set `KEYLINE_URL` to the origin and `KEYLINE_API_TOKEN` to your credential in the calling environment. Use JSON except for file uploads. Each endpoint returns the resource or a JSON array, with errors in an `error` field. Authentication failures return 401, insufficient scope returns 403 and conflicting keys or relations return 409.

```sh
curl -fsS -H "Authorization: Bearer $KEYLINE_API_TOKEN" "$KEYLINE_URL/api/v1/teams"
curl -fsS -H "Authorization: Bearer $KEYLINE_API_TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"team_id":"ENG","title":"Fix login","priority":"High","status":"Todo"}' \
  "$KEYLINE_URL/api/v1/issues"
curl -fsS -H "Authorization: Bearer $KEYLINE_API_TOKEN" \
  "$KEYLINE_URL/api/v1/issues?team_id=ENG&status=Todo&limit=50"
```

All paths below are relative to `/api/v1`. Replace `:issue` with an issue UUID or a key such as `ENG-1`. Related records use their returned IDs.

| Method and path | Behavior |
| --- | --- |
| `GET /me` | Authenticated name and scope |
| `GET /issues` | Filter by `team_id`, `status`, `priority`, `assignee_id` (or `unassigned`), `label_id`, `project_id`, `parent_id` and `q` for key/title search. Newest updates first. Use `limit` (default 100, maximum 200) and `offset`. |
| `POST /issues` | Required `team_id` and `title`. Optional admin-only `number` for imports. |
| `GET /issues/:issue` | Issue with children, links and comments |
| `PATCH /issues/:issue` | Change supplied fields. Team and number are immutable. |
| `DELETE /issues/:issue` | Admin deletion removes comments and links and detaches children. |
| `POST /issues/:issue/comments`, `PATCH /issues/:issue/comments/:id` | Markdown `body`. Admin imports can supply `author` and `created_at` on creation. |
| `POST /issues/:issue/links`, `DELETE /issues/:issue/links/:id` | Attach an HTTP(S) `url` and `title`, or remove a link |
| `POST /attachments`, `GET /attachments/:id` | Multipart `file` up to 10 MiB. Embed the returned relative URL in Markdown. Safe raster types render inline. Other files download. |
| `GET /:resource`, `POST /:resource`, `PUT /:resource/:id`, `DELETE /:resource/:id` | List, create, edit or remove `teams`, `members`, `projects`, `label_groups`, `labels`, `tokens`, `webhooks`. Tokens only support issuance and revocation. |
| `POST /webhooks/:id/test` | Deliver a test event and report success or failure |

Issue writes support Markdown `description`, `title`, `status`, `priority`, `gitBranchName`, `due_date` (YYYY-MM-DD), `parent_id`, `project_id`, `assignee_id` and `label_ids`. Send null to clear a date or reference, or an empty array to clear labels. Status values are Backlog, Todo, In Progress, In Review, Done, Canceled and Duplicate. Priority values are Urgent, High, Medium, Low and None. See [the request schemas](src/worker/schemas.ts) for exact setting fields.

The insert computes the next team number from the largest existing number in one SQLite statement. Gaps below that maximum stay open. Deleting the highest issue can make that number available again. The generated branch uses the lowercase key and title slug. Renaming an issue leaves the branch stable unless explicitly changed.

## MCP

Choose **Streamable HTTP** in an MCP client with custom header support. Set the endpoint to `$KEYLINE_URL/mcp` and supply `Authorization: Bearer $KEYLINE_API_TOKEN` through the client's secret configuration. Use the actual environment values. This server is stateless and returns JSON for requests. It has no persistent SSE session. A direct initialization check is available with curl.

```sh
curl -fsS "$KEYLINE_URL/mcp" \
  -H "Authorization: Bearer $KEYLINE_API_TOKEN" \
  -H 'Content-Type: application/json' -H 'Accept: application/json, text/event-stream' \
  -d '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-06-18","capabilities":{},"clientInfo":{"name":"keyline-check","version":"1"}}}'
```

Use `tools/list` for schemas. Start with `list_teams`, `list_members`, `list_projects`, `list_label_groups` and `list_labels`. Find work with `list_issues`, `search_issues` and `get_issue`. Use `create_issue`, `update_issue`, `add_comment` and `add_link` for changes. `delete_issue` requires admin. Tool arguments follow REST field names plus `issue` for the target key or UUID. The SDK handles JSON-RPC initialization, notifications and tool discovery. REST and MCP share the same permission checks and D1 operations.

## Webhooks

In **Settings → Webhooks**, enter a public HTTPS endpoint, optionally set a signing secret and select any of `issue.created`, `issue.updated`, `comment.created` and `comment.updated`. A delivery is a JSON object with `id`, `event` and `data`. With a secret, verify `X-Keyline-Signature` as `sha256=` followed by the lowercase hexadecimal HMAC-SHA256 of the exact request bytes. Compare in constant time before processing. Keep receiver secrets private. Signing secrets must be readable by the Worker and are stored in D1, so restrict database and backup access.

Normal delivery uses `waitUntil` with an eight-second timeout and no redirect following. Delivery is best effort with no durable queue or retry history. The test button sends a `test` event synchronously. Removing Markdown references leaves uploaded files in R2. Review unused files separately.

## Import Linear

Use a fresh workspace, pause competing writes, and keep a backup. Create a Linear API key with read access to the source teams and a temporary Keyline admin token. Export credentials through your environment. The script reads paginated [Linear GraphQL](https://linear.app/developers/graphql) collections, including archived records. It holds the dataset in memory.

```sh
# Requires LINEAR_API_KEY only. No Keyline requests.
npm run import:linear -- --dry-run

# Also requires KEYLINE_URL and KEYLINE_API_TOKEN.
npm run import:linear
```

Dry run validates mapped request bodies and references. Incompatible team prefixes must be resolved at the source. It cannot detect destination collisions or all database constraints. A live run imports teams, users, group definitions, labels and projects, then issues with exact numbers, branch names, priorities, statuses, due dates and relationships. A second pass sets parents, so children may appear first. Named Duplicate and In Review states take precedence over broad workflow types. It restores external attachment URLs and issue comments with author names and timestamps. Private Linear-hosted files retain their original access requirements. Comment threads become chronological issue comments.

The import stops on an API error. It is neither transactional across requests nor safe to replay into partially populated data. Restore a clean destination before retrying. Check totals, a parent and child, a duplicate, and the next generated number before revoking the migration token. Configure webhooks after migration to avoid import notifications.

## Verification and license

```sh
npm run typecheck
npm test
npm run build
```

Vitest exercises D1, R2, MCP and REST through Miniflare, verifies Access with locally generated signing keys, tests Linear mapping with mock GraphQL responses and checks dashboard interactions in jsdom. GitHub Actions runs all three commands on pull requests. The build outputs static files under `dist/client` and a dry-run Worker bundle under `dist/worker`.

[MIT](LICENSE)
