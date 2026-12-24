/**
 * Generates the self-contained single-page scrollable Swiss Exhibition poster
 * (`Overview`, `Visual Edit`, `Comments`, `Voice`) written to
 * `.visual-edit/demo/index.html` by `lux demo`.
 */
export function renderDemoHtml(): string {
  return String.raw`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>lux &middot; live visual editing</title>
  <style>
    @property --arc-pulse {
      syntax: "<number>";
      inherits: false;
      initial-value: 1;
    }

    /* Exhibition Print Tokens: edit these live to restyle Sections 1 to 3 together */
    :root {
      --paper: #eeece8;
      --ink: #141519;
      --ink-muted: #4b4d55;
      --ink-subtle: #787a82;
      --accent: #e32619;
      --cobalt: #1d4ed8;
      --ochre: #e2a400;
      --rule: rgba(20, 21, 25, 0.16);
      --scroll-duration: 84s;
      --font-sans: "Helvetica Neue", Helvetica, Arial, sans-serif;
      --font-mono: ui-monospace, "SF Mono", SFMono-Regular, Menlo, Monaco, Consolas, monospace;

      /* Shared Continuous 3-Zone Swiss Grid across all 4 sections */
      --plate-col-left: 20.5%;
      --plate-col-mid: 37.5%;
      --plate-pad-x: clamp(20px, 2.2vw, 32px);
      --plate-pad-top: clamp(26px, 3.4vh, 36px);
      --plate-title-gap: clamp(26px, 3.6vh, 38px);
      --plate-title-size: clamp(42px, 5.3vw, 76px);
    }

    @media (max-width: 960px) {
      :root {
        --plate-col-left: 11%;
        --plate-pad-x: 16px;
        --plate-pad-top: 24px;
        --plate-title-gap: 24px;
        --plate-title-size: clamp(42px, 5.3vw, 76px);
      }
    }

    @media (max-width: 460px) {
      :root {
        --plate-col-left: 10%;
        --plate-pad-x: 14px;
        --plate-pad-top: 24px;
        --plate-title-gap: 20px;
        --plate-title-size: 38px;
      }
    }

    *, *::before, *::after {
      box-sizing: border-box;
    }

    html {
      scroll-behavior: smooth;
    }

    html, body {
      margin: 0;
      padding: 0;
      width: 100%;
      background: var(--paper);
      color: var(--ink);
      font-family: var(--font-sans);
      -webkit-font-smoothing: antialiased;
      text-rendering: optimizeLegibility;
    }

    /* Continuous Scrollable Swiss Poster */
    #lux-poster {
      position: relative;
      width: 100%;
      overflow-x: clip;
      background: var(--paper);
      color: var(--ink);
      transition: background 0.3s ease, color 0.3s ease;
    }

    /* Subtle cotton-rag archival paper grain across the entire poster (never intercepts clicks) */
    #lux-poster::after {
      content: "";
      position: fixed;
      inset: 0;
      pointer-events: none;
      opacity: 0.036;
      z-index: 40;
      background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='180' height='180'%3E%3Cfilter id='g'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.88' numOctaves='2' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23g)'/%3E%3C/svg%3E");
    }

    /* Shared Top-Line Navigation & Reading Rail Typography */
    .lux-plate-nav {
      display: flex;
      flex-wrap: nowrap;
      align-items: baseline;
      gap: clamp(14px, 1.8vw, 24px);
      font-family: var(--font-sans);
      font-size: 14px;
      font-weight: 700;
      letter-spacing: -0.015em;
      line-height: 1.2;
    }

    .lux-plate-link {
      color: var(--ink-muted);
      font-weight: 700;
      text-decoration: none;
      white-space: nowrap;
      padding-bottom: 4px;
      border-bottom: 2.5px solid transparent;
      transition: color 0.14s ease, border-color 0.14s ease;
    }

    .lux-plate-link:hover {
      color: var(--ink);
      border-bottom-color: var(--rule);
    }

    .lux-plate-link.is-active {
      color: var(--ink);
      font-weight: 700;
      border-bottom-color: var(--accent);
    }

    .lux-plate-title {
      margin: 0;
      font-family: var(--font-sans);
      font-size: var(--plate-title-size);
      font-weight: 900;
      line-height: 0.9;
      letter-spacing: -0.048em;
      color: var(--ink);
    }

    .lux-plate-title span {
      display: block;
    }

    .lux-plate-content {
      flex: 1;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      gap: 14px;
      min-width: 0;
      min-height: 0;
      margin-top: clamp(16px, 2.2vh, 26px);
    }

    .lux-action-lead {
      margin: 0;
      font-size: clamp(17px, 1.45vw, 22px);
      font-weight: 700;
      line-height: 1.28;
      letter-spacing: -0.02em;
      color: var(--ink);
    }

    .lux-section-note {
      margin: 0;
      font-size: clamp(13.5px, 1.05vw, 15.5px);
      font-weight: 500;
      line-height: 1.46;
      color: var(--ink-muted);
    }

    .lux-section-foot {
      margin: 0;
      font-size: clamp(13px, 1vw, 14.5px);
      font-weight: 600;
      line-height: 1.4;
      color: var(--ink-muted);
    }

    /* Shared Left Shortcut Spine Lettering (V, C, R) */
    .lux-spine-glyph {
      font-size: clamp(160px, 21vw, 300px);
      font-weight: 900;
      line-height: 0.82;
      letter-spacing: -0.06em;
      -webkit-text-stroke: 0.028em currentColor;
      paint-order: stroke fill;
      user-select: none;
    }

    /* =====================================================================
       SECTION 1: OVERVIEW (Full viewport height with subtle proximity snap)
       ===================================================================== */
    #lux-section-overview {
      position: relative;
      width: 100%;
      height: 100vh;
      height: 100dvh;
      min-height: 620px;
      background: var(--paper);
      color: var(--ink);
      overflow: hidden;
      transition: background 0.3s ease, color 0.3s ease;
    }

    #lux-scroll-left,
    #lux-scroll-right {
      position: absolute;
      top: 0;
      bottom: 0;
      overflow: hidden;
      user-select: none;
      z-index: 1;
    }

    #lux-scroll-left {
      left: 0;
      width: 42%;
    }

    #lux-scroll-right {
      right: 0;
      width: 58%;
      text-align: right;
    }

    .lux-marquee-track {
      position: absolute;
      top: 0;
      left: 0;
      right: 0;
      display: flex;
      flex-direction: column;
      flex-shrink: 0;
      will-change: transform;
    }

    #lux-scroll-left .lux-marquee-track {
      left: clamp(16px, 1.8vw, 28px);
      right: 0;
    }

    #lux-scroll-right .lux-marquee-track {
      left: 0;
      right: clamp(20px, 2.2vw, 34px);
    }

    .lux-marquee-half {
      display: flex;
      flex-direction: column;
      flex-shrink: 0;
    }

    .lux-marquee-track.is-up {
      animation: lux-scroll-up var(--scroll-duration) linear infinite;
    }

    .lux-marquee-track.is-down {
      animation: lux-scroll-down var(--scroll-duration) linear infinite;
    }

    @keyframes lux-scroll-up {
      from { transform: translate3d(0, 0, 0); }
      to { transform: translate3d(0, -50%, 0); }
    }

    @keyframes lux-scroll-down {
      from { transform: translate3d(0, -50%, 0); }
      to { transform: translate3d(0, 0, 0); }
    }

    .lux-giant-glyph {
      display: block;
      font-family: var(--font-sans);
      font-size: clamp(138px, 32vw, 496px);
      font-weight: 900;
      line-height: 0.81;
      color: var(--accent);
      -webkit-text-stroke: 0.032em currentColor;
      paint-order: stroke fill;
      transition: color 0.3s ease;
    }

    .lux-giant-glyph.is-contrast {
      color: var(--ink);
    }

    #lux-scroll-left .lux-giant-glyph {
      letter-spacing: 0;
    }

    #lux-scroll-right .lux-giant-glyph {
      letter-spacing: 0.025em;
    }

    #lux-editorial {
      position: absolute;
      top: 0;
      bottom: 0;
      left: var(--plate-col-left);
      width: var(--plate-col-mid);
      background: var(--paper);
      z-index: 3;
      padding: var(--plate-pad-top) var(--plate-pad-x) clamp(18px, 2.4vh, 26px);
      display: flex;
      flex-direction: column;
      justify-content: flex-start;
      gap: 0;
      min-width: 0;
      min-height: 0;
      transition: background 0.3s ease;
    }

    #lux-hero {
      margin-top: var(--plate-title-gap);
      min-width: 0;
    }

    .lux-ed-grid {
      display: grid;
      grid-template-columns: 1.12fr 0.88fr;
      gap: 18px 24px;
      align-items: start;
      min-width: 0;
    }

    #lux-mode-strip {
      display: flex;
      flex-direction: column;
      gap: 12px;
      min-width: 0;
    }

    .lux-legend {
      margin: 0;
      font-size: clamp(13.5px, 1.12vw, 16px);
      font-weight: 700;
      line-height: 1.28;
      letter-spacing: -0.014em;
      color: var(--ink);
    }

    .lux-legend span {
      display: block;
    }

    .lux-legend-muted {
      color: var(--ink-muted);
      font-weight: 600;
    }

    .lux-ed-para {
      margin: 0;
      font-size: clamp(12px, 0.95vw, 13.5px);
      font-weight: 500;
      line-height: 1.42;
      letter-spacing: -0.005em;
      color: var(--ink-muted);
    }

    /* Right Sub-Column Shortcut Index (top padding keeps comment pin 1 clear) */
    #lux-shortcuts {
      border-top: 1.5px solid var(--rule);
      padding-top: 34px;
      display: flex;
      flex-direction: column;
      gap: clamp(9px, 1.1vh, 12px);
      font-size: clamp(12.5px, 1.02vw, 14.5px);
      line-height: 1.26;
      min-width: 0;
    }

    .lux-shortcut-item {
      display: grid;
      grid-template-columns: clamp(26px, 2.4vw, 34px) minmax(0, 1fr);
      gap: 8px;
      align-items: baseline;
    }

    .lux-shortcut-key {
      font-family: var(--font-mono);
      font-size: clamp(11.5px, 0.96vw, 13.5px);
      font-weight: 700;
      color: var(--accent);
      white-space: nowrap;
    }

    .lux-shortcut-copy {
      display: flex;
      flex-direction: column;
      gap: 1px;
      min-width: 0;
    }

    .lux-shortcut-name {
      font-weight: 700;
      color: var(--ink);
      white-space: nowrap;
    }

    .lux-shortcut-link {
      text-decoration: none;
      color: inherit;
      cursor: pointer;
    }

    .lux-shortcut-link .lux-shortcut-name::after {
      content: " \2192";
      color: var(--ink-subtle);
      font-weight: 600;
      transition: color 0.14s ease;
    }

    .lux-shortcut-link:hover .lux-shortcut-name,
    .lux-shortcut-link:hover .lux-shortcut-name::after {
      color: var(--accent);
    }

    .lux-shortcut-link:hover .lux-shortcut-name {
      text-decoration: underline;
      text-underline-offset: 3px;
      text-decoration-thickness: 1.5px;
    }

    .lux-shortcut-desc {
      font-size: clamp(11px, 0.82vw, 12px);
      font-weight: 500;
      color: var(--ink-muted);
    }

    .lux-callout {
      margin: 0;
      font-size: clamp(18px, 1.8vw, 25px);
      font-weight: 800;
      line-height: 1.1;
      letter-spacing: -0.03em;
      color: var(--ink);
    }

    .lux-callout span {
      display: block;
    }

    .lux-bottom-grid {
      display: grid;
      grid-template-columns: 1.12fr 0.88fr;
      gap: 18px 24px;
      align-items: end;
      min-width: 0;
    }

    .lux-bottom-right {
      display: flex;
      flex-direction: column;
      align-items: flex-start;
      gap: 12px;
      min-width: 0;
    }

    #lux-statement {
      margin: 0;
      font-size: clamp(14px, 1.2vw, 17px);
      font-weight: 800;
      line-height: 1.18;
      letter-spacing: -0.022em;
      color: var(--ink);
    }

    #lux-statement span {
      display: block;
    }

    /* =====================================================================
       SECTION 2: DIRECT VISUAL EDITING (V)
       ===================================================================== */
    #lux-section-edit {
      position: relative;
      width: 100%;
      min-height: 100vh;
      min-height: 100dvh;
      border-top: 2px solid var(--ink);
      display: grid;
      grid-template-columns: var(--plate-col-left) var(--plate-col-mid) minmax(0, 1fr);
      background: var(--paper);
      color: var(--ink);
      transition: background 0.3s ease, color 0.3s ease, border-color 0.3s ease;
    }

    #lux-edit-rail {
      position: relative;
      background: var(--cobalt);
      color: #f4f2ec;
      overflow: hidden;
      padding: clamp(36px, 5vh, 56px) clamp(22px, 2.4vw, 34px);
      display: flex;
      flex-direction: column;
      justify-content: flex-start;
      min-width: 0;
    }

    #lux-edit-specimen {
      position: relative;
      padding: clamp(44px, 6.5vh, 72px) var(--plate-pad-x) clamp(28px, 3.8vh, 44px);
      display: flex;
      flex-direction: column;
      justify-content: flex-start;
      gap: 0;
      min-width: 0;
    }

    .lux-edit-intro {
      display: flex;
      flex-direction: column;
      gap: 18px;
    }

    #lux-type-stack {
      display: flex;
      flex-direction: column;
      border-top: 2px solid var(--ink);
      margin-top: 12px;
      min-width: 0;
    }

    .lux-type-row {
      display: grid;
      grid-template-columns: minmax(0, 1fr) auto;
      gap: 14px;
      align-items: baseline;
      padding: clamp(11px, 1.6vh, 16px) 0;
      border-bottom: 1.5px solid var(--rule);
      min-width: 0;
    }

    .lux-type-sample {
      font-weight: 800;
      letter-spacing: -0.03em;
      color: var(--ink);
      line-height: 1;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .lux-type-sample.is-display { font-size: clamp(28px, 3vw, 44px); }
    .lux-type-sample.is-headline { font-size: clamp(20px, 1.9vw, 28px); }
    .lux-type-sample.is-editorial { font-size: clamp(13.5px, 1vw, 15px); font-weight: 600; }
    .lux-type-sample.is-caption { font-family: var(--font-sans); font-size: 13px; font-weight: 500; letter-spacing: 0; color: var(--ink-muted); }

    .lux-type-meta {
      font-family: var(--font-mono);
      font-size: 11px;
      font-weight: 600;
      color: var(--ink-muted);
      white-space: nowrap;
    }

    /* Right 42% Interactive 2x2 Color-Block Playground with 1A Living Studies */
    #lux-edit-blocks {
      position: relative;
      display: grid;
      grid-template-columns: 1fr 1fr;
      grid-template-rows: 1.08fr 0.92fr;
      gap: 0;
      min-width: 0;
      min-height: 0;
    }

    .lux-block {
      position: relative;
      padding: clamp(22px, 3vh, 36px) clamp(18px, 2vw, 30px);
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      gap: 16px;
      min-width: 0;
      min-height: 0;
    }

    #lux-block-red {
      background: var(--accent);
      color: #f4f2ec;
    }

    #lux-block-cobalt {
      background: var(--cobalt);
      color: #f4f2ec;
    }

    #lux-block-ochre {
      background: var(--ochre);
      color: #141519;
    }

    #lux-block-ink {
      background: #141519;
      color: #f4f2ec;
    }

    .lux-study {
      pointer-events: none;
      flex-shrink: 0;
    }

    .lux-study-hue {
      width: 72px;
      height: 72px;
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 6px;
    }

    .lux-hue-bar {
      height: 100%;
      background: #f4f2ec;
      animation: lux-hue-shift 14s ease-in-out infinite;
    }

    .lux-hue-bar:nth-child(2) { animation-delay: -4.6s; }
    .lux-hue-bar:nth-child(3) { animation-delay: -9.2s; }

    @keyframes lux-hue-shift {
      0%, 100% { background: #ff6648; }
      25% { background: #f4f2ec; }
      50% { background: #8f130c; }
      75% { background: #141519; }
    }

    .lux-study-radius {
      width: 72px;
      height: 72px;
      background: #f4f2ec;
      animation: lux-radius-morph 12s cubic-bezier(0.45, 0, 0.55, 1) infinite;
    }

    @keyframes lux-radius-morph {
      0%, 100% { border-radius: 0%; }
      33% { border-radius: 24%; }
      66% { border-radius: 50%; }
    }

    .lux-study-spacing {
      width: 76px;
      height: 72px;
      display: flex;
      flex-direction: column;
      justify-content: center;
      gap: 4px;
      animation: lux-spacing-breathe 12s ease-in-out infinite;
    }

    .lux-space-bar {
      width: 100%;
      height: 7px;
      background: #141519;
      flex-shrink: 0;
    }

    @keyframes lux-spacing-breathe {
      0%, 100% { gap: 4px; }
      50% { gap: 15px; }
    }

    .lux-study-contrast {
      position: relative;
      width: 72px;
      height: 72px;
      border: 2px solid #f4f2ec;
      overflow: hidden;
    }

    .lux-contrast-plane {
      position: absolute;
      inset: 0;
      background: #f4f2ec;
      animation: lux-contrast-glide 14s ease-in-out infinite;
    }

    @keyframes lux-contrast-glide {
      0%, 100% { transform: translate3d(-52%, 0, 0); }
      50% { transform: translate3d(52%, 0, 0); }
    }

    .lux-block-copy {
      min-width: 0;
    }

    .lux-block-label {
      font-size: clamp(26px, 2.8vw, 44px);
      font-weight: 900;
      line-height: 0.9;
      letter-spacing: -0.045em;
    }

    .lux-block-note {
      font-size: 12px;
      font-weight: 600;
      opacity: 0.88;
      margin-top: 8px;
    }

    /* =====================================================================
       SECTION 3: ANCHORED COMMENTS (C)
       ===================================================================== */
    #lux-section-comments {
      position: relative;
      width: 100%;
      min-height: 100vh;
      min-height: 100dvh;
      border-top: 2px solid var(--ink);
      display: grid;
      grid-template-columns: var(--plate-col-left) var(--plate-col-mid) minmax(0, 1fr);
      background: var(--paper);
      color: var(--ink);
      transition: background 0.3s ease, color 0.3s ease, border-color 0.3s ease;
    }

    #lux-comments-rail {
      position: relative;
      background: #111216;
      color: #f2f0ea;
      overflow: hidden;
      padding: clamp(36px, 5vh, 56px) clamp(22px, 2.4vw, 34px) clamp(28px, 3.8vh, 42px);
      display: flex;
      flex-direction: column;
      justify-content: flex-start;
      min-width: 0;
    }

    #lux-comments-rail .lux-spine-glyph {
      color: var(--accent);
    }

    /* 2A: Proof-Sheet Inspection Sweep */
    .lux-proof-sweep {
      position: relative;
      flex: 1;
      width: 100%;
      margin-top: clamp(28px, 4vh, 48px);
      min-height: 180px;
      pointer-events: none;
    }

    .lux-sweep-rail {
      position: absolute;
      top: 8px;
      bottom: 8px;
      right: 0;
      width: 1px;
      background: rgba(242, 240, 234, 0.22);
    }

    .lux-sweep-tick {
      position: absolute;
      right: 0;
      width: 10px;
      height: 1.5px;
      background: rgba(242, 240, 234, 0.42);
      transform: translateY(-50%);
    }

    .lux-sweep-tick.is-top { top: 16%; }
    .lux-sweep-tick.is-mid { top: 50%; }
    .lux-sweep-tick.is-bot { top: 84%; }

    .lux-sweep-marker {
      position: absolute;
      right: 0;
      top: 16%;
      transform: translateY(-50%);
      display: flex;
      align-items: center;
      animation: lux-proof-scan 14s cubic-bezier(0.45, 0, 0.55, 1) infinite;
    }

    .lux-sweep-line {
      width: 44px;
      height: 2px;
      background: var(--accent);
    }

    .lux-sweep-dot {
      width: 8px;
      height: 8px;
      background: var(--accent);
      flex-shrink: 0;
    }

    @keyframes lux-proof-scan {
      0%, 22% { top: 16%; }
      33%, 55% { top: 50%; }
      66%, 88% { top: 84%; }
      100% { top: 16%; }
    }

    #lux-comments-editorial {
      position: relative;
      padding: clamp(44px, 6.5vh, 72px) var(--plate-pad-x) clamp(28px, 3.8vh, 44px);
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      gap: 24px;
      min-width: 0;
    }

    .lux-comments-intro-block {
      display: flex;
      flex-direction: column;
      gap: 18px;
    }

    /* Right 42% Interactive Proof-Sheet Stage (unboxed Swiss proof bands) */
    #lux-proof-stage {
      position: relative;
      border-left: 1.5px solid var(--rule);
      padding: clamp(44px, 6.5vh, 72px) clamp(24px, 3vw, 44px);
      display: flex;
      flex-direction: column;
      justify-content: center;
      min-width: 0;
    }

    .lux-proof-grid {
      display: flex;
      flex-direction: column;
      border-top: 2px solid var(--ink);
      min-width: 0;
    }

    .lux-proof-band {
      display: flex;
      flex-direction: column;
      gap: 12px;
      padding: clamp(20px, 3vh, 32px) 0;
      border-bottom: 1.5px solid var(--rule);
      min-width: 0;
    }

    .lux-proof-kicker {
      display: flex;
      flex-wrap: wrap;
      align-items: baseline;
      gap: 4px 12px;
    }

    .lux-proof-label {
      font-size: 14px;
      font-weight: 800;
      letter-spacing: -0.015em;
      color: var(--ink);
    }

    .lux-proof-hint {
      font-size: 12.5px;
      font-weight: 500;
      color: var(--ink-muted);
    }

    #lux-proof-element {
      padding: 2px 0;
      font-size: clamp(18px, 1.5vw, 22px);
      font-weight: 800;
      line-height: 1.24;
      letter-spacing: -0.025em;
      color: var(--ink);
      max-width: 40ch;
    }

    #lux-proof-text {
      margin: 0;
      font-size: clamp(14px, 1.1vw, 16px);
      font-weight: 500;
      line-height: 1.52;
      color: var(--ink);
      max-width: 56ch;
    }

    .lux-tag-row {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 16px;
    }

    .lux-tag-tile {
      border-top: 2px solid var(--ink);
      padding: 10px 0 4px;
      display: flex;
      flex-direction: column;
      gap: 4px;
    }

    .lux-tag-name {
      font-size: 16px;
      font-weight: 800;
      letter-spacing: -0.02em;
      color: var(--ink);
    }

    .lux-tag-detail {
      font-size: 12.5px;
      font-weight: 500;
      color: var(--ink-muted);
    }

    /* =====================================================================
       SECTION 4: VOICE & BATCH (R / D) - Dark Charcoal Finale
       ===================================================================== */
    #lux-section-voice {
      --paper: #14151a;
      --ink: #f1efe9;
      --ink-muted: #a1a4b0;
      --rule: rgba(241, 239, 233, 0.2);

      position: relative;
      width: 100%;
      min-height: 100vh;
      min-height: 100dvh;
      background: var(--paper);
      color: var(--ink);
      display: grid;
      grid-template-columns: var(--plate-col-left) var(--plate-col-mid) minmax(0, 1fr);
      overflow: hidden;
    }

    #lux-voice-rail {
      position: relative;
      z-index: 2;
      background: #0e0f14;
      border-right: 1px solid var(--rule);
      overflow: hidden;
      padding: clamp(36px, 5vh, 56px) clamp(22px, 2.4vw, 34px);
      display: flex;
      flex-direction: column;
      justify-content: flex-start;
      min-width: 0;
    }

    #lux-voice-rail .lux-spine-glyph {
      color: var(--accent);
    }

    #lux-voice-editorial {
      position: relative;
      z-index: 3;
      padding: clamp(44px, 6.5vh, 72px) var(--plate-pad-x) clamp(28px, 3.8vh, 44px);
      display: flex;
      flex-direction: column;
      justify-content: flex-start;
      gap: 0;
      min-width: 0;
    }

    .lux-voice-intro {
      display: flex;
      flex-direction: column;
      gap: 18px;
    }

    #lux-voice-targets {
      display: flex;
      flex-direction: column;
      border-top: 2px solid var(--ink);
      margin-top: 12px;
      min-width: 0;
    }

    .lux-voice-row {
      display: grid;
      grid-template-columns: 44px minmax(0, 1fr) auto;
      gap: 12px;
      align-items: baseline;
      padding: clamp(12px, 1.8vh, 18px) 0;
      border-bottom: 1px solid var(--rule);
    }

    .lux-voice-code {
      font-family: var(--font-mono);
      font-size: 13px;
      font-weight: 800;
      color: var(--accent);
    }

    .lux-voice-name {
      font-size: clamp(16px, 1.3vw, 20px);
      font-weight: 800;
      letter-spacing: -0.025em;
      color: var(--ink);
    }

    .lux-voice-meta {
      font-family: var(--font-sans);
      font-size: 12.5px;
      font-weight: 500;
      color: var(--ink-muted);
      white-space: nowrap;
    }

    /* Right 42% Stage: 3B Outward Acoustic Ripple Musica Viva Arcs */
    #lux-voice-stage {
      position: relative;
      z-index: 1;
      overflow: hidden;
      min-width: 0;
      min-height: 0;
    }

    #lux-musica-arcs {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      pointer-events: none;
    }

    .lux-arc {
      stroke-width: calc(var(--w) * var(--arc-pulse));
      animation: lux-acoustic-ripple 9s ease-in-out infinite;
    }

    @keyframes lux-acoustic-ripple {
      0%, 56%, 100% {
        --arc-pulse: 0.88;
        opacity: 0.84;
      }
      22% {
        --arc-pulse: 1.24;
        opacity: 1;
      }
    }

    /* =====================================================================
       RESPONSIVE COLLAPSE (keeps continuous left spine + exact x-axis!)
       ===================================================================== */
    @media (max-width: 1100px) {
      .lux-ed-grid,
      .lux-bottom-grid {
        grid-template-columns: 1fr;
      }

      #lux-shortcuts {
        padding-top: 34px;
      }

      .lux-voice-meta {
        display: none;
      }
    }

    @media (max-width: 960px) {
      #lux-editorial {
        left: var(--plate-col-left);
        width: 48%;
      }

      .lux-giant-glyph {
        font-size: clamp(112px, 23vw, 260px);
      }

      .lux-shortcut-desc {
        display: none;
      }

      #lux-section-edit,
      #lux-section-comments,
      #lux-section-voice {
        grid-template-columns: var(--plate-col-left) minmax(0, 1fr);
        min-height: 100vh;
        min-height: 100dvh;
      }

      #lux-edit-rail,
      #lux-comments-rail,
      #lux-voice-rail {
        grid-column: 1;
        grid-row: 1 / 3;
        padding: 24px 0 24px 10px;
      }

      .lux-spine-glyph {
        font-size: 120px;
        line-height: 0.84;
      }

      #lux-edit-specimen,
      #lux-comments-editorial,
      #lux-voice-editorial {
        grid-column: 2;
        grid-row: 1;
        padding: 32px 20px 24px var(--plate-pad-x);
      }

      #lux-edit-blocks {
        grid-column: 2;
        grid-row: 2;
        grid-template-rows: 1fr 1fr;
        min-height: 220px;
      }

      .lux-block {
        flex-direction: row;
        align-items: flex-end;
        justify-content: space-between;
        padding: 16px;
        gap: 10px;
      }

      .lux-study {
        order: 2;
        align-self: flex-start;
      }

      .lux-study-hue,
      .lux-study-radius,
      .lux-study-contrast,
      .lux-study-spacing {
        width: 44px;
        height: 44px;
      }

      .lux-study-hue { gap: 4px; }
      .lux-study-spacing { animation-name: lux-spacing-breathe-sm; }
      .lux-space-bar { height: 4px; }

      @keyframes lux-spacing-breathe-sm {
        0%, 100% { gap: 3px; }
        50% { gap: 9px; }
      }

      .lux-block-label {
        font-size: clamp(22px, 5vw, 34px);
      }

      #lux-proof-stage {
        grid-column: 2;
        grid-row: 2;
        border-left: none;
        border-top: 1.5px solid var(--rule);
        padding: 24px 20px 36px var(--plate-pad-x);
      }

      .lux-proof-sweep {
        margin-top: 24px;
      }

      .lux-sweep-rail { right: 8px; }
      .lux-sweep-tick { right: 8px; width: 7px; }
      .lux-sweep-marker { right: 8px; }
      .lux-sweep-line { width: 20px; }
      .lux-sweep-dot { width: 6px; height: 6px; }

      #lux-voice-stage {
        grid-column: 2;
        grid-row: 2;
        height: 320px;
      }
    }

    @media (max-width: 680px) {
      #lux-section-overview {
        height: auto;
        min-height: 100vh;
        min-height: 100dvh;
        overflow: hidden;
      }

      #lux-editorial {
        position: relative;
        top: auto;
        bottom: auto;
        left: auto;
        margin-left: var(--plate-col-left);
        width: 48%;
        min-height: 100vh;
        min-height: 100dvh;
        padding: var(--plate-pad-top) var(--plate-pad-x);
      }

      .lux-plate-nav {
        gap: 14px;
        font-size: 13px;
      }

      .lux-plate-content {
        margin-top: 20px;
        gap: 16px;
      }
    }

    @media (max-width: 540px) {
      #lux-edit-blocks {
        grid-template-columns: 1fr;
      }

      .lux-tag-row {
        gap: 12px;
      }
    }

    @media (max-width: 460px) {
      #lux-editorial {
        margin-left: var(--plate-col-left);
        width: 64%;
        padding: var(--plate-pad-top) var(--plate-pad-x);
      }

      .lux-plate-nav {
        gap: 11px;
        font-size: 12.5px;
      }

      .lux-giant-glyph {
        font-size: 92px;
      }

      .lux-spine-glyph {
        font-size: 84px;
      }

      #lux-edit-specimen,
      #lux-comments-editorial,
      #lux-voice-editorial,
      #lux-proof-stage {
        padding-right: 14px;
      }
    }

    @media (prefers-reduced-motion: reduce) {
      html {
        scroll-behavior: auto;
      }

      .lux-marquee-track,
      .lux-study,
      .lux-study *,
      .lux-study-radius,
      .lux-sweep-marker {
        animation: none !important;
      }

      .lux-arc {
        animation: none !important;
        --arc-pulse: 1;
        opacity: 1;
      }

      #lux-poster,
      #lux-section-overview,
      #lux-section-edit,
      #lux-section-comments,
      #lux-editorial,
      .lux-giant-glyph {
        transition: none;
      }
    }
  </style>
</head>
<body>
  <main id="lux-poster">
    <!-- SECTION 1: OVERVIEW (Full viewport height) -->
    <section id="lux-section-overview" aria-label="LUX overview, live agent workflow, and shortcuts">
      <aside id="lux-scroll-left" aria-hidden="true">
        <div class="lux-marquee-track is-up">
          <div class="lux-marquee-half">
            <span class="lux-giant-glyph">L</span>
            <span class="lux-giant-glyph">L</span>
            <span class="lux-giant-glyph">L</span>
            <span class="lux-giant-glyph is-contrast">L</span>
            <span class="lux-giant-glyph">L</span>
            <span class="lux-giant-glyph">L</span>
            <span class="lux-giant-glyph">L</span>
            <span class="lux-giant-glyph is-contrast">L</span>
            <span class="lux-giant-glyph">L</span>
            <span class="lux-giant-glyph">L</span>
            <span class="lux-giant-glyph">L</span>
            <span class="lux-giant-glyph is-contrast">L</span>
            <span class="lux-giant-glyph">L</span>
            <span class="lux-giant-glyph">L</span>
            <span class="lux-giant-glyph">L</span>
            <span class="lux-giant-glyph is-contrast">L</span>
          </div>
          <div class="lux-marquee-half">
            <span class="lux-giant-glyph">L</span>
            <span class="lux-giant-glyph">L</span>
            <span class="lux-giant-glyph">L</span>
            <span class="lux-giant-glyph is-contrast">L</span>
            <span class="lux-giant-glyph">L</span>
            <span class="lux-giant-glyph">L</span>
            <span class="lux-giant-glyph">L</span>
            <span class="lux-giant-glyph is-contrast">L</span>
            <span class="lux-giant-glyph">L</span>
            <span class="lux-giant-glyph">L</span>
            <span class="lux-giant-glyph">L</span>
            <span class="lux-giant-glyph is-contrast">L</span>
            <span class="lux-giant-glyph">L</span>
            <span class="lux-giant-glyph">L</span>
            <span class="lux-giant-glyph">L</span>
            <span class="lux-giant-glyph is-contrast">L</span>
          </div>
        </div>
      </aside>

      <div id="lux-editorial">
        <nav id="lux-plate-nav" class="lux-plate-nav" aria-label="Demo sections">
          <a class="lux-plate-link is-active" href="#lux-section-overview" aria-current="page">Overview</a>
          <a class="lux-plate-link" href="#lux-section-edit">Edit</a>
          <a class="lux-plate-link" href="#lux-section-comments">Comments</a>
          <a class="lux-plate-link" href="#lux-section-voice">Voice</a>
        </nav>

        <div id="lux-hero">
          <h1 id="lux-hero-title" class="lux-plate-title">
            <span>Live Visual</span>
            <span>Editing.</span>
          </h1>
        </div>

        <div class="lux-plate-content">
          <div class="lux-ed-grid">
            <div id="lux-mode-strip">
              <p class="lux-legend">
                <span>Point at the interface.</span>
                <span class="lux-legend-muted">Preview options live.</span>
                <span>Edit the real code.</span>
              </p>
              <p class="lux-ed-para">
                Every click, pin, and tweak on this page talks directly to your coding agent. Instead of describing layout, spacing, or typography changes in chat, point at the interface itself.
              </p>
            </div>

            <div id="lux-shortcuts" aria-label="LUX keyboard shortcuts">
              <a class="lux-shortcut-item lux-shortcut-link" href="#lux-section-comments">
                <span class="lux-shortcut-key">c</span>
                <span class="lux-shortcut-copy">
                  <span class="lux-shortcut-name">comment pin</span>
                  <span class="lux-shortcut-desc">click element or text</span>
                </span>
              </a>
              <a class="lux-shortcut-item lux-shortcut-link" href="#lux-section-edit">
                <span class="lux-shortcut-key">v</span>
                <span class="lux-shortcut-copy">
                  <span class="lux-shortcut-name">visual edit</span>
                  <span class="lux-shortcut-desc">tweak styles &amp; copy live</span>
                </span>
              </a>
              <a class="lux-shortcut-item lux-shortcut-link" href="#lux-section-voice">
                <span class="lux-shortcut-key">r</span>
                <span class="lux-shortcut-copy">
                  <span class="lux-shortcut-name">voice</span>
                  <span class="lux-shortcut-desc">narrate while clicking</span>
                </span>
              </a>
              <div class="lux-shortcut-item">
                <span class="lux-shortcut-key">d</span>
                <span class="lux-shortcut-copy">
                  <span class="lux-shortcut-name">drawer</span>
                  <span class="lux-shortcut-desc">inspect pending changes</span>
                </span>
              </div>
              <div class="lux-shortcut-item">
                <span class="lux-shortcut-key">&larr;&rarr;</span>
                <span class="lux-shortcut-copy">
                  <span class="lux-shortcut-name">options</span>
                  <span class="lux-shortcut-desc">preview live &middot; ? keys</span>
                </span>
              </div>
            </div>
          </div>

          <p class="lux-callout">
            <span>Direct to your</span>
            <span>source files.</span>
          </p>

          <footer class="lux-bottom-grid">
            <p class="lux-ed-para">
              Compare options directly on the page, reply inside anchored pins, or adjust styles and copy yourself. Scroll down to try each workflow.
            </p>

            <div class="lux-bottom-right">
              <p id="lux-statement">
                <span>Select any element.</span>
                <span>Edit the source directly.</span>
              </p>
            </div>
          </footer>
        </div>
      </div>

      <aside id="lux-scroll-right" aria-hidden="true">
        <div class="lux-marquee-track is-down">
          <div class="lux-marquee-half">
            <span class="lux-giant-glyph">UX</span>
            <span class="lux-giant-glyph">UX</span>
            <span class="lux-giant-glyph">UX</span>
            <span class="lux-giant-glyph is-contrast">UX</span>
            <span class="lux-giant-glyph">UX</span>
            <span class="lux-giant-glyph">UX</span>
            <span class="lux-giant-glyph">UX</span>
            <span class="lux-giant-glyph is-contrast">UX</span>
            <span class="lux-giant-glyph">UX</span>
            <span class="lux-giant-glyph">UX</span>
            <span class="lux-giant-glyph">UX</span>
            <span class="lux-giant-glyph is-contrast">UX</span>
            <span class="lux-giant-glyph">UX</span>
            <span class="lux-giant-glyph">UX</span>
            <span class="lux-giant-glyph">UX</span>
            <span class="lux-giant-glyph is-contrast">UX</span>
          </div>
          <div class="lux-marquee-half">
            <span class="lux-giant-glyph">UX</span>
            <span class="lux-giant-glyph">UX</span>
            <span class="lux-giant-glyph">UX</span>
            <span class="lux-giant-glyph is-contrast">UX</span>
            <span class="lux-giant-glyph">UX</span>
            <span class="lux-giant-glyph">UX</span>
            <span class="lux-giant-glyph">UX</span>
            <span class="lux-giant-glyph is-contrast">UX</span>
            <span class="lux-giant-glyph">UX</span>
            <span class="lux-giant-glyph">UX</span>
            <span class="lux-giant-glyph">UX</span>
            <span class="lux-giant-glyph is-contrast">UX</span>
            <span class="lux-giant-glyph">UX</span>
            <span class="lux-giant-glyph">UX</span>
            <span class="lux-giant-glyph">UX</span>
            <span class="lux-giant-glyph is-contrast">UX</span>
          </div>
        </div>
      </aside>
    </section>

    <!-- SECTION 2: DIRECT VISUAL EDITING (V) -->
    <section id="lux-section-edit" aria-label="Direct visual editing">
      <aside id="lux-edit-rail" aria-hidden="true">
        <div class="lux-spine-glyph">V</div>
      </aside>

      <div id="lux-edit-specimen">
        <div class="lux-edit-intro">
          <h2 id="lux-edit-title" class="lux-plate-title">
            <span>Direct Visual</span>
            <span>Editing.</span>
          </h2>
          <p class="lux-action-lead">
            Press V, then click any color block on the right to edit fill, radius, or spacing live.
          </p>
          <p class="lux-section-note">
            Double-click any heading to rewrite copy inline, or drag rows below to reorder siblings. Your agent receives the exact diff and updates the source.
          </p>
        </div>

        <div class="lux-plate-content">
          <div id="lux-type-stack" aria-label="Reorderable type scale stack">
            <div class="lux-type-row">
              <span class="lux-type-sample is-display">Display</span>
              <span class="lux-type-meta">44px &middot; 800</span>
            </div>
            <div class="lux-type-row">
              <span class="lux-type-sample is-headline">Headline</span>
              <span class="lux-type-meta">28px &middot; 800</span>
            </div>
            <div class="lux-type-row">
              <span class="lux-type-sample is-editorial">Editorial body copy sits cleanly on the grid.</span>
              <span class="lux-type-meta">15px &middot; 600</span>
            </div>
            <div class="lux-type-row">
              <span class="lux-type-sample is-caption">Caption &amp; small notes</span>
              <span class="lux-type-meta">13px &middot; 500</span>
            </div>
          </div>

          <p class="lux-section-foot">
            Every change applies straight to the code while you keep editing.
          </p>
        </div>
      </div>

      <div id="lux-edit-blocks" aria-label="Editable Swiss color blocks">
        <div class="lux-block" id="lux-block-red">
          <div class="lux-study lux-study-hue" aria-hidden="true">
            <span class="lux-hue-bar"></span>
            <span class="lux-hue-bar"></span>
            <span class="lux-hue-bar"></span>
          </div>
          <div class="lux-block-copy">
            <div class="lux-block-label">hue</div>
            <div class="lux-block-note">recolor background live</div>
          </div>
        </div>
        <div class="lux-block" id="lux-block-cobalt">
          <div class="lux-study lux-study-radius" aria-hidden="true"></div>
          <div class="lux-block-copy">
            <div class="lux-block-label">radius</div>
            <div class="lux-block-note">soften sharp corners</div>
          </div>
        </div>
        <div class="lux-block" id="lux-block-ochre">
          <div class="lux-study lux-study-spacing" aria-hidden="true">
            <span class="lux-space-bar"></span>
            <span class="lux-space-bar"></span>
            <span class="lux-space-bar"></span>
            <span class="lux-space-bar"></span>
          </div>
          <div class="lux-block-copy">
            <div class="lux-block-label">spacing</div>
            <div class="lux-block-note">adjust padding &amp; gap</div>
          </div>
        </div>
        <div class="lux-block" id="lux-block-ink">
          <div class="lux-study lux-study-contrast" aria-hidden="true">
            <span class="lux-contrast-plane"></span>
          </div>
          <div class="lux-block-copy">
            <div class="lux-block-label">contrast</div>
            <div class="lux-block-note">tune ink &amp; shadow</div>
          </div>
        </div>
      </div>
    </section>

    <!-- SECTION 3: ANCHORED COMMENTS (C) -->
    <section id="lux-section-comments" aria-label="Anchored comments and multi-target pins">
      <aside id="lux-comments-rail" aria-hidden="true">
        <div class="lux-spine-glyph">C</div>
        <div class="lux-proof-sweep">
          <span class="lux-sweep-rail"></span>
          <span class="lux-sweep-tick is-top"></span>
          <span class="lux-sweep-tick is-mid"></span>
          <span class="lux-sweep-tick is-bot"></span>
          <div class="lux-sweep-marker">
            <span class="lux-sweep-line"></span>
            <span class="lux-sweep-dot"></span>
          </div>
        </div>
      </aside>

      <div id="lux-comments-editorial">
        <div class="lux-comments-intro-block">
          <h2 id="lux-comments-title" class="lux-plate-title">
            <span>Anchored</span>
            <span>Feedback.</span>
          </h2>
          <p class="lux-action-lead">
            Press C, then click a block, highlight words, or Shift+click columns on the right.
          </p>
          <p class="lux-section-note">
            Every note opens a live thread with your agent, anchored right to the element and line in source.
          </p>
        </div>

        <p class="lux-section-foot">
          Pins stay attached across reloads until resolved.
        </p>
      </div>

      <div id="lux-proof-stage" aria-label="Comment targets proof sheet">
        <div class="lux-proof-grid">
          <div class="lux-proof-band">
            <div class="lux-proof-kicker">
              <span class="lux-proof-label">Element Pin</span>
              <span class="lux-proof-hint">Press C and click the block.</span>
            </div>
            <div id="lux-proof-element">
              Ask for a calmer border weight, a tighter headline measure, or an alternate alignment without naming CSS selectors in chat.
            </div>
          </div>

          <div class="lux-proof-band">
            <div class="lux-proof-kicker">
              <span class="lux-proof-label">Text Selection</span>
              <span class="lux-proof-hint">Highlight words in Comment mode.</span>
            </div>
            <p id="lux-proof-text">
              When copy feels stiff or too long, drag across the exact phrase in this paragraph while Comment mode is active. Your agent receives both the highlighted excerpt and the surrounding element, so edits land right where you pointed.
            </p>
          </div>

          <div class="lux-proof-band">
            <div class="lux-proof-kicker">
              <span class="lux-proof-label">Multi-Target Pin</span>
              <span class="lux-proof-hint">Hold Shift and click all three columns.</span>
            </div>
            <div class="lux-tag-row" id="lux-proof-linked">
              <div class="lux-tag-tile" id="lux-tag-a">
                <span class="lux-tag-name">Spacing</span>
                <span class="lux-tag-detail">24px grid</span>
              </div>
              <div class="lux-tag-tile" id="lux-tag-b">
                <span class="lux-tag-name">Weight</span>
                <span class="lux-tag-detail">800 display</span>
              </div>
              <div class="lux-tag-tile" id="lux-tag-c">
                <span class="lux-tag-name">Contrast</span>
                <span class="lux-tag-detail">14:1 ink</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>

    <!-- SECTION 4: VOICE & BATCH (R / D) - Dark Charcoal Finale -->
    <section id="lux-section-voice" aria-label="Voice walkthrough and batch review">
      <aside id="lux-voice-rail" aria-hidden="true">
        <div class="lux-spine-glyph">R</div>
      </aside>

      <div id="lux-voice-editorial">
        <div class="lux-voice-intro">
          <h2 id="lux-voice-title" class="lux-plate-title">
            <span>Speak While</span>
            <span>You Point.</span>
          </h2>
          <p class="lux-action-lead">
            Press R and speak while clicking T1, T2, or T3 below to record a walkthrough.
          </p>
          <p class="lux-section-note">
            Toggle Live / Batch inside the drawer (D) to queue edits into one review pass.
          </p>
        </div>

        <div class="lux-plate-content">
          <div id="lux-voice-targets" aria-label="Voice walkthrough targets">
            <div class="lux-voice-row" id="lux-voice-t1">
              <span class="lux-voice-code">T1</span>
              <span class="lux-voice-name">Headline Scale</span>
              <span class="lux-voice-meta">click while speaking</span>
            </div>
            <div class="lux-voice-row" id="lux-voice-t2">
              <span class="lux-voice-code">T2</span>
              <span class="lux-voice-name">Arc Palette</span>
              <span class="lux-voice-meta">recolor bands together</span>
            </div>
            <div class="lux-voice-row" id="lux-voice-t3">
              <span class="lux-voice-code">T3</span>
              <span class="lux-voice-name">Batch Queue</span>
              <span class="lux-voice-meta">press D to inspect</span>
            </div>
          </div>

          <p class="lux-section-foot">
            Press R again to finish recording and send the transcript to your agent.
          </p>
        </div>
      </div>

      <div id="lux-voice-stage" aria-hidden="true">
        <svg id="lux-musica-arcs" viewBox="0 0 605 900" preserveAspectRatio="xMaxYMax meet">
          <g fill="none" stroke-linecap="butt">
            <circle class="lux-arc" cx="610" cy="870" r="540" stroke="#2563eb" style="--w: 42px; animation-delay: 3.6s;" />
            <circle class="lux-arc" cx="610" cy="870" r="470" stroke="#f1efe9" style="--w: 30px; animation-delay: 3.15s;" />
            <circle class="lux-arc" cx="610" cy="870" r="410" stroke="#e32619" style="--w: 46px; animation-delay: 2.7s;" />
            <circle class="lux-arc" cx="610" cy="870" r="340" stroke="#f1efe9" style="--w: 20px; animation-delay: 2.25s;" />
            <circle class="lux-arc" cx="610" cy="870" r="286" stroke="#303340" style="--w: 40px; animation-delay: 1.8s;" />
            <circle class="lux-arc" cx="610" cy="870" r="222" stroke="#e32619" style="--w: 34px; animation-delay: 1.35s;" />
            <circle class="lux-arc" cx="610" cy="870" r="164" stroke="#2563eb" style="--w: 28px; animation-delay: 0.9s;" />
            <circle class="lux-arc" cx="610" cy="870" r="112" stroke="#f1efe9" style="--w: 22px; animation-delay: 0.45s;" />
            <circle class="lux-arc" cx="610" cy="870" r="66" stroke="#e32619" style="--w: 20px; animation-delay: 0s;" />
          </g>
        </svg>
      </div>
    </section>
  </main>
  <script>
    (() => {
      const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
      if (reduced.matches) return;
      const sections = [
        'lux-section-overview',
        'lux-section-edit',
        'lux-section-comments',
        'lux-section-voice',
      ].map((id) => document.getElementById(id)).filter(Boolean);
      if (!sections.length) return;

      let timer = null;
      let raf = null;

      const cancel = () => {
        if (timer) { clearTimeout(timer); timer = null; }
        if (raf) { cancelAnimationFrame(raf); raf = null; }
      };

      const settle = () => {
        if (reduced.matches) return;
        const active = document.activeElement;
        if (active && active.isContentEditable) return;
        const sel = window.getSelection();
        if (sel && sel.toString().length > 0) return;

        const y = window.scrollY;
        const threshold = Math.min(120, window.innerHeight * 0.14);
        let targetY = null;
        let best = Infinity;

        for (const el of sections) {
          const top = el.getBoundingClientRect().top + y;
          const dist = Math.abs(top - y);
          if (dist < best) {
            best = dist;
            targetY = top;
          }
        }

        if (targetY === null || best <= 2 || best > threshold) return;

        const startY = y;
        const delta = targetY - startY;
        const duration = 680;
        const startTime = performance.now();

        const step = (now) => {
          const t = Math.min(1, (now - startTime) / duration);
          const eased = 1 - Math.pow(1 - t, 4);
          window.scrollTo({ top: startY + delta * eased, behavior: 'instant' });
          if (t < 1) {
            raf = requestAnimationFrame(step);
          } else {
            raf = null;
          }
        };

        raf = requestAnimationFrame(step);
      };

      const onScroll = () => {
        if (raf) return;
        if (timer) clearTimeout(timer);
        timer = setTimeout(() => {
          timer = null;
          settle();
        }, 240);
      };

      window.addEventListener('scroll', onScroll, { passive: true });
      for (const evt of ['wheel', 'touchstart', 'pointerdown', 'keydown']) {
        window.addEventListener(evt, cancel, { passive: true });
      }
    })();
  </script>
</body>
</html>
`;
}
