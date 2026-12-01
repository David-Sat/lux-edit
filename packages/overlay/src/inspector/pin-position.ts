import { RefObject } from 'preact';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { SourceLocation } from '@visual-edit/core';

export interface PinAnchorOrigin {
  left: number;
  top: number;
}

export interface PinRect {
  top: number;
  left: number;
  width: number;
  height: number;
}

export interface ElementRectPosition {
  fixed: boolean;
  dynamicScroll: boolean;
  rect: PinRect;
  viewportRect: PinRect;
}

export interface PinTargetPosition {
  found: boolean;
  fixed: boolean;
  dynamicScroll: boolean;
  x: number;
  y: number;
  viewportX: number;
  viewportY: number;
  rect: PinRect | null;
  viewportRect: PinRect | null;
}

export interface LocatePinTargetOptions {
  targetSelector?: string;
  sourceLoc?: SourceLocation;
  bounds?: { x: number; y: number; width?: number; height?: number };
  anchor: PinAnchorOrigin;
  offsetX?: number;
  offsetY?: number;
}

export interface PinTooltipPlacementOptions {
  x: number;
  y: number;
  viewportX: number;
  viewportY: number;
  viewportWidth: number;
  viewportHeight: number;
  tooltipWidth: number;
  tooltipHeight: number;
  pinGap?: number;
  margin?: number;
}

export interface PinTooltipPlacement {
  placement: 'above' | 'below';
  left: number;
  top: number;
  translateX: string;
  translateY: string;
  maxHeight: number | null;
}

/**
 * Computes viewport-aware vertical placement (above/below), clamped horizontal offset,
 * and bounded max-height when a tooltip or thread popover exceeds available space.
 */
export function computePinTooltipPlacement({
  x,
  y,
  viewportX,
  viewportY,
  viewportWidth,
  viewportHeight,
  tooltipWidth,
  tooltipHeight,
  pinGap = 19,
  margin = 12,
}: PinTooltipPlacementOptions): PinTooltipPlacement {
  const vpW = Math.max(1, viewportWidth);
  const vpH = Math.max(1, viewportHeight);
  const spaceAbove = Math.max(0, viewportY - pinGap - margin);
  const spaceBelow = Math.max(0, vpH - viewportY - pinGap - margin);

  let placement: 'above' | 'below';
  if (tooltipHeight <= spaceAbove) {
    placement = 'above';
  } else if (tooltipHeight <= spaceBelow) {
    placement = 'below';
  } else {
    placement = spaceBelow >= spaceAbove ? 'below' : 'above';
  }

  const top = placement === 'below' ? y + pinGap : y - pinGap;
  const translateY = placement === 'below' ? '0%' : '-100%';
  const chosenSpace = placement === 'below' ? spaceBelow : spaceAbove;
  const maxHeight =
    tooltipHeight > chosenSpace
      ? Math.min(Math.max(160, Math.floor(chosenSpace)), Math.max(160, Math.floor(vpH - margin * 2)))
      : null;

  const effectiveWidth = Math.max(1, tooltipWidth);
  const desiredVpLeft = viewportX - effectiveWidth / 2;
  const maxVpLeft = Math.max(margin, vpW - margin - effectiveWidth);
  const clampedVpLeft = Math.min(Math.max(desiredVpLeft, margin), maxVpLeft);
  const left = x + (clampedVpLeft - viewportX);

  return {
    placement,
    left,
    top,
    translateX: '0%',
    translateY,
    maxHeight,
  };
}

/**
 * Measures the viewport-relative origin of the document-space pin layer so
 * `rect - anchor` maps cleanly into CSS coordinates even when host body margins or offsets exist.
 */
export function getPinAnchorOrigin(anchorEl: HTMLElement | null): PinAnchorOrigin {
  const scrollX = typeof window !== 'undefined' ? window.scrollX || window.pageXOffset || 0 : 0;
  const scrollY = typeof window !== 'undefined' ? window.scrollY || window.pageYOffset || 0 : 0;

  if (anchorEl?.isConnected) {
    const r = anchorEl.getBoundingClientRect();
    const docRect =
      typeof document !== 'undefined'
        ? document.documentElement?.getBoundingClientRect()
        : undefined;
    if (
      r.left !== 0 ||
      r.top !== 0 ||
      (docRect !== undefined && (docRect.width > 0 || docRect.height > 0))
    ) {
      return { left: r.left, top: r.top };
    }
  }

  return { left: -scrollX, top: -scrollY };
}

/**
 * Inspects ancestor layout boxes to distinguish viewport-fixed targets from
 * document-flow targets, sticky elements, or nested scroll-container children.
 */
export function inspectElementScrollContext(el: HTMLElement | null): {
  fixed: boolean;
  dynamicScroll: boolean;
} {
  if (!el || typeof window === 'undefined' || typeof window.getComputedStyle !== 'function') {
    return { fixed: false, dynamicScroll: false };
  }

  let dynamicScroll = false;
  let curr: HTMLElement | null = el;

  while (curr && curr !== document.body && curr !== document.documentElement) {
    const cs = window.getComputedStyle(curr);
    if (cs.position === 'fixed') {
      return { fixed: true, dynamicScroll: false };
    }
    if (cs.position === 'sticky') {
      dynamicScroll = true;
    } else if (curr !== el) {
      const hasScrollOverflowStyle =
        /(auto|scroll|overlay)/.test(cs.overflowY || '') ||
        /(auto|scroll|overlay)/.test(cs.overflowX || '');
      const isScrollableBox =
        curr.scrollHeight > curr.clientHeight + 1 || curr.scrollWidth > curr.clientWidth + 1;
      if (hasScrollOverflowStyle && isScrollableBox) {
        dynamicScroll = true;
      }
    }
    curr = curr.parentElement;
  }

  return { fixed: false, dynamicScroll };
}

function resolveTargetElement(
  targetSelector?: string,
  sourceLoc?: SourceLocation
): HTMLElement | null {
  if (typeof document === 'undefined') {
    return null;
  }

  if (targetSelector) {
    try {
      const el = document.querySelector(targetSelector) as HTMLElement | null;
      if (el) return el;
    } catch {
      // Ignore invalid selector syntax; fall back to id/xpath/bounds below.
    }
  }

  if (sourceLoc?.id) {
    try {
      const el = document.getElementById(sourceLoc.id);
      if (el) return el;
    } catch {
      // Ignore DOM lookup errors when resolving pin fallback ID.
    }
  }

  if (sourceLoc?.xpath) {
    try {
      const result = document.evaluate(
        sourceLoc.xpath,
        document,
        null,
        XPathResult.FIRST_ORDERED_NODE_TYPE,
        null
      );
      if (result.singleNodeValue instanceof HTMLElement) {
        return result.singleNodeValue;
      }
    } catch {
      // Ignore invalid XPath expressions; fall back to stored bounds below.
    }
  }

  return null;
}

/**
 * Measures an element's layout bounding box in document-anchor (or viewport if fixed) coordinates
 * so highlight boxes, verification halos, and variant bounds scroll in lockstep with page content.
 */
export function locateElementRect(
  el: HTMLElement,
  anchor: PinAnchorOrigin
): ElementRectPosition {
  const r = el.getBoundingClientRect();
  const { fixed, dynamicScroll } = inspectElementScrollContext(el);
  const viewportRect: PinRect = {
    top: r.top,
    left: r.left,
    width: r.width,
    height: r.height,
  };

  if (fixed) {
    return {
      fixed: true,
      dynamicScroll: false,
      rect: { ...viewportRect },
      viewportRect,
    };
  }

  return {
    fixed: false,
    dynamicScroll,
    rect: {
      top: r.top - anchor.top,
      left: r.left - anchor.left,
      width: r.width,
      height: r.height,
    },
    viewportRect,
  };
}

/**
 * Resolves a pin's anchor-relative (or viewport-relative if fixed) position without
 * clamping at the viewport top edge so pins scroll in exact lockstep with page content.
 */
export function locatePinTarget({
  targetSelector,
  sourceLoc,
  bounds,
  anchor,
  offsetX = 12,
  offsetY = 12,
}: LocatePinTargetOptions): PinTargetPosition {
  const el = resolveTargetElement(targetSelector, sourceLoc);
  if (el) {
    const pos = locateElementRect(el, anchor);
    const viewportX = pos.viewportRect.left + offsetX;
    const viewportY = pos.viewportRect.top + offsetY;

    return {
      found: true,
      fixed: pos.fixed,
      dynamicScroll: pos.dynamicScroll,
      x: pos.rect.left + offsetX,
      y: pos.rect.top + offsetY,
      viewportX,
      viewportY,
      rect: pos.rect,
      viewportRect: pos.viewportRect,
    };
  }

  if (bounds) {
    const scrollX = typeof window !== 'undefined' ? window.scrollX || window.pageXOffset || 0 : 0;
    const scrollY = typeof window !== 'undefined' ? window.scrollY || window.pageYOffset || 0 : 0;
    const vpLeft = bounds.x - scrollX;
    const vpTop = bounds.y - scrollY;
    const width = bounds.width || 0;
    const height = bounds.height || 0;

    return {
      found: true,
      fixed: false,
      dynamicScroll: false,
      x: vpLeft - anchor.left + offsetX,
      y: vpTop - anchor.top + offsetY,
      viewportX: vpLeft + offsetX,
      viewportY: vpTop + offsetY,
      rect: {
        top: vpTop - anchor.top,
        left: vpLeft - anchor.left,
        width,
        height,
      },
      viewportRect: {
        top: vpTop,
        left: vpLeft,
        width,
        height,
      },
    };
  }

  return {
    found: false,
    fixed: false,
    dynamicScroll: false,
    x: 0,
    y: 0,
    viewportX: 0,
    viewportY: 0,
    rect: null,
    viewportRect: null,
  };
}

/**
 * Returns true when a scroll event originates from the root document viewport rather than a nested container.
 */
export function isDocumentScrollTarget(target: EventTarget | null): boolean {
  if (typeof window !== 'undefined' && target === window) return true;
  if (typeof document === 'undefined') return false;
  return (
    target === document ||
    target === document.documentElement ||
    target === document.body
  );
}

export interface AnchoredOverlaySyncOptions {
  state: { subscribe: (listener: () => void) => () => void };
  anchorKey: string | number | boolean;
  syncOnDocumentScroll?: boolean;
}

export interface AnchoredOverlaySyncResult {
  tick: number;
  triggerSync: () => void;
  anchorRef: RefObject<HTMLDivElement>;
  needsDocScrollSyncRef: { current: boolean };
  measureAnchor: () => PinAnchorOrigin;
}

/**
 * Shared scroll/resize rAF-sync and anchor-origin measurement hook for document-anchored overlay layers.
 */
export function useAnchoredOverlaySync({
  state,
  anchorKey,
  syncOnDocumentScroll = false,
}: AnchoredOverlaySyncOptions): AnchoredOverlaySyncResult {
  const [tick, setTick] = useState(0);
  const anchorRef = useRef<HTMLDivElement>(null);
  const anchorOriginRef = useRef<PinAnchorOrigin>({ left: 0, top: 0 });
  const needsDocScrollSyncRef = useRef(false);
  const triggerSync = useCallback(() => setTick((t) => t + 1), []);

  useEffect(() => {
    let rafId = 0;
    const scheduleSync = () => {
      if (typeof window.requestAnimationFrame !== 'function') {
        triggerSync();
        return;
      }
      if (rafId !== 0) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = 0;
        triggerSync();
      });
    };

    const handleScroll = (e: Event) => {
      if (!syncOnDocumentScroll && isDocumentScrollTarget(e.target) && !needsDocScrollSyncRef.current) {
        return;
      }
      scheduleSync();
    };

    if (syncOnDocumentScroll) {
      window.addEventListener('scroll', scheduleSync, { passive: true });
    }
    document.addEventListener('scroll', handleScroll, { capture: true, passive: true });
    window.addEventListener('resize', scheduleSync);
    const unsub = state.subscribe(triggerSync);

    return () => {
      if (rafId !== 0 && typeof window.cancelAnimationFrame === 'function') {
        window.cancelAnimationFrame(rafId);
      }
      if (syncOnDocumentScroll) {
        window.removeEventListener('scroll', scheduleSync);
      }
      document.removeEventListener('scroll', handleScroll, { capture: true });
      window.removeEventListener('resize', scheduleSync);
      unsub();
    };
  }, [state, syncOnDocumentScroll, triggerSync]);

  useLayoutEffect(() => {
    if (!anchorRef.current) return;
    const measured = getPinAnchorOrigin(anchorRef.current);
    if (
      Math.abs(measured.left - anchorOriginRef.current.left) > 0.5 ||
      Math.abs(measured.top - anchorOriginRef.current.top) > 0.5
    ) {
      triggerSync();
    }
  }, [anchorKey, triggerSync]);

  const measureAnchor = (): PinAnchorOrigin => {
    const anchor = getPinAnchorOrigin(anchorRef.current);
    anchorOriginRef.current = anchor;
    return anchor;
  };

  return {
    tick,
    triggerSync,
    anchorRef,
    needsDocScrollSyncRef,
    measureAnchor,
  };
}
