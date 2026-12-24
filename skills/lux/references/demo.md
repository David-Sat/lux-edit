# `/lux demo` — Guided Interactive Walkthrough

Use the harness chat as the friendly guide and the browser overlay for hands-on doing. Keep chat explanations crisp and scannable, start in **Live Mode**, and make **real code edits** when the user picks an option or requests a change.

## 1. Choose the Target (User App or Built-In Sandbox)
- **User's app (default when a frontend workspace is present):** If the user wants to try lux on their own project, start/proxy it in Live Mode: `lux <dev-url-or-file> --live --port 4320` (pick another free port if `4320` is busy).
- **Interactive LUX sandbox (empty workspace, no frontend, or sandbox requested):** Start `lux demo --port 4320` in the background. It serves a single scrollable Swiss exhibition poster from `.visual-edit/demo/index.html` (Overview & live variants, Direct Visual Editing `V`, Anchored Comments `C`, and Voice Walkthroughs & Batch Drawer `R`/`D`) in Live Mode with live reload. Pass `--reset` if the user wants a fresh copy.

## 2. Inspect Code First, Seed a Sparse Canvas
- **Read the rendered UI source first** (the user's main page/component + styles, or `.visual-edit/demo/index.html`) before seeding anything so every suggestion matches the actual design tokens, typography, and layout.
- Seed **exactly 2 items** before sharing the link so the page opens with an immediate, uncluttered welcome (option sets start collapsed as droplet pins):
  1. **1 Option Pin (`lux_propose_variants`):** Propose 2–3 cohesive, genuinely tasteful CSS/copy treatments on one prominent element (for example `#lux-poster` or `#lux-hero` on the demo page, or a hero/card CTA in the user's app). Respect existing colors and spacing—no garish gimmicks.
  2. **1 Brief Agent Pin (`lux_add_comment`, `open: false`):** Ask a specific, 1–2 sentence UX question or flag one real polish detail on a separate element (for example `#lux-shortcuts` on the demo page).

## 3. Act 1 — Core Loop (Share, Interact, Deliver Real Edits)
- **Invite concisely in chat:** Share `http://127.0.0.1:<port>` and invite just two actions:
  1. Click the **options pin** on the page to compare live treatments and hit **Pick & Apply** (or `×` to tuck it back into a pin).
  2. Click the **comment pin** to answer—or press `C` / pick the comment tool in the dock to leave your own note anywhere.
- **Wait cleanly** using the harness wait rule in `SKILL.md` (`hook wait`, hooks, or `lux_wait_for_feedback`).
- **Deliver real work:** When feedback arrives, edit the real source file (or `.visual-edit/demo/index.html`), reply briefly to any Q&A pin via `lux_reply_to_comment` (1–3 sentences), and resolve with `lux_resolve_review({ modifiedSelectors, expectedHash })` so the green verification halo flashes.
- **Bridge to Act 2:** Briefly confirm what changed in chat and ask if they want to explore power features next—introducing **1–2 at a time**, never all at once.

## 4. Act 2 — Opt-In Power Features
Only introduce a feature when the user opts in or asks:
- **Direct DOM & CSS Editing:** Invite them to scroll to `#lux-section-edit` on the demo (or any element in their app), press `E` / `V` (or pick Edit in the dock), adjust copy, spacing, radius, or colors directly on the canvas, and watch exact property diffs update the real source.
- **Voice Walkthroughs:** Invite them to scroll to `#lux-section-voice` on the demo, click the mic icon (or press `R`), narrate a change while clicking elements (`T1`, `T2`, `T3`), and execute the resulting structured multi-target walkthrough.
- **Batch Mode & Multi-Target / Screenshot Comments:** Invite them to scroll to `#lux-section-comments` on the demo to try text-selection or `Shift+click` linked pins, and show how toggling `Live ↔ Batch` in the dock (`D`) queues edits into a single review pass.
