import { describe, it, expect, vi, beforeEach } from 'vitest';
import * as core from '@visual-edit/core';
import * as init from '../init.js';
import { runUpdate } from '../update.js';

describe('lux update command', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('runs update check without modifying anything when check: true', async () => {
    vi.spyOn(core, 'checkForUpdates').mockResolvedValueOnce({
      updateAvailable: true,
      currentVersion: '0.13.0',
      latestVersion: '0.14.0',
      changelogUrl: 'https://github.com/David-Sat/lux-edit/releases/tag/lux-edit-v0.14.0',
    });

    const initSpy = vi.spyOn(init, 'runInit');
    const logs: string[] = [];

    const res = await runUpdate({
      check: true,
      currentVersion: '0.13.0',
      logger: (msg) => logs.push(msg),
    });

    expect(res.updateAvailable).toBe(true);
    expect(res.latestVersion).toBe('0.14.0');
    expect(initSpy).not.toHaveBeenCalled();
    expect(logs.some((l) => l.includes('Update available: v0.13.0 → v0.14.0'))).toBe(true);
  });

  it('reports when already up to date and refreshes agent skills', async () => {
    vi.spyOn(core, 'checkForUpdates').mockResolvedValueOnce({
      updateAvailable: false,
      currentVersion: '0.13.0',
      latestVersion: '0.13.0',
      changelogUrl: 'https://github.com/David-Sat/lux-edit/releases',
    });

    const initSpy = vi.spyOn(init, 'runInit').mockResolvedValueOnce(undefined as any);
    const logs: string[] = [];

    const res = await runUpdate({
      check: false,
      logger: (msg) => logs.push(msg),
    });

    expect(res.updateAvailable).toBe(false);
    expect(initSpy).toHaveBeenCalled();
    expect(logs.some((l) => l.includes('already up to date'))).toBe(true);
  });

  it('spawns the newly installed global lux binary for init after upgrading', async () => {
    vi.spyOn(core, 'checkForUpdates').mockResolvedValueOnce({
      updateAvailable: true,
      currentVersion: '0.20.0',
      latestVersion: '0.21.0',
      changelogUrl: 'https://github.com/David-Sat/lux-edit/releases/tag/lux-edit-v0.21.0',
    });

    const initSpy = vi.spyOn(init, 'runInit');
    const calls: Array<{ cmd: string; args: string[] }> = [];

    const res = await runUpdate({
      autoUpdate: true,
      currentVersion: '0.20.0',
      logger: () => {},
      execCommand: (cmd, args) => {
        calls.push({ cmd, args });
      },
    });

    expect(res.updateAvailable).toBe(true);
    expect(calls).toEqual([
      { cmd: 'npm', args: ['install', '-g', 'lux-edit@latest'] },
      { cmd: 'lux', args: ['init', '--yes', '--global', '--auto-update'] },
    ]);
    expect(initSpy).not.toHaveBeenCalled();
  });

  it('falls back to npx lux-edit@latest init when global npm install fails', async () => {
    vi.spyOn(core, 'checkForUpdates').mockResolvedValueOnce({
      updateAvailable: true,
      currentVersion: '0.20.0',
      latestVersion: '0.21.0',
      changelogUrl: 'https://github.com/David-Sat/lux-edit/releases/tag/lux-edit-v0.21.0',
    });

    const initSpy = vi.spyOn(init, 'runInit');
    const calls: Array<{ cmd: string; args: string[] }> = [];

    await runUpdate({
      currentVersion: '0.20.0',
      logger: () => {},
      execCommand: (cmd, args) => {
        calls.push({ cmd, args });
        if (cmd === 'npm') {
          throw new Error('EACCES');
        }
      },
    });

    expect(calls).toEqual([
      { cmd: 'npm', args: ['install', '-g', 'lux-edit@latest'] },
      { cmd: 'npx', args: ['-y', 'lux-edit@latest', 'init', '--yes', '--global'] },
    ]);
    expect(initSpy).not.toHaveBeenCalled();
  });

  it('falls back to in-process runInit if spawning both lux and npx fails', async () => {
    vi.spyOn(core, 'checkForUpdates').mockResolvedValueOnce({
      updateAvailable: true,
      currentVersion: '0.20.0',
      latestVersion: '0.21.0',
      changelogUrl: 'https://github.com/David-Sat/lux-edit/releases/tag/lux-edit-v0.21.0',
    });

    const initSpy = vi.spyOn(init, 'runInit').mockResolvedValueOnce(undefined as any);
    const logs: string[] = [];

    await runUpdate({
      currentVersion: '0.20.0',
      logger: (msg) => logs.push(msg),
      execCommand: () => {
        throw new Error('offline');
      },
    });

    expect(initSpy).toHaveBeenCalledWith(
      expect.objectContaining({ yes: true, global: true })
    );
    expect(logs.some((l) => l.includes('Refreshed agent skills and MCP settings'))).toBe(true);
  });
});
