import { ComponentChildren, Fragment, h } from 'preact';

const ESCAPABLE_CHARS = new Set([
  '\\',
  '`',
  '*',
  '_',
  '[',
  ']',
  '(',
  ')',
  '~',
  '#',
  '>',
  '|',
  '-',
  '+',
  '.',
  '!',
]);

function isWordChar(ch: string | undefined): boolean {
  return ch !== undefined && /[A-Za-z0-9_]/.test(ch);
}

function hasAsciiControlChar(value: string): boolean {
  for (let i = 0; i < value.length; i++) {
    const code = value.charCodeAt(i);
    if (code <= 0x1f || code === 0x7f) {
      return true;
    }
  }
  return false;
}

/** Validates Markdown link targets, permitting only http:, https:, and mailto: URLs. */
export function sanitizeMarkdownHref(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed || hasAsciiControlChar(trimmed)) {
    return null;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:' || parsed.protocol === 'mailto:') {
      return parsed.href;
    }
    return null;
  } catch {
    return null;
  }
}

function findMatchingBackticks(text: string, fromIndex: number, runLen: number): number {
  let idx = fromIndex;
  while (idx < text.length) {
    if (text[idx] === '`') {
      let len = 0;
      while (idx + len < text.length && text[idx + len] === '`') {
        len++;
      }
      if (len === runLen) {
        return idx;
      }
      idx += len;
      continue;
    }
    idx++;
  }
  return -1;
}

function skipInlineCodeOrEscape(text: string, idx: number): number {
  if (text[idx] === '\\' && idx + 1 < text.length) {
    return idx + 2;
  }
  if (text[idx] === '`') {
    let runLen = 0;
    while (idx + runLen < text.length && text[idx + runLen] === '`') {
      runLen++;
    }
    const closeIdx = findMatchingBackticks(text, idx + runLen, runLen);
    if (closeIdx !== -1) {
      return closeIdx + runLen;
    }
    return idx + runLen;
  }
  return idx + 1;
}

function findClosingDelimiter(
  text: string,
  fromIndex: number,
  delim: string,
  requireWordBoundaryAfter = false
): number {
  let idx = fromIndex;
  const delimChar = delim[0];
  const allSameChar = delim.split('').every((c) => c === delimChar);

  while (idx <= text.length - delim.length) {
    if (text.startsWith(delim, idx)) {
      let candidateIdx = idx;
      if (allSameChar) {
        let runLen = 0;
        while (idx + runLen < text.length && text[idx + runLen] === delimChar) {
          runLen++;
        }
        if (runLen > delim.length) {
          const afterRun = text[idx + runLen];
          if (afterRun === undefined || /[\s.,;:!?)\]}>]/.test(afterRun)) {
            candidateIdx = idx + runLen - delim.length;
          }
        }
      }

      const prevChar = text[candidateIdx - 1];
      const afterIdx = candidateIdx + delim.length;
      const validBoundary = !requireWordBoundaryAfter || !isWordChar(text[afterIdx]);
      if (candidateIdx > fromIndex && prevChar !== undefined && !/\s/.test(prevChar) && validBoundary) {
        return candidateIdx;
      }

      if (allSameChar) {
        while (idx < text.length && text[idx] === delimChar) {
          idx++;
        }
        continue;
      }
    }
    idx = skipInlineCodeOrEscape(text, idx);
  }
  return -1;
}

function findClosingSingleDelimiter(
  text: string,
  fromIndex: number,
  ch: '*' | '_',
  requireWordBoundaryAfter = false
): number {
  let idx = fromIndex;
  while (idx < text.length) {
    if (text[idx] === ch) {
      let runLen = 0;
      while (idx + runLen < text.length && text[idx + runLen] === ch) {
        runLen++;
      }
      if (runLen === 1 || runLen === 3) {
        const candidateIdx = runLen === 3 ? idx + 2 : idx;
        const prevChar = text[idx - 1];
        const afterRun = text[idx + runLen];
        const validTripleClose = runLen === 1 || afterRun === undefined || /[\s.,;:!?)\]}>]/.test(afterRun);
        const validBoundary = !requireWordBoundaryAfter || !isWordChar(afterRun);
        if (
          candidateIdx > fromIndex &&
          prevChar !== undefined &&
          !/\s/.test(prevChar) &&
          validTripleClose &&
          validBoundary
        ) {
          return candidateIdx;
        }
      }
      idx += runLen;
      continue;
    }
    idx = skipInlineCodeOrEscape(text, idx);
  }
  return -1;
}

function parseLinkAt(
  text: string,
  startIdx: number
): { label: string; hrefRaw: string; nextIdx: number } | null {
  let bracketDepth = 1;
  let idx = startIdx + 1;

  while (idx < text.length && bracketDepth > 0) {
    if (text[idx] === '\\' && idx + 1 < text.length) {
      idx += 2;
      continue;
    }
    if (text[idx] === '`') {
      idx = skipInlineCodeOrEscape(text, idx);
      continue;
    }
    if (text[idx] === '\n') {
      return null;
    }
    if (text[idx] === '[') {
      bracketDepth++;
    } else if (text[idx] === ']') {
      bracketDepth--;
      if (bracketDepth === 0) break;
    }
    idx++;
  }

  if (bracketDepth !== 0 || text[idx + 1] !== '(') {
    return null;
  }

  const label = text.slice(startIdx + 1, idx);
  let parenDepth = 1;
  const urlStart = idx + 2;
  let cursor = urlStart;

  while (cursor < text.length && parenDepth > 0) {
    if (text[cursor] === '\\' && cursor + 1 < text.length) {
      cursor += 2;
      continue;
    }
    if (text[cursor] === '\n') {
      return null;
    }
    if (text[cursor] === '(') {
      parenDepth++;
    } else if (text[cursor] === ')') {
      parenDepth--;
      if (parenDepth === 0) break;
    }
    cursor++;
  }

  if (parenDepth !== 0) {
    return null;
  }

  const rawInside = text.slice(urlStart, cursor).trim();
  if (!rawInside) {
    return null;
  }

  // Extract URL from optional <url> wrapper or optional trailing "title" / 'title'
  let hrefRaw = rawInside;
  const angleMatch = /^<([^<>]+)>(?:\s+(?:"[^"]*"|'[^']*'))?$/.exec(rawInside);
  if (angleMatch) {
    hrefRaw = angleMatch[1];
  } else {
    const titleMatch = /^(\S+)\s+(?:"[^"]*"|'[^']*')$/.exec(rawInside);
    if (titleMatch) {
      hrefRaw = titleMatch[1];
    }
  }

  return {
    label,
    hrefRaw,
    nextIdx: cursor + 1,
  };
}

function matchBareAutolink(text: string, startIdx: number): string | null {
  if (!text.startsWith('https://', startIdx) && !text.startsWith('http://', startIdx)) {
    return null;
  }
  if (startIdx > 0 && isWordChar(text[startIdx - 1])) {
    return null;
  }

  let end = startIdx;
  while (end < text.length && !/[\s<>'"]/.test(text[end])) {
    end++;
  }

  let candidate = text.slice(startIdx, end);
  while (candidate.length > 0) {
    const last = candidate[candidate.length - 1];
    if ('.,;:!?'.includes(last)) {
      candidate = candidate.slice(0, -1);
      continue;
    }
    if (last === ')') {
      const opens = (candidate.match(/\(/g) || []).length;
      const closes = (candidate.match(/\)/g) || []).length;
      if (closes > opens) {
        candidate = candidate.slice(0, -1);
        continue;
      }
    }
    if (last === ']') {
      const opens = (candidate.match(/\[/g) || []).length;
      const closes = (candidate.match(/\]/g) || []).length;
      if (closes > opens) {
        candidate = candidate.slice(0, -1);
        continue;
      }
    }
    break;
  }

  return candidate;
}

/** Safely tokenizes inline Markdown formatting into Preact VNodes without HTML injection. */
export function renderInlineMarkdown(
  text: string,
  keyPrefix = 'in',
  depth = 0
): ComponentChildren[] {
  if (!text) return [];
  if (depth > 6) return [text];

  const nodes: ComponentChildren[] = [];
  let plainBuf = '';
  let nodeIdx = 0;
  let i = 0;

  const flushPlain = () => {
    if (plainBuf) {
      nodes.push(plainBuf);
      plainBuf = '';
    }
  };

  while (i < text.length) {
    const ch = text[i];

    // Backslash escape for punctuation
    if (ch === '\\' && i + 1 < text.length && ESCAPABLE_CHARS.has(text[i + 1])) {
      plainBuf += text[i + 1];
      i += 2;
      continue;
    }

    // Inline code spans (highest precedence)
    if (ch === '`') {
      let runLen = 0;
      while (i + runLen < text.length && text[i + runLen] === '`') {
        runLen++;
      }
      const closeIdx = findMatchingBackticks(text, i + runLen, runLen);
      if (closeIdx !== -1) {
        let inner = text.slice(i + runLen, closeIdx);
        if (inner.length >= 2 && inner.startsWith(' ') && inner.endsWith(' ') && inner.trim().length > 0) {
          inner = inner.slice(1, -1);
        }
        flushPlain();
        nodes.push(
          <code key={`${keyPrefix}_ic_${nodeIdx++}`} class="ve-thread-inline-code">
            {inner}
          </code>
        );
        i = closeIdx + runLen;
        continue;
      }
      plainBuf += text.slice(i, i + runLen);
      i += runLen;
      continue;
    }

    // Links: [label](url)
    if (ch === '[') {
      const link = parseLinkAt(text, i);
      if (link) {
        flushPlain();
        const tokenKey = `${keyPrefix}_lnk_${nodeIdx++}`;
        const labelChildren = renderInlineMarkdown(link.label, tokenKey, depth + 1);
        const safeHref = sanitizeMarkdownHref(link.hrefRaw);
        if (safeHref) {
          nodes.push(
            <a
              key={tokenKey}
              class="ve-thread-link"
              href={safeHref}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => e.stopPropagation()}
            >
              {labelChildren}
            </a>
          );
        } else {
          nodes.push(<Fragment key={tokenKey}>{labelChildren}</Fragment>);
        }
        i = link.nextIdx;
        continue;
      }
    }

    // Bold + Italic: ***text***
    if (text.startsWith('***', i) && i + 3 < text.length && !/\s/.test(text[i + 3])) {
      const closeIdx = findClosingDelimiter(text, i + 3, '***');
      if (closeIdx !== -1) {
        flushPlain();
        const tokenKey = `${keyPrefix}_bi_${nodeIdx++}`;
        nodes.push(
          <strong key={tokenKey}>
            <em>{renderInlineMarkdown(text.slice(i + 3, closeIdx), tokenKey, depth + 1)}</em>
          </strong>
        );
        i = closeIdx + 3;
        continue;
      }
    }

    // Bold: **text** or __text__
    if (text.startsWith('**', i) && i + 2 < text.length && !/\s/.test(text[i + 2])) {
      const closeIdx = findClosingDelimiter(text, i + 2, '**');
      if (closeIdx !== -1) {
        flushPlain();
        const tokenKey = `${keyPrefix}_b_${nodeIdx++}`;
        nodes.push(
          <strong key={tokenKey}>
            {renderInlineMarkdown(text.slice(i + 2, closeIdx), tokenKey, depth + 1)}
          </strong>
        );
        i = closeIdx + 2;
        continue;
      }
    }

    if (
      text.startsWith('__', i) &&
      (i === 0 || !isWordChar(text[i - 1])) &&
      i + 2 < text.length &&
      !/\s/.test(text[i + 2])
    ) {
      const closeIdx = findClosingDelimiter(text, i + 2, '__', true);
      if (closeIdx !== -1) {
        flushPlain();
        const tokenKey = `${keyPrefix}_bu_${nodeIdx++}`;
        nodes.push(
          <strong key={tokenKey}>
            {renderInlineMarkdown(text.slice(i + 2, closeIdx), tokenKey, depth + 1)}
          </strong>
        );
        i = closeIdx + 2;
        continue;
      }
    }

    // Strikethrough: ~~text~~
    if (text.startsWith('~~', i) && i + 2 < text.length && !/\s/.test(text[i + 2])) {
      const closeIdx = findClosingDelimiter(text, i + 2, '~~');
      if (closeIdx !== -1) {
        flushPlain();
        const tokenKey = `${keyPrefix}_del_${nodeIdx++}`;
        nodes.push(
          <del key={tokenKey} class="ve-thread-del">
            {renderInlineMarkdown(text.slice(i + 2, closeIdx), tokenKey, depth + 1)}
          </del>
        );
        i = closeIdx + 2;
        continue;
      }
    }

    // Italic: *text* or _text_
    if (ch === '*' && text[i + 1] !== '*' && i + 1 < text.length && !/\s/.test(text[i + 1])) {
      const closeIdx = findClosingSingleDelimiter(text, i + 1, '*');
      if (closeIdx !== -1) {
        flushPlain();
        const tokenKey = `${keyPrefix}_em_${nodeIdx++}`;
        nodes.push(
          <em key={tokenKey}>
            {renderInlineMarkdown(text.slice(i + 1, closeIdx), tokenKey, depth + 1)}
          </em>
        );
        i = closeIdx + 1;
        continue;
      }
    }

    if (
      ch === '_' &&
      text[i + 1] !== '_' &&
      (i === 0 || !isWordChar(text[i - 1])) &&
      i + 1 < text.length &&
      !/\s/.test(text[i + 1])
    ) {
      const closeIdx = findClosingSingleDelimiter(text, i + 1, '_', true);
      if (closeIdx !== -1) {
        flushPlain();
        const tokenKey = `${keyPrefix}_emu_${nodeIdx++}`;
        nodes.push(
          <em key={tokenKey}>
            {renderInlineMarkdown(text.slice(i + 1, closeIdx), tokenKey, depth + 1)}
          </em>
        );
        i = closeIdx + 1;
        continue;
      }
    }

    // Bare HTTP(S) autolinks
    if (ch === 'h') {
      const rawUrl = matchBareAutolink(text, i);
      if (rawUrl) {
        const safeHref = sanitizeMarkdownHref(rawUrl);
        if (safeHref) {
          flushPlain();
          nodes.push(
            <a
              key={`${keyPrefix}_url_${nodeIdx++}`}
              class="ve-thread-link"
              href={safeHref}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => e.stopPropagation()}
            >
              {rawUrl}
            </a>
          );
          i += rawUrl.length;
          continue;
        }
      }
    }

    plainBuf += ch;
    i++;
  }

  flushPlain();
  return nodes;
}

const FENCE_OPEN_RE = /^\s*(`{3,}|~{3,})([^\n]*)$/;
const HR_RE = /^\s*(?:(?:\*\s*){3,}|(?:-\s*){3,}|(?:_\s*){3,})$/;
const HEADING_RE = /^\s*(#{1,6})\s+(.+?)\s*#*\s*$/;
const BLOCKQUOTE_RE = /^\s*>\s?(.*)$/;
const UNORDERED_ITEM_RE = /^\s*[-*+•]\s+(.*)$/;
const ORDERED_ITEM_RE = /^\s*(\d+)[.)]\s+(.*)$/;
const TASK_ITEM_RE = /^\[([ xX])\]\s+(.*)$/;

type TableAlign = 'left' | 'center' | 'right' | undefined;

function splitTableRow(line: string): string[] {
  const cells: string[] = [];
  let current = '';

  for (let i = 0; i < line.length; i++) {
    if (line[i] === '\\' && line[i + 1] === '|') {
      current += '|';
      i++;
      continue;
    }
    if (line[i] === '|') {
      cells.push(current);
      current = '';
      continue;
    }
    current += line[i];
  }
  cells.push(current);

  if (cells.length > 0 && cells[0].trim() === '' && line.trimStart().startsWith('|')) {
    cells.shift();
  }
  if (cells.length > 0 && cells[cells.length - 1].trim() === '' && line.trimEnd().endsWith('|')) {
    cells.pop();
  }

  return cells.map((c) => c.trim());
}

function parseTableSeparator(line: string, expectedCols: number): TableAlign[] | null {
  if (!line.includes('|')) return null;
  const cells = splitTableRow(line);
  if (cells.length === 0 || cells.length !== expectedCols) return null;

  const alignments: TableAlign[] = [];
  for (const cell of cells) {
    if (!/^:?-{1,}:?$/.test(cell)) {
      return null;
    }
    const leftColon = cell.startsWith(':');
    const rightColon = cell.endsWith(':');
    if (leftColon && rightColon) {
      alignments.push('center');
    } else if (rightColon) {
      alignments.push('right');
    } else if (leftColon) {
      alignments.push('left');
    } else {
      alignments.push(undefined);
    }
  }
  return alignments;
}

function isBlockStarter(lines: string[], idx: number): boolean {
  const line = lines[idx];
  if (!line.trim()) return true;
  if (FENCE_OPEN_RE.test(line)) return true;
  if (HR_RE.test(line)) return true;
  if (HEADING_RE.test(line)) return true;
  if (BLOCKQUOTE_RE.test(line)) return true;
  if (UNORDERED_ITEM_RE.test(line)) return true;
  if (ORDERED_ITEM_RE.test(line)) return true;
  if (line.includes('|') && idx + 1 < lines.length) {
    const headerCells = splitTableRow(line);
    if (headerCells.length > 0 && parseTableSeparator(lines[idx + 1], headerCells.length) !== null) {
      return true;
    }
  }
  return false;
}

/** Safely parses block-level Markdown into Preact VNodes without HTML injection. */
export function renderMarkdownBlocks(
  text: string,
  keyPrefix = 'md',
  blockDepth = 0
): ComponentChildren[] {
  const normalized = text.replace(/\r\n?/g, '\n');
  if (!normalized.trim()) {
    return [];
  }

  const lines = normalized.split('\n');
  const blocks: ComponentChildren[] = [];
  let blockIdx = 0;
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    // Blank line separator
    if (!line.trim()) {
      i++;
      continue;
    }

    // Fenced code blocks (``` or ~~~)
    const fenceMatch = FENCE_OPEN_RE.exec(line);
    if (fenceMatch) {
      const fenceChars = fenceMatch[1];
      const fenceChar = fenceChars[0];
      const fenceLen = fenceChars.length;
      const lang = fenceMatch[2].trim().split(/\s+/)[0] || '';
      const codeLines: string[] = [];
      i++;

      while (i < lines.length) {
        const trimmedClose = lines[i].trim();
        if (
          trimmedClose.length >= fenceLen &&
          trimmedClose.startsWith(fenceChar.repeat(fenceLen)) &&
          trimmedClose.split('').every((c) => c === fenceChar)
        ) {
          i++;
          break;
        }
        codeLines.push(lines[i]);
        i++;
      }

      const code = codeLines.join('\n');
      const codeKey = `${keyPrefix}_code_${blockIdx++}`;
      if (lang) {
        blocks.push(
          <div key={codeKey} class="ve-thread-code-wrap">
            <div class="ve-thread-code-lang">{lang}</div>
            <pre class="ve-thread-code-block">
              <code>{code}</code>
            </pre>
          </div>
        );
      } else {
        blocks.push(
          <pre key={codeKey} class="ve-thread-code-block">
            <code>{code}</code>
          </pre>
        );
      }
      continue;
    }

    // Horizontal rule
    if (HR_RE.test(line)) {
      blocks.push(<hr key={`${keyPrefix}_hr_${blockIdx++}`} class="ve-thread-hr" />);
      i++;
      continue;
    }

    // ATX Headings (# ... ######)
    const headingMatch = HEADING_RE.exec(line);
    if (headingMatch) {
      const level = headingMatch[1].length;
      const visualTier = Math.min(level, 3);
      const headingKey = `${keyPrefix}_h_${blockIdx++}`;
      const headingTag = `h${level}` as 'h1' | 'h2' | 'h3' | 'h4' | 'h5' | 'h6';
      blocks.push(
        h(
          headingTag,
          { key: headingKey, class: `ve-thread-heading ve-thread-h${visualTier}` },
          renderInlineMarkdown(headingMatch[2], headingKey)
        )
      );
      i++;
      continue;
    }

    // Blockquotes (consecutive > lines)
    if (BLOCKQUOTE_RE.test(line)) {
      const quoteLines: string[] = [];
      while (i < lines.length) {
        const qMatch = BLOCKQUOTE_RE.exec(lines[i]);
        if (!qMatch) break;
        quoteLines.push(qMatch[1]);
        i++;
      }
      const quoteKey = `${keyPrefix}_bq_${blockIdx++}`;
      const innerText = quoteLines.join('\n');
      const quoteChildren =
        blockDepth < 4
          ? renderMarkdownBlocks(innerText, quoteKey, blockDepth + 1)
          : [
              <p key={`${quoteKey}_p`} class="ve-thread-paragraph">
                {renderInlineMarkdown(innerText, quoteKey)}
              </p>,
            ];
      blocks.push(
        <blockquote key={quoteKey} class="ve-thread-blockquote">
          {quoteChildren}
        </blockquote>
      );
      continue;
    }

    // GFM Pipe Table
    if (line.includes('|') && i + 1 < lines.length) {
      const headerCells = splitTableRow(line);
      const alignments =
        headerCells.length > 0 ? parseTableSeparator(lines[i + 1], headerCells.length) : null;
      if (alignments) {
        const rows: string[][] = [];
        i += 2;
        while (i < lines.length) {
          const rowLine = lines[i];
          if (!rowLine.trim() || !rowLine.includes('|') || FENCE_OPEN_RE.test(rowLine) || HR_RE.test(rowLine) || HEADING_RE.test(rowLine) || BLOCKQUOTE_RE.test(rowLine)) {
            break;
          }
          const rawCells = splitTableRow(rowLine);
          const padded = headerCells.map((_, colIdx) => rawCells[colIdx] ?? '');
          rows.push(padded);
          i++;
        }

        const tableKey = `${keyPrefix}_tbl_${blockIdx++}`;
        blocks.push(
          <div key={tableKey} class="ve-thread-table-wrap">
            <table class="ve-thread-table">
              <thead>
                <tr>
                  {headerCells.map((cell, colIdx) => (
                    <th key={colIdx} style={alignments[colIdx] ? { textAlign: alignments[colIdx] } : undefined}>
                      {renderInlineMarkdown(cell, `${tableKey}_th_${colIdx}`)}
                    </th>
                  ))}
                </tr>
              </thead>
              {rows.length > 0 && (
                <tbody>
                  {rows.map((row, rIdx) => (
                    <tr key={rIdx}>
                      {row.map((cell, colIdx) => (
                        <td key={colIdx} style={alignments[colIdx] ? { textAlign: alignments[colIdx] } : undefined}>
                          {renderInlineMarkdown(cell, `${tableKey}_td_${rIdx}_${colIdx}`)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              )}
            </table>
          </div>
        );
        continue;
      }
    }

    // Unordered list (including task items)
    if (UNORDERED_ITEM_RE.test(line)) {
      const items: string[] = [];
      while (i < lines.length) {
        if (HR_RE.test(lines[i])) break;
        const itemMatch = UNORDERED_ITEM_RE.exec(lines[i]);
        if (!itemMatch) break;
        items.push(itemMatch[1]);
        i++;
      }
      const listKey = `${keyPrefix}_ul_${blockIdx++}`;
      blocks.push(
        <ul key={listKey} class="ve-thread-bullets">
          {items.map((itemText, itemIdx) => {
            const taskMatch = TASK_ITEM_RE.exec(itemText);
            if (taskMatch) {
              const checked = taskMatch[1].toLowerCase() === 'x';
              return (
                <li key={itemIdx} class="ve-thread-task-item">
                  <span class={`ve-thread-task-check${checked ? ' is-checked' : ''}`} aria-hidden="true">
                    {checked ? '☑' : '☐'}
                  </span>
                  <span>{renderInlineMarkdown(taskMatch[2], `${listKey}_${itemIdx}`)}</span>
                </li>
              );
            }
            return <li key={itemIdx}>{renderInlineMarkdown(itemText, `${listKey}_${itemIdx}`)}</li>;
          })}
        </ul>
      );
      continue;
    }

    // Ordered list
    const firstOrdMatch = ORDERED_ITEM_RE.exec(line);
    if (firstOrdMatch) {
      const start = Number(firstOrdMatch[1]);
      const items: string[] = [];
      while (i < lines.length) {
        const itemMatch = ORDERED_ITEM_RE.exec(lines[i]);
        if (!itemMatch) break;
        items.push(itemMatch[2]);
        i++;
      }
      const listKey = `${keyPrefix}_ol_${blockIdx++}`;
      blocks.push(
        <ol
          key={listKey}
          class="ve-thread-ordered-list"
          start={Number.isFinite(start) && start !== 1 ? start : undefined}
        >
          {items.map((itemText, itemIdx) => (
            <li key={itemIdx}>{renderInlineMarkdown(itemText, `${listKey}_${itemIdx}`)}</li>
          ))}
        </ol>
      );
      continue;
    }

    // Paragraph (consecutive non-blank, non-block-starter lines)
    const paraLines: string[] = [];
    while (i < lines.length) {
      if (paraLines.length > 0 && isBlockStarter(lines, i)) {
        break;
      }
      if (!lines[i].trim()) break;
      paraLines.push(lines[i]);
      i++;
    }

    const pKey = `${keyPrefix}_p_${blockIdx++}`;
    blocks.push(
      <p key={pKey} class="ve-thread-paragraph">
        {paraLines.map((pLine, lIdx) => (
          <Fragment key={lIdx}>
            {lIdx > 0 && <br />}
            {renderInlineMarkdown(pLine, `${pKey}_${lIdx}`)}
          </Fragment>
        ))}
      </p>
    );
  }

  return blocks;
}
