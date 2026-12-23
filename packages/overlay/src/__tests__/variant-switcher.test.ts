// @vitest-environment happy-dom
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { h, render } from 'preact';
import { act } from 'preact/test-utils';
import { ElementVariantSet } from '@visual-edit/core';
import { OverlayStateManager } from '../inspector/state.js';
import {
  VariantSwitcher,
  formatVariantOptionLabel,
  computeVariantSwitcherPosition,
} from '../inspector/variant-switcher.js';
import { OVERLAY_STYLES } from '../inspector/styles.css.js';

function mockRect(
  el: Element,
  rect: { left: number; top: number; width: number; height: number }
): void {
  const full = {
    x: rect.left,
    y: rect.top,
    left: rect.left,
    top: rect.top,
    width: rect.width,
    height: rect.height,
    right: rect.left + rect.width,
    bottom: rect.top + rect.height,
    toJSON: () => ({}),
  } as DOMRect;
  el.getBoundingClientRect = () => full;
}

describe('VariantSwitcher overflow handling & helpers', () => {
  let state: OverlayStateManager;
  let mountEl: HTMLDivElement | null = null;
  const storageMap = new Map<string, string>();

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

    document.body.innerHTML = '';
    (globalThis as any).WebSocket = class {
      public readyState = 1;
      public send = vi.fn();
      public close = vi.fn();
      public onmessage = null;
      public onclose = null;
    };
    (globalThis as any).fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({}),
    } as any);

    OverlayStateManager.resetInstance();
    state = OverlayStateManager.getInstance();
  });

  afterEach(async () => {
    if (mountEl) {
      const container = mountEl;
      await act(() => {
        render(null, container);
      });
      container.remove();
      mountEl = null;
    }
    document.body.innerHTML = '';
    storageMap.clear();
    OverlayStateManager.resetInstance();
    delete (globalThis as any).WebSocket;
    vi.restoreAllMocks();
  });

  describe('formatVariantOptionLabel', () => {
    it('numbers clean names and strips redundant Option/numeric prefixes', () => {
      expect(formatVariantOptionLabel('Glassmorphic', 0)).toBe('1. Glassmorphic');
      expect(formatVariantOptionLabel('Option A: Glassmorphic Surface', 0)).toBe(
        '1. Glassmorphic Surface'
      );
      expect(formatVariantOptionLabel('Option 2 - Compact Card', 1)).toBe('2. Compact Card');
      expect(formatVariantOptionLabel('Option 1. Bold Border', 0)).toBe('1. Bold Border');
      expect(formatVariantOptionLabel('1. Floating Pill', 0)).toBe('1. Floating Pill');
      expect(formatVariantOptionLabel('2) Clean Hairline', 1)).toBe('2. Clean Hairline');
      expect(formatVariantOptionLabel('3: Subtle Tint', 2)).toBe('3. Subtle Tint');
      expect(formatVariantOptionLabel('4 - Soft Shadow', 3)).toBe('4. Soft Shadow');
    });

    it('preserves compound numeric names, standalone Option labels, and falls back when empty', () => {
      expect(formatVariantOptionLabel('3-Column Grid', 0)).toBe('1. 3-Column Grid');
      expect(formatVariantOptionLabel('2-Line Header', 1)).toBe('2. 2-Line Header');
      expect(formatVariantOptionLabel('Option A', 0)).toBe('1. Option A');
      expect(formatVariantOptionLabel('', 0)).toBe('1. Option 1');
      expect(formatVariantOptionLabel('   ', 2)).toBe('3. Option 3');
    });
  });

  describe('computeVariantSwitcherPosition', () => {
    it('places card above the target when vertical space above is sufficient', () => {
      const pos = computeVariantSwitcherPosition({
        rect: { left: 100, top: 260, bottom: 320, width: 200, height: 60 },
        barWidth: 470,
        barHeight: 140,
        viewportWidth: 1200,
        viewportHeight: 800,
      });
      expect(pos).toEqual({ left: 100, top: 108, placement: 'above' });
    });

    it('flips below the target when a tall wrapped card would overflow the top of the viewport', () => {
      const pos = computeVariantSwitcherPosition({
        rect: { left: 80, top: 160, bottom: 210, width: 200, height: 50 },
        barWidth: 470,
        barHeight: 180,
        viewportWidth: 1200,
        viewportHeight: 800,
      });
      expect(pos).toEqual({ left: 80, top: 222, placement: 'below' });
    });

    it('clamps card cleanly inside viewport when target fills viewport height and narrows viewport width', () => {
      const pos = computeVariantSwitcherPosition({
        rect: { left: 320, top: 10, bottom: 780, width: 200, height: 770 },
        barWidth: 368,
        barHeight: 180,
        viewportWidth: 400,
        viewportHeight: 800,
      });
      expect(pos.placement).toBe('clamped');
      expect(pos.left).toBe(16);
      expect(pos.top).toBeGreaterThanOrEqual(16);
      expect(pos.top + 180).toBeLessThanOrEqual(800 - 16);
    });
  });

  describe('VariantSwitcher DOM rendering & styles', () => {
    it('renders all long option pills with wrapped labels, clean prefixes, full tooltips, and decision controls', async () => {
      const targetBtn = document.createElement('button');
      targetBtn.id = 'hero-cta';
      targetBtn.textContent = 'Get Started';
      mockRect(targetBtn, { left: 120, top: 300, width: 160, height: 44 });
      document.body.appendChild(targetBtn);

      const variantSet: ElementVariantSet = {
        id: 'vset_long_opts',
        targetSelector: '#hero-cta',
        label: 'Hero Primary Call-to-Action Treatment Exploration with Very Long Title',
        createdAt: Date.now(),
        status: 'pending',
        variants: [
          {
            id: 'v1',
            name: 'Option A: High-Contrast Pill with Soft Outer Neon Glow and Gradient Edge',
            rationale: 'Increases primary CTA contrast against dark hero background',
            styles: { borderRadius: '9999px' },
          },
          {
            id: 'v2',
            name: 'Option B - Ultra-Minimal Hairline Ghost Button Treatment',
            rationale: 'Reduces visual weight beside product screenshot',
            styles: { border: '1px solid #fff' },
          },
          {
            id: 'v3',
            name: '3. Frosted Glassmorphic Surface with Backdrop Blur',
            rationale: 'Matches floating overlay cards',
            styles: { opacity: '0.9' },
          },
          {
            id: 'v4',
            name: '4) 3-Column Editorial Action Bar Layout',
            rationale: 'Pairs secondary quick links inline',
            styles: { padding: '12px 24px' },
          },
        ],
      };

      state.variantSets = [variantSet];
      mountEl = document.createElement('div');
      document.body.appendChild(mountEl);

      await act(() => {
        render(h(VariantSwitcher, {}), mountEl!);
      });

      // Variant sets start collapsed as anchored pins until the user clicks one
      expect(state.openVariantSetId).toBeNull();
      expect(mountEl.querySelector('.ve-variant-switcher-bar')).toBeNull();
      const initialPin = mountEl.querySelector('.ve-variant-pin') as HTMLButtonElement | null;
      expect(initialPin).not.toBeNull();

      await act(() => {
        initialPin!.click();
      });
      expect(state.openVariantSetId).toBe('vset_long_opts');

      const bar = mountEl.querySelector('.ve-variant-switcher-bar') as HTMLElement | null;
      expect(bar).not.toBeNull();
      expect(bar?.style.transform).toBe('');

      const titleEl = mountEl.querySelector('.ve-variant-title') as HTMLElement | null;
      expect(titleEl?.getAttribute('title')).toBe(variantSet.label);

      const buttons = Array.from(
        mountEl.querySelectorAll('.ve-variant-options-row .ve-variant-option-btn')
      ) as HTMLButtonElement[];
      expect(buttons.length).toBe(5);

      const labels = buttons.map(
        (btn) => btn.querySelector('.ve-variant-option-label')?.textContent
      );
      expect(labels).toEqual([
        'Original',
        '1. High-Contrast Pill with Soft Outer Neon Glow and Gradient Edge',
        '2. Ultra-Minimal Hairline Ghost Button Treatment',
        '3. Frosted Glassmorphic Surface with Backdrop Blur',
        '4. 3-Column Editorial Action Bar Layout',
      ]);

      expect(buttons[1].getAttribute('title')).toBe(
        '1. High-Contrast Pill with Soft Outer Neon Glow and Gradient Edge — Increases primary CTA contrast against dark hero background'
      );

      // Click second variant to preview, then Pick & Apply to decide
      await act(() => {
        buttons[2].click();
      });
      expect(state.activeVariantPreview.get('vset_long_opts')).toBe('v2');

      const applyBtn = mountEl.querySelector('.ve-variant-apply-btn') as HTMLButtonElement | null;
      expect(applyBtn).not.toBeNull();

      await act(() => {
        applyBtn!.click();
      });
      expect(variantSet.status).toBe('decided');

      const decidedName = mountEl.querySelector('.ve-variant-decided-name') as HTMLElement | null;
      expect(decidedName?.textContent).toBe(
        'Option B - Ultra-Minimal Hairline Ghost Button Treatment'
      );
      expect(decidedName?.getAttribute('title')).toBe(
        'Option B - Ultra-Minimal Hairline Ghost Button Treatment'
      );

      const closeBtn = mountEl.querySelector('.ve-variant-close-btn') as HTMLButtonElement | null;
      expect(closeBtn).not.toBeNull();
      await act(() => {
        closeBtn!.click();
      });
      // Closing with the X button collapses the card to an anchored pin without superseding
      expect(variantSet.status).toBe('decided');
      expect(state.openVariantSetId).toBeNull();
      expect(mountEl.querySelector('.ve-variant-switcher-bar')).toBeNull();

      const reopenPin = mountEl.querySelector('.ve-variant-pin') as HTMLButtonElement | null;
      expect(reopenPin).not.toBeNull();
      expect(reopenPin!.classList.contains('ve-variant-pin--decided')).toBe(true);
      expect(reopenPin!.textContent).toContain('Applied');

      await act(() => {
        reopenPin!.click();
      });
      expect(state.openVariantSetId).toBe('vset_long_opts');
      expect(mountEl.querySelector('.ve-variant-switcher-bar')).not.toBeNull();
      expect(mountEl.querySelector('.ve-variant-decided-name')?.textContent).toBe(
        'Option B - Ultra-Minimal Hairline Ghost Button Treatment'
      );
    });

    it('dismisses pending options permanently via .ve-variant-dismiss-btn and restores original styles', async () => {
      const targetBtn = document.createElement('button');
      targetBtn.id = 'hero-dismiss';
      targetBtn.textContent = 'Dismiss Test';
      mockRect(targetBtn, { left: 100, top: 260, width: 140, height: 40 });
      document.body.appendChild(targetBtn);

      const variantSet: ElementVariantSet = {
        id: 'vset_dismiss_test',
        targetSelector: '#hero-dismiss',
        label: 'Hero Dismiss Test',
        createdAt: Date.now(),
        status: 'pending',
        variants: [
          {
            id: 'vd1',
            name: 'Blue Fill',
            rationale: 'Accent blue background',
            styles: { backgroundColor: 'rgb(2, 132, 199)' },
          },
        ],
      };

      state.variantSets = [variantSet];
      state.openVariantSet('vset_dismiss_test');
      mountEl = document.createElement('div');
      document.body.appendChild(mountEl);

      await act(() => {
        render(h(VariantSwitcher, {}), mountEl!);
      });

      const dismissBtn = mountEl.querySelector('.ve-variant-dismiss-btn') as HTMLButtonElement | null;
      expect(dismissBtn).not.toBeNull();

      await act(() => {
        dismissBtn!.click();
      });

      expect(variantSet.status).toBe('superseded');
      expect(mountEl.querySelector('.ve-variant-switcher-bar')).toBeNull();
      expect(mountEl.querySelector('.ve-variant-pin')).toBeNull();
    });

    it('keeps only one variant card open across multiple sets and switches via anchored pins', async () => {
      const targetA = document.createElement('div');
      targetA.id = 'target-a';
      mockRect(targetA, { left: 120, top: 200, width: 180, height: 50 });
      const targetB = document.createElement('div');
      targetB.id = 'target-b';
      mockRect(targetB, { left: 120, top: 420, width: 180, height: 50 });
      document.body.append(targetA, targetB);

      const setA: ElementVariantSet = {
        id: 'vset_a',
        targetSelector: '#target-a',
        label: 'Card A',
        createdAt: Date.now() - 2000,
        status: 'pending',
        variants: [
          { id: 'va1', name: 'Soft Shadow', rationale: 'Subtle depth', styles: { opacity: '0.9' } },
          { id: 'va2', name: 'Sharp Border', rationale: 'Crisp frame', styles: { border: '1px solid #fff' } },
        ],
      };
      const setB: ElementVariantSet = {
        id: 'vset_b',
        targetSelector: '#target-b',
        label: 'Card B',
        createdAt: Date.now() - 1000,
        status: 'pending',
        variants: [
          { id: 'vb1', name: 'Compact', rationale: 'Less padding', styles: { padding: '8px' } },
        ],
      };

      state.variantSets = [setA, setB];
      mountEl = document.createElement('div');
      document.body.appendChild(mountEl);

      await act(() => {
        render(h(VariantSwitcher, {}), mountEl!);
      });

      // Initially all sets start collapsed as pins
      expect(state.openVariantSetId).toBeNull();
      expect(mountEl.querySelectorAll('.ve-variant-switcher-bar')).toHaveLength(0);
      const initialPins = mountEl.querySelectorAll('.ve-variant-pin');
      expect(initialPins).toHaveLength(2);
      expect(initialPins[0].textContent).toContain('2 options');
      expect(initialPins[1].textContent).toContain('1 option');

      // Clicking pin for A opens Card A while B stays a pin
      await act(() => {
        (initialPins[0] as HTMLButtonElement).click();
      });
      expect(state.openVariantSetId).toBe('vset_a');
      expect(mountEl.querySelectorAll('.ve-variant-switcher-bar')).toHaveLength(1);
      expect(mountEl.querySelectorAll('.ve-variant-pin')).toHaveLength(1);
      expect(mountEl.querySelector('.ve-variant-title')?.textContent).toBe('Card A');
      expect(mountEl.querySelector('.ve-variant-pin')?.textContent).toContain('1 option');

      // Clicking pin for B switches the open card from A to B
      await act(() => {
        (mountEl!.querySelector('.ve-variant-pin') as HTMLButtonElement).click();
      });
      expect(state.openVariantSetId).toBe('vset_b');
      expect(mountEl.querySelectorAll('.ve-variant-switcher-bar')).toHaveLength(1);
      expect(mountEl.querySelector('.ve-variant-title')?.textContent).toBe('Card B');
      const pinForA = mountEl.querySelector('.ve-variant-pin') as HTMLButtonElement | null;
      expect(pinForA?.textContent).toContain('2 options');

      // Closing B collapses both sets down to pins
      await act(() => {
        (mountEl!.querySelector('.ve-variant-close-btn') as HTMLButtonElement).click();
      });
      expect(state.openVariantSetId).toBeNull();
      expect(mountEl.querySelectorAll('.ve-variant-switcher-bar')).toHaveLength(0);
      expect(mountEl.querySelectorAll('.ve-variant-pin')).toHaveLength(2);
    });

    it('reveals bounds and tooltip when hovering a collapsed variant pin', async () => {
      const target = document.createElement('button');
      target.id = 'hover-pin-target';
      mockRect(target, { left: 160, top: 240, width: 150, height: 40 });
      document.body.appendChild(target);

      const variantSet: ElementVariantSet = {
        id: 'vset_hover_pin',
        targetSelector: '#hover-pin-target',
        label: 'CTA Treatment',
        createdAt: Date.now(),
        status: 'pending',
        variants: [
          { id: 'vh1', name: 'Glow Pill', rationale: 'Highlights CTA', styles: { borderRadius: '9999px' } },
        ],
      };

      state.variantSets = [variantSet];

      mountEl = document.createElement('div');
      document.body.appendChild(mountEl);

      await act(() => {
        render(h(VariantSwitcher, {}), mountEl!);
      });

      expect(mountEl.querySelector('.ve-variant-bounds')).toBeNull();
      expect(mountEl.querySelector('.ve-variant-pin-tooltip')).toBeNull();

      const pin = mountEl.querySelector('.ve-variant-pin') as HTMLButtonElement | null;
      expect(pin).not.toBeNull();

      await act(() => {
        pin!.dispatchEvent(new MouseEvent('mouseenter', { bubbles: true }));
      });

      expect(mountEl.querySelector('.ve-variant-bounds')).not.toBeNull();
      const tooltip = mountEl.querySelector('.ve-variant-pin-tooltip') as HTMLElement | null;
      expect(tooltip).not.toBeNull();
      expect(tooltip!.textContent).toContain('CTA Treatment');

      await act(() => {
        pin!.dispatchEvent(new MouseEvent('mouseleave', { bubbles: true }));
      });

      expect(mountEl.querySelector('.ve-variant-bounds')).toBeNull();
      expect(mountEl.querySelector('.ve-variant-pin-tooltip')).toBeNull();
    });

    it('focuses the active option button on pin click so ArrowRight immediately previews the next variant', async () => {
      const target = document.createElement('button');
      target.id = 'arrow-focus-target';
      mockRect(target, { left: 160, top: 240, width: 150, height: 40 });
      document.body.appendChild(target);

      const variantSet: ElementVariantSet = {
        id: 'vset_arrow_focus',
        targetSelector: '#arrow-focus-target',
        label: 'Focus Test',
        createdAt: Date.now(),
        status: 'pending',
        variants: [
          { id: 'va1', name: 'Obsidian Ink', rationale: 'Deep dark ink', styles: { backgroundColor: '#151619' } },
          { id: 'va2', name: 'Vermilion Stamp', rationale: 'Warm print red', styles: { backgroundColor: '#e0523a' } },
        ],
      };

      state.variantSets = [variantSet];
      mountEl = document.createElement('div');
      document.body.appendChild(mountEl);

      await act(() => {
        render(h(VariantSwitcher, {}), mountEl!);
      });

      const pin = mountEl.querySelector('.ve-variant-pin') as HTMLButtonElement | null;
      expect(pin).not.toBeNull();

      await act(() => {
        pin!.click();
      });

      const firstOption = mountEl.querySelector('.ve-variant-option-btn.is-selected') as HTMLButtonElement | null;
      expect(firstOption).not.toBeNull();
      expect(document.activeElement).toBe(firstOption);

      await act(() => {
        document.activeElement!.dispatchEvent(
          new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, composed: true })
        );
      });

      expect(state.activeVariantPreview.get('vset_arrow_focus')).toBe('va1');
    });

    it('preserves child DOM nodes and listeners across style-only variant previews, while restoring innerHTML for html/text variants', () => {
      const container = document.createElement('section');
      container.id = 'preserve-dom-container';
      const childBtn = document.createElement('button');
      childBtn.id = 'child-action-btn';
      childBtn.textContent = 'Original Child';
      const onChildClick = vi.fn();
      childBtn.addEventListener('click', onChildClick);
      container.appendChild(childBtn);
      document.body.appendChild(container);

      const variantSet: ElementVariantSet = {
        id: 'vset_preserve_dom',
        targetSelector: '#preserve-dom-container',
        label: 'Paper Stock',
        createdAt: Date.now(),
        status: 'pending',
        variants: [
          {
            id: 'v_style',
            name: 'Blueprint Paper',
            rationale: 'CSS custom property only',
            styles: { '--paper': '#e6ecf2' },
          },
          {
            id: 'v_html',
            name: 'Replaced Content',
            rationale: 'Explicit HTML override',
            html: '<span>Replaced HTML</span>',
          },
          {
            id: 'v_text',
            name: 'Replaced Text',
            rationale: 'Explicit text override',
            text: 'Plain Text',
          },
        ],
      };

      state.variantSets = [variantSet];

      // Style-only preview must preserve child node identity and click listener
      state.previewVariant('vset_preserve_dom', 'v_style');
      expect(container.style.getPropertyValue('--paper')).toBe('#e6ecf2');
      expect(container.firstElementChild).toBe(childBtn);
      childBtn.click();
      expect(onChildClick).toHaveBeenCalledTimes(1);

      // Revert from style-only preview must still preserve child node identity and listener
      state.previewVariant('vset_preserve_dom', null);
      expect(container.style.getPropertyValue('--paper')).toBe('');
      expect(container.firstElementChild).toBe(childBtn);
      childBtn.click();
      expect(onChildClick).toHaveBeenCalledTimes(2);

      // HTML override replaces content, and reverting restores original innerHTML
      state.previewVariant('vset_preserve_dom', 'v_html');
      expect(container.innerHTML).toBe('<span>Replaced HTML</span>');
      state.previewVariant('vset_preserve_dom', null);
      expect(container.querySelector('#child-action-btn')?.textContent).toBe('Original Child');

      // Text override replaces content, and reverting restores original innerHTML
      state.previewVariant('vset_preserve_dom', 'v_text');
      expect(container.textContent).toBe('Plain Text');
      state.previewVariant('vset_preserve_dom', null);
      expect(container.querySelector('#child-action-btn')?.textContent).toBe('Original Child');
    });

    it('clamps non-fixed full-bleed targets touching the top edge so the variant pin stays inside the viewport', async () => {
      const target = document.createElement('main');
      target.id = 'full-bleed-target';
      mockRect(target, { left: 0, top: 0, width: 1440, height: 900 });
      document.body.appendChild(target);

      state.variantSets = [
        {
          id: 'vset_full_bleed',
          targetSelector: '#full-bleed-target',
          label: 'Poster Print Edition',
          createdAt: Date.now(),
          status: 'pending',
          variants: [
            { id: 'v1', name: 'Cyanotype Proof', rationale: 'Cool blueprint stock', styles: { '--paper': '#dce7f1' } },
          ],
        },
      ];

      mountEl = document.createElement('div');
      document.body.appendChild(mountEl);

      await act(() => {
        render(h(VariantSwitcher, {}), mountEl!);
      });

      const pin = mountEl.querySelector('.ve-variant-pin') as HTMLButtonElement | null;
      expect(pin).not.toBeNull();
      expect(pin!.style.top).toBe('22px');
    });

    it('includes multi-line wrap, line-clamp, and flex shrink safeguards in OVERLAY_STYLES', () => {
      expect(OVERLAY_STYLES).toMatch(/\.ve-variant-options-row\s*\{[^}]*flex-wrap:\s*wrap/);
      expect(OVERLAY_STYLES).toMatch(/\.ve-variant-options-row\s*\{[^}]*overflow-y:\s*auto/);
      expect(OVERLAY_STYLES).toMatch(/\.ve-variant-option-btn\s*\{[^}]*white-space:\s*normal/);
      expect(OVERLAY_STYLES).toMatch(/\.ve-variant-option-btn\s*\{[^}]*overflow-wrap:\s*anywhere/);
      expect(OVERLAY_STYLES).toMatch(/\.ve-variant-option-btn\s*\{[^}]*min-width:\s*0/);
      expect(OVERLAY_STYLES).toMatch(/\.ve-variant-option-btn\s*\{[^}]*max-width:\s*100%/);
      expect(OVERLAY_STYLES).toMatch(/\.ve-variant-option-label\s*\{[^}]*-webkit-line-clamp:\s*2/);
      expect(OVERLAY_STYLES).toMatch(/\.ve-variant-drag-handle\s*\{[^}]*min-width:\s*0/);
      expect(OVERLAY_STYLES).toMatch(/\.ve-variant-title\s*\{[^}]*text-overflow:\s*ellipsis/);
    });
  });
});
