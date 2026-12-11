import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import http from 'node:http';
import zlib from 'node:zlib';
import { VisualEditServer } from '../server.js';
import { EventStore, sessionMatchesTarget } from '../event-store.js';
import path from 'node:path';
import fs from 'node:fs';
import os from 'node:os';

describe('Server & EventStore Integration', () => {
  const testDir = path.resolve(process.cwd(), '.test-visual-edit');
  let server: VisualEditServer;
  let reviewUrl: string;

  beforeAll(async () => {
    if (fs.existsSync(testDir)) {
      fs.rmSync(testDir, { recursive: true, force: true });
    }

    server = new VisualEditServer({
      target: './fixtures/static-html/index.html',
      port: 0, // OS assigns free port
      host: '127.0.0.1',
      rootDir: testDir,
    });
    reviewUrl = await server.listen();
  });

  afterAll(async () => {
    await server.close();
    if (fs.existsSync(testDir)) {
      fs.rmSync(testDir, { recursive: true, force: true });
    }
  });

  it('serves HTML with overlay script injected', async () => {
    const res = await fetch(reviewUrl);
    expect(res.status).toBe(200);
    const html = await res.text();
    expect(html).toContain('<script type="module" src="/__visual_edit__/overlay.js"></script>');
    expect(html).toContain('window.__LUX_VERSION__');
    expect(html).toContain('Build Web Interfaces Visually with AI');
  });

  it('serves version and update status at /__visual_edit__/api/version', async () => {
    const res = await fetch(`${reviewUrl}/__visual_edit__/api/version`);
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.currentVersion).toBeDefined();
    expect(data.latestVersion).toBeDefined();
    expect(typeof data.updateAvailable).toBe('boolean');
  });

  it('serves the overlay JS bundle at /__visual_edit__/overlay.js', async () => {
    const res = await fetch(`${reviewUrl}/__visual_edit__/overlay.js`);
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('javascript');
    const js = await res.text();
    expect(js).toContain('visual-edit-overlay');
  });

  it('handles edit batch submission via REST API and persists session', async () => {
    const batch = {
      id: 'test_session_123',
      timestamp: Date.now(),
      route: '/',
      status: 'submitted',
      userPrompt: 'Increase hero headline size',
      mutations: [
        {
          id: 'm1',
          type: 'STYLE_CHANGE',
          targetSelector: '#main-headline',
          property: 'font-size',
          before: '48px',
          after: '60px',
          tailwindSuggestion: 'text-6xl',
        },
      ],
    };

    const submitRes = await fetch(`${reviewUrl}/__visual_edit__/api/edits`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(batch),
    });

    expect(submitRes.status).toBe(200);
    const submitJson = (await submitRes.json()) as { success: boolean; id: string };
    expect(submitJson.success).toBe(true);

    // Verify session retrieval via API
    const listRes = await fetch(`${reviewUrl}/__visual_edit__/api/sessions`);
    const sessions = (await listRes.json()) as any[];
    const created = sessions.find((s) => s.id === 'test_session_123');
    expect(created).toBeDefined();
    expect(created.mutationCount).toBe(1);
    expect(created.userPrompt).toBe('Increase hero headline size');
  });

  it('supports session status updates and agent replies', () => {
    const store = server.getEventStore();
    const updateRes = store.updateStatus('test_session_123', 'implemented', {
      agentId: 'agent-alpha',
      message: 'Applied text-6xl to main-headline in styles.css',
    });
    expect(updateRes.updated).toBe(true);

    const updatedSession = store.getSession('test_session_123');
    expect(updatedSession?.status).toBe('implemented');
    expect(updatedSession?.replies?.[0].message).toContain('Applied text-6xl');
  });

  it('automatically adds .visual-edit/ to .gitignore if not present', () => {
    const gitignorePath = path.join(testDir, '.gitignore');
    fs.writeFileSync(gitignorePath, 'node_modules/\ndist/\n');
    new EventStore(testDir);
    const content = fs.readFileSync(gitignorePath, 'utf-8');
    expect(content).toContain('.visual-edit/');
  });

  it('does not store empty draft sessions on disk', () => {
    const store = new EventStore(testDir);
    store.saveBatch({
      id: 'empty_draft_session',
      timestamp: Date.now(),
      route: '/',
      status: 'draft',
      userPrompt: '',
      mutations: [],
      annotations: [],
    });

    expect(store.getSession('empty_draft_session')).toBeUndefined();
    const sessions = store.listSessions();
    expect(sessions.find((s) => s.id === 'empty_draft_session')).toBeUndefined();
  });

  it('prunes old implemented sessions when exceeding retention limit', () => {
    const store = new EventStore(testDir);
    const baseTime = Date.now();

    // Create 60 implemented sessions
    for (let i = 0; i < 60; i++) {
      store.saveBatch({
        id: `implemented_session_${i}`,
        timestamp: baseTime + i * 1000,
        route: '/',
        status: 'implemented',
        userPrompt: `Prompt ${i}`,
        mutations: [],
        annotations: [],
      });
    }

    const sessions = store.listSessions();
    expect(sessions.length).toBeLessThanOrEqual(50);
    // Oldest sessions should be pruned
    expect(store.getSession('implemented_session_0')).toBeUndefined();
    expect(store.getSession('implemented_session_9')).toBeUndefined();
    // Newer sessions should remain
    expect(store.getSession('implemented_session_59')).toBeDefined();
  });
});

describe('Reverse Proxy & Base-Path Support (SageMaker / Codespaces)', () => {
  const testDir = path.resolve(process.cwd(), '.test-basepath-store');
  const basePath = '/codeeditor/default/ports/4401';
  let upstreamServer: http.Server;
  let upstreamPort: number;
  let luxServer: VisualEditServer;
  let luxUrl: string;

  let originUrl: string;

  beforeAll(async () => {
    if (fs.existsSync(testDir)) {
      fs.rmSync(testDir, { recursive: true, force: true });
    }
    fs.mkdirSync(testDir, { recursive: true });

    // 1. Create a dummy upstream dev server (like Vite / Next.js)
    upstreamServer = http.createServer((req, res) => {
      if (req.url === '/' || req.url === `${basePath}/` || req.url === `${basePath}`) {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end('<!DOCTYPE html><html><head><title>App</title></head><body><h1>Hello from Vite</h1></body></html>');
        return;
      }
      if (req.url === '/health' || req.url === `${basePath}/health`) {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ status: 'ok', url: req.url }));
        return;
      }
      res.writeHead(404);
      res.end('Not Found');
    });

    await new Promise<void>((resolve) => {
      upstreamServer.listen(0, '127.0.0.1', () => {
        const addr = upstreamServer.address() as any;
        upstreamPort = addr.port;
        resolve();
      });
    });

    // 2. Start lux with basePath pointing to upstream
    luxServer = new VisualEditServer({
      target: `http://127.0.0.1:${upstreamPort}`,
      port: 0,
      host: '127.0.0.1',
      rootDir: testDir,
      basePath,
    });
    luxUrl = await luxServer.listen();
    originUrl = luxUrl.replace(basePath, '');
  });

  afterAll(async () => {
    await luxServer.close();
    await new Promise<void>((resolve) => upstreamServer.close(() => resolve()));
    if (fs.existsSync(testDir)) {
      fs.rmSync(testDir, { recursive: true, force: true });
    }
  });

  it('injects overlay script with basePath prefix', async () => {
    const res = await fetch(`${originUrl}${basePath}/`);
    expect(res.status).toBe(200);
    const html = await res.text();
    expect(html).toContain(`<script type="module" src="${basePath}/__visual_edit__/overlay.js"></script>`);
  });

  it('serves overlay JS bundle under prefixed basePath', async () => {
    const res = await fetch(`${originUrl}${basePath}/__visual_edit__/overlay.js`);
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('javascript');
  });

  it('serves overlay JS bundle under unprefixed path as fallback', async () => {
    const res = await fetch(`${originUrl}/__visual_edit__/overlay.js`);
    expect(res.status).toBe(200);
  });

  it('handles REST API edits endpoint under prefixed basePath', async () => {
    const batch = {
      id: 'basepath_session_1',
      timestamp: Date.now(),
      route: `${basePath}/`,
      status: 'submitted',
      userPrompt: 'Test base path submission',
      mutations: [],
      annotations: [
        {
          id: 'a1',
          type: 'element',
          targetSelector: 'h1',
          comment: 'Make heading bigger',
          timestamp: Date.now(),
        },
      ],
    };

    const res = await fetch(`${originUrl}${basePath}/__visual_edit__/api/edits`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(batch),
    });

    expect(res.status).toBe(200);
    const data = (await res.json()) as any;
    expect(data.success).toBe(true);

    const session = luxServer.getEventStore().getSession('basepath_session_1');
    expect(session).toBeDefined();
    expect(session?.annotations?.[0].comment).toBe('Make heading bigger');
  });

  it('proxies application endpoints upstream without stripping basePath', async () => {
    const res = await fetch(`${originUrl}${basePath}/health`);
    expect(res.status).toBe(200);
    const data = (await res.json()) as any;
    expect(data.status).toBe('ok');
    expect(data.url).toBe(`${basePath}/health`);
  });

  it('connects to WebSocket with basePath prefix', async () => {
    const wsUrl = originUrl.replace('http://', 'ws://') + `${basePath}/__visual_edit__/ws`;
    const { WebSocket } = await import('ws');
    const ws = new WebSocket(wsUrl);

    const connected = await new Promise<boolean>((resolve) => {
      ws.on('open', () => resolve(true));
      ws.on('error', () => resolve(false));
      setTimeout(() => resolve(false), 2000);
    });

    expect(connected).toBe(true);
    ws.close();
  });

  it('returns HTTP/1.1 101 Switching Protocols on raw socket upgrade for prefixed WS path', async () => {
    const net = await import('node:net');
    const urlObj = new URL(originUrl);
    const portNum = parseInt(urlObj.port, 10);

    const firstLine = await new Promise<string>((resolve, reject) => {
      const client = net.createConnection({ port: portNum, host: '127.0.0.1' }, () => {
        client.write(
          `GET ${basePath}/__visual_edit__/ws HTTP/1.1\r\n` +
          `Host: 127.0.0.1:${portNum}\r\n` +
          `Upgrade: websocket\r\n` +
          `Connection: Upgrade\r\n` +
          `Sec-WebSocket-Version: 13\r\n` +
          `Sec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\n\r\n`
        );
      });

      client.on('data', (data) => {
        const line = data.toString().split('\r\n')[0];
        client.destroy();
        resolve(line);
      });

      client.on('error', reject);
      setTimeout(() => reject(new Error('Socket timeout')), 3000);
    });

    expect(firstLine).toContain('101 Switching Protocols');
  });

  it('connects to WebSocket without basePath prefix as fallback', async () => {
    const wsUrl = originUrl.replace('http://', 'ws://') + '/__visual_edit__/ws';
    const { WebSocket } = await import('ws');
    const ws = new WebSocket(wsUrl);

    const connected = await new Promise<boolean>((resolve) => {
      ws.on('open', () => resolve(true));
      ws.on('error', () => resolve(false));
      setTimeout(() => resolve(false), 2000);
    });

    expect(connected).toBe(true);
    ws.close();
  });

  it('watches files in rootDir and auto-resolves sessions in proxy mode', async () => {
    const store = luxServer.getEventStore();
    store.saveBatch({
      id: 'session_to_resolve_on_watch',
      timestamp: Date.now(),
      route: '/',
      status: 'submitted',
      mutations: [{ id: 'm1', type: 'STYLE_CHANGE', targetSelector: 'h1', property: 'color', before: 'black', after: 'red' }],
      annotations: [],
    });

    // Verify session is submitted
    expect(store.getSession('session_to_resolve_on_watch')?.status).toBe('submitted');

    // Simulate agent writing to a source file in rootDir
    const dummySourceFile = path.join(testDir, 'App.tsx');
    fs.writeFileSync(dummySourceFile, 'export function App() { return <h1>Updated</h1>; }');

    // Wait for debounce in file watcher
    await new Promise((r) => setTimeout(r, 400));

    // Verify session was marked implemented
    const resolved = store.getSession('session_to_resolve_on_watch');
    expect(resolved?.status).toBe('implemented');
  });

  it('returns and resolves submitted sessions with proxied HTTPS URLs under --base-path', async () => {
    const proxiedUrl = `https://studio-domain.sagemaker.aws${basePath}/#/validation?doc=1`;
    const batch = {
      id: 'sagemaker_proxied_session_1',
      timestamp: Date.now() + 1000,
      route: '/#/validation?doc=1',
      url: proxiedUrl,
      status: 'submitted',
      reviewMode: 'live',
      mutations: [],
      annotations: [
        {
          id: 'sm_ann_1',
          timestamp: Date.now(),
          type: 'element',
          targetSelector: 'h1',
          comment: 'Pin 1 behind SageMaker proxy',
        },
        {
          id: 'sm_ann_2',
          timestamp: Date.now(),
          type: 'element',
          targetSelector: 'button',
          comment: 'Pin 2 behind SageMaker proxy',
        },
      ],
    };

    const submitRes = await fetch(`${originUrl}${basePath}/__visual_edit__/api/edits`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(batch),
    });
    expect(submitRes.status).toBe(200);

    const statusRes = await fetch(`${originUrl}${basePath}/__visual_edit__/api/status`);
    expect(statusRes.status).toBe(200);
    const statusData = (await statusRes.json()) as any;
    expect(statusData.hasPendingReview).toBe(true);
    expect(statusData.pendingSessionId).toBe('sagemaker_proxied_session_1');

    const pendingRes = await fetch(`${originUrl}${basePath}/__visual_edit__/api/pending`);
    expect(pendingRes.status).toBe(200);
    const pendingData = (await pendingRes.json()) as any;
    expect(pendingData?.id).toBe('sagemaker_proxied_session_1');
    expect(pendingData?.annotations).toHaveLength(2);

    const resolveRes = await fetch(`${originUrl}${basePath}/__visual_edit__/api/pending?resolve=true`);
    expect(resolveRes.status).toBe(200);
    const resolvedData = (await resolveRes.json()) as any;
    expect(resolvedData?.id).toBe('sagemaker_proxied_session_1');

    expect(luxServer.getEventStore().getSession('sagemaker_proxied_session_1')?.status).toBe('implemented');
  });

  it('matches proxied URLs by basePath in sessionMatchesTarget and by appId in EventStore.getPendingReview', () => {
    expect(
      sessionMatchesTarget(
        'https://studio-domain.sagemaker.aws/codeeditor/default/ports/4320/#/validation?doc=1',
        4320,
        undefined,
        '/codeeditor/default/ports/4320'
      )
    ).toBe(true);

    expect(
      sessionMatchesTarget(
        'https://studio-domain.sagemaker.aws/codeeditor/default/ports/4330/#/validation',
        4320,
        undefined,
        '/codeeditor/default/ports/4320'
      )
    ).toBe(false);

    expect(
      sessionMatchesTarget(
        'https://studio-domain.sagemaker.aws/codeeditor/default/ports/4320/#/validation',
        4320,
        'http://127.0.0.1:4320/codeeditor/default/ports/4320'
      )
    ).toBe(true);

    const isoStoreDir = path.join(os.tmpdir(), `lux-appid-proxy-test-${Date.now()}`);
    fs.mkdirSync(isoStoreDir, { recursive: true });
    const isoStore = EventStore.getInstance(isoStoreDir);
    isoStore.saveBatch({
      id: 'proxied_appid_session',
      timestamp: Date.now(),
      route: '/#/validation',
      url: 'https://studio-domain.sagemaker.aws/custom-proxy/#/validation',
      appId: 'localhost_5173_validation_app',
      status: 'submitted',
      mutations: [],
      annotations: [{ id: 'a_appid', timestamp: Date.now(), type: 'element', comment: 'Matched by appId' }],
    });

    const found = isoStore.getPendingReview({
      port: 4320,
      appId: 'localhost_5173_validation_app',
    });
    expect(found?.id).toBe('proxied_appid_session');

    fs.rmSync(isoStoreDir, { recursive: true, force: true });
  });
});

describe('Static Directory Target Mode', () => {
  const testDir = path.resolve(process.cwd(), '.test-static-dir');
  let server: VisualEditServer;
  let reviewUrl: string;

  beforeAll(async () => {
    if (fs.existsSync(testDir)) {
      fs.rmSync(testDir, { recursive: true, force: true });
    }
    fs.mkdirSync(path.join(testDir, 'assets'), { recursive: true });

    // Create an index.html, subpage.html, and a css file
    fs.writeFileSync(
      path.join(testDir, 'index.html'),
      '<!DOCTYPE html><html><head><title>Home</title></head><body><h1>Directory Home</h1></body></html>'
    );
    fs.writeFileSync(
      path.join(testDir, 'subpage.html'),
      '<!DOCTYPE html><html><head><title>Subpage</title></head><body><h2>Subpage Title</h2></body></html>'
    );
    fs.writeFileSync(
      path.join(testDir, 'assets', 'style.css'),
      'body { background: #fafafa; }'
    );

    server = new VisualEditServer({
      target: testDir,
      port: 0,
      host: '127.0.0.1',
      rootDir: testDir,
    });
    reviewUrl = await server.listen();
  });

  afterAll(async () => {
    await server.close();
    if (fs.existsSync(testDir)) {
      fs.rmSync(testDir, { recursive: true, force: true });
    }
  });

  it('serves directory index.html with overlay injected when requesting /', async () => {
    const res = await fetch(`${reviewUrl}/`);
    expect(res.status).toBe(200);
    const html = await res.text();
    expect(html).toContain('<script type="module" src="/__visual_edit__/overlay.js"></script>');
    expect(html).toContain('Directory Home');
  });

  it('serves directory index.html with overlay injected when requesting /index.html', async () => {
    const res = await fetch(`${reviewUrl}/index.html`);
    expect(res.status).toBe(200);
    const html = await res.text();
    expect(html).toContain('<script type="module" src="/__visual_edit__/overlay.js"></script>');
    expect(html).toContain('Directory Home');
  });

  it('serves subpage.html with overlay injected', async () => {
    const res = await fetch(`${reviewUrl}/subpage.html`);
    expect(res.status).toBe(200);
    const html = await res.text();
    expect(html).toContain('<script type="module" src="/__visual_edit__/overlay.js"></script>');
    expect(html).toContain('Subpage Title');
  });

  it('serves non-HTML static assets without script injection', async () => {
    const res = await fetch(`${reviewUrl}/assets/style.css`);
    expect(res.status).toBe(200);
    const css = await res.text();
    expect(css).toContain('background: #fafafa;');
    expect(css).not.toContain('overlay.js');
  });

  it('blocks path traversal attempts with 403 Forbidden', async () => {
    // Attempt percent-encoded path traversals that bypass simple string checks
    const res1 = await fetch(`${reviewUrl}/..%2f..%2fpackage.json`);
    expect(res1.status).toBe(403);
    const body1 = await res1.text();
    expect(body1).toContain('Forbidden: Path Traversal Denied');

    const res2 = await fetch(`${reviewUrl}/%2e%2e%2f%2e%2e%2fpackage.json`);
    expect(res2.status).toBe(403);
    const body2 = await res2.text();
    expect(body2).toContain('Forbidden: Path Traversal Denied');

    const res3 = await fetch(`${reviewUrl}/%2e%2e%5c%2e%2e%5cpackage.json`);
    expect(res3.status).toBe(403);
    const body3 = await res3.text();
    expect(body3).toContain('Forbidden: Path Traversal Denied');
  });

  it('rejects invalid URL encodings and null bytes with 400 Bad Request', async () => {
    const resMalformed = await fetch(`${reviewUrl}/%FF`);
    expect(resMalformed.status).toBe(400);

    const resNull = await fetch(`${reviewUrl}/index.html%00.jpg`);
    expect(resNull.status).toBe(400);
  });
});

describe('Multiple Concurrent Servers & Port Fallback', () => {
  const dirA = path.resolve(process.cwd(), '.test-multi-a');
  const dirB = path.resolve(process.cwd(), '.test-multi-b');
  let serverA: VisualEditServer;
  let serverB: VisualEditServer;

  beforeAll(() => {
    fs.mkdirSync(dirA, { recursive: true });
    fs.mkdirSync(dirB, { recursive: true });
    fs.writeFileSync(path.join(dirA, 'index.html'), '<html><body>App A</body></html>');
    fs.writeFileSync(path.join(dirB, 'index.html'), '<html><body>App B</body></html>');
  });

  afterAll(async () => {
    if (serverA) await serverA.close();
    if (serverB) await serverB.close();
    if (fs.existsSync(dirA)) fs.rmSync(dirA, { recursive: true, force: true });
    if (fs.existsSync(dirB)) fs.rmSync(dirB, { recursive: true, force: true });
  });

  it('runs multiple apps simultaneously and auto-assigns next port on collision', async () => {
    const basePort = 19430;
    serverA = new VisualEditServer({
      target: path.join(dirA, 'index.html'),
      port: basePort,
      host: '127.0.0.1',
      rootDir: dirA,
    });
    const urlA = await serverA.listen();
    expect(urlA).toBe(`http://127.0.0.1:${basePort}`);

    serverB = new VisualEditServer({
      target: path.join(dirB, 'index.html'),
      port: basePort, // Request same port
      host: '127.0.0.1',
      rootDir: dirB,
    });
    const urlB = await serverB.listen();
    expect(urlB).toBe(`http://127.0.0.1:${basePort + 1}`);

    // Both servers respond independently
    const resA = await fetch(urlA);
    const htmlA = await resA.text();
    expect(htmlA).toContain('App A');

    const resB = await fetch(urlB);
    const htmlB = await resB.text();
    expect(htmlB).toContain('App B');
  });
});

describe('Proxy Compression Handling (Issue #22: Next.js gzip/brotli)', () => {
  const testDir = path.resolve(process.cwd(), '.test-compression-store');
  let upstreamServer: http.Server;
  let upstreamPort: number;
  let luxServer: VisualEditServer;
  let luxUrl: string;

  beforeAll(async () => {
    if (fs.existsSync(testDir)) {
      fs.rmSync(testDir, { recursive: true, force: true });
    }
    fs.mkdirSync(testDir, { recursive: true });

    // Upstream server that returns compressed HTML
    upstreamServer = http.createServer((req, res) => {
      const rawHtml = '<!DOCTYPE html><html><head><title>Compressed Page</title></head><body><h1>Hello Compressed</h1></body></html>';

      if (req.url === '/gzip') {
        const compressed = zlib.gzipSync(Buffer.from(rawHtml, 'utf-8'));
        res.writeHead(200, {
          'Content-Type': 'text/html; charset=utf-8',
          'Content-Encoding': 'gzip',
          'Content-Length': compressed.length.toString(),
        });
        res.end(compressed);
        return;
      }

      if (req.url === '/brotli') {
        const compressed = zlib.brotliCompressSync(Buffer.from(rawHtml, 'utf-8'));
        res.writeHead(200, {
          'Content-Type': 'text/html; charset=utf-8',
          'Content-Encoding': 'br',
          'Content-Length': compressed.length.toString(),
        });
        res.end(compressed);
        return;
      }

      // Default: inspect accept-encoding
      const acceptEncoding = req.headers['accept-encoding'] || '';
      if (acceptEncoding.includes('gzip')) {
        const compressed = zlib.gzipSync(Buffer.from(rawHtml, 'utf-8'));
        res.writeHead(200, {
          'Content-Type': 'text/html; charset=utf-8',
          'Content-Encoding': 'gzip',
        });
        res.end(compressed);
      } else {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(rawHtml);
      }
    });

    await new Promise<void>((resolve) => {
      upstreamServer.listen(0, '127.0.0.1', () => {
        const addr = upstreamServer.address() as any;
        upstreamPort = addr.port;
        resolve();
      });
    });

    luxServer = new VisualEditServer({
      target: `http://127.0.0.1:${upstreamPort}`,
      port: 0,
      host: '127.0.0.1',
      rootDir: testDir,
    });
    luxUrl = await luxServer.listen();
  });

  afterAll(async () => {
    await luxServer.close();
    await new Promise<void>((resolve) => upstreamServer.close(() => resolve()));
    if (fs.existsSync(testDir)) {
      fs.rmSync(testDir, { recursive: true, force: true });
    }
  });

  it('requests uncompressed content by sending accept-encoding: identity', async () => {
    const res = await fetch(`${luxUrl}/`);
    expect(res.status).toBe(200);
    const html = await res.text();
    expect(html).toContain('Hello Compressed');
    expect(html).toContain('<script type="module" src="/__visual_edit__/overlay.js"></script>');
  });

  it('decompresses upstream gzip HTML and injects overlay script cleanly without decoding error', async () => {
    const res = await fetch(`${luxUrl}/gzip`);
    expect(res.status).toBe(200);
    // Content-Encoding header should be stripped so browser does not throw ERR_CONTENT_DECODING_FAILED
    expect(res.headers.get('content-encoding')).toBeNull();
    const html = await res.text();
    expect(html).toContain('Hello Compressed');
    expect(html).toContain('<script type="module" src="/__visual_edit__/overlay.js"></script>');
  });

  it('decompresses upstream brotli HTML and injects overlay script cleanly', async () => {
    const res = await fetch(`${luxUrl}/brotli`);
    expect(res.status).toBe(200);
    expect(res.headers.get('content-encoding')).toBeNull();
    const html = await res.text();
    expect(html).toContain('Hello Compressed');
    expect(html).toContain('<script type="module" src="/__visual_edit__/overlay.js"></script>');
  });
});

describe('Parallel Sessions, Port Isolation, and Stale Session TTL', () => {
  const testDir = path.join(os.tmpdir(), `lux-parallel-test-${Date.now()}`);
  let store: EventStore;

  beforeAll(() => {
    fs.mkdirSync(testDir, { recursive: true });
    store = new EventStore(testDir);
  });

  afterAll(() => {
    if (fs.existsSync(testDir)) {
      fs.rmSync(testDir, { recursive: true, force: true });
    }
  });

  it('isolates pending reviews between parallel servers running on different ports', () => {
    // Session on Port 4320
    store.saveBatch({
      id: 'session_port_4320',
      timestamp: Date.now() - 5000,
      route: '/',
      url: 'http://127.0.0.1:4320/',
      status: 'draft',
      userPrompt: '',
      mutations: [],
      annotations: [
        {
          id: 'ann_4320',
          timestamp: Date.now() - 5000,
          type: 'element',
          targetSelector: '#hero-title',
          comment: 'Change title to bold on 4320',
        },
      ],
    });

    // Session on Port 4330
    store.saveBatch({
      id: 'session_port_4330',
      timestamp: Date.now(),
      route: '/',
      url: 'http://127.0.0.1:4330/',
      status: 'draft',
      userPrompt: '',
      mutations: [],
      annotations: [
        {
          id: 'ann_4330',
          timestamp: Date.now(),
          type: 'element',
          targetSelector: '#external-card',
          comment: 'Inspect layout on 4330',
        },
      ],
    });

    const pending4320 = store.getPendingReview({ port: 4320 });
    expect(pending4320?.id).toBe('session_port_4320');
    expect(pending4320?.annotations?.[0].comment).toBe('Change title to bold on 4320');

    const pending4330 = store.getPendingReview({ port: 4330 });
    expect(pending4330?.id).toBe('session_port_4330');
    expect(pending4330?.annotations?.[0].comment).toBe('Inspect layout on 4330');
  });

  it('preserves weekend sessions (e.g. 3 days old) while ignoring sessions older than 7-day TTL', () => {
    const eightDaysAgo = Date.now() - 8 * 24 * 60 * 60 * 1000;
    const threeDaysAgo = Date.now() - 3 * 24 * 60 * 60 * 1000;

    // Stale session (8 days old)
    store.saveBatch({
      id: 'session_stale_8d',
      timestamp: eightDaysAgo,
      route: '/',
      url: 'http://127.0.0.1:4340/',
      status: 'draft',
      userPrompt: '',
      mutations: [],
      annotations: [{ id: 'ann_old', timestamp: eightDaysAgo, type: 'element', comment: 'Old comment' }],
    });

    // Weekend session (3 days old)
    store.saveBatch({
      id: 'session_weekend_3d',
      timestamp: threeDaysAgo,
      route: '/',
      url: 'http://127.0.0.1:4340/',
      status: 'draft',
      userPrompt: '',
      mutations: [],
      annotations: [{ id: 'ann_weekend', timestamp: threeDaysAgo, type: 'element', comment: 'Weekend comment' }],
    });

    const pending = store.getPendingReview({ port: 4340 });
    expect(pending?.id).toBe('session_weekend_3d');
    expect(pending?.annotations?.[0].comment).toBe('Weekend comment');
    expect(store.getSession('session_stale_8d')).toBeUndefined();
  });

  it('prioritizes sessions with active live WebSocket connections', () => {
    store.saveBatch({
      id: 'session_tab_background',
      timestamp: Date.now() - 1000,
      route: '/',
      url: 'http://127.0.0.1:4350/',
      status: 'draft',
      userPrompt: '',
      mutations: [],
      annotations: [{ id: 'ann_bg', timestamp: Date.now() - 1000, type: 'element', comment: 'Background tab' }],
    });

    store.saveBatch({
      id: 'session_tab_active',
      timestamp: Date.now() - 5000, // older timestamp
      route: '/',
      url: 'http://127.0.0.1:4350/',
      status: 'draft',
      userPrompt: '',
      mutations: [],
      annotations: [{ id: 'ann_fg', timestamp: Date.now() - 5000, type: 'element', comment: 'Foreground active tab' }],
    });

    // Without activeSessionIds, latest timestamp wins
    const defaultPending = store.getPendingReview({ port: 4350 });
    expect(defaultPending?.id).toBe('session_tab_background');

    // With activeSessionIds prioritizing session_tab_active
    const prioritizedPending = store.getPendingReview({
      port: 4350,
      activeSessionIds: ['session_tab_active'],
    });
    expect(prioritizedPending?.id).toBe('session_tab_active');
    expect(prioritizedPending?.annotations?.[0].comment).toBe('Foreground active tab');
  });

  it('marks implemented only for the specified port without affecting parallel sessions', () => {
    store.markPendingSessionsImplemented({ port: 4320 });

    const session4320 = store.getSession('session_port_4320');
    expect(session4320?.status).toBe('implemented');

    const session4330 = store.getSession('session_port_4330');
    expect(session4330?.status).toBe('draft');
  });

  it('preserves comments created after agent review turn began and does not auto-resolve un-fetched drafts', () => {
    const store = new EventStore(path.join(os.tmpdir(), `lux-turn-test-${Date.now()}`));

    // Session 1: Never fetched by agent, still in draft
    store.saveBatch({
      id: 'session_unfetched_draft',
      timestamp: Date.now() - 5000,
      route: '/',
      url: 'http://127.0.0.1:4320/',
      status: 'draft',
      mutations: [],
      annotations: [{ id: 'a1', timestamp: Date.now() - 5000, type: 'element', comment: 'Work in progress' }],
    });

    // Session 2: Fetched by agent at T=now-3000, but user added a new comment at T=now-1000
    store.saveBatch({
      id: 'session_concurrent_comment',
      timestamp: Date.now() - 10000,
      route: '/',
      url: 'http://127.0.0.1:4320/',
      status: 'submitted',
      lastFetchedAt: Date.now() - 3000, // Agent review turn started here
      mutations: [],
      annotations: [
        { id: 'old_ann', timestamp: Date.now() - 5000, type: 'element', comment: 'Old comment' },
        { id: 'new_ann', timestamp: Date.now() - 1000, type: 'element', comment: 'Added while agent is working' },
      ],
    });

    // Session 3: Fetched by agent at T=now-2000, all comments are older (T=now-6000)
    store.saveBatch({
      id: 'session_implemented_cleanly',
      timestamp: Date.now() - 10000,
      route: '/',
      url: 'http://127.0.0.1:4320/',
      status: 'submitted',
      lastFetchedAt: Date.now() - 2000,
      mutations: [],
      annotations: [
        { id: 'done_ann', timestamp: Date.now() - 6000, type: 'element', comment: 'Addressed by agent' },
      ],
    });

    // Run auto-resolve with onlyIfOlderThanReviewTurn: true (file watcher behavior)
    store.markPendingSessionsImplemented({ port: 4320, onlyIfOlderThanReviewTurn: true });

    // Session 1: Unfetched draft MUST remain draft
    expect(store.getSession('session_unfetched_draft')?.status).toBe('draft');

    // Session 2: Has comments newer than lastFetchedAt; MUST remain submitted/pending!
    expect(store.getSession('session_concurrent_comment')?.status).toBe('submitted');

    // Session 3: All comments older than lastFetchedAt; MUST be marked implemented
    expect(store.getSession('session_implemented_cleanly')?.status).toBe('implemented');
  });

  it('isolates parallel live running servers end-to-end with WebSockets and file watcher', async () => {
    const liveDir = path.join(os.tmpdir(), `lux-live-parallel-${Date.now()}`);
    fs.mkdirSync(liveDir, { recursive: true });
    const html1 = path.join(liveDir, 'app1.html');
    const html2 = path.join(liveDir, 'app2.html');
    fs.writeFileSync(html1, '<html><body><h1>App 1</h1></body></html>');
    fs.writeFileSync(html2, '<html><body><h1>App 2</h1></body></html>');

    const s1 = new VisualEditServer({
      target: html1,
      port: 0,
      host: '127.0.0.1',
      rootDir: liveDir,
    });
    const s2 = new VisualEditServer({
      target: html2,
      port: 0,
      host: '127.0.0.1',
      rootDir: liveDir,
    });

    const url1 = await s1.listen();
    const url2 = await s2.listen();
    const port1 = parseInt(new URL(url1).port, 10);
    const port2 = parseInt(new URL(url2).port, 10);

    const { WebSocket } = await import('ws');
    const ws1 = new WebSocket(`ws://127.0.0.1:${port1}/__visual_edit__/ws`);
    const ws2 = new WebSocket(`ws://127.0.0.1:${port2}/__visual_edit__/ws`);

    await Promise.all([
      new Promise((resolve) => ws1.on('open', resolve)),
      new Promise((resolve) => ws2.on('open', resolve)),
    ]);

    // Send session 1 to server 1
    ws1.send(
      JSON.stringify({
        type: 'SYNC_SESSION',
        payload: {
          id: 'live_session_1',
          timestamp: Date.now(),
          route: '/',
          url: `http://127.0.0.1:${port1}/`,
          status: 'draft',
          userPrompt: '',
          mutations: [],
          annotations: [{ id: 'ann_live_1', timestamp: Date.now(), type: 'element', comment: 'Review 1' }],
        },
      })
    );

    // Send session 2 to server 2
    ws2.send(
      JSON.stringify({
        type: 'SYNC_SESSION',
        payload: {
          id: 'live_session_2',
          timestamp: Date.now() + 10,
          route: '/',
          url: `http://127.0.0.1:${port2}/`,
          status: 'draft',
          userPrompt: '',
          mutations: [],
          annotations: [{ id: 'ann_live_2', timestamp: Date.now() + 10, type: 'element', comment: 'Review 2' }],
        },
      })
    );

    // Allow WS to process & save to disk
    await new Promise((r) => setTimeout(r, 200));

    // Live HTTP GET /__visual_edit__/api/pending on each server
    const res1 = await fetch(`http://127.0.0.1:${port1}/__visual_edit__/api/pending`);
    const data1 = await res1.json();
    const res2 = await fetch(`http://127.0.0.1:${port2}/__visual_edit__/api/pending`);
    const data2 = await res2.json();

    expect(data1?.id).toBe('live_session_1');
    expect(data1?.annotations?.[0].comment).toBe('Review 1');

    expect(data2?.id).toBe('live_session_2');
    expect(data2?.annotations?.[0].comment).toBe('Review 2');

    // Trigger file change on app1
    fs.appendFileSync(html1, '\n<!-- live update -->');
    await new Promise((r) => setTimeout(r, 500));

    // Re-check HTTP pending endpoints
    const res1After = await fetch(`http://127.0.0.1:${port1}/__visual_edit__/api/pending`);
    const data1After = await res1After.json();
    const res2After = await fetch(`http://127.0.0.1:${port2}/__visual_edit__/api/pending`);
    const data2After = await res2After.json();

    // Server 1 session is now implemented, so pending is null
    expect(data1After).toBeNull();
    // Server 2 session is untouched, still pending
    expect(data2After?.id).toBe('live_session_2');

    ws1.close();
    ws2.close();
    await s1.close();
    await s2.close();
    if (fs.existsSync(liveDir)) {
      fs.rmSync(liveDir, { recursive: true, force: true });
    }
  });

  it('strictly discards empty sessions without mutations, annotations, or voice walkthroughs', async () => {
    const emptyDir = path.join(os.tmpdir(), `lux-empty-guard-${Date.now()}`);
    fs.mkdirSync(emptyDir, { recursive: true });
    const emptyStore = new EventStore(emptyDir);

    // Save an empty batch with status: submitted
    emptyStore.saveBatch({
      id: 'session_empty_1',
      timestamp: Date.now(),
      route: '/',
      status: 'submitted',
      mutations: [],
      annotations: [],
      voiceReviews: [],
      userPrompt: '',
    });

    // Should NOT be saved or returned as pending
    expect(emptyStore.getSession('session_empty_1')).toBeUndefined();
    expect(emptyStore.getPendingReview()).toBeNull();

    // Now save a batch with voice review content
    emptyStore.saveBatch({
      id: 'session_voice_real',
      timestamp: Date.now(),
      route: '/',
      status: 'draft',
      mutations: [],
      annotations: [],
      voiceReviews: [
        {
          id: 'vr_1',
          timestamp: Date.now(),
          transcript: 'Fix this',
          annotatedTranscript: 'Fix this [Target 1]',
          pins: [],
        },
      ],
      userPrompt: '',
    });

    const pending = emptyStore.getPendingReview();
    expect(pending).not.toBeNull();
    expect(pending?.id).toBe('session_voice_real');

    fs.rmSync(emptyDir, { recursive: true, force: true });
  });

  it('enforces session isolation across different appIds and injects __LUX_APP_ID__', async () => {
    const isoDir = path.join(os.tmpdir(), `lux-iso-test-${Date.now()}`);
    fs.mkdirSync(isoDir, { recursive: true });
    const htmlFile = path.join(isoDir, 'app.html');
    fs.writeFileSync(htmlFile, '<!DOCTYPE html><html><head><title>App</title></head><body><h1>Iso</h1></body></html>');

    const serverA = new VisualEditServer({
      target: htmlFile,
      port: 0,
      host: '127.0.0.1',
      rootDir: isoDir,
      appId: 'app_project_a',
    });
    const urlA = await serverA.listen();

    // Check injected HTML has window.__LUX_APP_ID__ = "app_project_a"
    const htmlRes = await fetch(urlA);
    const htmlContent = await htmlRes.text();
    expect(htmlContent).toContain('window.__LUX_APP_ID__ = "app_project_a"');

    // Attempt to submit batch with mismatched appId to server A via REST
    const badRes = await fetch(`${urlA}/__visual_edit__/api/edits`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id: 'session_from_project_b',
        appId: 'app_project_b',
        timestamp: Date.now(),
        route: '/',
        status: 'submitted',
        mutations: [],
        annotations: [{ id: 'ann_b', timestamp: Date.now(), type: 'element', comment: 'From B' }],
      }),
    });
    expect(badRes.status).toBe(400);

    // Submit valid batch with matching appId
    const goodRes = await fetch(`${urlA}/__visual_edit__/api/edits`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id: 'session_from_project_a',
        appId: 'app_project_a',
        timestamp: Date.now(),
        route: '/',
        status: 'submitted',
        mutations: [],
        annotations: [{ id: 'ann_a', timestamp: Date.now(), type: 'element', comment: 'From A' }],
      }),
    });
    expect(goodRes.status).toBe(200);

    // GET pending on server A returns session A
    const pendingRes = await fetch(`${urlA}/__visual_edit__/api/pending`);
    const pendingData = await pendingRes.json();
    expect(pendingData?.id).toBe('session_from_project_a');

    await serverA.close();
    fs.rmSync(isoDir, { recursive: true, force: true });
  });

  it('writes .visual-edit/server.json on listen() and removes it on close()', async () => {
    const metaDir = path.resolve(testDir, 'meta-test');
    fs.mkdirSync(metaDir, { recursive: true });
    const htmlFile = path.resolve(metaDir, 'index.html');
    fs.writeFileSync(htmlFile, '<html><body>Meta Test</body></html>');

    const metaServer = new VisualEditServer({
      target: htmlFile,
      port: 0,
      host: '127.0.0.1',
      rootDir: metaDir,
      appId: 'test_meta_app',
    });

    const metaFile = path.resolve(metaDir, '.visual-edit', 'server.json');
    expect(fs.existsSync(metaFile)).toBe(false);

    const sUrl = await metaServer.listen();
    expect(fs.existsSync(metaFile)).toBe(true);

    const content = JSON.parse(fs.readFileSync(metaFile, 'utf-8'));
    expect(content.pid).toBe(process.pid);
    expect(content.url).toBe(sUrl);
    expect(content.appId).toBe('test_meta_app');
    expect(content.port).toBeGreaterThan(0);

    await metaServer.close();
    expect(fs.existsSync(metaFile)).toBe(false);

    fs.rmSync(metaDir, { recursive: true, force: true });
  });

  it('isolates EventStore instances across different directories without clobbering', () => {
    const dirA = path.resolve(process.cwd(), '.test-store-a');
    const dirB = path.resolve(process.cwd(), '.test-store-b');
    const storeA1 = EventStore.getInstance(dirA);
    const storeB = EventStore.getInstance(dirB);
    const storeA2 = EventStore.getInstance(dirA);

    expect(storeA1).toBe(storeA2);
    expect(storeA1).not.toBe(storeB);

    fs.rmSync(dirA, { recursive: true, force: true });
    fs.rmSync(dirB, { recursive: true, force: true });
  });

  it('supports pin Q&A replies via /__visual_edit__/api/comments and WebSocket SYNC_THREADS/COMMENT_REPLY/COMMENT_RESOLVED', async () => {
    const qaDir = path.join(os.tmpdir(), `lux-qa-ws-test-${Date.now()}`);
    fs.mkdirSync(qaDir, { recursive: true });
    const htmlFile = path.join(qaDir, 'index.html');
    fs.writeFileSync(htmlFile, '<html><body><button id="qa-cta">Buy</button></body></html>');

    const qaServer = new VisualEditServer({
      target: htmlFile,
      port: 0,
      host: '127.0.0.1',
      rootDir: qaDir,
    });
    const qaUrl = await qaServer.listen();
    const qaPort = parseInt(new URL(qaUrl).port, 10);

    const { WebSocket } = await import('ws');
    const ws = new WebSocket(`ws://127.0.0.1:${qaPort}/__visual_edit__/ws`);
    const received: Array<{ type: string; payload: any }> = [];
    ws.on('message', (raw) => {
      try {
        received.push(JSON.parse(raw.toString()));
      } catch {
        // ignore
      }
    });

    await new Promise<void>((resolve) => ws.on('open', () => resolve()));
    await new Promise((r) => setTimeout(r, 80));
    expect(received.some((m) => m.type === 'SYNC_THREADS' && Array.isArray(m.payload))).toBe(true);

    // Client sends a batch with a question annotation
    ws.send(
      JSON.stringify({
        type: 'SUBMIT_BATCH',
        payload: {
          id: 'sess_qa_ws',
          timestamp: Date.now(),
          route: '/',
          url: qaUrl,
          status: 'submitted',
          reviewMode: 'live',
          mutations: [],
          annotations: [
            {
              id: 'ann_ws_q',
              timestamp: Date.now(),
              type: 'element',
              targetSelector: '#qa-cta',
              comment: 'Why is this CTA secondary?',
            },
          ],
        },
      })
    );
    await new Promise((r) => setTimeout(r, 120));

    // Server receives agent reply via REST
    const replyRes = await fetch(`${qaUrl}/__visual_edit__/api/comments`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'reply',
        annotationId: 'ann_ws_q',
        message: 'Hero banner holds the primary CTA above the fold.',
        agentId: 'codex',
      }),
    });
    expect(replyRes.status).toBe(200);
    const replyData = await replyRes.json();
    expect(replyData.success).toBe(true);
    expect(replyData.sessionRemainingPending).toBe(false);

    await new Promise((r) => setTimeout(r, 100));
    const replyEvent = received.find((m) => m.type === 'COMMENT_REPLY');
    expect(replyEvent?.payload?.annotation?.id).toBe('ann_ws_q');
    expect(replyEvent?.payload?.reply?.message).toContain('Hero banner');

    // Verify GET /__visual_edit__/api/comments lists it
    const listRes = await fetch(`${qaUrl}/__visual_edit__/api/comments`);
    const listData = await listRes.json();
    expect(listData).toHaveLength(1);

    // Client resolves via WS -> COMMENT_RESOLVED broadcast & list empty
    ws.send(
      JSON.stringify({
        type: 'RESOLVE_COMMENT',
        payload: { annotationId: 'ann_ws_q', sessionId: 'sess_qa_ws' },
      })
    );
    await new Promise((r) => setTimeout(r, 100));
    expect(received.some((m) => m.type === 'COMMENT_RESOLVED' && m.payload?.annotationId === 'ann_ws_q')).toBe(true);

    const listAfterRes = await fetch(`${qaUrl}/__visual_edit__/api/comments`);
    expect(await listAfterRes.json()).toHaveLength(0);

    ws.close();
    await qaServer.close();
    fs.rmSync(qaDir, { recursive: true, force: true });
  });

  it('supports agent-initiated comment pins, waitForClientMs, standalone resolve halo, and defaultReviewMode', async () => {
    const agentDir = path.join(os.tmpdir(), `lux-agent-pin-test-${Date.now()}`);
    fs.mkdirSync(agentDir, { recursive: true });
    const htmlFile = path.join(agentDir, 'index.html');
    fs.writeFileSync(htmlFile, '<html><head></head><body><div id="diagram-canvas">Hello</div></body></html>');

    const srv = new VisualEditServer({
      target: htmlFile,
      port: 0,
      host: '127.0.0.1',
      rootDir: agentDir,
      defaultReviewMode: 'live',
    });
    const srvUrl = await srv.listen();
    const srvPort = parseInt(new URL(srvUrl).port, 10);

    // 1. Injected HTML sets window.__LUX_DEFAULT_REVIEW_MODE__ = "live"
    const htmlRes = await fetch(srvUrl);
    const htmlText = await htmlRes.text();
    expect(htmlText).toContain('window.__LUX_DEFAULT_REVIEW_MODE__ = "live"');

    // 2. waitForClientMs waits until WS connects
    const { WebSocket } = await import('ws');
    const waitStatusPromise = fetch(`${srvUrl}/__visual_edit__/api/status?waitForClientMs=3000`).then((r) =>
      r.json()
    );
    await new Promise((r) => setTimeout(r, 80));

    const ws = new WebSocket(`ws://127.0.0.1:${srvPort}/__visual_edit__/ws`);
    const received: Array<{ type: string; payload: any }> = [];
    ws.on('message', (raw) => {
      try {
        received.push(JSON.parse(raw.toString()));
      } catch {
        // ignore
      }
    });

    const waitStatus = await waitStatusPromise;
    expect(waitStatus.connectedClients).toBeGreaterThanOrEqual(1);
    expect(waitStatus.reviewMode).toBe('live');

    // 3. Create agent-initiated pin via POST /__visual_edit__/api/comments action: "create"
    const createRes = await fetch(`${srvUrl}/__visual_edit__/api/comments`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'create',
        targetSelector: '#diagram-canvas',
        message: 'Welcome to the live diagram!',
        agentId: 'LUX Guide',
        open: true,
      }),
    });
    expect(createRes.status).toBe(200);
    const createData = await createRes.json();
    expect(createData.success).toBe(true);
    expect(createData.annotation.author).toBe('agent');
    expect(createData.annotation.autoOpen).toBe(true);

    await new Promise((r) => setTimeout(r, 80));
    const replyEvent = received.find(
      (m) => m.type === 'COMMENT_REPLY' && m.payload?.annotation?.id === createData.annotation.id
    );
    expect(replyEvent?.payload?.open).toBe(true);

    // Must NOT surface as pending review before user replies
    const pendingBefore = await fetch(`${srvUrl}/__visual_edit__/api/pending`).then((r) => r.json());
    expect(pendingBefore).toBeNull();

    // 4. Reconnecting client receives the agent pin in SYNC_THREADS
    const ws2 = new WebSocket(`ws://127.0.0.1:${srvPort}/__visual_edit__/ws`);
    const received2: Array<{ type: string; payload: any }> = [];
    ws2.on('message', (raw) => {
      try {
        received2.push(JSON.parse(raw.toString()));
      } catch {
        // ignore
      }
    });
    await new Promise<void>((resolve) => ws2.on('open', () => resolve()));
    await new Promise((r) => setTimeout(r, 80));
    const syncThreads = received2.find((m) => m.type === 'SYNC_THREADS');
    expect(syncThreads?.payload?.some((t: any) => t.id === createData.annotation.id)).toBe(true);

    // 5. User submits a follow-up on the agent pin -> surfaces as pending review
    ws.send(
      JSON.stringify({
        type: 'SUBMIT_BATCH',
        payload: {
          id: 'sess_agent_follow',
          timestamp: Date.now(),
          route: '/',
          url: srvUrl,
          status: 'submitted',
          reviewMode: 'live',
          mutations: [],
          annotations: [
            {
              ...createData.annotation,
              thread: [
                {
                  id: 'm_user_q',
                  author: 'user',
                  message: 'How does Live Mode wake?',
                  timestamp: Date.now(),
                },
              ],
            },
          ],
        },
      })
    );
    await new Promise((r) => setTimeout(r, 100));
    const pendingAfter = await fetch(`${srvUrl}/__visual_edit__/api/pending`).then((r) => r.json());
    expect(pendingAfter?.id).toBe('sess_agent_follow');
    expect(pendingAfter?.annotations?.[0]?.author).toBe('agent');

    // Resolve session and then verify standalone resolve halo when no active session exists
    await fetch(`${srvUrl}/__visual_edit__/api/status`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'resolve',
        sessionId: 'sess_agent_follow',
        force: true,
      }),
    });

    const standaloneRes = await fetch(`${srvUrl}/__visual_edit__/api/status`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'resolve',
        modifiedSelectors: ['#diagram-canvas'],
        reply: 'Expanded diagram',
      }),
    });
    expect(standaloneRes.status).toBe(200);
    const standaloneData = await standaloneRes.json();
    expect(standaloneData.standalone).toBe(true);

    await new Promise((r) => setTimeout(r, 80));
    const haloMsg = received2.find(
      (m) =>
        m.type === 'STATUS_CHANGE' &&
        (m as { sessionId?: string }).sessionId === 'standalone' &&
        m.payload?.verificationTargets?.some((t: any) => t.selector === '#diagram-canvas')
    );
    expect(haloMsg).toBeDefined();
    expect(haloMsg?.payload?.standalone).toBe(true);

    // Switching review mode after startup is preserved in injected HTML across reloads
    const modeSwitchRes = await fetch(`${srvUrl}/__visual_edit__/api/status`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'setReviewMode', reviewMode: 'batch' }),
    });
    expect(modeSwitchRes.status).toBe(200);
    const reloadedHtml = await fetch(srvUrl).then((r) => r.text());
    expect(reloadedHtml).toContain('window.__LUX_DEFAULT_REVIEW_MODE__ = "batch"');

    ws.close();
    ws2.close();
    await srv.close();
    fs.rmSync(agentDir, { recursive: true, force: true });
  });
});
