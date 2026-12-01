import { ComponentChildren, Fragment, h } from 'preact';
import { useCallback, useEffect, useRef, useState } from 'preact/hooks';
import {
  CommentAnnotation,
  ReviewMode,
  SessionStatus,
  isAnnotationAwaitingAgent,
} from '@visual-edit/core';
import { GlassChrome } from './liquid-glass-defs.js';

function renderInlineFormatting(text: string): ComponentChildren[] {
  const parts: ComponentChildren[] = [];
  const tokenPattern = /(`[^`\n]+`)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = tokenPattern.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push(text.slice(lastIndex, match.index));
    }
    const raw = match[1];
    parts.push(
      <code key={`ic_${match.index}`} class="ve-thread-inline-code">
        {raw.slice(1, -1)}
      </code>
    );
    lastIndex = match.index + raw.length;
  }

  if (lastIndex < text.length) {
    parts.push(text.slice(lastIndex));
  }
  return parts.length > 0 ? parts : [text];
}

function renderTextSegment(segment: string, keyPrefix: string): ComponentChildren[] {
  const blocks = segment.split(/\n{2,}/);
  const out: ComponentChildren[] = [];

  blocks.forEach((block, bIdx) => {
    const trimmed = block.trim();
    if (!trimmed) return;

    const lines = trimmed.split('\n');
    const bulletLines = lines.every((l) => /^\s*[-*•]\s+/.test(l));

    if (bulletLines) {
      out.push(
        <ul key={`${keyPrefix}_ul_${bIdx}`} class="ve-thread-bullets">
          {lines.map((line, lIdx) => (
            <li key={lIdx}>{renderInlineFormatting(line.replace(/^\s*[-*•]\s+/, ''))}</li>
          ))}
        </ul>
      );
      return;
    }

    out.push(
      <p key={`${keyPrefix}_p_${bIdx}`} class="ve-thread-paragraph">
        {lines.map((line, lIdx) => (
          <Fragment key={lIdx}>
            {lIdx > 0 && <br />}
            {renderInlineFormatting(line)}
          </Fragment>
        ))}
      </p>
    );
  });

  return out;
}

/** Safely renders plain text, paragraphs, bullet lists, inline code, and fenced code blocks without HTML injection. */
export function FormattedThreadMessage({ text }: { text: string }) {
  const segments: ComponentChildren[] = [];
  const codeBlockPattern = /```([^\n`]*)\n([\s\S]*?)```/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let segIdx = 0;

  while ((match = codeBlockPattern.exec(text)) !== null) {
    if (match.index > lastIndex) {
      segments.push(...renderTextSegment(text.slice(lastIndex, match.index), `seg_${segIdx++}`));
    }
    const code = match[2].replace(/\n$/, '');
    segments.push(
      <pre key={`pre_${segIdx++}`} class="ve-thread-code-block">
        <code>{code}</code>
      </pre>
    );
    lastIndex = match.index + match[0].length;
  }

  if (lastIndex < text.length) {
    segments.push(...renderTextSegment(text.slice(lastIndex), `seg_${segIdx}`));
  }

  return (
    <div class="ve-thread-msg-body">
      {segments.length > 0 ? segments : <p class="ve-thread-paragraph">{text}</p>}
    </div>
  );
}

export function formatThreadTime(timestamp?: number): string {
  if (!timestamp) return '';
  const diffSec = Math.max(0, Math.floor((Date.now() - timestamp) / 1000));
  if (diffSec < 45) return 'now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h`;
  try {
    return new Date(timestamp).toLocaleDateString([], { month: 'short', day: 'numeric' });
  } catch {
    return '';
  }
}

export function CommentThreadMessages({
  annotation: ann,
  compact = false,
  floatingGlass = false,
  maxVisibleMessages,
  onShowEarlier,
  reviewMode,
  sessionStatus,
}: {
  annotation: CommentAnnotation;
  compact?: boolean;
  floatingGlass?: boolean;
  maxVisibleMessages?: number;
  onShowEarlier?: () => void;
  reviewMode?: ReviewMode;
  sessionStatus?: SessionStatus;
}) {
  const thread = ann.thread || [];
  const listRef = useRef<HTMLDivElement>(null);
  const hasQueuedFollowUp =
    isAnnotationAwaitingAgent(ann) &&
    thread.length > 0 &&
    reviewMode === 'batch' &&
    sessionStatus !== 'submitted';

  useEffect(() => {
    if (listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [ann.id, thread.length]);

  const initialTime = formatThreadTime(ann.timestamp);
  const initialTitle = initialTime ? `Question · ${initialTime}` : 'Question';
  const floatingClass = floatingGlass ? ' ve-thread-msg--floating' : '';

  const allMessages = [
    {
      id: `${ann.id}_initial`,
      isAgent: false,
      text: ann.comment,
      title: initialTitle,
    },
    ...thread.map((msg, idx) => {
      const isAgent = msg.author === 'agent';
      const isLast = idx === thread.length - 1;
      const showQueued = isLast && !isAgent && hasQueuedFollowUp;
      const speaker = isAgent ? msg.agentId || 'Agent' : showQueued ? 'Queued (Batch)' : 'Follow-up';
      const time = formatThreadTime(msg.timestamp);
      const title = time ? `${speaker} · ${time}` : speaker;
      return {
        id: msg.id,
        isAgent,
        text: msg.message,
        title,
      };
    }),
  ];

  const shouldCollapse =
    typeof maxVisibleMessages === 'number' &&
    maxVisibleMessages > 0 &&
    allMessages.length > maxVisibleMessages;
  const visibleMessages = shouldCollapse ? allMessages.slice(-2) : allMessages;
  const hiddenCount = shouldCollapse ? allMessages.length - visibleMessages.length : 0;

  return (
    <div ref={listRef} class={`ve-thread-messages ${compact ? 've-thread-messages--compact' : ''}`}>
      {hiddenCount > 0 && (
        <button
          type="button"
          class="ve-pin-thread-more-btn"
          onClick={(e) => {
            e.stopPropagation();
            onShowEarlier?.();
          }}
          aria-label={`View ${hiddenCount} earlier messages in Thread Panel`}
          title="Open full conversation in Thread Panel"
        >
          <GlassChrome />
          <span class="ve-thread-pill-label">↑ {hiddenCount} earlier</span>
        </button>
      )}

      {visibleMessages.map((msg) => (
        <div
          key={msg.id}
          title={msg.title}
          class={`ve-thread-msg ${msg.isAgent ? 've-thread-msg--agent' : 've-thread-msg--user'}${floatingClass}`}
        >
          {floatingGlass && <GlassChrome />}
          <FormattedThreadMessage text={msg.text} />
        </div>
      ))}
    </div>
  );
}

export function CommentFollowUpComposer({
  compact = false,
  floatingGlass = false,
  reviewMode,
  sessionStatus,
  hasQueuedFollowUp = false,
  onSend,
  onSubmitBatch,
  onEscape,
  autoFocus = false,
}: {
  compact?: boolean;
  floatingGlass?: boolean;
  reviewMode?: ReviewMode;
  sessionStatus?: SessionStatus;
  hasQueuedFollowUp?: boolean;
  onSend: (message: string) => void;
  onSubmitBatch?: () => void;
  onEscape?: () => void;
  autoFocus?: boolean;
}) {
  const [draft, setDraft] = useState('');
  const inputRef = useRef<HTMLTextAreaElement>(null);

  const adjustHeight = useCallback(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = 'auto';
    const maxH = compact ? 92 : 128;
    const minH = compact ? 32 : 36;
    el.style.height = `${Math.min(Math.max(el.scrollHeight, minH), maxH)}px`;
  }, [compact]);

  useEffect(() => {
    adjustHeight();
  }, [draft, adjustHeight]);

  useEffect(() => {
    if (autoFocus) {
      const timer = setTimeout(() => inputRef.current?.focus({ preventScroll: true }), 40);
      return () => clearTimeout(timer);
    }
  }, [autoFocus]);

  const handleSubmit = () => {
    const trimmed = draft.trim();
    if (!trimmed) return;
    onSend(trimmed);
    setDraft('');
  };

  const showBatchSubmit =
    reviewMode === 'batch' && hasQueuedFollowUp && sessionStatus !== 'submitted' && Boolean(onSubmitBatch);

  const textarea = (
    <textarea
      ref={inputRef}
      class="ve-thread-input"
      rows={1}
      value={draft}
      aria-label="Ask a follow-up question"
      placeholder="Follow up…"
      onInput={(e) => {
        setDraft((e.target as HTMLTextAreaElement).value);
        adjustHeight();
      }}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === 'Enter' && !e.shiftKey) {
          e.preventDefault();
          handleSubmit();
        } else if (e.key === 'Escape') {
          e.preventDefault();
          onEscape?.();
        }
      }}
    />
  );

  return (
    <div
      class={`ve-thread-composer ${compact ? 've-thread-composer--compact' : ''}`}
      onClick={(e) => e.stopPropagation()}
      onMouseDown={(e) => e.stopPropagation()}
    >
      <div class="ve-thread-composer-row">
        {floatingGlass ? (
          <div class="ve-thread-input-shell">
            <GlassChrome />
            {textarea}
          </div>
        ) : (
          textarea
        )}
        {showBatchSubmit && (
          <button
            type="button"
            class="ve-thread-submit-btn"
            onClick={() => onSubmitBatch?.()}
            aria-label="Submit queued follow-up to agent now"
            title="Submit queued follow-up to agent"
          >
            Submit
          </button>
        )}
        <button
          type="button"
          class="ve-thread-send-btn"
          onClick={handleSubmit}
          disabled={!draft.trim()}
          aria-label="Send follow-up question"
          title="Send follow-up (Enter)"
        >
          <svg
            width="13"
            height="13"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2.4"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <line x1="12" y1="19" x2="12" y2="5" />
            <polyline points="5 12 12 5 19 12" />
          </svg>
        </button>
      </div>
    </div>
  );
}
