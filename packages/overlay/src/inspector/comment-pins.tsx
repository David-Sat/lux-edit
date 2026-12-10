import { h } from 'preact';
import { useState, useEffect, useLayoutEffect, useRef, useCallback } from 'preact/hooks';
import { hasAgentReply, isAnnotationAwaitingAgent } from '@visual-edit/core';
import { OverlayStateManager } from './state.js';
import { isAnnotationOnRoute, observeNextDomCommit } from './route-utils.js';
import {
  PinRect,
  computePinTooltipPlacement,
  locatePinTarget,
  useAnchoredOverlaySync,
} from './pin-position.js';
import { usePinPeekDrag } from './pin-drag.js';
import { GlassChrome } from './liquid-glass-defs.js';
import { handleRovingArrowKey } from './keyboard-nav.js';
import { CommentFollowUpComposer, CommentThreadMessages } from './comment-thread.js';

function EditCommentTextarea({
  value,
  onInput,
  onKeyDown,
}: {
  value: string;
  onInput: (val: string) => void;
  onKeyDown: (e: KeyboardEvent) => void;
}) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const adjustHeight = () => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    const computedHeight = Math.min(Math.max(el.scrollHeight, 60), 220);
    el.style.height = `${computedHeight}px`;
  };

  useEffect(() => {
    adjustHeight();
  }, [value]);

  return (
    <textarea
      ref={textareaRef}
      aria-label="Edit comment text"
      style={{
        background: 'rgba(0, 0, 0, 0.45)',
        color: '#f8fafc',
        border: '1px solid rgba(255, 255, 255, 0.25)',
        borderRadius: '8px',
        padding: '8px 10px',
        fontSize: '12px',
        fontFamily: 'inherit',
        resize: 'none',
        minHeight: '60px',
        maxHeight: '220px',
        lineHeight: '1.45',
        outline: 'none',
        width: '100%',
        boxSizing: 'border-box',
        overflowY: 'auto',
      }}
      value={value}
      onInput={(e) => {
        const val = (e.target as HTMLTextAreaElement).value;
        onInput(val);
        adjustHeight();
      }}
      onKeyDown={onKeyDown}
      autoFocus
    />
  );
}

export function CommentPins() {
  const state = OverlayStateManager.getInstance();
  const [hoveredPinId, setHoveredPinId] = useState<string | null>(null);
  const [hoveredPinKey, setHoveredPinKey] = useState<string | null>(null);
  const [editingPinId, setEditingPinId] = useState<string | null>(null);
  const [openThreadPinKey, setOpenThreadPinKey] = useState<string | null>(null);
  const [editText, setEditText] = useState<string>('');
  const userOpenedThreadRef = useRef<string | null>(null);

  const openThreadPinId = state.openPinThreadId;
  const setOpenThreadPin = useCallback(
    (id: string | null, pinKey: string | null, userInitiated: boolean) => {
      userOpenedThreadRef.current = userInitiated && id ? id : null;
      setOpenThreadPinKey(pinKey);
      state.setOpenPinThreadId(id);
    },
    [state]
  );

  const currentPath = state.getCurrentPathname();
  const hasAnnotations = state.annotations.length > 0;

  const { triggerSync, anchorRef, needsDocScrollSyncRef, measureAnchor } = useAnchoredOverlaySync({
    state,
    anchorKey: `${hasAnnotations}:${state.annotations.length}:${currentPath}`,
  });

  const pinRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const groupRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const activeTooltipRef = useRef<HTMLDivElement | null>(null);
  const suppressFocusTooltipRef = useRef<string | null>(null);
  const [measuredTooltip, setMeasuredTooltip] = useState<{
    pinKey: string;
    width: number;
    height: number;
  } | null>(null);

  const { activeDragKey, snappingKey, startPinDrag, consumeSuppressedClick } = usePinPeekDrag({
    onDragStart: () => {
      setHoveredPinId(null);
      setHoveredPinKey(null);
      setOpenThreadPin(null, null, false);
    },
  });

  const editingRef = useRef({ editingPinId, editText, openThreadPinId });
  editingRef.current = { editingPinId, editText, openThreadPinId };

  useEffect(() => {
    const handleOutsideClick = () => {
      const { editingPinId: currentId, editText: currentText } = editingRef.current;
      if (currentId) {
        state.updateAnnotation(currentId, currentText);
        setEditingPinId(null);
      }
      setOpenThreadPin(null, null, false);
      setHoveredPinId(null);
      setHoveredPinKey(null);
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      const { editingPinId: currentId, editText: currentText, openThreadPinId: openThreadId } = editingRef.current;
      if (e.key === 'Escape' && (currentId || openThreadId)) {
        if (currentId) {
          state.updateAnnotation(currentId, currentText);
          setEditingPinId(null);
        }
        setOpenThreadPin(null, null, false);
        setHoveredPinId(null);
        setHoveredPinKey(null);
      }
    };

    window.addEventListener('click', handleOutsideClick);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('click', handleOutsideClick);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [state, setOpenThreadPin]);

  const prevPathRef = useRef(currentPath);

  useEffect(() => {
    if (prevPathRef.current !== currentPath) {
      prevPathRef.current = currentPath;
      setEditingPinId(null);
      setOpenThreadPin(null, null, false);
      setHoveredPinId(null);
      setHoveredPinKey(null);
      setEditText('');
    }
    if (!hasAnnotations) return;
    return observeNextDomCommit(triggerSync);
  }, [currentPath, hasAnnotations, triggerSync, setOpenThreadPin]);

  const activeAnnId = openThreadPinId || editingPinId || hoveredPinId;
  const activeAnn = activeAnnId
    ? state.annotations.find((a) => a.id === activeAnnId) ?? null
    : null;
  const activePinKeyHint = openThreadPinId
    ? openThreadPinKey || openThreadPinId
    : editingPinId
      ? editingPinId
      : hoveredPinKey || hoveredPinId;
  const activeTooltipSig =
    activeAnn && !activeDragKey
      ? `${activePinKeyHint ?? ''}:${editingPinId === activeAnn.id}:${openThreadPinId === activeAnn.id}:${activeAnn.thread?.length ?? 0}:${activeAnn.comment.length}:${editingPinId === activeAnn.id ? editText.length : 0}`
      : '';

  useLayoutEffect(() => {
    const el = activeTooltipRef.current;
    if (!activeTooltipSig || !el) {
      setMeasuredTooltip((prev) => (prev === null ? prev : null));
      return;
    }

    const pinKeyAttr = el.getAttribute('data-ve-pin-key') || activePinKeyHint || '';
    const measureTooltipBox = () => {
      const target = activeTooltipRef.current;
      if (!target) return;
      const rect = target.getBoundingClientRect();
      const baseWidth = Math.ceil(target.offsetWidth || rect.width);
      const baseHeight = Math.ceil(target.offsetHeight || rect.height);
      if (baseWidth === 0 && baseHeight === 0) return;

      const scrollChild =
        (target.querySelector('.ve-thread-messages--compact') as HTMLElement | null) ??
        (target.querySelector('.ve-pin-tooltip-body') as HTMLElement | null);
      const extraScroll = scrollChild
        ? Math.max(0, scrollChild.scrollHeight - scrollChild.clientHeight)
        : Math.max(0, target.scrollHeight - target.clientHeight);
      const naturalHeight = Math.ceil(baseHeight + extraScroll);

      setMeasuredTooltip((prev) => {
        if (
          prev &&
          prev.pinKey === pinKeyAttr &&
          Math.abs(prev.width - baseWidth) <= 1 &&
          Math.abs(prev.height - naturalHeight) <= 1
        ) {
          return prev;
        }
        return { pinKey: pinKeyAttr, width: baseWidth, height: naturalHeight };
      });
    };

    measureTooltipBox();

    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => measureTooltipBox());
    ro.observe(el);
    const messagesEl = el.querySelector('.ve-thread-messages--compact') as HTMLElement | null;
    if (messagesEl) {
      ro.observe(messagesEl);
    }
    return () => ro.disconnect();
  }, [activeTooltipSig, activePinKeyHint]);

  if (state.annotations.length === 0) {
    needsDocScrollSyncRef.current = false;
    return null;
  }

  const anchor = measureAnchor();

  const connectors: Array<{
    id: string;
    x1: number;
    y1: number;
    x2: number;
    y2: number;
    active: boolean;
  }> = [];
  const targetHighlights: Array<{
    id: string;
    fixed: boolean;
    rect: PinRect;
  }> = [];

  const pinItems: Array<{
    pinKey: string;
    ann: typeof state.annotations[0];
    annIdx: number;
    subLabel: string;
    isMulti: boolean;
    multiTotal: number;
    fixed: boolean;
    x: number;
    y: number;
    viewportX: number;
    viewportY: number;
  }> = [];

  let hasDynamicScrollPin = false;
  let hasFixedConnectorEndpoint = false;

  state.annotations.forEach((ann, idx) => {
    if (ann.targets && ann.targets.length > 1) {
      const anyTargetHasPathname = ann.targets.some((t) => Boolean(t.pathname));
      const matchesAnnotationRoute = isAnnotationOnRoute(ann, currentPath);
      const matchesTarget = (t: NonNullable<typeof ann.targets>[number]) =>
        t.pathname ? isAnnotationOnRoute({ pathname: t.pathname }, currentPath) : matchesAnnotationRoute;
      const matchesAnyTarget = anyTargetHasPathname
        ? ann.targets.some(matchesTarget)
        : matchesAnnotationRoute;

      if (!matchesAnyTarget) {
        return;
      }

      const coords: Array<{ x: number; y: number; fixed: boolean }> = [];
      const isAnnActive = hoveredPinId === ann.id || editingPinId === ann.id;

      ann.targets.forEach((t, tIdx) => {
        if (!matchesTarget(t)) {
          return;
        }

        const pos = locatePinTarget({
          targetSelector: t.targetSelector,
          sourceLoc: t.sourceLocation,
          bounds: t.bounds,
          anchor,
        });

        if (pos.found) {
          if (pos.dynamicScroll) hasDynamicScrollPin = true;
          coords.push({ x: pos.x, y: pos.y, fixed: pos.fixed });
          pinItems.push({
            pinKey: `${ann.id}_${tIdx}`,
            ann,
            annIdx: idx,
            subLabel: `${idx + 1}${String.fromCharCode(65 + tIdx)}`,
            isMulti: true,
            multiTotal: ann.targets!.length,
            fixed: pos.fixed,
            x: pos.x,
            y: pos.y,
            viewportX: pos.viewportX,
            viewportY: pos.viewportY,
          });

          if (isAnnActive && pos.rect) {
            targetHighlights.push({
              id: `${ann.id}_hl_${tIdx}`,
              fixed: pos.fixed,
              rect: pos.rect,
            });
          }
        }
      });

      if (coords.length > 1) {
        for (let i = 0; i < coords.length - 1; i++) {
          const a = coords[i];
          const b = coords[i + 1];
          if (a.fixed || b.fixed) hasFixedConnectorEndpoint = true;
          connectors.push({
            id: `${ann.id}_conn_${i}`,
            x1: a.fixed ? a.x - anchor.left : a.x,
            y1: a.fixed ? a.y - anchor.top : a.y,
            x2: b.fixed ? b.x - anchor.left : b.x,
            y2: b.fixed ? b.y - anchor.top : b.y,
            active: isAnnActive,
          });
        }
      }
    } else {
      const singleRouteTarget =
        ann.targets?.length === 1 && ann.targets[0].pathname
          ? { pathname: ann.targets[0].pathname }
          : ann;
      if (!isAnnotationOnRoute(singleRouteTarget, currentPath)) {
        return;
      }

      const pos = locatePinTarget({
        targetSelector: ann.targetSelector,
        sourceLoc: ann.sourceLocation,
        bounds: ann.bounds,
        anchor,
      });
      if (pos.found) {
        if (pos.dynamicScroll) hasDynamicScrollPin = true;
        pinItems.push({
          pinKey: ann.id,
          ann,
          annIdx: idx,
          subLabel: `${idx + 1}`,
          isMulti: false,
          multiTotal: 1,
          fixed: pos.fixed,
          x: pos.x,
          y: pos.y,
          viewportX: pos.viewportX,
          viewportY: pos.viewportY,
        });
      }
    }
  });

  needsDocScrollSyncRef.current =
    hasDynamicScrollPin ||
    hasFixedConnectorEndpoint ||
    hoveredPinId !== null ||
    editingPinId !== null ||
    openThreadPinId !== null ||
    activeDragKey !== null;

  if (pinItems.length === 0 && connectors.length === 0 && targetHighlights.length === 0) {
    return null;
  }

  let connectorSvg = null;
  if (connectors.length > 0) {
    const svgPad = 24;
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const c of connectors) {
      minX = Math.min(minX, c.x1, c.x2);
      minY = Math.min(minY, c.y1, c.y2);
      maxX = Math.max(maxX, c.x1, c.x2);
      maxY = Math.max(maxY, c.y1, c.y2);
    }
    minX = Math.floor(minX - svgPad);
    minY = Math.floor(minY - svgPad);
    const svgW = Math.max(1, Math.ceil(maxX + svgPad - minX));
    const svgH = Math.max(1, Math.ceil(maxY + svgPad - minY));

    connectorSvg = (
      <svg
        class="ve-pins-svg-overlay"
        width={svgW}
        height={svgH}
        viewBox={`${minX} ${minY} ${svgW} ${svgH}`}
        style={{
          left: `${minX}px`,
          top: `${minY}px`,
          width: `${svgW}px`,
          height: `${svgH}px`,
        }}
      >
        {connectors.map((c) => (
          <line
            key={c.id}
            x1={c.x1}
            y1={c.y1}
            x2={c.x2}
            y2={c.y2}
            stroke={c.active ? '#38bdf8' : 'rgba(56, 189, 248, 0.45)'}
            stroke-width={c.active ? '3' : '2'}
            stroke-dasharray={c.active ? '6 3' : '4 3'}
            style={{
              filter: c.active ? 'drop-shadow(0 0 8px rgba(56, 189, 248, 0.95))' : undefined,
              transition:
                'stroke 0.15s ease-out, stroke-width 0.15s ease-out, filter 0.15s ease-out',
            }}
          />
        ))}
      </svg>
    );
  }

  const firstPinKeyByAnnId = new Map<string, string>();
  for (const p of pinItems) {
    if (!firstPinKeyByAnnId.has(p.ann.id)) {
      firstPinKeyByAnnId.set(p.ann.id, p.pinKey);
    }
  }

  return (
    <div class="ve-pins-layer" ref={anchorRef}>
      {targetHighlights.map((hl) => (
        <div
          key={hl.id}
          class="ve-pin-target-highlight"
          style={{
            position: hl.fixed ? 'fixed' : undefined,
            top: `${hl.rect.top}px`,
            left: `${hl.rect.left}px`,
            width: `${hl.rect.width}px`,
            height: `${hl.rect.height}px`,
          }}
        />
      ))}

      {connectorSvg}

      {pinItems.map((item) => {
        const {
          pinKey,
          ann,
          annIdx,
          subLabel,
          isMulti,
          multiTotal,
          fixed,
          x,
          y,
          viewportX,
          viewportY,
        } = item;
        const isDragging = activeDragKey === pinKey;
        const isSnapping = snappingKey === pinKey;
        const isAgentPin = ann.author === 'agent';
        const isAnswered = hasAgentReply(ann);
        const isUnread = Boolean(isAnswered && ann.hasUnreadReply);
        const isThreadOpen = isAnswered && openThreadPinId === ann.id;
        const isEditing = !isAnswered && editingPinId === ann.id;
        const showTooltipHeader = isThreadOpen || isEditing;
        const isHovered = hoveredPinId === ann.id || isEditing || isThreadOpen;
        const openKeyBelongsToAnn =
          openThreadPinKey === ann.id ||
          (openThreadPinKey !== null && openThreadPinKey.startsWith(`${ann.id}_`));
        const matchesOpenPinKey = openKeyBelongsToAnn
          ? openThreadPinKey === pinKey
          : firstPinKeyByAnnId.get(ann.id) === pinKey;
        const showTooltip =
          !isDragging &&
          activeDragKey !== pinKey &&
          isHovered &&
          (isThreadOpen
            ? matchesOpenPinKey
            : hoveredPinKey === pinKey || (!hoveredPinKey && isEditing));

        const estWidth = isAnswered ? 332 : 280;
        const estHeight = isThreadOpen ? 380 : isEditing ? 280 : isAnswered ? 180 : 120;
        const hasMeasured = measuredTooltip?.pinKey === pinKey;
        const tooltipWidth = hasMeasured ? measuredTooltip.width : estWidth;
        const tooltipHeight = hasMeasured ? measuredTooltip.height : estHeight;

        const placement = computePinTooltipPlacement({
          x,
          y,
          viewportX,
          viewportY,
          viewportWidth: window.innerWidth || 1000,
          viewportHeight: window.innerHeight || 800,
          tooltipWidth,
          tooltipHeight,
        });

        const tooltipPositionStyle: Record<string, string | undefined> = {
          position: fixed ? 'fixed' : undefined,
          left: `${placement.left}px`,
          top: `${placement.top}px`,
          transform: placement.translateY === '0%' ? 'none' : `translateY(${placement.translateY})`,
          maxBlockSize: placement.maxHeight !== null ? `${placement.maxHeight}px` : undefined,
        };
        const commentPreview = ann.comment
          ? `: ${ann.comment.slice(0, 60)}${ann.comment.length > 60 ? '…' : ''}`
          : '';
        const statusTag = isAgentPin
          ? ` (${ann.agentId || 'LUX Agent'})`
          : isUnread
            ? ' (unread reply)'
            : isAnswered
              ? ' (Q&A)'
              : '';
        const pinAriaLabel = isMulti
          ? `Pin ${subLabel}, linked to ${multiTotal} elements${statusTag}${commentPreview}`
          : `Comment pin ${subLabel}${statusTag}${commentPreview}`;

        const closeTooltipAndRestorePinFocus = (saveCurrent: boolean) => {
          if (editingPinId === ann.id && saveCurrent) {
            state.updateAnnotation(ann.id, editText);
          }
          setEditingPinId(null);
          setOpenThreadPin(null, null, false);
          setHoveredPinId(null);
          setHoveredPinKey(null);
          suppressFocusTooltipRef.current = pinKey;
          pinRefs.current[pinKey]?.focus({ preventScroll: true });
        };

        const handleHoverEnter = () => {
          if (!activeDragKey && !editingPinId && !openThreadPinId) {
            setHoveredPinId(ann.id);
            setHoveredPinKey(pinKey);
          }
        };

        const handleHoverLeave = () => {
          if (!activeDragKey && !editingPinId && !openThreadPinId) {
            setHoveredPinId((prev) => (prev === ann.id ? null : prev));
            setHoveredPinKey((prev) => (prev === pinKey ? null : prev));
          }
        };

        return (
          <div
            key={pinKey}
            ref={(el) => {
              groupRefs.current[pinKey] = el;
            }}
            class="ve-pin-group"
            onMouseEnter={handleHoverEnter}
            onMouseLeave={handleHoverLeave}
            onBlur={(e) => {
              const nextFocused = e.relatedTarget as Node | null;
              if (nextFocused && e.currentTarget.contains(nextFocused)) {
                return;
              }
              if (!activeDragKey && !editingPinId && !openThreadPinId) {
                setHoveredPinId((prev) => (prev === ann.id ? null : prev));
                setHoveredPinKey((prev) => (prev === pinKey ? null : prev));
              }
            }}
          >
            <div
              ref={(el) => {
                pinRefs.current[pinKey] = el;
              }}
              role="button"
              tabIndex={0}
              aria-expanded={showTooltip}
              aria-label={pinAriaLabel}
              class={[
                've-pin',
                isMulti ? 've-pin-multi' : '',
                isAgentPin ? 've-pin-agent' : '',
                isAnswered ? 've-pin-answered' : '',
                isUnread ? 've-pin-unread' : '',
                isThreadOpen ? 've-pin-open' : '',
                isDragging ? 've-dragging' : '',
                isSnapping ? 've-snapping' : '',
              ]
                .filter(Boolean)
                .join(' ')}
              style={{
                position: fixed ? 'fixed' : undefined,
                left: `${x}px`,
                top: `${y}px`,
              }}
              onPointerDown={(e) => {
                startPinDrag(e, {
                  pinKey,
                  pinEl: e.currentTarget as HTMLElement,
                });
              }}
              onFocus={(e) => {
                if (e.target !== e.currentTarget) return;
                if (suppressFocusTooltipRef.current === pinKey) {
                  suppressFocusTooltipRef.current = null;
                  return;
                }
                if (!activeDragKey && !editingPinId && !openThreadPinId) {
                  setHoveredPinId(ann.id);
                  setHoveredPinKey(pinKey);
                }
              }}
              onBlur={(e) => {
                const nextFocused = e.relatedTarget as Node | null;
                if (nextFocused && groupRefs.current[pinKey]?.contains(nextFocused)) {
                  return;
                }
                if (!activeDragKey && !editingPinId && !openThreadPinId) {
                  setHoveredPinId((prev) => (prev === ann.id ? null : prev));
                  setHoveredPinKey((prev) => (prev === pinKey ? null : prev));
                }
              }}
              onKeyDown={(e) => {
                if (e.target !== e.currentTarget) return;
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  e.stopPropagation();
                  if (isAnswered) {
                    if (openThreadPinId === ann.id) {
                      setOpenThreadPin(null, null, false);
                      setHoveredPinId(null);
                      setHoveredPinKey(null);
                    } else {
                      if (editingPinId) {
                        state.updateAnnotation(editingPinId, editText);
                        setEditingPinId(null);
                      }
                      setHoveredPinId(ann.id);
                      setHoveredPinKey(pinKey);
                      setOpenThreadPin(ann.id, pinKey, true);
                    }
                    return;
                  }
                  if (editingPinId === ann.id) {
                    state.updateAnnotation(ann.id, editText);
                    setEditingPinId(null);
                  } else {
                    if (editingPinId) {
                      state.updateAnnotation(editingPinId, editText);
                    }
                    setOpenThreadPin(null, null, false);
                    setHoveredPinId(ann.id);
                    setHoveredPinKey(pinKey);
                    setEditingPinId(ann.id);
                    setEditText(ann.comment);
                  }
                  return;
                }
                if (e.key === 'Escape') {
                  if (isHovered || isEditing || isThreadOpen) {
                    e.preventDefault();
                    e.stopPropagation();
                    closeTooltipAndRestorePinFocus(false);
                  }
                  return;
                }
                const pins = anchorRef.current
                  ? (Array.from(anchorRef.current.querySelectorAll('.ve-pin')) as HTMLElement[])
                  : [];
                handleRovingArrowKey(e, pins, {
                  orientation: 'both',
                  loop: true,
                  currentEl: e.currentTarget as HTMLElement,
                  onFocusChange: (nextEl) => {
                    nextEl.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
                  },
                });
              }}
              onMouseEnter={handleHoverEnter}
              onClick={(e) => {
                e.stopPropagation();
                if (consumeSuppressedClick(pinKey)) {
                  e.preventDefault();
                  return;
                }
                if (isAnswered) {
                  if (openThreadPinId === ann.id) {
                    setOpenThreadPin(null, null, false);
                    setHoveredPinId(null);
                    setHoveredPinKey(null);
                  } else {
                    if (editingPinId) {
                      state.updateAnnotation(editingPinId, editText);
                      setEditingPinId(null);
                    }
                    setHoveredPinId(ann.id);
                    setHoveredPinKey(pinKey);
                    setOpenThreadPin(ann.id, pinKey, true);
                  }
                  return;
                }
                if (editingPinId === ann.id) {
                  state.updateAnnotation(ann.id, editText);
                  setEditingPinId(null);
                  setHoveredPinId(null);
                  setHoveredPinKey(null);
                } else {
                  if (editingPinId) {
                    state.updateAnnotation(editingPinId, editText);
                  }
                  setOpenThreadPin(null, null, false);
                  setHoveredPinId(ann.id);
                  setHoveredPinKey(pinKey);
                  setEditingPinId(ann.id);
                  setEditText(ann.comment);
                }
              }}
              onMouseDown={(e) => {
                e.stopPropagation();
              }}
            >
              <GlassChrome />
              <span class="ve-pin-label">{subLabel}</span>
              {isMulti && (
                <span class="ve-pin-link-badge" title={`Linked to ${multiTotal} elements`} aria-hidden="true">
                  <svg width="7" height="7" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                    <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
                    <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
                  </svg>
                </span>
              )}
              {isAnswered && (
                <span
                  class={`ve-pin-reply-badge ${isUnread ? 'is-unread' : ''} ${isMulti ? 'is-offset' : ''}`}
                  title={isUnread ? 'Unread agent reply' : isAgentPin ? `${ann.agentId || 'LUX Agent'} pin` : 'Agent replied'}
                  aria-hidden="true"
                />
              )}
            </div>
            {showTooltip && (
              <div
                ref={(el) => {
                  activeTooltipRef.current = el;
                }}
                data-ve-pin-key={pinKey}
                role="dialog"
                aria-label={`Comment pin ${subLabel}`}
                class={`ve-pin-tooltip ${isAnswered ? 've-pin-tooltip--thread' : !isEditing ? 've-pin-tooltip--preview' : ''} ${placement.placement === 'below' ? 've-pin-tooltip-below' : 've-pin-tooltip-above'}${placement.maxHeight !== null ? ' ve-pin-tooltip--constrained' : ''}`}
                style={tooltipPositionStyle}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') {
                    e.preventDefault();
                    e.stopPropagation();
                    closeTooltipAndRestorePinFocus(true);
                  }
                }}
                onClick={(e) => e.stopPropagation()}
                onMouseDown={(e) => e.stopPropagation()}
              >
                {!isAnswered && <GlassChrome />}
                {showTooltipHeader && (
                  <div class="ve-pin-tooltip-header">
                    {isAnswered ? (
                      <div class="ve-thread-header-pill">
                        <GlassChrome />
                        <span class="ve-thread-pill-label">
                          {isAgentPin
                            ? `${ann.agentId || 'LUX Agent'} · #${isMulti ? subLabel : annIdx + 1}`
                            : `Pin #${isMulti ? subLabel : annIdx + 1}`}
                        </span>
                      </div>
                    ) : (
                      <strong class="ve-pin-tooltip-title">
                        {isMulti
                          ? `Pin #${subLabel} • Linked (${multiTotal} elements)`
                          : `Pin #${annIdx + 1}${ann.selectedText ? ' • Text' : ''}`}
                      </strong>
                    )}
                    <div class="ve-pin-tooltip-actions">
                      {isAnswered ? (
                        <button
                          type="button"
                          class="ve-pin-tooltip-expand-btn"
                          aria-label={`Open pin ${subLabel} thread in side panel`}
                          onClick={(e) => {
                            e.stopPropagation();
                            setOpenThreadPin(null, null, false);
                            setHoveredPinId(null);
                            setHoveredPinKey(null);
                            state.openThreadPanel(ann.id);
                          }}
                          title="Open in Thread Panel"
                        >
                          <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                            <polyline points="15 3 21 3 21 9" />
                            <polyline points="9 21 3 21 3 15" />
                            <line x1="21" y1="3" x2="14" y2="10" />
                            <line x1="3" y1="21" x2="10" y2="14" />
                          </svg>
                        </button>
                      ) : (
                        !isEditing && (
                          <button
                            type="button"
                            class="ve-pin-tooltip-edit-btn"
                            aria-label={`Edit comment pin ${subLabel}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              setEditingPinId(ann.id);
                              setEditText(ann.comment);
                            }}
                            title="Edit comment"
                          >
                            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                              <path d="M17 3a2.83 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z" />
                            </svg>
                          </button>
                        )
                      )}
                      <button
                        type="button"
                        class="ve-pin-tooltip-resolve-btn"
                        aria-label={`Resolve comment pin ${subLabel}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          if (isAnswered) {
                            state.resolveAnnotation(ann.id);
                          } else {
                            state.deleteAnnotation(ann.id);
                          }
                          if (editingPinId === ann.id) setEditingPinId(null);
                          if (openThreadPinId === ann.id) {
                            setOpenThreadPin(null, null, false);
                          }
                        }}
                        title={isAnswered ? 'Resolve Q&A thread' : 'Resolve and delete comment'}
                      >
                        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                          <polyline points="20 6 9 17 4 12" />
                        </svg>
                      </button>
                    </div>
                  </div>
                )}

                {ann.selectedText &&
                  (isAnswered ? (
                    <div class="ve-thread-quote-card">
                      <GlassChrome />
                      <span class="ve-thread-quote-text">"{ann.selectedText}"</span>
                    </div>
                  ) : (
                    <div class="ve-pin-tooltip-quote">
                      "{ann.selectedText}"
                    </div>
                  ))}

                {isAnswered ? (
                  <div class="ve-pin-thread-wrap">
                    <CommentThreadMessages
                      annotation={ann}
                      compact
                      floatingGlass
                      maxVisibleMessages={3}
                      onShowEarlier={() => {
                        setOpenThreadPin(null, null, false);
                        setHoveredPinId(null);
                        setHoveredPinKey(null);
                        state.openThreadPanel(ann.id);
                      }}
                      reviewMode={state.reviewMode}
                      sessionStatus={state.sessionStatus}
                    />
                    {isThreadOpen && (
                      <CommentFollowUpComposer
                        compact
                        floatingGlass
                        reviewMode={state.reviewMode}
                        sessionStatus={state.sessionStatus}
                        hasQueuedFollowUp={isAnnotationAwaitingAgent(ann)}
                        onSend={(msg) => state.addAnnotationFollowUp(ann.id, msg)}
                        onSubmitBatch={() => void state.submitBatch()}
                        onEscape={() => closeTooltipAndRestorePinFocus(false)}
                        autoFocus={userOpenedThreadRef.current === ann.id}
                      />
                    )}
                  </div>
                ) : isEditing ? (
                  <div class="ve-pin-edit-stack">
                    <EditCommentTextarea
                      value={editText}
                      onInput={(val) => setEditText(val)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && !e.shiftKey) {
                          e.preventDefault();
                          e.stopPropagation();
                          state.updateAnnotation(ann.id, editText);
                          setEditingPinId(null);
                          pinRefs.current[pinKey]?.focus({ preventScroll: true });
                        } else if (e.key === 'Escape') {
                          e.preventDefault();
                          e.stopPropagation();
                          closeTooltipAndRestorePinFocus(true);
                        }
                      }}
                    />
                    <div class="ve-pin-edit-actions">
                      <button
                        type="button"
                        class="ve-pin-edit-cancel-btn"
                        aria-label="Cancel comment edit"
                        onClick={() => {
                          setEditingPinId(null);
                          pinRefs.current[pinKey]?.focus({ preventScroll: true });
                        }}
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        class="ve-pin-edit-save-btn"
                        aria-label="Save comment edit"
                        onClick={() => {
                          state.updateAnnotation(ann.id, editText);
                          setEditingPinId(null);
                          pinRefs.current[pinKey]?.focus({ preventScroll: true });
                        }}
                      >
                        Save
                      </button>
                    </div>
                  </div>
                ) : (
                  <div
                    class="ve-pin-tooltip-body"
                    onClick={() => {
                      setEditingPinId(ann.id);
                      setEditText(ann.comment);
                    }}
                    title="Click to edit"
                  >
                    {ann.comment}
                  </div>
                )}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
