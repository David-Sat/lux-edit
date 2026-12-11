import { h } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import {
  CommentAnnotation,
  getAnnotationLastActivityAt,
  isAnnotationAwaitingAgent,
} from '@visual-edit/core';
import { OverlayStateManager } from '../inspector/state.js';
import { GlassChrome } from '../inspector/liquid-glass-defs.js';
import { RouteBadge } from './drawer-cards.js';
import {
  CommentFollowUpComposer,
  CommentThreadMessages,
} from '../inspector/comment-thread.js';
import { handleRovingArrowKey } from '../inspector/keyboard-nav.js';
import { normalizeRoute } from '../inspector/route-utils.js';

function getThreadTargetLabel(ann: CommentAnnotation, fallbackIdx: number): string {
  if (ann.sourceLocation?.componentName) {
    return `<${ann.sourceLocation.componentName}>`;
  }
  if (ann.targetSelector) {
    return ann.targetSelector;
  }
  if (ann.targets && ann.targets.length > 0) {
    const first = ann.targets[0];
    if (first.sourceLocation?.componentName) {
      return `<${first.sourceLocation.componentName}>`;
    }
    return first.targetSelector || `Pin #${fallbackIdx + 1}`;
  }
  return `Pin #${fallbackIdx + 1}`;
}

function getLatestPreviewText(ann: CommentAnnotation): string {
  const thread = ann.thread || [];
  const raw = thread.length > 0 ? thread[thread.length - 1].message : ann.comment;
  return raw
    .replace(/```[\s\S]*?```/g, '[code snippet]')
    .replace(/`([^`\n]+)`/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

function isOffRoute(pathname: string | undefined, currentPath: string): pathname is string {
  return Boolean(pathname && normalizeRoute(pathname) !== normalizeRoute(currentPath));
}

function scrollTargetIntoView(ann: CommentAnnotation): void {
  const selector = ann.targetSelector || ann.targets?.[0]?.targetSelector;
  if (!selector) return;
  try {
    const el = document.querySelector(selector);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  } catch (err) {
    console.debug('[lux] Could not scroll to thread target:', selector, err);
  }
}

function IconBack() {
  return (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <line x1="19" y1="12" x2="5" y2="12" />
      <polyline points="12 19 5 12 12 5" />
    </svg>
  );
}

function IconResolve() {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <polyline points="20 6 9 17 4 12" />
    </svg>
  );
}

function IconClose() {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <line x1="18" y1="6" x2="6" y2="18" />
      <line x1="6" y1="6" x2="18" y2="18" />
    </svg>
  );
}

/** Dedicated Liquid Glass side panel for persistent pin Q&A conversations. */
export function ThreadPanel() {
  const state = OverlayStateManager.getInstance();
  const [, setTick] = useState(0);
  const bodyRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    return state.subscribe(() => setTick((t) => t + 1));
  }, [state]);

  const threads = [...state.getActiveThreads()].sort(
    (a, b) => getAnnotationLastActivityAt(b) - getAnnotationLastActivityAt(a)
  );
  const activeThread = state.activeThreadId
    ? threads.find((t) => t.id === state.activeThreadId) || null
    : null;

  const activeThreadId = activeThread?.id ?? null;
  const activeMsgCount = activeThread?.thread?.length ?? 0;
  useEffect(() => {
    if (state.isThreadPanelOpen && activeThreadId && bodyRef.current) {
      bodyRef.current.scrollTop = bodyRef.current.scrollHeight;
    }
  }, [state.isThreadPanelOpen, activeThreadId, activeMsgCount]);

  if (!state.isThreadPanelOpen) return null;

  const currentPath = state.getCurrentPathname();

  if (!activeThread) {
    return (
      <div
        role="dialog"
        aria-modal="false"
        aria-label="Pin Q&A Threads"
        class="ve-thread-drawer"
        onMouseDown={(e) => e.stopPropagation()}
        onClick={(e) => e.stopPropagation()}
      >
        <div class="ve-thread-floating-header">
          <div class="ve-thread-header-pill">
            <GlassChrome />
            <span class="ve-thread-pill-label">Threads</span>
            {threads.length > 0 && <span class="ve-drawer-badge">{threads.length}</span>}
          </div>

          <div class="ve-drawer-header-actions">
            <button
              type="button"
              class="ve-close-btn"
              onClick={() => state.closeThreadPanel()}
              aria-label="Close threads panel"
              title="Close (Esc)"
            >
              <IconClose />
            </button>
          </div>
        </div>

        <div class="ve-thread-drawer-body ve-thread-list-body">
          {threads.length === 0 ? (
            <div class="ve-thread-empty-card">
              <GlassChrome />
              <p class="ve-drawer-empty-text">No active Q&A threads yet</p>
            </div>
          ) : (
            <div
              class="ve-thread-list"
              onKeyDown={(e) => {
                const items = Array.from(
                  (e.currentTarget as HTMLElement).querySelectorAll('.ve-thread-list-open-btn')
                ) as HTMLElement[];
                handleRovingArrowKey(e, items, { orientation: 'vertical', loop: true });
              }}
            >
              {threads.map((ann) => {
                const pinIdx = state.annotations.findIndex((a) => a.id === ann.id);
                const label = getThreadTargetLabel(ann, pinIdx >= 0 ? pinIdx : 0);
                const showOffRoute = isOffRoute(ann.pathname, currentPath);

                return (
                  <div
                    key={ann.id}
                    class={`ve-thread-list-item ${ann.hasUnreadReply ? 'is-unread' : ''}`}
                  >
                    <GlassChrome />
                    <button
                      type="button"
                      class="ve-thread-list-open-btn"
                      onClick={() => state.setActiveThread(ann.id)}
                      aria-label={`Open thread for Pin #${pinIdx + 1} ${label}${ann.hasUnreadReply ? ' (unread reply)' : ''}`}
                      title={label}
                    >
                      <div class="ve-thread-list-top">
                        <span class="ve-thread-list-title">
                          {ann.hasUnreadReply && <span class="ve-thread-unread-dot" aria-hidden="true" />}
                          <span class="ve-thread-pin-num">
                            {ann.author === 'agent'
                              ? `${ann.agentId || 'LUX Agent'} · #${pinIdx >= 0 ? pinIdx + 1 : '?'}`
                              : `Pin #${pinIdx >= 0 ? pinIdx + 1 : '?'}`}
                          </span>
                        </span>
                        {showOffRoute && ann.pathname && (
                          <RouteBadge pathname={ann.pathname} currentPath={currentPath} prefix="On" />
                        )}
                      </div>

                      <div class="ve-thread-list-preview">{getLatestPreviewText(ann)}</div>
                    </button>

                    <button
                      type="button"
                      class="ve-card-icon-btn ve-thread-list-resolve-btn"
                      onClick={(e) => {
                        e.stopPropagation();
                        state.resolveAnnotation(ann.id);
                      }}
                      aria-label={`Resolve thread for Pin #${pinIdx + 1}`}
                      title="Resolve and close thread"
                    >
                      <IconResolve />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    );
  }

  const activePinIdx = state.annotations.findIndex((a) => a.id === activeThread.id);
  const targetLabel = getThreadTargetLabel(activeThread, activePinIdx >= 0 ? activePinIdx : 0);
  const hasQueuedFollowUp = isAnnotationAwaitingAgent(activeThread);
  const showActiveOffRoute = isOffRoute(activeThread.pathname, currentPath);

  return (
    <div
      role="dialog"
      aria-modal="false"
      aria-label={`Thread for Pin #${activePinIdx + 1}`}
      class="ve-thread-drawer"
      onMouseDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
    >
      <div class="ve-thread-floating-header">
        <div class="ve-thread-header-left">
          <button
            type="button"
            class="ve-thread-icon-btn"
            onClick={() => state.setActiveThread(null)}
            aria-label="All threads"
            title="All threads"
          >
            <IconBack />
          </button>
          <button
            type="button"
            class="ve-thread-pin-btn"
            onClick={() => scrollTargetIntoView(activeThread)}
            title={`Scroll to ${targetLabel}`}
          >
            <GlassChrome />
            <span class="ve-thread-pill-label">
              {activeThread.author === 'agent'
                ? `${activeThread.agentId || 'LUX Agent'} · #${activePinIdx >= 0 ? activePinIdx + 1 : '?'}`
                : `Pin #${activePinIdx >= 0 ? activePinIdx + 1 : '?'}`}
            </span>
          </button>
          {showActiveOffRoute && activeThread.pathname && (
            <RouteBadge pathname={activeThread.pathname} currentPath={currentPath} prefix="Created on" />
          )}
        </div>

        <div class="ve-drawer-header-actions">
          <button
            type="button"
            class="ve-card-icon-btn"
            onClick={() => state.resolveAnnotation(activeThread.id)}
            aria-label={`Resolve thread for Pin #${activePinIdx + 1}`}
            title="Resolve and delete pin"
          >
            <IconResolve />
          </button>

          <button
            type="button"
            class="ve-close-btn"
            onClick={() => state.closeThreadPanel()}
            aria-label="Close threads panel"
            title="Close (Esc)"
          >
            <IconClose />
          </button>
        </div>
      </div>

      <div class="ve-thread-drawer-body" ref={bodyRef}>
        {activeThread.selectedText && (
          <div class="ve-thread-quote-card">
            <GlassChrome />
            <span class="ve-thread-quote-text">"{activeThread.selectedText}"</span>
          </div>
        )}
        {activeThread.screenshot && (
          <div class="ve-card-screenshot-wrap ve-thread-screenshot-card">
            <GlassChrome />
            <button
              type="button"
              class="ve-card-screenshot-btn"
              onClick={() => window.open(activeThread.screenshot, '_blank')}
              aria-label="Open attached screenshot"
              title="Click to view full screenshot"
            >
              <img
                src={activeThread.screenshot}
                alt="Visual capture"
                class="ve-card-screenshot-img"
              />
            </button>
          </div>
        )}
        <CommentThreadMessages
          annotation={activeThread}
          floatingGlass
          reviewMode={state.reviewMode}
          sessionStatus={state.sessionStatus}
        />
      </div>

      <div class="ve-thread-composer-footer">
        <CommentFollowUpComposer
          floatingGlass
          reviewMode={state.reviewMode}
          sessionStatus={state.sessionStatus}
          hasQueuedFollowUp={hasQueuedFollowUp}
          onSend={(msg) => state.addAnnotationFollowUp(activeThread.id, msg)}
          onSubmitBatch={() => void state.submitBatch()}
          onEscape={() => state.closeThreadPanel()}
        />
      </div>
    </div>
  );
}
