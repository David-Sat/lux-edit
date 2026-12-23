import fs from 'node:fs';
import path from 'node:path';
import { getAntigravityHooksContent } from './hooks.js';

export const SKILL_CONTENT = `---
name: lux
description: In-browser visual review, live/batch UI editing, visual screenshot verification, component variant exploration, and interactive /lux demo with lux for local projects, dev servers (localhost/127.0.0.1), and static HTML files where code changes will be applied directly to the user's codebase. Use when the user wants to visually edit or review their own app, or runs /lux or /lux demo. Do NOT use for external third-party websites or online articles (use /lux-web instead).
---

# lux — Local Visual Review & UI Editing

> Local/user-hosted apps only. For external websites with no local codebase, use \`/lux-web\`.

## Principles
- **Handle browser feedback first** when woken by \`[LUX VISUAL REVIEW INTERRUPTION]\`.
- **Keep pin replies brief:** Comments and replies appear in compact browser popovers—keep them short and scannable (1–3 sentences unless detail is requested).
- **Don't block unrelated work on Q&A:** Replying to a question on one pin does not prevent applying edits or handling other independent comments in the same turn.
- **No fake resolves:** Only resolve a review after real source edits, proposed variants, or pin replies.
- **Keep running servers alive:** Never kill or restart an active \`lux\` server (it drops live tabs and pins).

## Starting & Waiting
- **Start (if none running):** Launch \`lux <dev-url-or-file> --port 4320\` in the background (pick another free port if busy; pass \`--live\` for Live Mode) and share \`http://127.0.0.1:<port>\`.
- **Interactive demo (\`/lux demo\`):** Read \`references/demo.md\` and follow the guided two-act walkthrough.
- **Wait for follow-ups:**
  - **Claude Code / Codex:** Lifecycle hooks wake automatically—end your turn. (If the browser shows no agent listening, call \`lux_get_pending_review\` once to bind the session.)
  - **Antigravity:** If no waiter is running, launch \`npx lux-edit hook wait\` (\`WaitMsBeforeAsync: 500\`, \`IsDaemon: false\`) and end your turn.
  - **Pure-MCP clients:** Call \`lux_wait_for_feedback({ afterCursor, workspaceDir })\`.
`;

export const DEMO_PLAYBOOK_CONTENT = `# \`/lux demo\` — Guided Interactive Walkthrough

Use the harness chat as the friendly guide and the browser overlay for hands-on doing. Keep chat explanations crisp and scannable, start in **Live Mode**, and make **real code edits** when the user picks an option or requests a change.

## 1. Choose the Target (User App or Built-In Sandbox)
- **User's app (default when a frontend workspace is present):** If the user wants to try lux on their own project, start/proxy it in Live Mode: \`lux <dev-url-or-file> --live --port 4320\` (pick another free port if \`4320\` is busy).
- **Interactive LUX sandbox (empty workspace, no frontend, or sandbox requested):** Start \`lux demo --port 4320\` in the background. It serves a single scrollable Swiss exhibition poster from \`.visual-edit/demo/index.html\` (Overview & live variants, Direct Visual Editing \`V\`, Anchored Comments \`C\`, and Voice Walkthroughs & Batch Drawer \`R\`/\`D\`) in Live Mode with live reload. Pass \`--reset\` if the user wants a fresh copy.

## 2. Inspect Code First, Seed a Sparse Canvas
- **Read the rendered UI source first** (the user's main page/component + styles, or \`.visual-edit/demo/index.html\`) before seeding anything so every suggestion matches the actual design tokens, typography, and layout.
- Seed **exactly 2 items** before sharing the link so the page opens with an immediate, uncluttered welcome (option sets start collapsed as droplet pins):
  1. **1 Option Pin (\`lux_propose_variants\`):** Propose 2–3 cohesive, genuinely tasteful CSS/copy treatments on one prominent element (for example \`#lux-poster\` or \`#lux-hero\` on the demo page, or a hero/card CTA in the user's app). Respect existing colors and spacing—no garish gimmicks.
  2. **1 Brief Agent Pin (\`lux_add_comment\`, \`open: false\`):** Ask a specific, 1–2 sentence UX question or flag one real polish detail on a separate element (for example \`#lux-shortcuts\` on the demo page).

## 3. Act 1 — Core Loop (Share, Interact, Deliver Real Edits)
- **Invite concisely in chat:** Share \`http://127.0.0.1:<port>\` and invite just two actions:
  1. Click the **options pin** on the page to compare live treatments and hit **Pick & Apply** (or \`×\` to tuck it back into a pin).
  2. Click the **comment pin** to answer—or press \`C\` / pick the comment tool in the dock to leave your own note anywhere.
- **Wait cleanly** using the harness wait rule in \`SKILL.md\` (\`hook wait\`, hooks, or \`lux_wait_for_feedback\`).
- **Deliver real work:** When feedback arrives, edit the real source file (or \`.visual-edit/demo/index.html\`), reply briefly to any Q&A pin via \`lux_reply_to_comment\` (1–3 sentences), and resolve with \`lux_resolve_review({ modifiedSelectors, expectedHash })\` so the green verification halo flashes.
- **Bridge to Act 2:** Briefly confirm what changed in chat and ask if they want to explore power features next—introducing **1–2 at a time**, never all at once.

## 4. Act 2 — Opt-In Power Features
Only introduce a feature when the user opts in or asks:
- **Direct DOM & CSS Editing:** Invite them to scroll to \`#lux-section-edit\` on the demo (or any element in their app), press \`E\` / \`V\` (or pick Edit in the dock), adjust copy, spacing, radius, or colors directly on the canvas, and watch exact property diffs update the real source.
- **Voice Walkthroughs:** Invite them to scroll to \`#lux-section-voice\` on the demo, click the mic icon (or press \`R\`), narrate a change while clicking elements (\`T1\`, \`T2\`, \`T3\`), and execute the resulting structured multi-target walkthrough.
- **Batch Mode & Multi-Target / Screenshot Comments:** Invite them to scroll to \`#lux-section-comments\` on the demo to try text-selection or \`Shift+click\` linked pins, and show how toggling \`Live ↔ Batch\` in the dock (\`D\`) queues edits into a single review pass.
`;

export const SKILL_WEB_CONTENT = `---
name: lux-web
description: In-browser visual inspection, teardown, discussion, and explanation of external, third-party websites, online articles, and competitor designs using lux. Use EXCLUSIVELY for external sources and remote internet pages that are NOT hosted by the user and where there is no local codebase to modify. Do NOT use for user-hosted apps, local dev servers, or local HTML files (use /lux instead).
---

# lux-web — External Web Teardown & Discussion

> External sites only. Never search or edit local codebase files for \`/lux-web\`; use \`/lux\` for local apps.

## Setup & Flow
- **Proxy target URL:** If not already running (pick a free port like \`4330\` if \`4320\` is busy—never kill another active \`lux\` server), run \`lux <external-url> --port <port>\` and share \`http://127.0.0.1:<port>\`.
- **Respond without local edits:** Answer or annotate pins (\`lux_reply_to_comment\` / \`lux_add_comment\` — keep messages brief and scannable), preview live CSS options (\`lux_propose_variants\`), or record a summary (\`lux_resolve_review\`).
- **Wait for follow-ups:**
  - **Claude Code / Codex:** Lifecycle hooks wake automatically—end your turn.
  - **Antigravity:** Launch \`npx lux-edit hook wait\` (\`WaitMsBeforeAsync: 500\`, \`IsDaemon: false\`) and end your turn.
  - **Pure-MCP clients:** Call \`lux_wait_for_feedback({ afterCursor, workspaceDir })\`.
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
      fs.writeFileSync(path.join(pluginDir, 'skills', 'lux', 'references', 'demo.md'), DEMO_PLAYBOOK_CONTENT);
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
