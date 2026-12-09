export const DEMO_BEAT2_CANVAS_INNER_HTML = `<div id="diagram-flow" class="diagram-flow diagram-detailed">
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
</div>`;

export const DEMO_HTML_CONTENT = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Lux — Live Architecture Demo</title>
  <style>
    *, *::before, *::after {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
    }

    :root {
      --bg-base: #f2f5fb;
      --bg-grid: rgba(15, 23, 42, 0.055);
      --orb-a: rgba(56, 189, 248, 0.34);
      --orb-b: rgba(99, 102, 241, 0.28);
      --orb-c: rgba(244, 114, 182, 0.22);
      --ribbon: linear-gradient(120deg, rgba(14, 165, 233, 0.14), rgba(99, 102, 241, 0.18), rgba(236, 72, 153, 0.12));
      --stage-surface: rgba(255, 255, 255, 0.68);
      --stage-border: rgba(15, 23, 42, 0.1);
      --stage-shadow: 0 24px 60px -24px rgba(15, 23, 42, 0.16), inset 0 1px 0 rgba(255, 255, 255, 0.85);
      --node-bg: rgba(255, 255, 255, 0.82);
      --node-border: rgba(15, 23, 42, 0.11);
      --node-accent-bg: linear-gradient(155deg, rgba(239, 246, 255, 0.96), rgba(238, 242, 255, 0.9));
      --node-accent-border: rgba(14, 165, 233, 0.42);
      --ink: #0f172a;
      --ink-muted: #475569;
      --ink-soft: #64748b;
      --accent: #0284c7;
      --accent-soft: rgba(14, 165, 233, 0.13);
      --pill-bg: rgba(15, 23, 42, 0.05);
      --pill-border: rgba(15, 23, 42, 0.1);
      --track: linear-gradient(90deg, rgba(14, 165, 233, 0.35), rgba(99, 102, 241, 0.72), rgba(14, 165, 233, 0.35));
      --halo-bg: rgba(16, 185, 129, 0.12);
      --halo-border: rgba(16, 185, 129, 0.34);
      --halo-ink: #047857;
      --font-sans: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      --font-serif: 'Instrument Serif', Georgia, 'Times New Roman', serif;
      --font-mono: 'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace;
    }

    @media (prefers-color-scheme: dark) {
      :root {
        --bg-base: #070b14;
        --bg-grid: rgba(148, 163, 184, 0.08);
        --orb-a: rgba(56, 189, 248, 0.24);
        --orb-b: rgba(129, 140, 248, 0.24);
        --orb-c: rgba(244, 114, 182, 0.16);
        --ribbon: linear-gradient(120deg, rgba(56, 189, 248, 0.18), rgba(129, 140, 248, 0.2), rgba(232, 121, 249, 0.14));
        --stage-surface: rgba(15, 23, 42, 0.62);
        --stage-border: rgba(226, 232, 240, 0.12);
        --stage-shadow: 0 28px 70px -24px rgba(0, 0, 0, 0.7), inset 0 1px 0 rgba(255, 255, 255, 0.08);
        --node-bg: rgba(17, 25, 44, 0.84);
        --node-border: rgba(226, 232, 240, 0.13);
        --node-accent-bg: linear-gradient(155deg, rgba(14, 116, 144, 0.28), rgba(67, 56, 202, 0.24));
        --node-accent-border: rgba(56, 189, 248, 0.45);
        --ink: #f1f5f9;
        --ink-muted: #94a3b8;
        --ink-soft: #64748b;
        --accent: #38bdf8;
        --accent-soft: rgba(56, 189, 248, 0.16);
        --pill-bg: rgba(241, 245, 249, 0.07);
        --pill-border: rgba(241, 245, 249, 0.14);
        --track: linear-gradient(90deg, rgba(56, 189, 248, 0.3), rgba(129, 140, 248, 0.85), rgba(56, 189, 248, 0.3));
        --halo-bg: rgba(16, 185, 129, 0.16);
        --halo-border: rgba(52, 211, 153, 0.38);
        --halo-ink: #6ee7b7;
      }
    }

    #diagram-stage:has(#diagram-canvas.theme-studio) {
      --bg-base: #f2f5fb;
      --bg-grid: rgba(15, 23, 42, 0.055);
      --orb-a: rgba(56, 189, 248, 0.36);
      --orb-b: rgba(99, 102, 241, 0.28);
      --orb-c: rgba(244, 114, 182, 0.22);
      --ribbon: linear-gradient(120deg, rgba(14, 165, 233, 0.15), rgba(99, 102, 241, 0.2), rgba(236, 72, 153, 0.12));
      --stage-surface: rgba(255, 255, 255, 0.72);
      --stage-border: rgba(15, 23, 42, 0.1);
      --stage-shadow: 0 24px 60px -24px rgba(15, 23, 42, 0.16), inset 0 1px 0 rgba(255, 255, 255, 0.88);
      --node-bg: rgba(255, 255, 255, 0.86);
      --node-border: rgba(15, 23, 42, 0.11);
      --node-accent-bg: linear-gradient(155deg, rgba(239, 246, 255, 0.96), rgba(238, 242, 255, 0.9));
      --node-accent-border: rgba(14, 165, 233, 0.44);
      --ink: #0f172a;
      --ink-muted: #475569;
      --ink-soft: #64748b;
      --accent: #0284c7;
      --accent-soft: rgba(14, 165, 233, 0.13);
      --pill-bg: rgba(15, 23, 42, 0.05);
      --pill-border: rgba(15, 23, 42, 0.1);
      --track: linear-gradient(90deg, rgba(14, 165, 233, 0.35), rgba(99, 102, 241, 0.72), rgba(14, 165, 233, 0.35));
      --halo-bg: rgba(16, 185, 129, 0.12);
      --halo-border: rgba(16, 185, 129, 0.34);
      --halo-ink: #047857;
    }

    #diagram-stage:has(#diagram-canvas.theme-midnight) {
      --bg-base: #060913;
      --bg-grid: rgba(148, 163, 184, 0.09);
      --orb-a: rgba(34, 211, 238, 0.28);
      --orb-b: rgba(139, 92, 246, 0.28);
      --orb-c: rgba(244, 114, 182, 0.18);
      --ribbon: linear-gradient(120deg, rgba(34, 211, 238, 0.22), rgba(139, 92, 246, 0.24), rgba(236, 72, 153, 0.16));
      --stage-surface: rgba(13, 19, 36, 0.66);
      --stage-border: rgba(226, 232, 240, 0.14);
      --stage-shadow: 0 28px 70px -24px rgba(0, 0, 0, 0.78), inset 0 1px 0 rgba(255, 255, 255, 0.1);
      --node-bg: rgba(18, 27, 48, 0.86);
      --node-border: rgba(226, 232, 240, 0.14);
      --node-accent-bg: linear-gradient(155deg, rgba(8, 145, 178, 0.32), rgba(109, 40, 217, 0.28));
      --node-accent-border: rgba(56, 189, 248, 0.52);
      --ink: #f8fafc;
      --ink-muted: #94a3b8;
      --ink-soft: #64748b;
      --accent: #38bdf8;
      --accent-soft: rgba(56, 189, 248, 0.18);
      --pill-bg: rgba(248, 250, 252, 0.08);
      --pill-border: rgba(248, 250, 252, 0.16);
      --track: linear-gradient(90deg, rgba(34, 211, 238, 0.35), rgba(167, 139, 250, 0.88), rgba(34, 211, 238, 0.35));
      --halo-bg: rgba(16, 185, 129, 0.18);
      --halo-border: rgba(52, 211, 153, 0.42);
      --halo-ink: #6ee7b7;
    }

    #diagram-stage:has(#diagram-canvas.theme-editorial) {
      --bg-base: #f5efe6;
      --bg-grid: rgba(41, 37, 36, 0.075);
      --orb-a: rgba(234, 88, 12, 0.22);
      --orb-b: rgba(37, 99, 235, 0.18);
      --orb-c: rgba(217, 119, 6, 0.18);
      --ribbon: linear-gradient(120deg, rgba(217, 93, 57, 0.18), rgba(37, 99, 235, 0.14), rgba(217, 119, 6, 0.14));
      --stage-surface: rgba(255, 252, 247, 0.84);
      --stage-border: rgba(28, 25, 23, 0.15);
      --stage-shadow: 0 24px 60px -28px rgba(41, 37, 36, 0.22), inset 0 1px 0 rgba(255, 255, 255, 0.9);
      --node-bg: rgba(255, 253, 250, 0.94);
      --node-border: rgba(28, 25, 23, 0.15);
      --node-accent-bg: linear-gradient(155deg, rgba(255, 247, 237, 0.98), rgba(239, 246, 255, 0.92));
      --node-accent-border: rgba(217, 93, 57, 0.48);
      --ink: #1c1917;
      --ink-muted: #57534e;
      --ink-soft: #78716c;
      --accent: #c2410c;
      --accent-soft: rgba(234, 88, 12, 0.12);
      --pill-bg: rgba(28, 25, 23, 0.055);
      --pill-border: rgba(28, 25, 23, 0.13);
      --track: linear-gradient(90deg, rgba(217, 93, 57, 0.45), rgba(37, 99, 235, 0.72), rgba(217, 93, 57, 0.45));
      --halo-bg: rgba(22, 163, 74, 0.11);
      --halo-border: rgba(22, 163, 74, 0.34);
      --halo-ink: #15803d;
    }

    html, body {
      min-height: 100%;
    }

    body {
      font-family: var(--font-sans);
      color: var(--ink);
      background: var(--bg-base);
      -webkit-font-smoothing: antialiased;
    }

    .stage {
      position: relative;
      min-height: 100vh;
      width: 100%;
      overflow: hidden;
      background-color: var(--bg-base);
      background-image:
        linear-gradient(to right, var(--bg-grid) 1px, transparent 1px),
        linear-gradient(to bottom, var(--bg-grid) 1px, transparent 1px);
      background-size: 28px 28px;
      color: var(--ink);
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      padding: clamp(18px, 3vh, 36px) 24px clamp(52px, 7vh, 72px);
      transition: background-color 0.35s ease, color 0.35s ease;
    }

    .prism-orb {
      position: absolute;
      border-radius: 999px;
      filter: blur(56px);
      pointer-events: none;
      z-index: 0;
      transition: background 0.4s ease;
    }

    .orb-a {
      width: 420px;
      height: 420px;
      top: -110px;
      left: 8%;
      background: var(--orb-a);
    }

    .orb-b {
      width: 460px;
      height: 460px;
      bottom: -140px;
      right: 10%;
      background: var(--orb-b);
    }

    .orb-c {
      width: 340px;
      height: 340px;
      top: 32%;
      left: 52%;
      transform: translateX(-50%);
      background: var(--orb-c);
    }

    .prism-ribbon {
      position: absolute;
      width: min(1160px, 92vw);
      height: 220px;
      top: 52%;
      left: 50%;
      transform: translate(-50%, -44%) rotate(-4deg);
      border-radius: 999px;
      background: var(--ribbon);
      filter: blur(28px);
      pointer-events: none;
      z-index: 0;
    }

    .hero-header {
      position: relative;
      z-index: 1;
      text-align: center;
      max-width: 960px;
      margin-bottom: clamp(18px, 3vh, 28px);
    }

    .hero-eyebrow {
      font-family: var(--font-mono);
      font-size: 11px;
      font-weight: 600;
      letter-spacing: 0.16em;
      text-transform: uppercase;
      color: var(--accent);
      margin-bottom: 8px;
    }

    .hero-title {
      font-family: var(--font-serif);
      font-size: clamp(1.9rem, 3.2vw, 2.75rem);
      font-weight: 400;
      letter-spacing: -0.02em;
      line-height: 1.08;
      color: var(--ink);
      margin-bottom: 8px;
    }

    .hero-subtitle {
      font-size: clamp(0.92rem, 1.3vw, 1.05rem);
      color: var(--ink-muted);
      line-height: 1.45;
    }

    .diagram-canvas {
      position: relative;
      z-index: 1;
      width: 100%;
      max-width: 1020px;
      background: var(--stage-surface);
      border: 1px solid var(--stage-border);
      border-radius: 22px;
      box-shadow: var(--stage-shadow);
      backdrop-filter: blur(18px) saturate(150%);
      -webkit-backdrop-filter: blur(18px) saturate(150%);
      padding: clamp(20px, 3vh, 30px) clamp(18px, 2.5vw, 28px);
      transition: background 0.3s ease, border-color 0.3s ease, box-shadow 0.3s ease;
    }

    .diagram-flow {
      display: grid;
      grid-template-columns: minmax(0, 1fr) minmax(66px, 92px) minmax(0, 1fr) minmax(66px, 92px) minmax(0, 1fr);
      align-items: center;
      gap: 10px;
    }

    .diagram-node {
      background: var(--node-bg);
      border: 1px solid var(--node-border);
      border-radius: 16px;
      padding: 16px 16px 14px;
      display: flex;
      flex-direction: column;
      gap: 10px;
      min-height: 122px;
      justify-content: center;
      transition: transform 0.2s ease, border-color 0.25s ease, background 0.25s ease;
    }

    .diagram-node-accent {
      background: var(--node-accent-bg);
      border-color: var(--node-accent-border);
    }

    .node-head {
      display: flex;
      align-items: center;
      gap: 11px;
    }

    .node-icon {
      width: 34px;
      height: 34px;
      border-radius: 10px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      background: var(--pill-bg);
      border: 1px solid var(--pill-border);
      color: var(--ink);
      flex-shrink: 0;
    }

    .node-icon-accent {
      background: var(--accent-soft);
      border-color: var(--node-accent-border);
      color: var(--accent);
    }

    .node-kicker {
      font-family: var(--font-mono);
      font-size: 10px;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      color: var(--ink-soft);
      margin-bottom: 2px;
    }

    .node-title {
      font-size: 1.04rem;
      font-weight: 600;
      letter-spacing: -0.01em;
      color: var(--ink);
      line-height: 1.2;
    }

    .node-desc {
      font-size: 0.84rem;
      color: var(--ink-muted);
      line-height: 1.42;
    }

    .node-chips {
      display: flex;
      flex-wrap: wrap;
      gap: 5px;
      margin-top: 2px;
    }

    .chip {
      font-family: var(--font-mono);
      font-size: 10.5px;
      color: var(--ink-muted);
      background: var(--pill-bg);
      border: 1px solid var(--pill-border);
      border-radius: 999px;
      padding: 3px 8px;
      white-space: nowrap;
    }

    .diagram-edge {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 6px;
      padding: 4px 0;
    }

    .edge-pill {
      font-family: var(--font-mono);
      font-size: 10.5px;
      font-weight: 600;
      color: var(--accent);
      background: var(--accent-soft);
      border: 1px solid var(--node-accent-border);
      border-radius: 999px;
      padding: 3px 8px;
      white-space: nowrap;
    }

    .edge-track {
      position: relative;
      width: 100%;
      height: 2px;
      border-radius: 999px;
      background: var(--track);
    }

    .edge-track::after {
      content: '';
      position: absolute;
      right: -1px;
      top: 50%;
      width: 7px;
      height: 7px;
      border-top: 2px solid var(--accent);
      border-right: 2px solid var(--accent);
      transform: translateY(-50%) rotate(45deg);
    }

    .edge-sub {
      font-family: var(--font-mono);
      font-size: 10px;
      color: var(--ink-soft);
      white-space: nowrap;
    }

    .reload-loop {
      margin-top: 16px;
      padding: 10px 14px;
      border-radius: 12px;
      background: var(--pill-bg);
      border: 1px dashed var(--pill-border);
      display: flex;
      align-items: center;
      justify-content: center;
      flex-wrap: wrap;
      gap: 10px;
      font-family: var(--font-mono);
      font-size: 11.5px;
      color: var(--ink-muted);
    }

    .reload-arrow {
      color: var(--ink-soft);
    }

    .reload-badge {
      padding: 2px 9px;
      border-radius: 999px;
      background: var(--halo-bg);
      border: 1px solid var(--halo-border);
      color: var(--halo-ink);
      font-weight: 600;
    }

    .trust-bar {
      margin-top: 12px;
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 8px;
      font-family: var(--font-mono);
      font-size: 11px;
      color: var(--ink-soft);
      letter-spacing: 0.03em;
    }

    .trust-dot {
      width: 7px;
      height: 7px;
      border-radius: 50%;
      background: #10b981;
      box-shadow: 0 0 0 3px var(--halo-bg);
    }

    @media (max-width: 860px) {
      .diagram-flow {
        grid-template-columns: 1fr;
      }
      .edge-track {
        width: 2px;
        height: 20px;
      }
      .edge-track::after {
        right: 50%;
        top: auto;
        bottom: 0;
        transform: translateX(50%) rotate(135deg);
      }
    }
  </style>
</head>
<body>
  <main id="diagram-stage" class="stage">
    <div class="prism-orb orb-a" aria-hidden="true"></div>
    <div class="prism-orb orb-b" aria-hidden="true"></div>
    <div class="prism-orb orb-c" aria-hidden="true"></div>
    <div class="prism-ribbon" aria-hidden="true"></div>

    <header class="hero-header">
      <p id="hero-eyebrow" class="hero-eyebrow">LUX · LIVE ARCHITECTURE</p>
      <h1 id="hero-title" class="hero-title">Edit your UI where it lives.</h1>
      <p id="hero-subtitle" class="hero-subtitle">Point, ask, and reshape real code — without leaving your browser.</p>
    </header>

    <section id="diagram-canvas" class="diagram-canvas" aria-label="Lux live workflow diagram">
      <div id="diagram-flow" class="diagram-flow">
        <article id="node-browser" class="diagram-node">
          <div class="node-head">
            <div class="node-icon" aria-hidden="true">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="3"/><line x1="3" y1="9" x2="21" y2="9"/></svg>
            </div>
            <h2 class="node-title">Browser</h2>
          </div>
          <p class="node-desc">Point, ask, or tweak visually</p>
        </article>

        <div id="edge-live-sync" class="diagram-edge">
          <span class="edge-pill">Live</span>
          <div class="edge-track"></div>
        </div>

        <article id="node-lux" class="diagram-node diagram-node-accent">
          <div class="node-head">
            <div class="node-icon node-icon-accent" aria-hidden="true">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 22 8.5 22 15.5 12 22 2 15.5 2 8.5 12 2"/><line x1="12" y1="22" x2="12" y2="15.5"/><polyline points="22 8.5 12 15.5 2 8.5"/></svg>
            </div>
            <h2 class="node-title">Lux</h2>
          </div>
          <p class="node-desc">Local live bridge</p>
        </article>

        <div id="edge-mcp-bridge" class="diagram-edge">
          <span class="edge-pill">MCP</span>
          <div class="edge-track"></div>
        </div>

        <article id="node-agent" class="diagram-node">
          <div class="node-head">
            <div class="node-icon" aria-hidden="true">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="4 17 10 11 4 5"/><line x1="12" y1="19" x2="20" y2="19"/></svg>
            </div>
            <h2 class="node-title">Agent</h2>
          </div>
          <p class="node-desc">Reads diffs &amp; edits real code</p>
        </article>
      </div>

      <div id="edge-reload-loop" class="reload-loop">
        <span class="reload-step">Edits real files on disk</span>
        <span class="reload-arrow" aria-hidden="true">→</span>
        <span class="reload-badge">Auto-reload &amp; Green Halo</span>
        <span class="reload-arrow" aria-hidden="true">→</span>
        <span class="reload-step">Browser</span>
      </div>
    </section>
  </main>
</body>
</html>
`;
