import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { EventStore } from '@visual-edit/server';
import { prepareDemoWorkspace } from '../demo.js';
import { DEMO_BEAT2_CANVAS_INNER_HTML } from '../demo-template.js';

describe('prepareDemoWorkspace', () => {
  let rootDir: string;

  beforeEach(() => {
    rootDir = path.join(os.tmpdir(), `lux-demo-cli-test-${Date.now()}`);
    fs.mkdirSync(rootDir, { recursive: true });
  });

  afterEach(() => {
    fs.rmSync(rootDir, { recursive: true, force: true });
  });

  it('creates .visual-edit/demo/index.html, preserves edits without --reset, and cleans agent pins/variants on --reset', () => {
    const first = prepareDemoWorkspace(rootDir);
    expect(first.created).toBe(true);
    expect(first.reset).toBe(false);
    expect(fs.existsSync(first.demoHtmlPath)).toBe(true);

    const html = fs.readFileSync(first.demoHtmlPath, 'utf-8');
    expect(html).toContain('id="diagram-stage"');
    expect(html).toContain('id="diagram-canvas"');
    expect(html).toContain('id="hero-title"');
    expect(html).toContain('@media (prefers-color-scheme: dark)');
    expect(DEMO_BEAT2_CANVAS_INNER_HTML).toContain('id="diagram-trust-bar"');

    // Simulate user/agent modification plus active demo pin & variant set
    fs.writeFileSync(first.demoHtmlPath, '<html><body>Modified</body></html>', 'utf-8');
    const store = EventStore.getInstance(rootDir);
    const createdPin = store.createAgentComment({
      targetSelector: '#node-lux',
      message: 'Welcome!',
      open: true,
    });
    expect(createdPin.ok).toBe(true);
    store.proposeVariants({
      targetSelector: '#diagram-canvas',
      variants: [
        { name: 'Studio Glass', rationale: 'Light', classes: { add: ['theme-studio'] } },
      ],
    });

    // Without --reset, existing modified HTML stays untouched
    const second = prepareDemoWorkspace(rootDir);
    expect(second.created).toBe(false);
    expect(fs.readFileSync(second.demoHtmlPath, 'utf-8')).toBe('<html><body>Modified</body></html>');

    // With --reset, restores template and resolves agent demo pins + canvas variants
    const resetRes = prepareDemoWorkspace(rootDir, { reset: true });
    expect(resetRes.reset).toBe(true);
    const restored = fs.readFileSync(resetRes.demoHtmlPath, 'utf-8');
    expect(restored).toContain('Edit your UI where it lives.');
    expect(store.getCommentThreads().some((t) => t.id === createdPin.annotation?.id)).toBe(false);
    expect(store.getVariantSets('#diagram-canvas').filter((s) => s.status === 'pending')).toHaveLength(0);
  });
});
