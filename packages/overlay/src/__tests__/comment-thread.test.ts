// @vitest-environment happy-dom
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { h, render } from 'preact';
import { FormattedThreadMessage } from '../inspector/comment-thread.js';
import { sanitizeMarkdownHref } from '../inspector/markdown.js';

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
