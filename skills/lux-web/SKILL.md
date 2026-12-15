---
name: lux-web
description: In-browser visual inspection, teardown, discussion, and explanation of external, third-party websites, online articles, and competitor designs using lux. Use EXCLUSIVELY for external sources and remote internet pages that are NOT hosted by the user and where there is no local codebase to modify. Do NOT use for user-hosted apps, local dev servers, or local HTML files (use /lux instead).
---

# lux-web — External Web Teardown & Discussion

> External sites only. Never search or edit local codebase files for `/lux-web`; use `/lux` for local apps.

## Setup & Flow
- **Proxy target URL:** If not already running (pick a free port like `4330` if `4320` is busy—never kill another active `lux` server), run `lux <external-url> --port <port>` and share `http://127.0.0.1:<port>`.
- **Respond without local edits:** Answer or annotate pins (`lux_reply_to_comment` / `lux_add_comment` — keep messages brief and scannable), preview live CSS options (`lux_propose_variants`), or record a summary (`lux_resolve_review`).
- **Wait for follow-ups:**
  - **Claude Code / Codex:** Lifecycle hooks wake automatically—end your turn.
  - **Antigravity:** Launch `npx lux-edit hook wait` (`WaitMsBeforeAsync: 500`, `IsDaemon: false`) and end your turn.
  - **Pure-MCP clients:** Call `lux_wait_for_feedback({ afterCursor, workspaceDir })`.
