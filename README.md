# Keyline

AI-first, open-source Linear alternative built for vibe coding and autonomous agents — running 100% free on Cloudflare Workers, D1, and R2.

Designed primarily for AI agents (built-in `/mcp` server, clean REST API, scoped Bearer tokens, and webhooks), while giving humans a fast, familiar Linear-style dashboard whenever they want to browse, triage, or jump into issues.

## Features (v1)

- **AI-First & Agent-Native**: Built-in `/mcp` endpoint (MCP server), clean REST API, scoped Bearer API tokens, and outbound webhooks for autonomous workflows and vibe coding.
- **Familiar Human Dashboard**: Fast Linear-inspired SPA with List and drag-and-drop Kanban Board views, `Cmd+K` quick search, Markdown comments with R2 image uploads, projects, labels, and priorities.
- **Single Cloudflare Worker (Free Tier)**: Runs entirely on Cloudflare Workers + D1 (SQLite) + R2 (attachments) + Cloudflare Access (email One-Time PIN) with zero infrastructure cost.
- **Teams & Sequential Keys**: 3-letter team prefixes (e.g. `ENG-123`, `OPS-45`) with strict sequential numbering preserved across imports.
- **Linear Migration**: Import teams, projects, labels, users, issues, and comments from Linear while keeping exact issue numbers.

## License

MIT
