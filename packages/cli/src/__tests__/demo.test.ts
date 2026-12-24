import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { API_ROUTES } from '@visual-edit/core';
import { VisualEditServer } from '@visual-edit/server';
import { renderDemoHtml } from '../demo-template.js';
import { prepareDemoWorkspace } from '../demo.js';

describe('lux demo template, workspace, and server integration', () => {
  let tempRoot: string;

  beforeEach(() => {
    tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'lux-demo-test-'));
  });

  afterEach(() => {
    fs.rmSync(tempRoot, { recursive: true, force: true });
  });

  it('renders a single self-contained scrollable Swiss exhibition poster with all 4 sections and animations', () => {
    const html = renderDemoHtml();

    expect(html).toContain('<!DOCTYPE html>');
    expect(html).toContain(':root');
    expect(html).toContain('--paper');
    expect(html).toContain('--accent');
    expect(html).toContain('--scroll-duration');
    expect(html).toContain('--plate-title-size');
    expect(html).toContain('--plate-title-gap');
    expect(html).toContain('100dvh');
    expect(html).not.toContain('scroll-snap-type');
    expect(html).toContain("behavior: 'instant'");
    expect(html).toContain('lux-scroll-up');
    expect(html).toContain('lux-scroll-down');
    expect(html).toContain('Point at the interface.');

    for (const id of [
      'lux-poster',
      'lux-section-overview',
      'lux-section-edit',
      'lux-section-comments',
      'lux-section-voice',
      'lux-plate-nav',
      'lux-scroll-left',
      'lux-scroll-right',
      'lux-editorial',
      'lux-hero',
      'lux-hero-title',
      'lux-edit-title',
      'lux-comments-title',
      'lux-voice-title',
      'lux-mode-strip',
      'lux-shortcuts',
      'lux-statement',
      'lux-edit-blocks',
      'lux-proof-stage',
      'lux-voice-targets',
      'lux-musica-arcs',
    ]) {
      expect(html).toContain(`id="${id}"`);
    }

    // Smooth in-page anchor links in both nav and shortcut index
    for (const href of [
      'href="#lux-section-overview"',
      'href="#lux-section-edit"',
      'href="#lux-section-comments"',
      'href="#lux-section-voice"',
    ]) {
      expect(html).toContain(href);
    }

    // Self-contained, zero external CDNs, zero em dashes, zero UI smells
    expect(html).not.toMatch(/<script[^>]+src=["']https?:\/\//i);
    expect(html).not.toMatch(/<link[^>]+href=["']https?:\/\//i);
    expect(html).not.toContain('—');
    expect(html).not.toContain('&mdash;');
    expect(html).not.toContain('01 / A');
    expect(html).not.toContain('INDEX &middot; METADATA');
    expect(html).not.toContain('linear-gradient(90deg');
    expect(html).not.toContain('border-left: 4px');
    expect(html).not.toContain('lux-plate-bar');

    // Motivated animations (1A, 2A, 3B) and reduced-motion support
    expect(html).toContain('lux-study-hue');
    expect(html).toContain('lux-study-radius');
    expect(html).toContain('lux-study-spacing');
    expect(html).toContain('lux-study-contrast');
    expect(html).toContain('lux-proof-sweep');
    expect(html).toContain('lux-proof-scan');
    expect(html).toContain('lux-acoustic-ripple');
    expect(html).toContain('prefers-reduced-motion: reduce');
  });

  it('creates .visual-edit/demo/index.html, preserves manual edits, and removes legacy files on reset', () => {
    const first = prepareDemoWorkspace(tempRoot);
    expect(first.created).toBe(true);
    expect(first.reset).toBe(false);
    expect(first.demoFiles).toEqual([first.demoFile]);
    expect(fs.existsSync(first.demoFile)).toBe(true);
    expect(fs.readFileSync(first.demoFile, 'utf-8')).toBe(renderDemoHtml());

    const editedHtml = renderDemoHtml().replace('Point at the interface.', 'Custom edited legend.');
    fs.writeFileSync(first.demoFile, editedHtml, 'utf-8');
    fs.writeFileSync(path.join(first.demoDir, 'edit.html'), '<html>legacy</html>', 'utf-8');

    const second = prepareDemoWorkspace(tempRoot);
    expect(second.created).toBe(false);
    expect(second.reset).toBe(false);
    expect(fs.readFileSync(second.demoFile, 'utf-8')).toContain('Custom edited legend.');

    const resetRun = prepareDemoWorkspace(tempRoot, { reset: true });
    expect(resetRun.created).toBe(false);
    expect(resetRun.reset).toBe(true);
    expect(fs.readFileSync(resetRun.demoFile, 'utf-8')).toBe(renderDemoHtml());
    expect(fs.existsSync(path.join(resetRun.demoDir, 'edit.html'))).toBe(false);
  });

  it('serves the scrollable demo via VisualEditServer in live mode and accepts seeded variants & agent pins', async () => {
    const workspace = prepareDemoWorkspace(tempRoot);
    const server = new VisualEditServer({
      target: workspace.demoDir,
      port: 0,
      host: '127.0.0.1',
      rootDir: tempRoot,
      defaultReviewMode: 'live',
    });

    try {
      const reviewUrl = await server.listen();

      const res = await fetch(`${reviewUrl}/`);
      expect(res.status).toBe(200);
      const body = await res.text();
      expect(body).toContain('<script type="module" src="/__visual_edit__/overlay.js"></script>');
      expect(body).toContain('id="lux-section-overview"');
      expect(body).toContain('id="lux-section-edit"');
      expect(body).toContain('id="lux-section-comments"');
      expect(body).toContain('id="lux-section-voice"');

      const statusRes = await fetch(`${reviewUrl}${API_ROUTES.STATUS}`);
      expect(statusRes.status).toBe(200);
      const statusData = (await statusRes.json()) as { reviewMode?: string };
      expect(statusData.reviewMode).toBe('live');

      const variantRes = await fetch(`${reviewUrl}${API_ROUTES.VARIANTS}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'propose',
          targetSelector: '#lux-poster',
          label: 'Poster Edition',
          variants: [
            {
              id: 'v_noir',
              name: 'Noir Edition',
              rationale: 'High-contrast charcoal paper.',
              styles: { '--paper': '#121318', '--ink': '#f2f0ea' },
            },
            {
              id: 'v_cyanotype',
              name: 'Cyanotype Proof',
              rationale: 'Deep navy architectural blueprint wash.',
              styles: { '--paper': '#e9f0f7', '--ink': '#0f2544' },
            },
          ],
        }),
      });
      expect(variantRes.status).toBe(200);
      const variantData = (await variantRes.json()) as { variantSet?: { id?: string } };
      expect(variantData.variantSet?.id).toBeTruthy();

      const commentRes = await fetch(`${reviewUrl}${API_ROUTES.COMMENTS}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'create',
          targetSelector: '#lux-shortcuts',
          pathname: '/',
          message: 'Try clicking options or scrolling down to edit blocks.',
          open: false,
        }),
      });
      expect(commentRes.status).toBe(200);
      const commentData = (await commentRes.json()) as { annotation?: { id?: string; author?: string } };
      expect(commentData.annotation?.id).toBeTruthy();
      expect(commentData.annotation?.author).toBe('agent');
    } finally {
      await server.close();
    }
  });
});
