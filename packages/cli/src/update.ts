import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { checkForUpdates, UpdateCheckResult } from '@visual-edit/core';
import { runInit } from './init.js';

export interface UpdateOptions {
  check?: boolean;
  force?: boolean;
  autoUpdate?: boolean;
  logger?: (msg: string) => void;
  currentVersion?: string;
  execCommand?: (cmd: string, args: string[]) => void;
}

export async function runUpdate(options: UpdateOptions = {}): Promise<UpdateCheckResult> {
  const log = options.logger || console.log;
  const execCommand =
    options.execCommand ||
    ((cmd: string, args: string[]) =>
      execFileSync(cmd, args, { stdio: 'inherit', shell: process.platform === 'win32' }));

  let currentVersion = options.currentVersion || '0.13.0';
  if (!options.currentVersion) {
    try {
      const pkg = JSON.parse(
        fs.readFileSync(new URL('../package.json', import.meta.url), 'utf-8')
      );
      currentVersion = pkg.version || currentVersion;
    } catch {
      // Fall back to default version when package.json cannot be read.
    }
  }

  log('\nChecking for updates to lux-edit...');
  const result = await checkForUpdates(currentVersion, { force: true });
  const displayCurrent = result.currentVersion || currentVersion;

  if (options.check) {
    if (result.updateAvailable) {
      log(`\nUpdate available: v${displayCurrent} → v${result.latestVersion}`);
      log(`Changelog:        ${result.changelogUrl}`);
      log(`Run 'lux update' to upgrade automatically.\n`);
    } else {
      log(`\n[ok] lux-edit is up to date (v${displayCurrent})\n`);
    }
    return result;
  }

  if (!result.updateAvailable && !options.force) {
    log(`\n[ok] lux-edit is already up to date (v${displayCurrent})`);
    log('\nRefreshing agent skills and MCP settings to ensure latest configs...');
    try {
      await runInit({ yes: true, global: true, autoUpdate: options.autoUpdate, logger: log });
      log('[ok] Agent skills and MCP settings are up to date.\n');
    } catch (err: unknown) {
      log(`Note: Skill refresh skipped: ${err instanceof Error ? err.message : String(err)}\n`);
    }
    return result;
  }

  log(`\nFound newer version: v${result.latestVersion} (currently installed: v${displayCurrent})`);
  log(`Changelog: ${result.changelogUrl}\n`);

  // 1. Try upgrading the global package
  let globalInstallSucceeded = false;
  try {
    log('Upgrading lux-edit via npm...');
    execCommand('npm', ['install', '-g', 'lux-edit@latest']);
    globalInstallSucceeded = true;
    log('[ok] Successfully upgraded global lux-edit package');
  } catch (err: unknown) {
    log(`Note: Global npm install skipped or not run as root (${err instanceof Error ? err.message : String(err)})`);
    log('If you run lux via npx, the new version will be used automatically on next run.');
  }

  // 2. Re-sync agent skills, MCP configs, and hooks using the newly installed CLI templates
  log('\nRe-syncing agent skills and MCP configurations with latest templates...');
  const initArgs = ['init', '--yes', '--global', ...(options.autoUpdate ? ['--auto-update'] : [])];
  let refreshedViaNewCli = false;

  if (globalInstallSucceeded) {
    try {
      execCommand('lux', initArgs);
      refreshedViaNewCli = true;
    } catch {
      // Fall back to npx if `lux` is unavailable or shadowed.
    }
  }

  if (!refreshedViaNewCli) {
    try {
      execCommand('npx', ['-y', 'lux-edit@latest', ...initArgs]);
      refreshedViaNewCli = true;
    } catch {
      // Fall back to in-process runInit if spawning npx fails.
    }
  }

  if (refreshedViaNewCli) {
    log('[ok] Refreshed agent skills and MCP settings');
  } else {
    try {
      await runInit({ yes: true, global: true, autoUpdate: options.autoUpdate, logger: log });
      log('[ok] Refreshed agent skills and MCP settings');
    } catch (err: unknown) {
      log(`Warning: Failed to refresh agent skills: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  log('\n[ok] Update complete! Run `lux` to start visual editing.\n');
  return result;
}
