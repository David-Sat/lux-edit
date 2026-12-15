import fs from 'node:fs';
import path from 'node:path';
import { getAntigravityHooksContent } from './hooks.js';

export const SKILL_CONTENT = `---
name: lux
description: In-browser visual review, live/batch UI editing, visual screenshot verification, and component variant exploration with lux for local projects, dev servers (localhost/127.0.0.1), and static HTML files where code changes will be applied directly to the user's codebase. Use when the user wants to visually edit or review their own app, or runs /lux. Do NOT use for external third-party websites or online articles (use /lux-web instead).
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
- **Wait for follow-ups:**
  - **Claude Code / Codex:** Lifecycle hooks wake automatically—end your turn. (If the browser shows no agent listening, call \`lux_get_pending_review\` once to bind the session.)
  - **Antigravity:** If no waiter is running, launch \`npx lux-edit hook wait\` (\`WaitMsBeforeAsync: 500\`, \`IsDaemon: false\`) and end your turn.
  - **Pure-MCP clients:** Call \`lux_wait_for_feedback({ afterCursor, workspaceDir })\`.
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
      fs.mkdirSync(path.join(pluginDir, 'skills', 'lux'), { recursive: true });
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
