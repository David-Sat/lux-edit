// @vitest-environment happy-dom
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { h, render } from 'preact';
import { act } from 'preact/test-utils';
import { CommentPins } from '../inspector/comment-pins.js';
import { FormattedThreadMessage } from '../inspector/comment-thread.js';
import { sanitizeMarkdownHref } from '../inspector/markdown.js';
import { computePinTooltipPlacement } from '../inspector/pin-position.js';
import { OverlayStateManager } from '../inspector/state.js';

describe('FormattedThreadMessage Markdown rendering', () => {
  let mountEl: HTMLDivElement;

  beforeEach(() => {
    mountEl = document.createElement('div');
    document.body.appendChild(mountEl);
  });

  afterEach(() => {
    render(null, mountEl);
    mountEl.remove();
  });

  function renderMsg(text: string): HTMLElement {
    render(h(FormattedThreadMessage, { text }), mountEl);
    return mountEl.querySelector('.ve-thread-msg-body') as HTMLElement;
  }

  it('renders headings h1-h6 with inline formatting', () => {
    const body = renderMsg(
      [
        '# Heading **One**',
        '## Heading *Two*',
        '### Heading `Three` ###',
        '#### Deep Heading',
      ].join('\n')
    );

    const h1 = body.querySelector('h1.ve-thread-heading.ve-thread-h1');
    const h2 = body.querySelector('h2.ve-thread-heading.ve-thread-h2');
    const h3 = body.querySelector('h3.ve-thread-heading.ve-thread-h3');
    const h4 = body.querySelector('h4.ve-thread-heading.ve-thread-h3');

    expect(h1?.querySelector('strong')?.textContent).toBe('One');
    expect(h2?.querySelector('em')?.textContent).toBe('Two');
    expect(h3?.querySelector('code.ve-thread-inline-code')?.textContent).toBe('Three');
    expect(h3?.textContent).toBe('Heading Three');
    expect(h4?.textContent).toBe('Deep Heading');
  });

  it('renders bold, italic, bold+italic, strikethrough, escapes, and protects snake_case & inline code', () => {
    const body = renderMsg(
      'Text **bold** __double__ *italic* _word_ ***both*** ~~gone~~ \\*escaped\\* `**raw** _code_` ann_mx4t7s3a_8r9a snake_case_id'
    );

    const strongs = Array.from(body.querySelectorAll('strong')).map((el) => el.textContent);
    const ems = Array.from(body.querySelectorAll('em')).map((el) => el.textContent);
    const dels = Array.from(body.querySelectorAll('del.ve-thread-del')).map((el) => el.textContent);
    const codes = Array.from(body.querySelectorAll('code.ve-thread-inline-code')).map((el) => el.textContent);

    expect(strongs).toEqual(['bold', 'double', 'both']);
    expect(ems).toEqual(['italic', 'word', 'both']);
    expect(dels).toEqual(['gone']);
    expect(codes).toEqual(['**raw** _code_']);
    expect(body.textContent).toContain('*escaped*');
    expect(body.textContent).toContain('ann_mx4t7s3a_8r9a');
    expect(body.textContent).toContain('snake_case_id');
  });

  it('supports nested inline formatting inside bold and links', () => {
    const body = renderMsg('**bold with `code` and *nested*** and [**link**](https://example.com)');
    const strongs = body.querySelectorAll('strong');
    expect(strongs.length).toBe(2);
    expect(strongs[0].querySelector('code.ve-thread-inline-code')?.textContent).toBe('code');
    expect(strongs[0].querySelector('em')?.textContent).toBe('nested');
    const link = body.querySelector('a.ve-thread-link') as HTMLAnchorElement | null;
    expect(link?.getAttribute('href')).toBe('https://example.com/');
    expect(link?.querySelector('strong')?.textContent).toBe('link');
  });

  it('validates link protocols and rejects dangerous schemes cleanly', () => {
    expect(sanitizeMarkdownHref('https://example.com/path')).toBe('https://example.com/path');
    expect(sanitizeMarkdownHref('http://localhost:4323/')).toBe('http://localhost:4323/');
    expect(sanitizeMarkdownHref('mailto:dev@example.com')).toBe('mailto:dev@example.com');
    expect(sanitizeMarkdownHref('javascript:alert(1)')).toBeNull();
    expect(sanitizeMarkdownHref('  JAVASCRIPT:alert(1)  ')).toBeNull();
    expect(sanitizeMarkdownHref('data:text/html,<script>alert(1)</script>')).toBeNull();
    expect(sanitizeMarkdownHref('vbscript:msgbox(1)')).toBeNull();
    expect(sanitizeMarkdownHref('https://example.com/\u0000bad')).toBeNull();

    const body = renderMsg(
      [
        '[Safe](https://example.com/a_(b) "title")',
        '[Mail](mailto:test@example.com)',
        '[BadJS](javascript:alert(1))',
        '[BadData](data:text/html,<script>alert(1)</script>)',
        'Bare https://lux-edit.dev/docs.',
      ].join(' ')
    );

    const links = Array.from(body.querySelectorAll('a.ve-thread-link')) as HTMLAnchorElement[];
    expect(links.map((a) => a.getAttribute('href'))).toEqual([
      'https://example.com/a_(b)',
      'mailto:test@example.com',
      'https://lux-edit.dev/docs',
    ]);
    for (const a of links) {
      expect(a.getAttribute('target')).toBe('_blank');
      expect(a.getAttribute('rel')).toBe('noopener noreferrer');
    }
    expect(body.textContent).toContain('BadJS');
    expect(body.textContent).toContain('BadData');
  });

  it('escapes raw HTML tags safely without injecting DOM elements', () => {
    const body = renderMsg('<script>alert(1)</script> <img src=x onerror=alert(1)>');
    expect(body.querySelector('script')).toBeNull();
    expect(body.querySelector('img')).toBeNull();
    expect(body.textContent).toContain('<script>alert(1)</script>');
    expect(body.textContent).toContain('<img src=x onerror=alert(1)>');
  });

  it('renders unordered lists, task lists, and ordered lists with start offsets', () => {
    const body = renderMsg(
      [
        '- First bullet',
        '* **Second** bullet',
        '• Third bullet',
        '- [x] Checked task',
        '- [ ] Unchecked task',
        '',
        '3. Third item',
        '4. Fourth `item`',
      ].join('\n')
    );

    const ul = body.querySelector('ul.ve-thread-bullets');
    expect(ul?.querySelectorAll('li').length).toBe(5);
    const taskChecks = Array.from(ul?.querySelectorAll('.ve-thread-task-check') ?? []);
    expect(taskChecks.length).toBe(2);
    expect(taskChecks[0].classList.contains('is-checked')).toBe(true);
    expect(taskChecks[1].classList.contains('is-checked')).toBe(false);

    const ol = body.querySelector('ol.ve-thread-ordered-list');
    expect(ol?.getAttribute('start')).toBe('3');
    expect(ol?.querySelectorAll('li').length).toBe(2);
    expect(ol?.querySelectorAll('li')[1].querySelector('code')?.textContent).toBe('item');
  });

  it('renders blockquotes and horizontal rules', () => {
    const body = renderMsg(
      ['> Quoted **bold** text', '> Second line', '', '---', '', '***'].join('\n')
    );

    const bq = body.querySelector('blockquote.ve-thread-blockquote');
    expect(bq).not.toBeNull();
    expect(bq?.querySelector('strong')?.textContent).toBe('bold');
    expect(bq?.querySelector('br')).not.toBeNull();
    expect(body.querySelectorAll('hr.ve-thread-hr').length).toBe(2);
  });

  it('renders fenced code blocks with optional language badges and tilde fences', () => {
    const body = renderMsg(
      [
        '```ts',
        'const x = "**not bold**";',
        '```',
        '~~~',
        'plain code',
        '~~~',
      ].join('\n')
    );

    const wrap = body.querySelector('.ve-thread-code-wrap');
    expect(wrap?.querySelector('.ve-thread-code-lang')?.textContent).toBe('ts');
    expect(wrap?.querySelector('pre.ve-thread-code-block code')?.textContent).toBe(
      'const x = "**not bold**";'
    );
    expect(wrap?.querySelector('strong')).toBeNull();

    const pres = body.querySelectorAll('pre.ve-thread-code-block');
    expect(pres.length).toBe(2);
    expect(pres[1].textContent).toBe('plain code');
  });

  it('renders GFM pipe tables with alignment, escaped pipes, and inline formatting', () => {
    const body = renderMsg(
      [
        '| Feature | Status | Score |',
        '| :--- | :---: | ---: |',
        '| **Bold** & `code` | Ready | 100% |',
        '| Pipe \\| cell | Pending | 0% |',
      ].join('\n')
    );

    const table = body.querySelector('.ve-thread-table-wrap > table.ve-thread-table');
    expect(table).not.toBeNull();
    const ths = Array.from(table?.querySelectorAll('thead th') ?? []);
    expect(ths.map((th) => th.textContent)).toEqual(['Feature', 'Status', 'Score']);
    expect((ths[0] as HTMLElement).style.textAlign).toBe('left');
    expect((ths[1] as HTMLElement).style.textAlign).toBe('center');
    expect((ths[2] as HTMLElement).style.textAlign).toBe('right');

    const rows = Array.from(table?.querySelectorAll('tbody tr') ?? []);
    expect(rows.length).toBe(2);
    expect(rows[0].querySelector('strong')?.textContent).toBe('Bold');
    expect(rows[0].querySelector('code')?.textContent).toBe('code');
    expect(rows[1].querySelectorAll('td')[0].textContent).toBe('Pipe | cell');
  });

  it('parses mixed blocks cleanly even without blank lines between them', () => {
    const body = renderMsg(
      [
        '### Markdown check',
        '**Bold**, *italic*, ~~strike~~, `inline_code()`, and [link](https://example.com)',
        '- First bullet',
        '1. First step',
        '> Blockquote note',
        '| Col A | Col B |',
        '| --- | --- |',
        '| A1 | B1 |',
      ].join('\n')
    );

    expect(body.querySelector('h3.ve-thread-heading')).not.toBeNull();
    expect(body.querySelector('p.ve-thread-paragraph')).not.toBeNull();
    expect(body.querySelector('ul.ve-thread-bullets')).not.toBeNull();
    expect(body.querySelector('ol.ve-thread-ordered-list')).not.toBeNull();
    expect(body.querySelector('blockquote.ve-thread-blockquote')).not.toBeNull();
    expect(body.querySelector('table.ve-thread-table')).not.toBeNull();
  });
});

describe('computePinTooltipPlacement', () => {
  it('opens above without maxHeight when tooltip fits cleanly above', () => {
    const res = computePinTooltipPlacement({
      x: 500,
      y: 500,
      viewportX: 500,
      viewportY: 500,
      viewportWidth: 1200,
      viewportHeight: 900,
      tooltipWidth: 332,
      tooltipHeight: 320,
    });

    expect(res.placement).toBe('above');
    expect(res.top).toBe(481);
    expect(res.translateY).toBe('-100%');
    expect(res.translateX).toBe('0%');
    expect(res.left).toBe(334);
    expect(res.maxHeight).toBeNull();
  });

  it('flips below immediately when tall tooltip exceeds spaceAbove even past old 340px threshold', () => {
    const res = computePinTooltipPlacement({
      x: 500,
      y: 420,
      viewportX: 500,
      viewportY: 420,
      viewportWidth: 1200,
      viewportHeight: 1000,
      tooltipWidth: 332,
      tooltipHeight: 500,
    });

    expect(res.placement).toBe('below');
    expect(res.top).toBe(439);
    expect(res.translateY).toBe('0%');
    expect(res.maxHeight).toBeNull();
  });

  it('picks the side with more space and bounds maxHeight when neither side fits the full tooltip', () => {
    const res = computePinTooltipPlacement({
      x: 400,
      y: 360,
      viewportX: 400,
      viewportY: 360,
      viewportWidth: 1000,
      viewportHeight: 760,
      tooltipWidth: 332,
      tooltipHeight: 520,
    });

    // spaceAbove = 360 - 19 - 12 = 329; spaceBelow = 760 - 360 - 19 - 12 = 369
    expect(res.placement).toBe('below');
    expect(res.top).toBe(379);
    expect(res.translateY).toBe('0%');
    expect(res.maxHeight).toBe(369);
  });

  it('clamps left smoothly inside viewport margins near both left and right edges', () => {
    const leftEdge = computePinTooltipPlacement({
      x: 10,
      y: 400,
      viewportX: 10,
      viewportY: 400,
      viewportWidth: 1000,
      viewportHeight: 800,
      tooltipWidth: 332,
      tooltipHeight: 200,
    });
    expect(leftEdge.left).toBe(12);

    const rightEdge = computePinTooltipPlacement({
      x: 990,
      y: 400,
      viewportX: 990,
      viewportY: 400,
      viewportWidth: 1000,
      viewportHeight: 800,
      tooltipWidth: 332,
      tooltipHeight: 200,
    });
    expect(rightEdge.left).toBe(1000 - 12 - 332);
  });
});

describe('CommentPins viewport-aware tooltip placement integration', () => {
  const flushRender = () => new Promise<void>((resolve) => setTimeout(() => resolve(), 30));
  const storageMap = new Map<string, string>();
  const origInnerWidth = window.innerWidth;
  const origInnerHeight = window.innerHeight;
  const origOffsetWidthDesc = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetWidth');
  const origOffsetHeightDesc = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetHeight');

  beforeEach(() => {
    storageMap.clear();
    const mockStorage = {
      getItem: (key: string) => storageMap.get(key) ?? null,
      setItem: (key: string, val: string) => storageMap.set(key, String(val)),
      removeItem: (key: string) => storageMap.delete(key),
      clear: () => storageMap.clear(),
      get length() {
        return storageMap.size;
      },
      key: (i: number) => Array.from(storageMap.keys())[i] ?? null,
    };
    Object.defineProperty(window, 'localStorage', { value: mockStorage, configurable: true });
    Object.defineProperty(globalThis, 'localStorage', { value: mockStorage, configurable: true });

    window.history.replaceState({}, '', '/');
    document.body.innerHTML = '';

    (globalThis as Record<string, unknown>).WebSocket = class {
      public readyState = 1;
      public send = vi.fn();
      public close = vi.fn();
      public onmessage = null;
      public onclose = null;
    };
    (globalThis as Record<string, unknown>).fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({}),
    });

    OverlayStateManager.resetInstance();
  });

  afterEach(() => {
    OverlayStateManager.resetInstance();
    delete (globalThis as Record<string, unknown>).WebSocket;
    Object.defineProperty(window, 'innerWidth', { value: origInnerWidth, configurable: true });
    Object.defineProperty(window, 'innerHeight', { value: origInnerHeight, configurable: true });
    if (origOffsetWidthDesc) {
      Object.defineProperty(HTMLElement.prototype, 'offsetWidth', origOffsetWidthDesc);
    } else {
      delete (HTMLElement.prototype as unknown as Record<string, unknown>).offsetWidth;
    }
    if (origOffsetHeightDesc) {
      Object.defineProperty(HTMLElement.prototype, 'offsetHeight', origOffsetHeightDesc);
    } else {
      delete (HTMLElement.prototype as unknown as Record<string, unknown>).offsetHeight;
    }
    document.body.innerHTML = '';
    vi.restoreAllMocks();
  });

  it('measures tall thread tooltips and flips below or constrains maxBlockSize instead of clipping at the top', async () => {
    Object.defineProperty(HTMLElement.prototype, 'offsetWidth', {
      configurable: true,
      get() {
        return (this as HTMLElement).classList?.contains('ve-pin-tooltip') ? 332 : 0;
      },
    });
    Object.defineProperty(HTMLElement.prototype, 'offsetHeight', {
      configurable: true,
      get() {
        return (this as HTMLElement).classList?.contains('ve-pin-tooltip') ? 460 : 0;
      },
    });

    Object.defineProperty(window, 'innerWidth', { value: 1200, configurable: true });
    Object.defineProperty(window, 'innerHeight', { value: 900, configurable: true });

    const target = document.createElement('div');
    target.id = 'hero-card';
    target.getBoundingClientRect = () =>
      ({
        left: 200,
        top: 400,
        width: 240,
        height: 120,
        right: 440,
        bottom: 520,
        x: 200,
        y: 400,
        toJSON: () => ({}),
      }) as DOMRect;
    document.body.appendChild(target);

    const state = OverlayStateManager.getInstance();
    state.handleRouteChange('/');
    state.annotations = [
      {
        id: 'ann_tall_1',
        timestamp: Date.now() - 60_000,
        type: 'element',
        targetSelector: '#hero-card',
        bounds: { x: 200, y: 400, width: 240, height: 120 },
        pathname: '/',
        comment: 'Tall markdown reply question',
        answeredAt: Date.now() - 10_000,
        hasUnreadReply: false,
        thread: [
          {
            id: 'reply_tall',
            author: 'agent',
            message: '### Summary\n\n- Line 1\n- Line 2\n- Line 3',
            timestamp: Date.now(),
          },
        ],
      },
    ];

    const mount = document.createElement('div');
    document.body.appendChild(mount);

    render(h(CommentPins, {}), mount);
    await flushRender();

    const pin = mount.querySelector('.ve-pin') as HTMLElement;
    expect(pin).not.toBeNull();

    // viewportY = 400 + 12 = 412 => spaceAbove = 381 (< 460), spaceBelow = 900 - 412 - 31 = 457
    await act(() => {
      pin.click();
    });
    await flushRender();

    let tooltip = mount.querySelector('.ve-pin-tooltip') as HTMLElement | null;
    expect(tooltip).not.toBeNull();
    expect(tooltip?.classList.contains('ve-pin-tooltip-below')).toBe(true);

    // Shrink viewport height so neither side fits 460px; spaceAbove (381) > spaceBelow (257)
    Object.defineProperty(window, 'innerHeight', { value: 700, configurable: true });
    await act(() => {
      window.dispatchEvent(new Event('resize'));
    });
    await flushRender();

    tooltip = mount.querySelector('.ve-pin-tooltip') as HTMLElement | null;
    expect(tooltip?.classList.contains('ve-pin-tooltip-above')).toBe(true);
    expect(tooltip?.classList.contains('ve-pin-tooltip--constrained')).toBe(true);
    expect(tooltip?.style.maxBlockSize).toBe('381px');

    render(null, mount);
  });

  it('renders agent-initiated pins with agent styling and auto-opens remotely without stealing focus', async () => {
    const target = document.createElement('div');
    target.id = 'agent-target';
    target.getBoundingClientRect = () =>
      ({
        left: 160,
        top: 260,
        width: 200,
        height: 90,
        right: 360,
        bottom: 350,
        x: 160,
        y: 260,
        toJSON: () => ({}),
      }) as DOMRect;
    document.body.appendChild(target);

    const unrelatedInput = document.createElement('input');
    document.body.appendChild(unrelatedInput);
    unrelatedInput.focus();

    const state = OverlayStateManager.getInstance();
    state.handleRouteChange('/');

    const mount = document.createElement('div');
    document.body.appendChild(mount);
    render(h(CommentPins, {}), mount);
    await flushRender();

    await act(() => {
      (state as any).handleCommentReply({
        open: true,
        annotation: {
          id: 'ann_agent_demo',
          timestamp: Date.now(),
          type: 'element',
          targetSelector: '#agent-target',
          pathname: '/',
          comment: 'Live Mode is active!',
          author: 'agent',
          agentId: 'LUX Guide',
          thread: [],
          autoOpen: true,
        },
      });
    });
    await flushRender();

    const pin = mount.querySelector('.ve-pin') as HTMLElement | null;
    expect(pin?.classList.contains('ve-pin-agent')).toBe(true);
    expect(state.openPinThreadId).toBe('ann_agent_demo');

    const tooltip = mount.querySelector('.ve-pin-tooltip') as HTMLElement | null;
    expect(tooltip).not.toBeNull();
    expect(tooltip?.querySelector('.ve-thread-pill-label')?.textContent).toBe('LUX Guide · #1');
    const firstMsg = tooltip?.querySelector('.ve-thread-msg');
    expect(firstMsg?.classList.contains('ve-thread-msg--agent')).toBe(true);
    expect(document.activeElement).toBe(unrelatedInput);

    render(null, mount);
  });

  it('does not auto-open a pin popover when ThreadPanel is already open', async () => {
    const state = OverlayStateManager.getInstance();
    state.isThreadPanelOpen = true;

    await act(() => {
      (state as any).handleCommentReply({
        open: true,
        annotation: {
          id: 'ann_agent_panel_open',
          timestamp: Date.now(),
          type: 'element',
          targetSelector: '#missing-ok',
          pathname: '/',
          comment: 'Do not overlap ThreadPanel',
          author: 'agent',
          agentId: 'LUX Guide',
          thread: [],
          autoOpen: true,
        },
      });
    });

    expect(state.openPinThreadId).toBeNull();
  });

  it('renders only one tooltip when a multi-element pin is auto-opened remotely', async () => {
    const elA = document.createElement('div');
    elA.id = 'multi-a';
    elA.getBoundingClientRect = () =>
      ({ left: 100, top: 200, width: 140, height: 60, right: 240, bottom: 260, x: 100, y: 200, toJSON: () => ({}) }) as DOMRect;
    const elB = document.createElement('div');
    elB.id = 'multi-b';
    elB.getBoundingClientRect = () =>
      ({ left: 320, top: 200, width: 140, height: 60, right: 460, bottom: 260, x: 320, y: 200, toJSON: () => ({}) }) as DOMRect;
    document.body.appendChild(elA);
    document.body.appendChild(elB);

    const state = OverlayStateManager.getInstance();
    state.handleRouteChange('/');

    const mount = document.createElement('div');
    document.body.appendChild(mount);
    render(h(CommentPins, {}), mount);
    await flushRender();

    await act(() => {
      (state as any).handleCommentReply({
        open: true,
        annotation: {
          id: 'ann_multi_remote',
          timestamp: Date.now(),
          type: 'multi',
          targetSelector: '#multi-a',
          pathname: '/',
          comment: 'Comparing two nodes',
          targets: [
            { targetSelector: '#multi-a', pathname: '/' },
            { targetSelector: '#multi-b', pathname: '/' },
          ],
          thread: [
            { id: 'm_agent', author: 'agent', agentId: 'LUX Guide', message: 'Look at both!', timestamp: Date.now() },
          ],
          autoOpen: true,
        },
      });
    });
    await flushRender();

    expect(mount.querySelectorAll('.ve-pin')).toHaveLength(2);
    expect(mount.querySelectorAll('.ve-pin-tooltip')).toHaveLength(1);

    render(null, mount);
  });

  it('hides review name and action icon buttons on hover and reveals them only when clicked', async () => {
    const agentEl = document.createElement('div');
    agentEl.id = 'hover-agent-target';
    agentEl.getBoundingClientRect = () =>
      ({ left: 100, top: 200, width: 160, height: 60, right: 260, bottom: 260, x: 100, y: 200, toJSON: () => ({}) }) as DOMRect;
    const userEl = document.createElement('div');
    userEl.id = 'hover-user-target';
    userEl.getBoundingClientRect = () =>
      ({ left: 320, top: 200, width: 160, height: 60, right: 480, bottom: 260, x: 320, y: 200, toJSON: () => ({}) }) as DOMRect;
    document.body.appendChild(agentEl);
    document.body.appendChild(userEl);

    const state = OverlayStateManager.getInstance();
    state.handleRouteChange('/');
    state.annotations = [
      {
        id: 'ann_hover_agent',
        timestamp: Date.now(),
        type: 'element',
        targetSelector: '#hover-agent-target',
        pathname: '/',
        comment: 'Agent hover preview',
        author: 'agent',
        agentId: 'Design Review',
        thread: [],
      },
      {
        id: 'ann_hover_user',
        timestamp: Date.now(),
        type: 'element',
        targetSelector: '#hover-user-target',
        pathname: '/',
        comment: 'User hover preview',
      },
    ];

    const mount = document.createElement('div');
    document.body.appendChild(mount);
    render(h(CommentPins, {}), mount);
    await flushRender();

    const groups = Array.from(mount.querySelectorAll('.ve-pin-group')) as HTMLElement[];
    expect(groups).toHaveLength(2);

    // 1. Hover closed agent pin -> clean comment only (no header, review name, or icon buttons)
    await act(() => {
      groups[0].dispatchEvent(new MouseEvent('mouseenter', { bubbles: true }));
    });
    await flushRender();

    let tooltip = mount.querySelector('.ve-pin-tooltip');
    expect(tooltip).not.toBeNull();
    expect(tooltip?.textContent).toContain('Agent hover preview');
    expect(tooltip?.querySelector('.ve-pin-tooltip-header')).toBeNull();
    expect(tooltip?.querySelector('.ve-thread-pill-label')).toBeNull();
    expect(tooltip?.querySelector('.ve-pin-tooltip-expand-btn')).toBeNull();
    expect(tooltip?.querySelector('.ve-pin-tooltip-resolve-btn')).toBeNull();
    expect(tooltip?.querySelector('.ve-thread-input')).toBeNull();

    // 2. Click agent pin -> opens thread with header, review name, action buttons, and reply composer
    await act(() => {
      (groups[0].querySelector('.ve-pin') as HTMLElement).click();
    });
    await flushRender();

    tooltip = mount.querySelector('.ve-pin-tooltip');
    expect(tooltip?.querySelector('.ve-pin-tooltip-header')).not.toBeNull();
    expect(tooltip?.querySelector('.ve-thread-pill-label')?.textContent).toBe('Design Review · #1');
    expect(tooltip?.querySelector('.ve-pin-tooltip-expand-btn')).not.toBeNull();
    expect(tooltip?.querySelector('.ve-pin-tooltip-resolve-btn')).not.toBeNull();
    expect(tooltip?.querySelector('.ve-thread-input')).not.toBeNull();

    // Close thread before testing user pin hover
    await act(() => {
      (groups[0].querySelector('.ve-pin') as HTMLElement).click();
    });
    await flushRender();

    // 3. Hover unanswered user pin -> clean comment only (no header or edit/resolve buttons)
    await act(() => {
      groups[1].dispatchEvent(new MouseEvent('mouseenter', { bubbles: true }));
    });
    await flushRender();

    tooltip = mount.querySelector('.ve-pin-tooltip');
    expect(tooltip).not.toBeNull();
    expect(tooltip?.classList.contains('ve-pin-tooltip--preview')).toBe(true);
    expect(tooltip?.textContent).toContain('User hover preview');
    expect(tooltip?.querySelector('.ve-pin-tooltip-header')).toBeNull();
    expect(tooltip?.querySelector('.ve-pin-tooltip-edit-btn')).toBeNull();
    expect(tooltip?.querySelector('.ve-pin-tooltip-resolve-btn')).toBeNull();

    // 4. Click user pin -> opens edit mode with header and resolve button
    await act(() => {
      (groups[1].querySelector('.ve-pin') as HTMLElement).click();
    });
    await flushRender();

    tooltip = mount.querySelector('.ve-pin-tooltip');
    expect(tooltip?.classList.contains('ve-pin-tooltip--preview')).toBe(false);
    expect(tooltip?.querySelector('.ve-pin-tooltip-header')).not.toBeNull();
    expect(tooltip?.querySelector('.ve-pin-tooltip-resolve-btn')).not.toBeNull();
    expect(tooltip?.querySelector('textarea[aria-label="Edit comment text"]')).not.toBeNull();

    render(null, mount);
  });
});
