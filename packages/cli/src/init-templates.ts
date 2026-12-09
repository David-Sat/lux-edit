import fs from 'node:fs';
import path from 'node:path';
import { getAntigravityHooksContent } from './hooks.js';

export const SKILL_CONTENT = `---
name: lux
description: In-browser visual review, live/batch UI editing, visual screenshot verification, and component variant exploration with lux for local projects, dev servers (localhost/127.0.0.1), and static HTML files where code changes will be applied directly to the user's codebase. Use when the user wants to visually edit or review their own app, or runs /lux. Do NOT use for external third-party websites or online articles (use /lux-web instead).
---

# lux — Local Visual Review & UI Editing

> **User-Hosted Apps Only:** For external websites/articles with no local codebase, use \`/lux-web\`.

## Core Rules
- **Absolute Priority:** When woken by \`[LUX VISUAL REVIEW INTERRUPTION]\` or pending feedback, handle the visual review first—before any unrelated conversation.
- **Never Fake-Resolve:** Every review must end in real source edits or proposed variants (never a no-op resolve).
- **Variant Requests:** If feedback mentions "options", "variants", "choices", "alternatives", or "different designs", call \`lux_propose_variants\` (2–4 options) instead of making a single guess.
- **Keep Running Server Alive:** Never kill or restart an active \`lux\` server (it drops live WebSocket tabs and pinned comments).

## Workflow

### 1. Read Pending Feedback
Call \`lux_get_pending_review({ workspaceDir: "<abs-workspace-root>" })\`—it auto-discovers the active server, claims items \`in_progress\`, and returns \`sessionId\`, \`revisionHash\`, and \`nextCursor\`.

### 2. Apply, Answer, & Resolve
- **When the user asks a question on a pin:** Call \`lux_reply_to_comment({ annotationId, message, workspaceDir })\` using the comment's \`id: ...\` from the summary. Your answer attaches to the pin and opens in the browser's Thread Panel until the user resolves it (do not fake-resolve or dismiss Q&A pins).
- **To proactively pin feedback or guidance in-browser:** Call \`lux_add_comment({ targetSelector, message, open, workspaceDir })\`.
- **When variants are requested:** Call \`lux_propose_variants\` with 2–4 named options and \`resolveSessionId: "<sessionId>"\` (proposes and resolves atomically).
- **For direct code edits:** Update the relevant component/style files, optionally verify pixels with \`lux_capture_visual\`, then call \`lux_resolve_review({ sessionId, expectedHash: "<revisionHash>", modifiedSelectors, reply, workspaceDir })\` to trigger the Green Verification Halo.
  - On a stale-hash conflict, re-read \`lux_get_pending_review\` to pick up newer feedback before resolving.

### 3. Live Demo & Start / Wait Loop (Live & Batch)
- **Explain / Demo (\`/lux explain lux\`):** Read \`references/explain-playbook.md\` next to this skill and run the deterministic live demo (\`lux demo --reset\`, Watch Mode by default).
- **If no server is running:** Start \`lux <dev-url-or-file> --port 4320\` in the background (use another free port if \`4320\` is busy) and tell the user to open \`http://127.0.0.1:<port>\` (**C** comments, **R** voice walkthrough, **V** styles, **S** screenshot; **Live** streams automatically, **Batch** waits for Submit Review).
- **Waiting for follow-up feedback:**
  - **Claude Code / Codex:** Lifecycle hooks (\`PostToolUse\` + \`Stop\`) wake automatically—end your turn. Launching \`lux\` from a shell command or calling any \`lux_*\` MCP tool binds this session; if the browser shows no agent listening, call \`lux_get_pending_review\` once to bind it.
  - **Antigravity:** If no waiter is running, launch \`npx lux-edit hook wait\` (\`WaitMsBeforeAsync: 500\`, \`IsDaemon: false\`) and end your turn so chat stays interactive.
  - **Pure-MCP clients:** Call \`lux_wait_for_feedback({ afterCursor: <nextCursor>, workspaceDir })\`.
`;

export const EXPLAIN_PLAYBOOK_CONTENT = `# \`/lux explain lux\` — Deterministic Live Demo Playbook

Run an interactive, real-time demonstration of Lux directly inside the browser overlay on a clean self-editing diagram—without jumping back and forth between the terminal and the browser.

- **Default Mode:** **Watch Mode** (hands-off real execution by default). The agent runs Beats 0–4 automatically using real MCP tools, file edits, Green Verification Halos, and interactive Variants.
- **Interactive Mode:** Only if the user explicitly asks for interactive/guided/step-by-step (e.g., \`/lux explain lux interactive\`), wait for the user to ask, comment, click **Pick & Apply**, and double-click text at each beat.

---

## Step 0: Launch & Wait for Browser

1. Start the demo server in the background (if port \`4320\` is busy, choose another free port such as \`4322\`):
   \`\`\`bash
   lux demo --reset --port 4320
   \`\`\`
   Note the \`Review URL\` (e.g. \`http://127.0.0.1:4320\`) and \`Demo file\` path (\`<workspaceDir>/.visual-edit/demo/index.html\`).
2. Tell the user in 1–2 concise sentences to open \`http://127.0.0.1:<port>\` — **Live Mode** is active and the tour starts automatically as soon as the page opens.
3. Wait for the browser tab to connect before placing the first pin:
   \`\`\`text
   lux_wait_for_feedback({ waitForClient: true, waitMs: 60000, workspaceDir })
   \`\`\`

> **Note for every pause below:** If the user posts a question, comment, edit, or variant pick during a \`lux_wait_for_feedback\` pause, handle their real feedback right away before continuing the tour.

---

## Beat 0 — Arrival & Welcome Pin (Agent-Initiated Pin)

1. Drop an auto-opened welcome pin on \`#node-lux\`:
   - \`lux_add_comment\`:
     - \`targetSelector\`: \`"#node-lux"\`
     - \`agentId\`: \`"LUX Guide"\`
     - \`open\`: \`true\`
     - \`message\`:
       \`\`\`markdown
       **Welcome to Lux Live Mode.**

       Everything from here happens **right inside your browser** — no jumping back to the terminal. Watch this diagram explain Lux by editing itself live.
       \`\`\`
2. Pause ~4.5s for the user to read (\`lux_wait_for_feedback({ afterCursor, waitMs: 4500, workspaceDir })\`).

---

## Beat 1 — In-Lux Q&A (\`ThreadPanel\` + \`lux_reply_to_comment\`)

1. Resolve Beat 0 pin (\`lux_resolve_comment({ annotationId, workspaceDir })\`).
2. Drop an auto-opened Q&A pin on \`#edge-live-sync\`:
   - \`lux_add_comment\`:
     - \`targetSelector\`: \`"#edge-live-sync"\`
     - \`agentId\`: \`"LUX Guide"\`
     - \`open\`: \`true\`
     - \`message\`:
       \`\`\`markdown
       **Q: How does Live Mode wake my agent without clicking Submit?**

       1. **Live WebSocket stream** — Comments and visual edits sync straight to \`127.0.0.1\`.
       2. **Cursor store** — \`EventStore\` bumps \`latestCursor\` and computes a revision hash on disk.
       3. **Auto-wake** — Lifecycle hooks (\`Stop\` / \`PostToolUse\`) or \`lux_wait_for_feedback\` wake your agent automatically.
       \`\`\`
3. Pause ~6s (\`lux_wait_for_feedback({ afterCursor, waitMs: 6000, workspaceDir })\`).

---

## Beat 2 — Live Comment → Real Code Edit + Green Verification Halo

1. Resolve Beat 1 pin (\`lux_resolve_comment\`).
2. Drop an auto-opened pin on \`#diagram-canvas\`:
   - \`lux_add_comment\`:
     - \`targetSelector\`: \`"#diagram-canvas"\`
     - \`agentId\`: \`"LUX Guide"\`
     - \`open\`: \`true\`
     - \`message\`: \`"**Next: Live comment → real file edit**\\n\\nImagine commenting: *\\"Make this diagram a bit more detailed and show that everything stays 100% local.\\"* Watch the source file update live."\`
3. Pause ~2.5s (\`lux_wait_for_feedback({ afterCursor, waitMs: 2500, workspaceDir })\`), then resolve Beat 2 pin (\`lux_resolve_comment\`) so the canvas is unobstructed.
4. Edit \`<demoHtmlPath>\` so the contents inside \`<section id="diagram-canvas" ...>...</section>\` become **verbatim**:
   \`\`\`html
   <div id="diagram-flow" class="diagram-flow diagram-detailed">
     <article id="node-browser" class="diagram-node">
       <div class="node-head">
         <div class="node-icon" aria-hidden="true">
           <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="3"/><line x1="3" y1="9" x2="21" y2="9"/></svg>
         </div>
         <div>
           <div class="node-kicker">01 · In-App</div>
           <h2 class="node-title">Browser</h2>
         </div>
       </div>
       <p class="node-desc">Annotate UI, ask inline questions, and toggle live alternatives.</p>
       <div class="node-chips">
         <span class="chip">Pins &amp; Threads</span>
         <span class="chip">Live Styles</span>
         <span class="chip">Variants</span>
       </div>
     </article>

     <div id="edge-live-sync" class="diagram-edge">
       <span class="edge-pill">Live WS</span>
       <div class="edge-track"></div>
       <span class="edge-sub">Instant diffs</span>
     </div>

     <article id="node-lux" class="diagram-node diagram-node-accent">
       <div class="node-head">
         <div class="node-icon node-icon-accent" aria-hidden="true">
           <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 22 8.5 22 15.5 12 22 2 15.5 2 8.5 12 2"/><line x1="12" y1="22" x2="12" y2="15.5"/><polyline points="22 8.5 12 15.5 2 8.5"/></svg>
         </div>
         <div>
           <div class="node-kicker">02 · Localhost</div>
           <h2 class="node-title">Lux</h2>
         </div>
       </div>
       <p class="node-desc">Injects the Liquid Glass overlay and keeps state in sync on disk.</p>
       <div class="node-chips">
         <span class="chip">127.0.0.1 Proxy</span>
         <span class="chip">Cursor Store</span>
         <span class="chip">File Watcher</span>
       </div>
     </article>

     <div id="edge-mcp-bridge" class="diagram-edge">
       <span class="edge-pill">MCP + Hooks</span>
       <div class="edge-track"></div>
       <span class="edge-sub">Auto-wake</span>
     </div>

     <article id="node-agent" class="diagram-node">
       <div class="node-head">
         <div class="node-icon" aria-hidden="true">
           <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="4 17 10 11 4 5"/><line x1="12" y1="19" x2="20" y2="19"/></svg>
         </div>
         <div>
           <div class="node-kicker">03 · Workspace</div>
           <h2 class="node-title">Agent</h2>
         </div>
       </div>
       <p class="node-desc">Reads exact DOM selectors, replies on pins, and writes source files.</p>
       <div class="node-chips">
         <span class="chip">MCP Tools</span>
         <span class="chip">Source Edits</span>
         <span class="chip">Green Halo</span>
       </div>
     </article>
   </div>

   <div id="edge-reload-loop" class="reload-loop">
     <span class="reload-step">Writes real source on disk</span>
     <span class="reload-arrow" aria-hidden="true">→</span>
     <span class="reload-step">Watcher reloads browser</span>
     <span class="reload-arrow" aria-hidden="true">→</span>
     <span class="reload-badge">Green Verification Halo</span>
   </div>

   <div id="diagram-trust-bar" class="trust-bar">
     <span class="trust-dot" aria-hidden="true"></span>
     <span>100% Local · 127.0.0.1 · Zero Telemetry</span>
   </div>
   \`\`\`
5. Call \`lux_resolve_review({ modifiedSelectors: ["#diagram-canvas"], reply: "Expanded diagram with protocol chips and 100% local trust bar.", workspaceDir })\` to trigger the **Green Verification Halo**.
6. Pause ~5.5s (\`lux_wait_for_feedback({ afterCursor, waitMs: 5500, workspaceDir })\`).

---

## Beat 3 — Live Style Options (\`lux_propose_variants\`)

1. Drop an auto-opened pin on \`#node-browser\`:
   - \`lux_add_comment\`:
     - \`targetSelector\`: \`"#node-browser"\`
     - \`agentId\`: \`"LUX Guide"\`
     - \`open\`: \`true\`
     - \`message\`: \`"**Next: Live style options**\\n\\nClick **Studio Glass**, **Midnight Prism**, or **Editorial Blueprint** in the switcher to preview themes live — or watch as I apply **Editorial Blueprint** in a moment."\`
2. Propose the 3 pre-tuned visual styles on \`#diagram-canvas\`:
   - \`lux_propose_variants\`:
     - \`targetSelector\`: \`"#diagram-canvas"\`
     - \`label\`: \`"Diagram Visual Styles"\`
     - \`variants\`:
       1. \`id: "var_studio"\`, \`name: "Studio Glass"\`, \`rationale: "Airy daylight glass surface with crisp slate hairlines and prism glow."\`, \`classes: { add: ["theme-studio"], remove: ["theme-midnight", "theme-editorial"] }\`
       2. \`id: "var_midnight"\`, \`name: "Midnight Prism"\`, \`rationale: "Deep obsidian canvas with electric cyan and violet Liquid Glass refraction."\`, \`classes: { add: ["theme-midnight"], remove: ["theme-studio", "theme-editorial"] }\`
       3. \`id: "var_editorial"\`, \`name: "Editorial Blueprint"\`, \`rationale: "Warm architectural paper with terracotta accents and blueprint grid contrast."\`, \`classes: { add: ["theme-editorial"], remove: ["theme-studio", "theme-midnight"] }\`
3. Wait ~9s (\`lux_wait_for_feedback({ afterCursor, waitMs: 9000, workspaceDir })\`):
   - **If the user clicked Pick & Apply:** Commit their chosen \`theme-*\` class onto \`<section id="diagram-canvas" class="diagram-canvas theme-...">\` in \`<demoHtmlPath>\` and call \`lux_resolve_review({ sessionId, expectedHash, modifiedSelectors: ["#diagram-canvas"], reply: "Applied your selected diagram style.", workspaceDir })\`.
   - **If Watch Mode (no pick yet):** Resolve Beat 3 pin (\`lux_resolve_comment\`), update \`<section id="diagram-canvas" class="diagram-canvas">\` to \`<section id="diagram-canvas" class="diagram-canvas theme-editorial">\` in \`<demoHtmlPath>\` (visibly distinct on both light and dark OS themes), and call \`lux_resolve_review({ modifiedSelectors: ["#diagram-canvas"], reply: "Applied Editorial Blueprint style.", workspaceDir })\`.
4. Pause ~5s (\`lux_wait_for_feedback({ afterCursor, waitMs: 5000, workspaceDir })\`).

---

## Beat 4 — Direct Phrasing Edit (\`V\` Mode) & Free Play

1. Drop an auto-opened pin on \`#hero-title\`:
   - \`lux_add_comment\`:
     - \`targetSelector\`: \`"#hero-title"\`
     - \`agentId\`: \`"LUX Guide"\`
     - \`open\`: \`true\`
     - \`message\`: \`"**Next: Direct phrasing edits (\`V\` mode)**\\n\\nPress **V** and double-click any text to edit phrasing directly in the DOM. Updating this headline now."\`
2. Pause ~2.5s (\`lux_wait_for_feedback({ afterCursor, waitMs: 2500, workspaceDir })\`), then resolve Beat 4 pin (\`lux_resolve_comment\`).
3. Edit \`#hero-title\` in \`<demoHtmlPath>\` from \`Edit your UI where it lives.\` to \`Inspect, ask, and ship UI — live in the browser.\` and call \`lux_resolve_review({ modifiedSelectors: ["#hero-title"], reply: "Updated hero headline phrasing.", workspaceDir })\`.
4. Drop a closing pin on \`#node-lux\` (\`open: true\`):
   - \`"**Your turn!** Press **V** to tweak styles or double-click any label, press **C** to ask anything on a pin, or toggle any theme in the **V** inspector. I'm listening live."\`
5. Enter the standard Lux wait loop (\`Stop\` hook / \`lux hook wait\` / \`lux_wait_for_feedback\`) so any follow-up user edits or questions work seamlessly.

---

## Interactive Mode Override (\`/lux explain lux interactive\`)

When the user asks for interactive/guided mode:
- Use the exact same \`<demoHtmlPath>\`, selectors, Beat 2 markup, Beat 3 variants, and Beat 4 phrasing edit—but wait at each beat for the user to send the question, comment, **Pick & Apply** choice, or inline **V** text edit before applying changes and moving to the next pin.
`;

export const SKILL_WEB_CONTENT = `---
name: lux-web
description: In-browser visual inspection, teardown, discussion, and explanation of external, third-party websites, online articles, and competitor designs using lux. Use EXCLUSIVELY for external sources and remote internet pages that are NOT hosted by the user and where there is no local codebase to modify. Do NOT use for user-hosted apps, local dev servers, or local HTML files (use /lux instead).
---

# lux-web — External Web Teardown & Discussion

> **External Sites Only:** Never search or edit local codebase files for \`/lux-web\`. Use \`/lux\` for local apps and dev servers.

## Workflow

### 1. Proxy the Target URL
If no \`lux\` server is running for the target URL (never kill an active server on another task—pick a free port like \`4330\` if \`4320\` is busy):
\`\`\`bash
lux <external-url> --port <port>
\`\`\`
Tell the user to open \`http://127.0.0.1:<port>\` (**C** comment or highlight text, **R** voice walkthrough, **V** inspect styles; **Live** or **Batch** mode).

### 2. Read, Analyze & Resolve
1. Call \`lux_get_pending_review({ workspaceDir: "<abs-workspace-root>" })\` (and optionally \`lux_capture_visual\` to inspect rendered pixels). Note \`sessionId\`, \`revisionHash\`, and \`nextCursor\`.
2. **Respond without local edits:**
   - **UI teardowns:** Explain layout/CSS/interactions with reusable snippets, or call \`lux_propose_variants\` (2–4 live variations + \`resolveSessionId\`) to preview alternatives in-browser.
   - **Questions / articles / docs:** Answer questions directly on each pin via \`lux_reply_to_comment({ annotationId, message, workspaceDir })\` so the Q&A thread stays pinned until the user resolves it.
3. For session-wide notes not answered via \`lux_reply_to_comment\` or \`lux_propose_variants({ resolveSessionId })\`, call \`lux_resolve_review({ sessionId, expectedHash: "<revisionHash>", reply, workspaceDir })\` to record your summary in the drawer.

### 3. Wait for Follow-ups
- **Claude Code / Codex:** Lifecycle hooks wake on new feedback—end your turn.
- **Antigravity:** Launch \`npx lux-edit hook wait\` (\`WaitMsBeforeAsync: 500\`, \`IsDaemon: false\`) and end your turn.
- **Pure-MCP clients:** Call \`lux_wait_for_feedback({ afterCursor: <nextCursor>, workspaceDir })\`.
`;

declare const __PACKAGE_VERSION__: string | undefined;

export function getPackageVersion(): string {
  if (typeof __PACKAGE_VERSION__ !== 'undefined' && __PACKAGE_VERSION__) {
    return __PACKAGE_VERSION__;
  }
  try {
    const pkg = JSON.parse(fs.readFileSync(new URL('../package.json', import.meta.url), 'utf-8'));
    return pkg.version || '0.13.0';
  } catch {
    return '0.13.0';
  }
}

export const PLUGIN_MANIFEST = {
  $schema: 'https://agent-plugins.org/schemas/1.0.0/plugin.schema.json',
  name: 'lux-edit',
  description: 'Live User eXperience overlay for visual UI editing, design token tweaking, and multi-agent feedback',
  get version() {
    return getPackageVersion();
  },
  author: {
    name: 'David Satomi',
    url: 'https://github.com/David-Sat',
  },
  homepage: 'https://github.com/David-Sat/lux-edit',
  repository: 'https://github.com/David-Sat/lux-edit',
  license: 'MIT',
  keywords: ['visual-editing', 'mcp', 'overlay', 'ui-review', 'agent-plugin', 'tailwind', 'design-tokens'],
};

export const CLAUDE_PLUGIN_MANIFEST = {
  name: 'lux-edit',
  description: 'Live in-browser visual editing, design token tweaking, and multi-agent review overlay for web apps.',
  get version() {
    return getPackageVersion();
  },
  author: {
    name: 'David Satomi',
    url: 'https://github.com/David-Sat',
  },
  homepage: 'https://github.com/David-Sat/lux-edit',
  repository: 'https://github.com/David-Sat/lux-edit',
  license: 'MIT',
  keywords: ['visual-editing', 'mcp', 'overlay', 'ui-review', 'tailwind', 'design-tokens'],
};

export function getClaudeDotMcpContent(autoUpdate: boolean = false) {
  return {
    lux: {
      command: 'npx',
      args: ['-y', autoUpdate ? 'lux-edit@latest' : 'lux-edit', 'mcp'],
    },
  };
}

export function getMcpConfigContent(autoUpdate: boolean = false) {
  return {
    mcpServers: {
      lux: {
        command: 'npx',
        args: ['-y', autoUpdate ? 'lux-edit@latest' : 'lux-edit', 'mcp'],
      },
    },
  };
}

export const CLAUDE_DOT_MCP_CONTENT = getClaudeDotMcpContent(false);
export const MCP_CONFIG_CONTENT = getMcpConfigContent(false);

/** Writes a self-contained Agent Plugin bundle (Claude Code `.claude-plugin` + Antigravity `plugin.json` + `hooks.json` + skills). */
export function writePluginBundle(
  pluginDir: string,
  dryRun: boolean = false,
  autoUpdate: boolean = false
): boolean {
  try {
    if (!dryRun) {
      fs.mkdirSync(path.join(pluginDir, '.claude-plugin'), { recursive: true });
      fs.mkdirSync(path.join(pluginDir, 'skills', 'lux', 'references'), { recursive: true });
      fs.mkdirSync(path.join(pluginDir, 'skills', 'lux-web'), { recursive: true });

      const claudeDotMcp = getClaudeDotMcpContent(autoUpdate);
      const mcpConfig = getMcpConfigContent(autoUpdate);
      const agyHooks = getAntigravityHooksContent(autoUpdate);

      // Claude Code official plugin layout
      fs.writeFileSync(path.join(pluginDir, '.claude-plugin', 'plugin.json'), JSON.stringify(CLAUDE_PLUGIN_MANIFEST, null, 2) + '\n');
      fs.writeFileSync(path.join(pluginDir, '.claude-plugin', '.mcp.json'), JSON.stringify(claudeDotMcp, null, 2) + '\n');
      fs.writeFileSync(path.join(pluginDir, '.mcp.json'), JSON.stringify(mcpConfig, null, 2) + '\n');

      // Antigravity & Agent Plugin specification (with native root hooks.json)
      fs.writeFileSync(path.join(pluginDir, 'plugin.json'), JSON.stringify(PLUGIN_MANIFEST, null, 2) + '\n');
      fs.writeFileSync(path.join(pluginDir, 'mcp_config.json'), JSON.stringify(mcpConfig, null, 2) + '\n');
      fs.writeFileSync(path.join(pluginDir, 'hooks.json'), JSON.stringify(agyHooks, null, 2) + '\n');

      // Skills
      fs.writeFileSync(path.join(pluginDir, 'skills', 'lux', 'SKILL.md'), SKILL_CONTENT);
      fs.writeFileSync(
        path.join(pluginDir, 'skills', 'lux', 'references', 'explain-playbook.md'),
        EXPLAIN_PLAYBOOK_CONTENT
      );
      fs.writeFileSync(path.join(pluginDir, 'skills', 'lux-web', 'SKILL.md'), SKILL_WEB_CONTENT);
    }
    return true;
  } catch {
    return false;
  }
}

/** Removes an Agent Plugin bundle directory. */
export function removePluginBundle(pluginDir: string, dryRun: boolean = false): boolean {
  try {
    if (!fs.existsSync(pluginDir)) return false;
    if (!dryRun) {
      fs.rmSync(pluginDir, { recursive: true, force: true });
    }
    return true;
  } catch {
    return false;
  }
}

export function writeSkillFile(filePath: string, dryRun: boolean = false, content: string = SKILL_CONTENT): boolean {
  try {
    if (!dryRun) {
      fs.mkdirSync(path.dirname(filePath), { recursive: true });
      fs.writeFileSync(filePath, content);
    }
    return true;
  } catch {
    return false;
  }
}

export function removeSkillFile(filePath: string, dryRun: boolean = false): boolean {
  try {
    if (!fs.existsSync(filePath)) return false;
    if (!dryRun) {
      fs.rmSync(filePath, { force: true });
      const parentDir = path.dirname(filePath);
      if (fs.existsSync(parentDir) && fs.readdirSync(parentDir).length === 0) {
        fs.rmdirSync(parentDir);
      }
    }
    return true;
  } catch {
    return false;
  }
}
