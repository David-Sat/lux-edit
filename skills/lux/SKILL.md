---
name: lux
description: In-browser visual review, live/batch UI editing, visual screenshot verification, component variant exploration, and interactive /lux demo with lux for local projects, dev servers (localhost/127.0.0.1), and static HTML files where code changes will be applied directly to the user's codebase. Use when the user wants to visually edit or review their own app, or runs /lux or /lux demo. Do NOT use for external third-party websites or online articles (use /lux-web instead).
---

# lux — Local Visual Review & UI Editing

> Local/user-hosted apps only. For external websites with no local codebase, use `/lux-web`.

## Principles
- **Handle browser feedback first** when woken by `[LUX VISUAL REVIEW INTERRUPTION]`.
- **Keep pin replies brief:** Comments and replies appear in compact browser popovers—keep them short and scannable (1–3 sentences unless detail is requested).
- **Don't block unrelated work on Q&A:** Replying to a question on one pin does not prevent applying edits or handling other independent comments in the same turn.
- **No fake resolves:** Only resolve a review after real source edits, proposed variants, or pin replies.
- **Keep running servers alive:** Never kill or restart an active `lux` server (it drops live tabs and pins).

## Starting & Waiting
- **Start (if none running):** Launch `lux <dev-url-or-file> --port 4320` in the background (pick another free port if busy; pass `--live` for Live Mode) and share `http://127.0.0.1:<port>`.
- **Interactive demo (`/lux demo`):** Read `references/demo.md` and follow the guided two-act walkthrough.
- **Wait for follow-ups:**
  - **Claude Code / Codex:** Lifecycle hooks wake automatically—end your turn. (If the browser shows no agent listening, call `lux_get_pending_review` once to bind the session.)
  - **Antigravity:** If no waiter is running, launch `npx lux-edit hook wait` (`WaitMsBeforeAsync: 500`, `IsDaemon: false`) and end your turn.
  - **Pure-MCP clients:** Call `lux_wait_for_feedback({ afterCursor, workspaceDir })`.
