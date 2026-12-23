import fs from 'node:fs';
import path from 'node:path';
import { SERVER_METADATA_DIR } from '@visual-edit/core';
import { VisualEditServer } from '@visual-edit/server';
import { renderDemoHtml } from './demo-template.js';

export const DEMO_DIR_NAME = 'demo';
export const DEMO_FILE_NAME = 'index.html';

const LEGACY_DEMO_FILES = ['edit.html', 'comments.html', 'voice.html'];

export interface DemoWorkspaceResult {
  demoDir: string;
  demoFile: string;
  demoFiles: string[];
  created: boolean;
  reset: boolean;
}

/**
 * Ensures the single-page scrollable Swiss exhibition demo file exists under
 * `.visual-edit/demo/index.html`. Preserves existing edits unless `reset` is true.
 */
export function prepareDemoWorkspace(
  rootDir: string,
  options: { reset?: boolean } = {}
): DemoWorkspaceResult {
  const resolvedRoot = path.resolve(rootDir);
  const demoDir = path.join(resolvedRoot, SERVER_METADATA_DIR, DEMO_DIR_NAME);
  const demoFile = path.join(demoDir, DEMO_FILE_NAME);
  const indexExisted = fs.existsSync(demoFile);

  fs.mkdirSync(demoDir, { recursive: true });
  if (!indexExisted || Boolean(options.reset)) {
    fs.writeFileSync(demoFile, renderDemoHtml(), 'utf-8');
  }
  if (options.reset) {
    for (const legacyFile of LEGACY_DEMO_FILES) {
      fs.rmSync(path.join(demoDir, legacyFile), { force: true });
    }
  }

  return {
    demoDir,
    demoFile,
    demoFiles: [demoFile],
    created: !indexExisted,
    reset: indexExisted && Boolean(options.reset),
  };
}

export interface DemoCommandOptions {
  port: number;
  host: string;
  root: string;
  basePath: string;
  reset: boolean;
  batch: boolean;
}

/**
 * Starts a `VisualEditServer` serving `.visual-edit/demo/index.html` in Live Mode by default.
 */
export async function runDemoCommand(options: DemoCommandOptions): Promise<void> {
  const workspace = prepareDemoWorkspace(options.root, { reset: options.reset });
  const reviewMode = options.batch ? 'batch' : 'live';

  const server = new VisualEditServer({
    target: workspace.demoDir,
    port: options.port,
    host: options.host,
    rootDir: options.root,
    basePath: options.basePath,
    defaultReviewMode: reviewMode,
  });

  const cleanup = async () => {
    const forceTimer = setTimeout(() => process.exit(0), 1000);
    forceTimer.unref();
    try {
      await server.close();
    } catch {
      // Ignore shutdown errors so signal handler exits cleanly.
    }
    process.exit(0);
  };
  process.once('SIGINT', cleanup);
  process.once('SIGTERM', cleanup);

  try {
    const reviewUrl = await server.listen();
    console.log('\nlux-edit demo');
    console.log(`Review URL:  ${reviewUrl}`);
    console.log(`Demo file:   ${workspace.demoFile}`);
    console.log(`Mode:        ${reviewMode}`);
    if (options.basePath) {
      console.log(`Base Path:   ${options.basePath}`);
    }
    console.log('\nPress Ctrl+C to stop.\n');
  } catch (err: unknown) {
    console.error('Failed to start lux demo server:', err instanceof Error ? err.message : String(err));
    process.exit(1);
  }
}
