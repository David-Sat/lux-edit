import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { createVisualEditMcpServer } from '../server.js';
import { EventStore, VisualEditServer } from '@visual-edit/server';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import path from 'node:path';
import fs from 'node:fs';
import http from 'node:http';

describe('MCP Server Tools & Prompts', () => {
  const testDir = path.resolve(process.cwd(), '.test-mcp-store');
  let client: Client;
  let eventStore: EventStore;

  beforeAll(async () => {
    if (fs.existsSync(testDir)) {
      fs.rmSync(testDir, { recursive: true, force: true });
    }

    eventStore = EventStore.getInstance(testDir);
    eventStore.saveBatch({
      id: 'mcp_test_batch_1',
      timestamp: Date.now(),
      route: '/pricing',
      status: 'submitted',
      userPrompt: 'Make the Pro tier card highlighted in violet',
      primarySource: {
        fileName: 'src/components/PricingCard.tsx',
        lineNumber: 22,
        componentName: 'PricingCard',
        selector: '#pricing-card-pro',
        tag: 'div',
      },
      mutations: [
        {
          id: 'mut_1',
          type: 'STYLE_CHANGE',
          targetSelector: '#pricing-card-pro',
          property: 'background-color',
          before: '#1e293b',
          after: '#6366f1',
          tailwindSuggestion: 'bg-indigo-500',
        },
      ],
    });

    const mcpServer = createVisualEditMcpServer(testDir);
    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();

    client = new Client({ name: 'test-agent', version: '1.0.0' });

    await Promise.all([
      client.connect(clientTransport),
      mcpServer.connect(serverTransport),
    ]);
  });

  afterAll(async () => {
    if (fs.existsSync(testDir)) {
      fs.rmSync(testDir, { recursive: true, force: true });
    }
  });

  it('retrieves active pending review instantly via lux_get_pending_review', async () => {
    const res = await client.callTool({
      name: 'lux_get_pending_review',
      arguments: {},
    });

    expect(res.content).toBeDefined();
    const textContent = (res.content as any)[0].text;
    expect(textContent).toContain('Visual review and comments');
    expect(textContent).toContain('mcp_test_batch_1');
    expect(textContent).toContain('src/components/PricingCard.tsx:22');
    expect(textContent).toContain('bg-indigo-500');
    // Token efficiency: omits raw JSON dump by default
    expect(textContent).not.toContain('### Raw payload:');

    // Opt-in raw JSON payload
    const rawRes = await client.callTool({
      name: 'lux_get_pending_review',
      arguments: { includeRawJson: true },
    });
    const rawText = (rawRes.content as any)[0].text;
    expect(rawText).toContain('### Raw payload:');
  });

  it('retrieves active comments via alias lux_get_comments', async () => {
    const res = await client.callTool({
      name: 'lux_get_comments',
      arguments: {},
    });

    expect(res.content).toBeDefined();
    const textContent = (res.content as any)[0].text;
    expect(textContent).toContain('Visual review and comments');
    expect(textContent).toContain('mcp_test_batch_1');
  });

  it('retrieves pending review from a specific workspaceDir', async () => {
    const customDir = path.resolve(process.cwd(), '.test-mcp-store-custom');
    if (fs.existsSync(customDir)) {
      fs.rmSync(customDir, { recursive: true, force: true });
    }
    const customStore = EventStore.getInstance(customDir);
    customStore.saveBatch({
      id: 'custom_workspace_batch_99',
      timestamp: Date.now(),
      route: '/custom',
      status: 'submitted',
      userPrompt: 'Custom workspace prompt',
      mutations: [
        {
          id: 'mut_custom',
          type: 'STYLE_CHANGE',
          targetSelector: '#custom-el',
          property: 'color',
          before: '#000',
          after: '#fff',
        },
      ],
    });

    const res = await client.callTool({
      name: 'lux_get_pending_review',
      arguments: {
        workspaceDir: customDir,
      },
    });

    expect(res.content).toBeDefined();
    const textContent = (res.content as any)[0].text;
    expect(textContent).toContain('custom_workspace_batch_99');
    expect(textContent).toContain('#custom-el');

    fs.rmSync(customDir, { recursive: true, force: true });
  });

  it('lists visual edit sessions via lux_list_sessions tool', async () => {
    const res = await client.callTool({
      name: 'lux_list_sessions',
      arguments: {},
    });

    expect(res.content).toBeDefined();
    const textContent = (res.content as any)[0].text;
    const parsed = JSON.parse(textContent);
    expect(parsed.length).toBeGreaterThanOrEqual(1);
    expect(parsed[0].id).toBe('mcp_test_batch_1');
    expect(parsed[0].userPrompt).toBe('Make the Pro tier card highlighted in violet');
  });

  it('retrieves voice review walkthroughs with inline targets via lux_get_pending_review', async () => {
    const voiceDir = path.resolve(process.cwd(), '.test-mcp-store-voice');
    if (fs.existsSync(voiceDir)) {
      fs.rmSync(voiceDir, { recursive: true, force: true });
    }
    const voiceStore = EventStore.getInstance(voiceDir);
    voiceStore.saveBatch({
      id: 'voice_session_42',
      timestamp: Date.now(),
      route: '/',
      status: 'submitted',
      mutations: [],
      voiceReviews: [
        {
          id: 'v_rec_1',
          timestamp: Date.now(),
          durationMs: 8500,
          transcript: 'Here the font is too big and this button should be red.',
          annotatedTranscript:
            'Here the font is too big [Target 1] and this button [Target 2] should be red.',
          pins: [
            {
              id: 'p1',
              order: 1,
              targetSelector: 'h1.heading',
              sourceLocation: {
                fileName: 'src/Hero.tsx',
                lineNumber: 10,
                componentName: 'Title',
                selector: 'h1.heading',
                tag: 'h1',
              },
              htmlSnippet: '<h1 class="heading">Hello</h1>',
              timestampMs: 1200,
            },
            {
              id: 'p2',
              order: 2,
              targetSelector: 'button.btn',
              sourceLocation: {
                fileName: 'src/Hero.tsx',
                lineNumber: 25,
                componentName: 'Button',
                selector: 'button.btn',
                tag: 'button',
              },
              htmlSnippet: '<button class="btn">Click</button>',
              timestampMs: 4500,
            },
          ],
        },
      ],
    });

    const res = await client.callTool({
      name: 'lux_get_pending_review',
      arguments: { workspaceDir: voiceDir },
    });

    expect(res.content).toBeDefined();
    const textContent = (res.content as any)[0].text;
    expect(textContent).toContain('voice_session_42');
    expect(textContent).toContain('Voice Walkthrough (1 recording)');
    expect(textContent).toContain(
      '> "Here the font is too big [Target 1] and this button [Target 2] should be red."'
    );
    expect(textContent).toContain('- **[Target 1]**: `src/Hero.tsx:10` (`<Title>`)');
    expect(textContent).toContain('- **[Target 2]**: `src/Hero.tsx:25` (`<Button>`)');

    fs.rmSync(voiceDir, { recursive: true, force: true });
  });

  it('retrieves voice review walkthroughs stored as annotations via lux_get_pending_review', async () => {
    const voiceDir = path.resolve(process.cwd(), '.test-mcp-store-voice-anno');
    if (fs.existsSync(voiceDir)) {
      fs.rmSync(voiceDir, { recursive: true, force: true });
    }
    const voiceStore = EventStore.getInstance(voiceDir);
    voiceStore.saveBatch({
      id: 'voice_anno_session_1',
      timestamp: Date.now(),
      route: '/',
      status: 'submitted',
      mutations: [],
      annotations: [
        {
          id: 'v_ann_1',
          timestamp: Date.now(),
          type: 'voice',
          comment: 'Here the font is too big [Target 1] and this button [Target 2] should be red.',
          targets: [
            {
              targetSelector: 'h1.heading',
              sourceLocation: {
                fileName: 'src/Hero.tsx',
                lineNumber: 10,
                componentName: 'Title',
                selector: 'h1.heading',
                tag: 'h1',
              },
              htmlSnippet: '<h1 class="heading">Hello</h1>',
            },
            {
              targetSelector: 'button.btn',
              sourceLocation: {
                fileName: 'src/Hero.tsx',
                lineNumber: 25,
                componentName: 'Button',
                selector: 'button.btn',
                tag: 'button',
              },
              htmlSnippet: '<button class="btn">Click</button>',
            },
          ],
        },
      ],
    });

    const res = await client.callTool({
      name: 'lux_get_pending_review',
      arguments: { workspaceDir: voiceDir },
    });

    expect(res.content).toBeDefined();
    const textContent = (res.content as any)[0].text;
    expect(textContent).toContain('voice_anno_session_1');
    expect(textContent).toContain('Voice Walkthrough on 2 targets');
    expect(textContent).toContain('"Here the font is too big [Target 1] and this button [Target 2] should be red."');
    expect(textContent).toContain('- **[Target 1]**: `src/Hero.tsx:10` (`<Title>`)');
    expect(textContent).toContain('- **[Target 2]**: `src/Hero.tsx:25` (`<Button>`)');

    fs.rmSync(voiceDir, { recursive: true, force: true });
  });

  it('retrieves detailed batch via lux_get_session tool', async () => {
    const res = await client.callTool({
      name: 'lux_get_session',
      arguments: { sessionId: 'mcp_test_batch_1' },
    });

    expect(res.content).toBeDefined();
    const textContent = (res.content as any)[0].text;
    expect(textContent).toContain('Visual Edit Batch: mcp_test_batch_1');
    expect(textContent).toContain('src/components/PricingCard.tsx:22');
    expect(textContent).toContain('bg-indigo-500');
  });

  it('reads pending review as an MCP resource (lux://pending-review)', async () => {
    const res = await client.readResource({
      uri: 'lux://pending-review',
    });

    expect(res.contents).toBeDefined();
    expect(res.contents.length).toBe(1);
    const content = res.contents[0] as any;
    expect(content.uri).toBe('lux://pending-review');
    expect(content.mimeType).toBe('text/markdown');
    expect(content.text).toContain('Visual review and comments');
    expect(content.text).toContain('mcp_test_batch_1');
  });

  it('retrieves prompt template via lux_apply_review', async () => {
    const res = await client.getPrompt({
      name: 'lux_apply_review',
    });

    expect(res.messages).toBeDefined();
    expect(res.messages.length).toBe(1);
    const message = res.messages[0];
    expect(message.role).toBe('user');
    expect((message.content as any).text).toContain('mcp_test_batch_1');
    expect((message.content as any).text).toContain('src/components/PricingCard.tsx:22');
  });

  it('deterministically discovers active review server via .visual-edit/server.json lockfile', async () => {
    const liveDir = path.resolve(process.cwd(), '.test-mcp-store-lockfile');
    if (fs.existsSync(liveDir)) {
      fs.rmSync(liveDir, { recursive: true, force: true });
    }
    fs.mkdirSync(path.join(liveDir, '.visual-edit'), { recursive: true });

    // Mock an active running server on custom port 9999
    const mockMeta = {
      pid: process.pid,
      port: 9999,
      url: 'http://127.0.0.1:9999',
      target: './index.html',
      appId: 'test_app_9999',
      startTime: Date.now(),
      rootDir: liveDir,
    };
    fs.writeFileSync(
      path.join(liveDir, '.visual-edit', 'server.json'),
      JSON.stringify(mockMeta, null, 2)
    );

    // Save batch to disk as well
    const store = EventStore.getInstance(liveDir);
    store.saveBatch({
      id: 'lockfile_test_batch',
      timestamp: Date.now(),
      route: '/',
      status: 'submitted',
      userPrompt: 'Lockfile discovered',
      mutations: [
        {
          id: 'mut_lf',
          type: 'STYLE_CHANGE',
          targetSelector: 'body',
          property: 'color',
          before: '#000',
          after: '#111',
        },
      ],
    });

    const res = await client.callTool({
      name: 'lux_get_pending_review',
      arguments: { workspaceDir: liveDir },
    });

    expect(res.content).toBeDefined();
    const textContent = (res.content as any)[0].text;
    expect(textContent).toContain('lockfile_test_batch');

    fs.rmSync(liveDir, { recursive: true, force: true });
  });

  it('marks a review session resolved with agent reply via lux_resolve_review', async () => {
    // 1. Resolve mcp_test_batch_1
    const res = await client.callTool({
      name: 'lux_resolve_review',
      arguments: {
        sessionId: 'mcp_test_batch_1',
        status: 'implemented',
        reply: 'Updated Tailwind styles for PricingCard to violet/indigo',
      },
    });

    expect(res.content).toBeDefined();
    const text = (res.content as any)[0].text;
    expect(text).toContain('marked as implemented');
    expect(text).toContain('Updated Tailwind styles');

    // 2. Verify status and reply in session
    const sessionRes = await client.callTool({
      name: 'lux_get_session',
      arguments: { sessionId: 'mcp_test_batch_1' },
    });
    const sessionText = (sessionRes.content as any)[0].text;
    expect(sessionText).toContain('"status": "implemented"');
    expect(sessionText).toContain('Updated Tailwind styles for PricingCard to violet/indigo');
  });

  it('resolves active review via alias lux_mark_resolved', async () => {
    // Save another batch
    eventStore.saveBatch({
      id: 'mcp_test_batch_alias',
      timestamp: Date.now(),
      route: '/home',
      status: 'submitted',
      userPrompt: 'Alias resolve test',
      mutations: [
        {
          id: 'mut_alias',
          type: 'TEXT_EDIT',
          targetSelector: 'h1',
          before: 'Old',
          after: 'New',
        },
      ],
    });

    const res = await client.callTool({
      name: 'lux_mark_resolved',
      arguments: {
        sessionId: 'mcp_test_batch_alias',
        status: 'resolved',
      },
    });

    expect(res.content).toBeDefined();
    const text = (res.content as any)[0].text;
    expect(text).toContain('marked as resolved');
  });

  it('proposes component variants via lux_propose_variants and rejects stale expectedHash', async () => {
    const varDir = path.resolve(process.cwd(), '.test-mcp-store-variants');
    if (fs.existsSync(varDir)) {
      fs.rmSync(varDir, { recursive: true, force: true });
    }
    const store = EventStore.getInstance(varDir);
    store.saveBatch({
      id: 'var_batch_1',
      timestamp: Date.now(),
      route: '/',
      status: 'submitted',
      mutations: [{ id: 'm1', type: 'TEXT_EDIT', targetSelector: '.cta', before: 'A', after: 'B' }],
    });
    const saved = store.getSession('var_batch_1')!;

    // 1. Stale expectedHash should return isError: true
    const conflictRes = await client.callTool({
      name: 'lux_propose_variants',
      arguments: {
        workspaceDir: varDir,
        targetSelector: '.cta',
        expectedHash: 'deadbeef00000000',
        variants: [
          { name: 'V1', styles: { color: 'red' }, rationale: 'Option 1' },
          { name: 'V2', styles: { color: 'blue' }, rationale: 'Option 2' },
        ],
      },
    });
    expect(conflictRes.isError).toBe(true);
    expect((conflictRes.content as any)[0].text).toContain('Stale revision conflict');

    // 2. Valid expectedHash should register variants
    const okRes = await client.callTool({
      name: 'lux_propose_variants',
      arguments: {
        workspaceDir: varDir,
        targetSelector: '.cta',
        expectedHash: saved.revisionHash,
        variants: [
          { name: 'Solid Indigo', styles: { 'background-color': '#4f46e5' }, rationale: 'High contrast' },
          { name: 'Glass Pill', styles: { 'backdrop-filter': 'blur(8px)' }, rationale: 'Modern aesthetic' },
        ],
      },
    });
    expect(okRes.isError).toBeFalsy();
    expect((okRes.content as any)[0].text).toContain('Proposed 2 variants for `.cta`');
    expect(store.getVariantSets()).toHaveLength(1);

    fs.rmSync(varDir, { recursive: true, force: true });
  });

  it('rejects stale expectedHash in lux_resolve_review', async () => {
    const staleDir = path.resolve(process.cwd(), '.test-mcp-store-stale');
    if (fs.existsSync(staleDir)) {
      fs.rmSync(staleDir, { recursive: true, force: true });
    }
    const store = EventStore.getInstance(staleDir);
    store.saveBatch({
      id: 'stale_batch_1',
      timestamp: Date.now(),
      route: '/',
      status: 'submitted',
      mutations: [{ id: 'm1', type: 'TEXT_EDIT', targetSelector: 'h1', before: 'Old', after: 'New' }],
    });

    const res = await client.callTool({
      name: 'lux_resolve_review',
      arguments: {
        workspaceDir: staleDir,
        sessionId: 'stale_batch_1',
        status: 'implemented',
        expectedHash: '0000111122223333',
      },
    });
    expect(res.isError).toBe(true);
    expect((res.content as any)[0].text).toContain('Stale revision conflict');

    fs.rmSync(staleDir, { recursive: true, force: true });
  });

  it('writes single reply via live HTTP server, resolves atomically with lux_propose_variants, and wakes lux_wait_for_feedback', async () => {
    const liveDir = path.resolve(process.cwd(), '.test-mcp-live-e2e');
    if (fs.existsSync(liveDir)) {
      fs.rmSync(liveDir, { recursive: true, force: true });
    }
    fs.mkdirSync(liveDir, { recursive: true });
    fs.writeFileSync(path.join(liveDir, 'index.html'), '<html><body><button id="cta">Go</button></body></html>');

    const livePort = 4489;
    const liveServer = new VisualEditServer({
      target: liveDir,
      port: livePort,
      host: '127.0.0.1',
      rootDir: liveDir,
    });
    const serverUrl = await liveServer.listen();
    try {
      // 1. Submit initial batch over HTTP
      await fetch(`${serverUrl}/__visual_edit__/api/edits`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: 'live_sess_1',
          timestamp: Date.now(),
          route: '/',
          status: 'submitted',
          mutations: [{ id: 'm_live', type: 'TEXT_EDIT', targetSelector: '#cta', before: 'Go', after: 'Start' }],
        }),
      });

      // 2. Resolve through MCP and confirm only ONE reply is persisted
      const resolveRes = await client.callTool({
        name: 'lux_resolve_review',
        arguments: {
          workspaceDir: liveDir,
          serverUrl,
          sessionId: 'live_sess_1',
          status: 'implemented',
          reply: 'Updated CTA copy once',
          modifiedSelectors: ['#cta'],
        },
      });
      expect(resolveRes.isError).toBeFalsy();

      const liveStore = EventStore.getInstance(liveDir);
      const updated = liveStore.getSession('live_sess_1');
      expect(updated?.replies).toHaveLength(1);
      expect(updated?.replies?.[0].message).toBe('Updated CTA copy once');

      // 3. Submit another batch, then propose variants + resolve atomically via lux_propose_variants
      await fetch(`${serverUrl}/__visual_edit__/api/edits`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: 'live_sess_2',
          timestamp: Date.now(),
          route: '/',
          status: 'submitted',
          annotations: [{ id: 'a_live', timestamp: Date.now(), type: 'element', targetSelector: '#cta', comment: 'Need options' }],
        }),
      });

      const propRes = await client.callTool({
        name: 'lux_propose_variants',
        arguments: {
          workspaceDir: liveDir,
          serverUrl,
          targetSelector: '#cta',
          label: 'CTA Options',
          resolveSessionId: 'live_sess_2',
          reply: 'Proposed two options',
          variants: [
            { name: 'Violet', rationale: 'Violet CTA', styles: { background: '#7c3aed' }, text: 'Launch' },
            { name: 'Teal', rationale: 'Teal CTA', styles: { background: '#0d9488' } },
          ],
        },
      });
      expect(propRes.isError).toBeFalsy();
      expect((propRes.content as any)[0].text).toContain('Also marked prior session `live_sess_2` as implemented.');
      expect(liveStore.getSession('live_sess_2')?.status).toBe('implemented');
      expect(liveStore.getSession('live_sess_2')?.replies).toHaveLength(1);

      // 4. lux_wait_for_feedback wakes immediately on incoming HTTP submission
      const afterCursor = liveStore.getLatestCursor();
      const waitPromise = client.callTool({
        name: 'lux_wait_for_feedback',
        arguments: {
          workspaceDir: liveDir,
          serverUrl,
          afterCursor,
          waitMs: 4000,
        },
      });

      setTimeout(() => {
        fetch(`${serverUrl}/__visual_edit__/api/edits`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            id: 'live_sess_3',
            timestamp: Date.now(),
            route: '/',
            status: 'submitted',
            annotations: [{ id: 'a_wake', timestamp: Date.now(), type: 'element', targetSelector: '#cta', comment: 'Woke waiter' }],
          }),
        }).catch(() => {});
      }, 60);

      const waitRes = await waitPromise;
      expect(waitRes.isError).toBeFalsy();
      const waitText = (waitRes.content as any)[0].text;
      expect(waitText).toContain('live_sess_3');
      expect(waitText).toContain('Woke waiter');
      expect(waitText).toContain('lux_wait_for_feedback');
      expect(waitText).not.toContain('Antigravity');
    } finally {
      await liveServer.close();
      fs.rmSync(liveDir, { recursive: true, force: true });
    }
  });

  it('retrieves proxied HTTPS sessions under --base-path via lux_get_pending_review', async () => {
    const proxyDir = path.resolve(process.cwd(), '.test-mcp-basepath-proxy');
    if (fs.existsSync(proxyDir)) {
      fs.rmSync(proxyDir, { recursive: true, force: true });
    }
    fs.mkdirSync(proxyDir, { recursive: true });
    fs.writeFileSync(path.join(proxyDir, 'index.html'), '<html><body><h1>Validation</h1></body></html>');

    const basePath = '/codeeditor/default/ports/4492';
    const proxyServer = new VisualEditServer({
      target: proxyDir,
      port: 0,
      host: '127.0.0.1',
      rootDir: proxyDir,
      basePath,
    });
    const serverUrl = await proxyServer.listen();

    try {
      const submitRes = await fetch(`${serverUrl}/__visual_edit__/api/edits`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: 'session_sagemaker_proxy',
          timestamp: Date.now(),
          route: '/#/validation?doc=1',
          url: `https://studio.sagemaker.aws${basePath}/#/validation?doc=1`,
          status: 'submitted',
          reviewMode: 'live',
          mutations: [],
          annotations: [
            {
              id: 'ann_sm_1',
              timestamp: Date.now(),
              type: 'element',
              targetSelector: 'h1',
              comment: 'First proxied comment',
            },
            {
              id: 'ann_sm_2',
              timestamp: Date.now(),
              type: 'element',
              targetSelector: 'body',
              comment: 'Second proxied comment',
            },
          ],
        }),
      });
      expect(submitRes.status).toBe(200);

      const pendingRes = await client.callTool({
        name: 'lux_get_pending_review',
        arguments: {
          workspaceDir: proxyDir,
        },
      });
      expect(pendingRes.isError).toBeFalsy();
      const pendingText = (pendingRes.content as any)[0].text;
      expect(pendingText).toContain('session_sagemaker_proxy');
      expect(pendingText).toContain('First proxied comment');
      expect(pendingText).toContain('Second proxied comment');
    } finally {
      await proxyServer.close();
      fs.rmSync(proxyDir, { recursive: true, force: true });
    }
  });

  it('falls back to workspaceDir EventStore when a reachable server returns null', async () => {
    const fallbackDir = path.resolve(process.cwd(), '.test-mcp-reachable-fallback');
    if (fs.existsSync(fallbackDir)) {
      fs.rmSync(fallbackDir, { recursive: true, force: true });
    }
    fs.mkdirSync(path.join(fallbackDir, '.visual-edit'), { recursive: true });

    const mockServer = http.createServer((req, res) => {
      if (req.url?.includes('/__visual_edit__/api/pending')) {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end('null');
        return;
      }
      if (req.url?.includes('/__visual_edit__/api/status')) {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ reviewMode: 'live', latestCursor: 1, connectedClients: 1 }));
        return;
      }
      res.writeHead(404);
      res.end();
    });

    await new Promise<void>((resolve) => mockServer.listen(0, '127.0.0.1', () => resolve()));
    const port = (mockServer.address() as any).port;
    const mockUrl = `http://127.0.0.1:${port}/codeeditor/default/ports/${port}`;

    try {
      fs.writeFileSync(
        path.join(fallbackDir, '.visual-edit', 'server.json'),
        JSON.stringify({
          pid: process.pid,
          port,
          url: mockUrl,
          target: 'http://localhost:5173',
          appId: 'fallback_app_id',
          startTime: Date.now(),
          rootDir: fallbackDir,
          basePath: `/codeeditor/default/ports/${port}`,
        })
      );

      const store = EventStore.getInstance(fallbackDir);
      store.saveBatch({
        id: 'fallback_disk_session_1',
        timestamp: Date.now(),
        route: '/#/validation',
        url: `https://studio.sagemaker.aws/codeeditor/default/ports/${port}/#/validation`,
        appId: 'fallback_app_id',
        status: 'submitted',
        mutations: [],
        annotations: [
          {
            id: 'ann_fb_1',
            timestamp: Date.now(),
            type: 'element',
            targetSelector: 'h1',
            comment: 'Recovered from workspaceDir EventStore',
          },
        ],
      });

      const res = await client.callTool({
        name: 'lux_get_pending_review',
        arguments: {
          workspaceDir: fallbackDir,
          serverUrl: mockUrl,
        },
      });

      expect(res.isError).toBeFalsy();
      const text = (res.content as any)[0].text;
      expect(text).toContain('fallback_disk_session_1');
      expect(text).toContain('Recovered from workspaceDir EventStore');
    } finally {
      await new Promise<void>((resolve) => mockServer.close(() => resolve()));
      fs.rmSync(fallbackDir, { recursive: true, force: true });
    }
  });

  it('replies to a comment pin via lux_reply_to_comment and returns error for missing annotationId', async () => {
    const qaDir = path.resolve(process.cwd(), '.test-mcp-qa-reply');
    if (fs.existsSync(qaDir)) {
      fs.rmSync(qaDir, { recursive: true, force: true });
    }
    fs.mkdirSync(qaDir, { recursive: true });
    fs.writeFileSync(path.join(qaDir, 'index.html'), '<html><body><h1>Q&A</h1></body></html>');

    const qaServer = new VisualEditServer({
      target: qaDir,
      port: 0,
      host: '127.0.0.1',
      rootDir: qaDir,
    });
    const serverUrl = await qaServer.listen();

    try {
      const store = EventStore.getInstance(qaDir);
      store.saveBatch({
        id: 'sess_mcp_qa',
        timestamp: Date.now(),
        route: '/',
        status: 'submitted',
        mutations: [],
        annotations: [
          {
            id: 'ann_mcp_q1',
            timestamp: Date.now(),
            type: 'element',
            targetSelector: 'h1',
            comment: 'Why does H1 use 32px here?',
          },
        ],
      });

      const okRes = await client.callTool({
        name: 'lux_reply_to_comment',
        arguments: {
          annotationId: 'ann_mcp_q1',
          message: 'It matches the mobile display scale token.',
          agentId: 'test-agent',
          workspaceDir: qaDir,
          serverUrl,
        },
      });
      expect(okRes.isError).toBeFalsy();
      expect((okRes.content as any)[0].text).toContain('Attached reply to comment pin "ann_mcp_q1"');
      expect(store.getCommentThreads()).toHaveLength(1);
      expect(store.getCommentThreads()[0].thread?.[0].message).toBe('It matches the mobile display scale token.');

      const missingRes = await client.callTool({
        name: 'lux_reply_to_comment',
        arguments: {
          annotationId: 'ann_does_not_exist',
          message: 'Should fail',
          workspaceDir: qaDir,
          serverUrl,
        },
      });
      expect(missingRes.isError).toBe(true);
    } finally {
      await qaServer.close();
      fs.rmSync(qaDir, { recursive: true, force: true });
    }
  });

  it('supports lux_add_comment, lux_resolve_comment, waitForClient, and standalone verification halo', async () => {
    const demoDir = path.resolve(process.cwd(), '.test-mcp-agent-pins');
    if (fs.existsSync(demoDir)) {
      fs.rmSync(demoDir, { recursive: true, force: true });
    }
    fs.mkdirSync(demoDir, { recursive: true });
    fs.writeFileSync(path.join(demoDir, 'index.html'), '<html><body><div id="node-lux">Lux</div></body></html>');

    const srv = new VisualEditServer({
      target: demoDir,
      port: 0,
      host: '127.0.0.1',
      rootDir: demoDir,
      defaultReviewMode: 'live',
    });
    const serverUrl = await srv.listen();
    const srvPort = parseInt(new URL(serverUrl).port, 10);

    const crypto = await import('node:crypto');
    const sockets: Array<{ destroy: () => void }> = [];
    try {
      const waitClientPromise = client.callTool({
        name: 'lux_wait_for_feedback',
        arguments: {
          waitForClient: true,
          waitMs: 3000,
          workspaceDir: demoDir,
          serverUrl,
        },
      });

      await new Promise((r) => setTimeout(r, 60));
      let receivedRaw = '';
      const wsReq = http.request({
        host: '127.0.0.1',
        port: srvPort,
        path: '/__visual_edit__/ws',
        headers: {
          Connection: 'Upgrade',
          Upgrade: 'websocket',
          'Sec-WebSocket-Key': crypto.randomBytes(16).toString('base64'),
          'Sec-WebSocket-Version': '13',
        },
      });
      wsReq.on('upgrade', (_res, socket) => {
        sockets.push(socket);
        socket.on('data', (chunk: Buffer) => {
          receivedRaw += chunk.toString('utf-8');
        });
      });
      wsReq.end();

      const waitClientRes = await waitClientPromise;
      expect(waitClientRes.isError).toBeFalsy();
      expect((waitClientRes.content as any)[0].text).toContain('Browser tab connected');

      const addRes = await client.callTool({
        name: 'lux_add_comment',
        arguments: {
          targetSelector: '#node-lux',
          message: 'Welcome to the Lux walkthrough!',
          open: true,
          agentId: 'LUX Guide',
          workspaceDir: demoDir,
          serverUrl,
        },
      });
      expect(addRes.isError).toBeFalsy();
      const addText = (addRes.content as any)[0].text as string;
      const match = addText.match(/"(ann_agent_[^"]+)"/);
      expect(match).not.toBeNull();
      const annotationId = match![1];

      const store = EventStore.getInstance(demoDir);
      expect(store.getCommentThreads().some((t) => t.id === annotationId && t.author === 'agent')).toBe(true);

      const resolvePinRes = await client.callTool({
        name: 'lux_resolve_comment',
        arguments: {
          annotationId,
          workspaceDir: demoDir,
          serverUrl,
        },
      });
      expect(resolvePinRes.isError).toBeFalsy();
      expect((resolvePinRes.content as any)[0].text).toContain(`Resolved comment pin "${annotationId}"`);
      expect(store.getCommentThreads().some((t) => t.id === annotationId)).toBe(false);

      const haloRes = await client.callTool({
        name: 'lux_resolve_review',
        arguments: {
          modifiedSelectors: ['#node-lux'],
          reply: 'Standalone edit applied',
          workspaceDir: demoDir,
          serverUrl,
        },
      });
      expect(haloRes.isError).toBeFalsy();
      expect((haloRes.content as any)[0].text).toContain('Triggered verification halo for [#node-lux]');

      await new Promise((r) => setTimeout(r, 80));
      expect(receivedRaw).toContain('STATUS_CHANGE');
      expect(receivedRaw).toContain('#node-lux');
    } finally {
      for (const s of sockets) {
        s.destroy();
      }
      await srv.close();
      fs.rmSync(demoDir, { recursive: true, force: true });
    }
  });
});

