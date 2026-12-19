# Keyline Design System

`design/tokens.css` is the single source of truth for Keyline's visual identity across both the open-source landing page (`site/`) and the Keyline web application SPA.

## Visual Direction

- **Dark-first obsidian/slate surfaces** (`#0b0c10` canvas, `#111318` surface, `#161922` elevated cards/panels) with crisp hairline borders (`rgba(255, 255, 255, 0.09)`).
- **High-contrast neutral typography**: `#f4f5f7` primary text, `#9aa3b5` secondary, `#6b7488` muted metadata.
- **Electric indigo/violet brand accent**: `#5e6ad2` primary action, `#7c86f5` bright highlight.
- **Semantic status tokens**:
  - Backlog `#6b7488`
  - Todo `#9aa3b5`
  - In Progress `#f5a623`
  - In Review `#7c86f5`
  - Done `#3ecf8e`
  - Canceled `#ef5f67`
- **Actor distinction**: subtle indigo pill (`--kl-agent-*`) for autonomous AI agent actions and emerald pill (`--kl-human-*`) for human actions.
- **Fonts**: `Inter` for UI & headings, `JetBrains Mono` for issue keys (`ENG-142`), MCP endpoints, JSON payloads, and CLI commands.

## Usage

- **Web App (SPA)**: import `design/tokens.css` at the root of your application stylesheet.
- **Landing Page (`site/`)**: `site/tokens.css` mirrors `design/tokens.css` so `site/` can be deployed directly as static assets with zero build step. Keep both files identical when updating tokens.
