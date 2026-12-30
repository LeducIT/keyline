# Keyline Design System

`design/tokens.css` is the single source of truth for Keyline's visual identity across both the Keyline web application SPA (`src/ui/`) and the open-source landing page (`site/`). The `--kl-*` tokens alias the core SPA custom properties so both surfaces always render the exact same palette and status colors.

## Visual Direction

- **Dark-first obsidian/slate surfaces**: `--canvas` (`#0b0c10`), `--panel` (`#111318`), `--elevated` (`#161922`) with crisp hairline borders (`--border: rgba(255, 255, 255, 0.08)`, `--border-hover: rgba(255, 255, 255, 0.14)`).
- **WCAG AA neutral typography**: `--text` (`#f4f5f7`) primary, `--secondary` (`#9aa3b5`) secondary, and `--muted` (`#848ea4`) metadata/keys (>= 4.5:1 contrast across canvas, panel, and elevated card backgrounds).
- **Electric indigo/violet brand accent**: `--accent` (`#5e6ad2`) primary action (>= 4.5:1 with white text), `--kl-accent-hover-bg` (`#4d59c4`) primary button hover fill, and `--accent-hover` (`#7c86f5`) highlights and focus rings on dark surfaces.
- **Canonical issue status tokens** (shared identically by the SPA and landing page preview):
  - Backlog: `--backlog` / `--kl-status-backlog` (`#80899c`)
  - Todo: `--todo` / `--kl-status-todo` (`#c4cbd9`)
  - In Progress: `--in-progress` / `--kl-status-in-progress` (`#f5bf54`)
  - In Review: `--in-review` / `--kl-status-in-review` (`#b599ff`)
  - Done: `--done` / `--kl-status-done` (`#7586fa`)
  - Canceled: `--canceled` / `--kl-status-canceled` (`#dd8686`)
  - Duplicate: `--duplicate` / `--kl-status-duplicate` (`#86a6b8`)
- **Actor distinction**: indigo pill (`--kl-agent-*`) for autonomous AI agent actions and emerald pill (`--kl-human-*`) for human actions.
- **Self-hosted variable fonts**: `Inter Variable` for UI & headings and `JetBrains Mono Variable` for issue keys (`ENG-142`), MCP endpoints, JSON payloads, and CLI commands, paired with metric-matched fallback font descriptors (`Inter Fallback`, `JetBrains Mono Fallback`) to prevent layout shift.

## Usage

- **Web App (SPA)**: `src/ui/tokens.css` imports `design/tokens.css` directly and bundles `@fontsource-variable/inter` and `@fontsource-variable/jetbrains-mono`.
- **Landing Page (`site/`)**: `site/tokens.css` mirrors `design/tokens.css` byte-for-byte and `site/fonts/` self-hosts the variable WOFF2 font files so `site/` deploys directly as zero-build static assets. CI (`tests/site.test.ts`) enforces that `design/tokens.css` and `site/tokens.css` stay identical.
