import fs from 'node:fs';
import path from 'node:path';
import { SERVER_METADATA_DIR } from '@visual-edit/core';
import { EventStore } from '@visual-edit/server';
import { DEMO_HTML_CONTENT } from './demo-template.js';

export interface PrepareDemoResult {
  demoDir: string;
  demoHtmlPath: string;
  created: boolean;
  reset: boolean;
}

/**
 * Prepares `.visual-edit/demo/index.html` inside `rootDir` so `/lux explain lux`
 * always launches a clean, editable local sandbox without polluting git-tracked files.
 */
export function prepareDemoWorkspace(
  rootDir: string = process.cwd(),
  options?: { reset?: boolean }
): PrepareDemoResult {
  const absRoot = path.resolve(rootDir);
  const store = EventStore.getInstance(absRoot);
  const demoDir = path.join(absRoot, SERVER_METADATA_DIR, 'demo');
  const demoHtmlPath = path.join(demoDir, 'index.html');

  fs.mkdirSync(demoDir, { recursive: true });

  const existed = fs.existsSync(demoHtmlPath);
  const shouldReset = Boolean(options?.reset);

  if (!existed || shouldReset) {
    fs.writeFileSync(demoHtmlPath, DEMO_HTML_CONTENT, 'utf-8');
  }

  if (shouldReset) {
    for (const thread of store.getCommentThreads()) {
      if (thread.author === 'agent') {
        store.resolveCommentThread(thread.id);
      }
    }
    for (const vs of store.getVariantSets('#diagram-canvas')) {
      if (vs.status === 'pending' || vs.status === 'decided') {
        store.deleteVariantSet(vs.id);
      }
    }
  }

  return {
    demoDir,
    demoHtmlPath,
    created: !existed,
    reset: shouldReset,
  };
}
