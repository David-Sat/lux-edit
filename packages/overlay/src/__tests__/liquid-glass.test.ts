// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { h, render } from 'preact';
import { act } from 'preact/test-utils';
import {
  DEFAULT_LIQUID_GLASS_TUNING,
  buildLiquidGlassFilterConfig,
  clearLiquidGlassMapCache,
  computeLiquidDragDeformation,
  computeLiquidRimAngle,
  computeRefractionProfile,
  computeSphericalLensProfile,
  createLiquidDragDeformer,
  generateLiquidGlassMaps,
  useLiquidGlassMotion,
} from '../inspector/liquid-glass.js';
import { STORAGE_KEYS } from '@visual-edit/core';
import { LiquidGlassDefs } from '../inspector/liquid-glass-defs.js';
import { SelectionBox } from '../inspector/selection-box.js';
import { DockMenu } from '../inspector/dock-menu.js';
import { CommentPins } from '../inspector/comment-pins.js';
import { EditReviewDrawer } from '../drawer/edit-review-drawer.js';
import { ThreadPanel } from '../drawer/thread-panel.js';
import { OverlayRoot } from '../overlay-root.js';
import { OverlayStateManager } from '../inspector/state.js';
import { LIQUID_GLASS_BASE_CSS } from '../inspector/styles/liquid-glass-base.css.js';
import { LIQUID_GLASS_COMPONENTS_CSS } from '../inspector/styles/liquid-glass-components.css.js';
import { LIQUID_GLASS_SVG_CSS } from '../inspector/styles/liquid-glass-svg.css.js';
import { LIQUID_GLASS_CSS } from '../inspector/styles/liquid-glass.css.js';

describe('liquid-glass refraction math & filter config', () => {
  beforeEach(() => {
    clearLiquidGlassMapCache();
  });

  it('computes a substantial monotonic Snell refraction profile for thick glass with zero center shift', () => {
    const { displacements, maxDisplacement } = computeRefractionProfile(64, 1.5, 24, 42);

    expect(displacements.length).toBe(64);
    expect(displacements[0]).toBeGreaterThan(25);
    expect(displacements[16]).toBeGreaterThan(5); // ~t = 0.25 visible bevel should refract substantially
    expect(displacements[displacements.length - 1]).toBe(0);
    expect(maxDisplacement).toBeGreaterThan(25);

    for (let i = 0; i < displacements.length - 1; i++) {
      expect(displacements[i]).toBeGreaterThanOrEqual(displacements[i + 1]);
    }
  });

  it('scales refraction displacement with index of refraction and thickness', () => {
    const lowIor = computeRefractionProfile(32, 1.2, 24, 42);
    const highIor = computeRefractionProfile(32, 1.8, 24, 42);
    expect(highIor.maxDisplacement).toBeGreaterThan(lowIor.maxDisplacement);

    const thin = computeRefractionProfile(32, 1.5, 24, 14);
    const thick = computeRefractionProfile(32, 1.5, 24, 52);
    expect(thick.maxDisplacement).toBeGreaterThan(thin.maxDisplacement);
  });

  it('builds dispersion channel scales, blur stdDeviation, rim saturation, and single-pass panel options correctly', () => {
    const mockMap = {
      width: 52,
      height: 52,
      radius: 26,
      displacementUrl: 'data:image/png;base64,abc',
      specularUrl: 'data:image/png;base64,def',
      causticMaskUrl: 'data:image/png;base64,ghi',
      maxDisplacement: 8,
    };

    const withDispersion = buildLiquidGlassFilterConfig(mockMap, {
      ...DEFAULT_LIQUID_GLASS_TUNING,
      refractionStrength: 1.25,
      dispersion: 0.5,
      heroBlurPx: 4,
      saturatePct: 210,
      rimSaturation: 5.0,
      specularOpacity: 0.75,
    });

    expect(withDispersion.scale).toBeCloseTo(20, 5);
    expect(withDispersion.useDispersion).toBe(true);
    expect(withDispersion.rScale).toBeGreaterThan(withDispersion.gScale);
    expect(withDispersion.gScale).toBeGreaterThan(withDispersion.bScale);
    expect(withDispersion.blurStdDev).toBeCloseTo(2.2, 5);
    expect(withDispersion.saturateRatio).toBeCloseTo(2.1, 5);
    expect(withDispersion.rimSaturation).toBeCloseTo(5.0, 5);
    expect(withDispersion.specularOpacity).toBeCloseTo(0.75, 5);

    const singlePassPanel = buildLiquidGlassFilterConfig(
      mockMap,
      {
        ...DEFAULT_LIQUID_GLASS_TUNING,
        dispersion: 0.6,
      },
      {
        blurOverridePx: 10,
        disableDispersion: true,
      }
    );

    expect(singlePassPanel.useDispersion).toBe(false);
    expect(singlePassPanel.blurStdDev).toBeCloseTo(5.5, 5);

    expect(DEFAULT_LIQUID_GLASS_TUNING.refractionStrength).toBeGreaterThan(1);
    expect(DEFAULT_LIQUID_GLASS_TUNING.thickness).toBeGreaterThanOrEqual(56);
    expect(DEFAULT_LIQUID_GLASS_TUNING.heroBlurPx).toBe(1.5);
    expect(DEFAULT_LIQUID_GLASS_TUNING.panelBlurPx).toBe(5);

    const boosted = buildLiquidGlassFilterConfig(mockMap, DEFAULT_LIQUID_GLASS_TUNING, {
      blurOverridePx: 1.5,
      scaleMultiplier: 1.45,
      rimSaturationMultiplier: 1.25,
    });
    expect(boosted.scale).toBeCloseTo(
      8 * 2 * DEFAULT_LIQUID_GLASS_TUNING.refractionStrength * 1.45,
      5
    );
    expect(boosted.rimSaturation).toBeCloseTo(
      DEFAULT_LIQUID_GLASS_TUNING.rimSaturation * 1.25,
      5
    );
    expect(boosted.blurStdDev).toBeCloseTo(1.5 * 0.55, 5);

    const nanGuarded = buildLiquidGlassFilterConfig(mockMap, DEFAULT_LIQUID_GLASS_TUNING, {
      scaleMultiplier: Number.NaN,
      rimSaturationMultiplier: Number.NaN,
      specularOpacityMultiplier: Number.NaN,
    });
    expect(Number.isFinite(nanGuarded.scale)).toBe(true);
    expect(Number.isFinite(nanGuarded.rimSaturation)).toBe(true);
    expect(Number.isFinite(nanGuarded.specularOpacity)).toBe(true);

    const attenuatedSpecular = buildLiquidGlassFilterConfig(
      mockMap,
      { ...DEFAULT_LIQUID_GLASS_TUNING, specularOpacity: 0.8 },
      { specularOpacityMultiplier: 0.28 }
    );
    expect(attenuatedSpecular.specularOpacity).toBeCloseTo(0.8 * 0.28, 5);
    expect(attenuatedSpecular.useCausticRim).toBe(true);

    const lensFilterCfg = buildLiquidGlassFilterConfig(
      mockMap,
      { ...DEFAULT_LIQUID_GLASS_TUNING, specularOpacity: 0.8 },
      { specularOpacityMultiplier: 0, disableCausticRim: true }
    );
    expect(lensFilterCfg.useCausticRim).toBe(false);
    expect(lensFilterCfg.specularOpacity).toBe(0);
  });

  it('computes a smooth spherical magnifying lens profile with zero inversion and monotonic bend', () => {
    const { displacements, maxDisplacement } = computeSphericalLensProfile(64, 1.55, 15, 58);

    expect(displacements.length).toBe(64);
    expect(displacements[0]).toBe(0);
    expect(displacements[32]).toBeGreaterThan(0);
    expect(maxDisplacement).toBeGreaterThan(0);
    expect(maxDisplacement).toBeLessThan(15);

    for (let i = 0; i < displacements.length - 1; i++) {
      expect(displacements[i + 1]).toBeGreaterThanOrEqual(displacements[i]);
    }

    const higherIor = computeSphericalLensProfile(64, 1.8, 15, 58);
    expect(higherIor.maxDisplacement).toBeGreaterThan(maxDisplacement);
  });

  it('returns null gracefully when 2D canvas context is unavailable', () => {
    const getContextSpy = vi
      .spyOn(HTMLCanvasElement.prototype, 'getContext')
      .mockReturnValue(null);

    const result = generateLiquidGlassMaps({
      width: 52,
      height: 52,
      radius: 26,
      tuning: DEFAULT_LIQUID_GLASS_TUNING,
    });

    expect(result).toBeNull();
    getContextSpy.mockRestore();
  });
});

describe('OverlayStateManager liquid glass state', () => {
  beforeEach(() => {
    OverlayStateManager.resetInstance();
    OverlayStateManager.setWorkbenchMode(true);
  });

  afterEach(() => {
    OverlayStateManager.resetInstance();
    OverlayStateManager.setWorkbenchMode(false);
  });

  it('defaults to svg-refract mode, notifies subscribers on changes, and preserves glass settings across resetForWorkbench', () => {
    const state = OverlayStateManager.getInstance();
    const listener = vi.fn();
    const unsub = state.subscribe(listener);

    expect(state.glassMode).toBe('svg-refract');
    expect(state.glassTuning).toEqual(DEFAULT_LIQUID_GLASS_TUNING);
    expect(state.glassTuning.tintOpacity).toBe(0.35);

    state.setGlassMode('css-liquid');
    expect(state.glassMode).toBe('css-liquid');
    expect(listener).toHaveBeenCalledTimes(1);

    state.setGlassTuning({ tintOpacity: 0.2, surfaceTone: 'dark' });
    expect(state.glassTuning.tintOpacity).toBe(0.2);
    expect(state.glassTuning.surfaceTone).toBe('dark');
    expect(listener).toHaveBeenCalledTimes(2);

    state.resetForWorkbench();
    expect(state.glassMode).toBe('css-liquid');
    expect(state.glassTuning.tintOpacity).toBe(0.2);
    expect(state.glassTuning.surfaceTone).toBe('dark');

    state.resetGlassTuning();
    expect(state.glassTuning).toEqual(DEFAULT_LIQUID_GLASS_TUNING);
    unsub();
  });

  it('uses opacity-free entrance animations and complete liquid motion keyframes with reduced-motion fallback', () => {
    const entranceKeyframes = [
      'veLiquidDockMorph',
      'veLiquidOrbSettle',
      'veLiquidJellySettle',
      'veLiquidSlideUp',
      'veLiquidSlideDown',
      'veLiquidPopIn',
      'veLiquidPinDrop',
      'veLiquidTooltipBloom',
      'veLiquidGlide',
    ];

    for (const name of entranceKeyframes) {
      const match = LIQUID_GLASS_CSS.match(
        new RegExp(`@keyframes\\s+${name}\\s*\\{[\\s\\S]*?\\n\\}`)
      )?.[0];
      expect(match, `expected @keyframes ${name}`).toBeDefined();
      expect(match, `@keyframes ${name} must not animate opacity`).not.toMatch(/opacity/i);
    }

    expect(LIQUID_GLASS_CSS).toContain('--ve-ease-liquid: cubic-bezier(0.2, 0.9, 0.25, 1)');
    expect(LIQUID_GLASS_CSS).toContain('.ve-root.ve-glass-liquid .ve-dock-focus-pill');
    expect(LIQUID_GLASS_CSS).toContain('.ve-root.ve-glass-liquid .ve-dock-focus-pill::before');
    expect(LIQUID_GLASS_CSS).toContain('url(#lux-glass-focus)');
    const ringRule =
      LIQUID_GLASS_CSS.match(
        /\/\* Opposing Double-Arc Pure White Fresnel Specular Rim[\s\S]*?\}/
      )?.[0] ?? '';
    expect(ringRule).not.toBe('');
    expect(ringRule).not.toContain('.ve-pin::before');
    expect(LIQUID_GLASS_CSS).toMatch(/\.ve-root\.ve-glass-liquid\s+\.ve-pin::before\s*\{[^}]*radial-gradient/);
    const pinRule =
      LIQUID_GLASS_CSS.match(
        /\.ve-root\.ve-glass-liquid \.ve-pin,\s*\.ve-root\.ve-glass-liquid \.ve-pin\.ve-pin-multi\s*\{[\s\S]*?\}/
      )?.[0] ?? '';
    expect(pinRule).not.toBe('');
    expect(pinRule).not.toMatch(/\binset\s+0\b/);
    const pinSurfaceRule =
      LIQUID_GLASS_CSS.match(
        /\.ve-root\.ve-glass-liquid \.ve-pin > \.ve-glass-surface\s*\{[\s\S]*?\}/
      )?.[0] ?? '';
    expect(pinSurfaceRule).not.toBe('');
    expect(pinSurfaceRule).not.toContain('radial-gradient');
    const pinHoverRule =
      LIQUID_GLASS_CSS.match(
        /\.ve-root\.ve-glass-liquid \.ve-pin:hover,\s*\.ve-root\.ve-glass-liquid \.ve-pin\.ve-pin-multi:hover\s*\{[\s\S]*?\}/
      )?.[0] ?? '';
    expect(pinHoverRule).toContain('scale(1.07)');
    expect(LIQUID_GLASS_CSS).toMatch(/\.ve-root\.ve-glass-liquid\s+\.ve-pin:active\s*\{[^}]*scale\(0\.95\)/);
    expect(LIQUID_GLASS_CSS).not.toContain('inset-block-end: 34px');
    expect(LIQUID_GLASS_CSS).not.toContain('inset-block-start: 34px');
    expect(LIQUID_GLASS_CSS).toContain('@keyframes veLiquidTapGlow');
    expect(LIQUID_GLASS_CSS).toContain('@keyframes veLiquidSheenSweep');
    expect(LIQUID_GLASS_CSS).toContain('var(--ve-rim-angle, 135deg)');
    expect(LIQUID_GLASS_CSS).toContain('@media (prefers-reduced-motion: reduce)');
    expect(LIQUID_GLASS_CSS).toContain('.ve-root.ve-glass-liquid .ve-drawer');
    expect(LIQUID_GLASS_CSS).toContain('.ve-root.ve-glass-liquid .ve-dock-menu');
    expect(LIQUID_GLASS_CSS).toContain('.ve-root.ve-glass-liquid .ve-voice-recording-dock');
    expect(LIQUID_GLASS_CSS).toContain('.ve-root.ve-glass-liquid .ve-comment-popover');
    expect(LIQUID_GLASS_CSS).toMatch(/animation:\s*veLiquidSlideUp\b/);
    expect(LIQUID_GLASS_CSS).toMatch(/animation:\s*veLiquidPopIn\b/);
  });

  it('computes volume-conserving drag jelly deformation and cursor-tracked Fresnel rim angle', () => {
    expect(computeLiquidDragDeformation(0.2, -0.1)).toEqual({
      scaleX: 1,
      scaleY: 1,
      rotateDeg: 0,
    });

    const horiz = computeLiquidDragDeformation(24, 0);
    expect(horiz.scaleX).toBeGreaterThan(1);
    expect(horiz.scaleY).toBeLessThan(1);
    expect(horiz.scaleX * horiz.scaleY).toBeCloseTo(1, 2);
    expect(horiz.scaleX).toBeLessThanOrEqual(1.04);
    expect(horiz.scaleY).toBeGreaterThanOrEqual(0.96);
    expect(horiz.rotateDeg).toBeGreaterThan(0);
    expect(horiz.rotateDeg).toBeLessThanOrEqual(1.5);

    const vert = computeLiquidDragDeformation(0, -30);
    expect(vert.scaleY).toBeGreaterThan(1);
    expect(vert.scaleX).toBeLessThan(1);
    expect(vert.scaleX * vert.scaleY).toBeCloseTo(1, 2);
    expect(vert.rotateDeg).toBeLessThanOrEqual(1.5);
    expect(vert.rotateDeg).toBeGreaterThanOrEqual(-1.5);

    expect(computeLiquidRimAngle(50, 50)).toBeCloseTo(135, 1);
    const shifted = computeLiquidRimAngle(100, 0);
    expect(shifted).toBeGreaterThanOrEqual(107);
    expect(shifted).toBeLessThanOrEqual(163);
    expect(shifted).not.toBe(135);
    const opposite = computeLiquidRimAngle(0, 100);
    expect(opposite).toBeGreaterThanOrEqual(107);
    expect(opposite).toBeLessThan(135);
  });

  it('createLiquidDragDeformer applies CSS custom properties on push and clears them on clear', async () => {
    const el = document.createElement('div');
    document.body.appendChild(el);
    const deformer = createLiquidDragDeformer(el);

    deformer.push(28, 0);
    await new Promise((resolve) => setTimeout(resolve, 30));

    expect(el.style.getPropertyValue('--ve-drag-sx')).not.toBe('');
    expect(el.style.getPropertyValue('--ve-drag-sy')).not.toBe('');
    expect(el.style.getPropertyValue('--ve-drag-rot')).not.toBe('');

    deformer.clear();
    expect(el.style.getPropertyValue('--ve-drag-sx')).toBe('');
    expect(el.style.getPropertyValue('--ve-drag-sy')).toBe('');
    expect(el.style.getPropertyValue('--ve-drag-rot')).toBe('');
  });
});

describe('liquid-glass performance optimizations', () => {
  let hostEl: HTMLElement | null = null;
  let shadowRoot: ShadowRoot | null = null;

  beforeEach(() => {
    clearLiquidGlassMapCache();
    document.body.innerHTML = '';
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(() => {
      return {
        createImageData: (w: number, h: number) => ({
          width: w,
          height: h,
          data: new Uint8ClampedArray(w * h * 4),
        }),
        putImageData: vi.fn(),
      } as unknown as CanvasRenderingContext2D;
    });
    vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockImplementation(
      () => 'data:image/png;base64,MOCKPNG'
    );
  });

  afterEach(async () => {
    if (shadowRoot) {
      const root = shadowRoot;
      await act(() => {
        render(null, root);
      });
      shadowRoot = null;
    }
    if (hostEl) {
      hostEl.remove();
      hostEl = null;
    }
    clearLiquidGlassMapCache();
    vi.restoreAllMocks();
    document.body.innerHTML = '';
  });

  it('skips specular & caustic canvases for spherical lens maps and caches separately from bezel maps', () => {
    const createElSpy = vi.spyOn(document, 'createElement');

    const lensResult = generateLiquidGlassMaps({
      width: 30,
      height: 30,
      radius: 15,
      shapeProfile: 'lens',
      tuning: DEFAULT_LIQUID_GLASS_TUNING,
      exact: true,
    });

    const lensCanvasCalls = createElSpy.mock.calls.filter(([tag]) => tag === 'canvas').length;
    expect(lensCanvasCalls).toBe(1);
    expect(lensResult).not.toBeNull();
    expect(lensResult!.displacementUrl).toBe('data:image/png;base64,MOCKPNG');
    expect(lensResult!.specularUrl).toBe('');
    expect(lensResult!.causticMaskUrl).toBe('');

    createElSpy.mockClear();

    const bezelResult = generateLiquidGlassMaps({
      width: 30,
      height: 30,
      radius: 15,
      shapeProfile: 'bezel',
      tuning: DEFAULT_LIQUID_GLASS_TUNING,
      exact: true,
    });

    const bezelCanvasCalls = createElSpy.mock.calls.filter(([tag]) => tag === 'canvas').length;
    expect(bezelCanvasCalls).toBe(3);
    expect(bezelResult).not.toBeNull();
    expect(bezelResult!.specularUrl).toBe('data:image/png;base64,MOCKPNG');
    expect(bezelResult!.causticMaskUrl).toBe('data:image/png;base64,MOCKPNG');
  });

  it('LiquidGlassDefs only mounts active surface filters synchronously, disables pin dispersion, and warms others on idle', async () => {
    const idleCallbacks: Array<() => void> = [];
    const origRequestIdle = (window as unknown as { requestIdleCallback?: unknown }).requestIdleCallback;
    const origCancelIdle = (window as unknown as { cancelIdleCallback?: unknown }).cancelIdleCallback;

    Object.defineProperty(window, 'requestIdleCallback', {
      value: (cb: IdleRequestCallback) => {
        idleCallbacks.push(() => cb({ didTimeout: false, timeRemaining: () => 50 }));
        return idleCallbacks.length;
      },
      configurable: true,
    });
    Object.defineProperty(window, 'cancelIdleCallback', {
      value: () => {},
      configurable: true,
    });

    try {
      hostEl = document.createElement('div');
      shadowRoot = hostEl.attachShadow({ mode: 'open' });
      document.body.appendChild(hostEl);

      await act(() => {
        render(
          h(LiquidGlassDefs, {
            shadowRoot: shadowRoot!,
            tuning: DEFAULT_LIQUID_GLASS_TUNING,
            enabled: true,
            activeSurfaces: {
              launcher: true,
              dock: false,
              pins: false,
              voicePins: false,
              drawer: false,
              toolbar: false,
              composer: false,
              switcher: false,
            },
          }),
          shadowRoot!
        );
      });

      const initialFilters = Array.from(shadowRoot!.querySelectorAll('filter')).map((f) => f.id);
      expect(initialFilters).toEqual(['lux-glass-launcher']);

      // Activating comment pins immediately mounts #lux-glass-pin with 4 primitives (single-pass displacement)
      await act(() => {
        render(
          h(LiquidGlassDefs, {
            shadowRoot: shadowRoot!,
            tuning: DEFAULT_LIQUID_GLASS_TUNING,
            enabled: true,
            activeSurfaces: {
              launcher: true,
              dock: false,
              pins: true,
              voicePins: false,
              drawer: false,
              toolbar: false,
              composer: false,
              switcher: false,
            },
          }),
          shadowRoot!
        );
      });

      const pinFilter = shadowRoot!.querySelector('#lux-glass-pin');
      expect(pinFilter).not.toBeNull();
      expect(pinFilter!.querySelectorAll('feDisplacementMap').length).toBe(1);
      expect(pinFilter!.querySelectorAll('feImage[result="causticMask"]').length).toBe(0);
      expect(pinFilter!.querySelectorAll('feImage[result="specRaw"]').length).toBe(0);
      expect(pinFilter!.children.length).toBe(4);

      for (const btnId of ['#lux-glass-btn', '#lux-glass-btn-icon']) {
        const btnFilter = shadowRoot!.querySelector(btnId);
        expect(btnFilter, `expected ${btnId} filter when panel/pin surface activates`).not.toBeNull();
        expect(btnFilter!.getAttribute('filterUnits')).toBe('objectBoundingBox');
        expect(btnFilter!.getAttribute('width')).toBe('100%');
        expect(btnFilter!.getAttribute('height')).toBe('100%');
        expect(btnFilter!.querySelectorAll('feDisplacementMap').length).toBe(1);
        expect(btnFilter!.querySelectorAll('feGaussianBlur').length).toBe(0);
        const dispImage = btnFilter!.querySelector('feImage[result="dispMap"]');
        expect(dispImage).not.toBeNull();
        expect(dispImage!.getAttribute('preserveAspectRatio')).toBe('none');
        expect(dispImage!.getAttribute('width')).toBeNull();
        expect(dispImage!.getAttribute('height')).toBeNull();
      }

      // Flush progressive idle warming stages and verify deferred panels warm without blocking mount
      for (let step = 0; step < 6; step += 1) {
        const nextCb = idleCallbacks.shift();
        if (!nextCb) break;
        await act(() => {
          nextCb();
        });
      }

      const warmedIds = Array.from(shadowRoot!.querySelectorAll('filter')).map((f) => f.id);
      expect(warmedIds).toContain('lux-glass-dock');
      expect(warmedIds).toContain('lux-glass-toolbar');
      expect(warmedIds).toContain('lux-glass-drawer');
      expect(warmedIds).toContain('lux-glass-thread-card');
      const threadCardFilter = shadowRoot!.querySelector('#lux-glass-thread-card');
      expect(threadCardFilter).not.toBeNull();
      expect(threadCardFilter!.getAttribute('filterUnits')).toBe('objectBoundingBox');
    } finally {
      Object.defineProperty(window, 'requestIdleCallback', {
        value: origRequestIdle,
        configurable: true,
      });
      Object.defineProperty(window, 'cancelIdleCallback', {
        value: origCancelIdle,
        configurable: true,
      });
    }
  });

  it('useLiquidGlassMotion defers getBoundingClientRect into rAF and triggers pointerdown pulse without OverlayRoot re-renders', async () => {
    const rafQueue: FrameRequestCallback[] = [];
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      rafQueue.push(cb);
      return rafQueue.length;
    });
    vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => {});

    hostEl = document.createElement('div');
    shadowRoot = hostEl.attachShadow({ mode: 'open' });
    document.body.appendChild(hostEl);

    function MotionHarness() {
      useLiquidGlassMotion(shadowRoot, true);
      return h('button', { type: 'button', class: 've-launcher-btn' }, 'Open');
    }

    await act(() => {
      render(h(MotionHarness, {}), shadowRoot!);
    });

    const btn = shadowRoot!.querySelector('.ve-launcher-btn') as HTMLElement;
    const rectSpy = vi.fn(
      () => ({ left: 100, top: 100, width: 52, height: 52, right: 152, bottom: 152, x: 100, y: 100, toJSON: () => {} } as DOMRect)
    );
    btn.getBoundingClientRect = rectSpy;

    // 4 rapid pointermove events before the animation frame should not call getBoundingClientRect
    for (let i = 0; i < 4; i += 1) {
      btn.dispatchEvent(
        new PointerEvent('pointermove', { bubbles: true, clientX: 110 + i * 5, clientY: 120 })
      );
    }
    expect(rectSpy).not.toHaveBeenCalled();
    expect(rafQueue.length).toBe(1);

    // Flushing rAF executes 1 layout read and updates glint coordinates from the latest pointer position
    rafQueue.shift()!(16);
    expect(rectSpy).toHaveBeenCalledTimes(1);
    expect(btn.dataset.veGlint).toBe('true');
    expect(btn.style.getPropertyValue('--ve-gx')).toBe('48.1%');

    // OverlayRoot does not schedule rAF filter-pulse loops or re-render on pointerdown even in SVG Refract mode
    const origChrome = (window as unknown as { chrome?: unknown }).chrome;
    const origCssSupports = typeof CSS !== 'undefined' ? CSS.supports : undefined;
    Object.defineProperty(window, 'chrome', { value: {}, configurable: true });
    if (typeof CSS !== 'undefined') {
      CSS.supports = () => true;
    }

    try {
      await act(() => {
        render(null, shadowRoot!);
      });
      OverlayStateManager.resetInstance();
      OverlayStateManager.setWorkbenchMode(true);
      let rootCommits = 0;
      function OverlayRenderProbe() {
        rootCommits += 1;
        return h(OverlayRoot, { shadowRoot: shadowRoot! });
      }
      await act(() => {
        render(h(OverlayRenderProbe, {}), shadowRoot!);
      });
      const baselineCommits = rootCommits;
      rafQueue.length = 0;

      const liveLauncher = shadowRoot!.querySelector('.ve-launcher-btn') as HTMLElement;
      expect(liveLauncher).not.toBeNull();
      liveLauncher.getBoundingClientRect = rectSpy;

      await act(() => {
        liveLauncher.dispatchEvent(
          new PointerEvent('pointerdown', { bubbles: true, clientX: 126, clientY: 126 })
        );
      });

      expect(liveLauncher.dataset.vePulse).toBe('true');
      expect(rootCommits).toBe(baselineCommits);
      expect(rafQueue.length).toBe(0);
    } finally {
      Object.defineProperty(window, 'chrome', { value: origChrome, configurable: true });
      if (typeof CSS !== 'undefined' && origCssSupports) {
        CSS.supports = origCssSupports;
      }
      OverlayStateManager.resetInstance();
      OverlayStateManager.setWorkbenchMode(false);
    }
  });

  it('useLiquidGlassMotion ignores pointerdown inside pin tooltips so clicking comments does not pulse the ancestor pin', async () => {
    hostEl = document.createElement('div');
    shadowRoot = hostEl.attachShadow({ mode: 'open' });
    document.body.appendChild(hostEl);

    function PinPulseHarness() {
      useLiquidGlassMotion(shadowRoot, true);
      return h(
        'div',
        { class: 've-pin', role: 'button' },
        h('span', { class: 've-pin-label' }, '1'),
        h(
          'div',
          { class: 've-pin-tooltip', role: 'dialog' },
          h('div', { class: 've-pin-tooltip-body' }, 'Edit comment')
        )
      );
    }

    await act(() => {
      render(h(PinPulseHarness, {}), shadowRoot!);
    });

    const pin = shadowRoot!.querySelector('.ve-pin') as HTMLElement;
    const tooltipBody = shadowRoot!.querySelector('.ve-pin-tooltip-body') as HTMLElement;
    expect(pin).not.toBeNull();
    expect(tooltipBody).not.toBeNull();

    await act(() => {
      tooltipBody.dispatchEvent(
        new PointerEvent('pointerdown', { bubbles: true, clientX: 50, clientY: 50 })
      );
    });
    expect(pin.dataset.vePulse).toBeUndefined();

    await act(() => {
      pin.dispatchEvent(
        new PointerEvent('pointerdown', { bubbles: true, clientX: 15, clientY: 15 })
      );
    });
    expect(pin.dataset.vePulse).toBe('true');
  });

  it('SVG optical backdrop-filter rules are at least as specific as earlier fallback blur rules for every surface', () => {
    interface BackdropRule {
      selector: string;
      specificity: number;
      backdropFilter: string;
    }

    const extractBackdropRules = (css: string): BackdropRule[] => {
      const stripped = css.replace(/\/\*[\s\S]*?\*\//g, '');
      const result: BackdropRule[] = [];
      for (const match of stripped.matchAll(/([^{}\n;][^{};]*?)\{([^{}]*backdrop-filter\s*:[^}]*)\}/g)) {
        const rawSelectors = match[1].trim();
        if (rawSelectors.startsWith('@')) continue;
        const propMatch = match[2].match(/backdrop-filter:\s*([^;]+)/);
        if (!propMatch) continue;
        const backdropFilter = propMatch[1].trim().replace(/\s+/g, ' ');
        for (const s of rawSelectors.split(',')) {
          const selector = s.trim().replace(/\s+/g, ' ');
          const clean = selector.replace(/:not\([^)]*\)/g, '');
          const specificity = (clean.match(/(\.[a-zA-Z0-9_-]+|\[[^\]]+\]|:[a-zA-Z-]+)/g) || []).length;
          result.push({ selector, specificity, backdropFilter });
        }
      }
      return result;
    };

    const earlierRules = [
      ...extractBackdropRules(LIQUID_GLASS_BASE_CSS),
      ...extractBackdropRules(LIQUID_GLASS_COMPONENTS_CSS),
    ];
    const svgRules = extractBackdropRules(LIQUID_GLASS_SVG_CSS);

    const targets: Array<{ suffix: string; filterId: string }> = [
      { suffix: '.ve-launcher-btn > .ve-glass-surface', filterId: 'lux-glass-launcher' },
      { suffix: '.ve-dock-menu > .ve-glass-surface', filterId: 'lux-glass-dock' },
      { suffix: '.ve-pin > .ve-glass-surface', filterId: 'lux-glass-pin' },
      { suffix: '.ve-variant-pin > .ve-glass-surface', filterId: 'lux-glass-variant-pin' },
      { suffix: '.ve-voice-pin > .ve-glass-surface', filterId: 'lux-glass-voice-pin' },
      { suffix: '.ve-drawer > .ve-glass-surface', filterId: 'lux-glass-drawer' },
      { suffix: '.ve-toolbar > .ve-glass-surface', filterId: 'lux-glass-toolbar' },
      { suffix: '.ve-comment-popover > .ve-glass-surface', filterId: 'lux-glass-composer' },
      { suffix: '.ve-variant-switcher-bar > .ve-glass-surface', filterId: 'lux-glass-switcher' },
      { suffix: '.ve-pin-tooltip > .ve-glass-surface', filterId: 'lux-glass-tooltip' },
      { suffix: '.ve-voice-pin-tooltip > .ve-glass-surface', filterId: 'lux-glass-tooltip' },
      { suffix: '.ve-variant-pin-tooltip > .ve-glass-surface', filterId: 'lux-glass-tooltip' },
      { suffix: '.ve-update-popover > .ve-glass-surface', filterId: 'lux-glass-tooltip' },
      ...[
        '.ve-thread-msg--floating > .ve-glass-surface',
        '.ve-thread-list-item > .ve-glass-surface',
        '.ve-thread-input-shell > .ve-glass-surface',
        '.ve-thread-empty-card > .ve-glass-surface',
        '.ve-thread-quote-card > .ve-glass-surface',
        '.ve-thread-screenshot-card > .ve-glass-surface',
      ].map((suffix) => ({ suffix, filterId: 'lux-glass-thread-card' })),
      { suffix: '.ve-dock-focus-pill', filterId: 'lux-glass-focus' },
      { suffix: '.ve-dock-item.ve-active', filterId: 'lux-glass-bubble' },
      { suffix: '.ve-mode-pill.ve-active', filterId: 'lux-glass-pill-active' },
      { suffix: '.ve-tab-indicator', filterId: 'lux-glass-tab-pill' },
      ...[
        '.ve-btn',
        '.ve-mini-btn',
        '.ve-hotkey-btn',
        '.ve-shortcuts-reset-btn',
        '.ve-update-pill',
        '.ve-update-copy-btn',
        '.ve-thread-submit-btn',
        '.ve-card-save-btn',
        '.ve-card-pill-btn',
        '.ve-composer-snap-btn',
        '.ve-pin-edit-save-btn',
        '.ve-variant-option-btn',
        '.ve-variant-apply-btn',
        '.ve-variant-change-btn',
        '.ve-voice-done-btn',
        '.ve-mode-pill:not(.ve-active)',
        '.ve-thread-header-pill > .ve-glass-surface',
        '.ve-thread-pin-btn > .ve-glass-surface',
        '.ve-pin-thread-more-btn > .ve-glass-surface',
      ].map((suffix) => ({ suffix, filterId: 'lux-glass-btn' })),
      ...[
        '.ve-close-btn',
        '.ve-shortcuts-btn',
        '.ve-card-icon-btn',
        '.ve-pin-tooltip-edit-btn',
        '.ve-pin-tooltip-expand-btn',
        '.ve-pin-tooltip-resolve-btn',
        '.ve-thread-icon-btn',
        '.ve-thread-send-btn',
        '.ve-variant-delete-btn',
        '.ve-variant-dismiss-btn',
        '.ve-variant-close-btn',
        '.ve-voice-cancel-btn',
        '.ve-composer-screenshot-detach',
        '.ve-mini-btn.ve-icon-btn',
        '.ve-btn.ve-footer-btn',
      ].map((suffix) => ({ suffix, filterId: 'lux-glass-btn-icon' })),
    ];

    for (const { suffix, filterId } of targets) {
      const matchingSvg = svgRules.filter(
        (r) => r.selector.endsWith(suffix) && r.backdropFilter.includes(`url(#${filterId})`)
      );
      expect(matchingSvg.length, `expected SVG backdrop-filter rule for ${suffix}`).toBeGreaterThan(0);

      const minSvgSpec = Math.min(...matchingSvg.map((r) => r.specificity));
      const matchingEarlier = earlierRules.filter((r) => r.selector.endsWith(suffix));
      const maxEarlierSpec = matchingEarlier.reduce((acc, r) => Math.max(acc, r.specificity), 0);

      expect(
        minSvgSpec,
        `${suffix} SVG rule specificity (${minSvgSpec}) must be >= fallback blur specificity (${maxEarlierSpec})`
      ).toBeGreaterThanOrEqual(maxEarlierSpec);
    }
  });

  it('EditReviewDrawer renders card edit, delete, revert, and dismiss controls as accessible icon-only glass buttons', async () => {
    OverlayStateManager.resetInstance();
    hostEl = document.createElement('div');
    shadowRoot = hostEl.attachShadow({ mode: 'open' });
    const heading = document.createElement('h1');
    heading.id = 'glass-card-heading';
    heading.textContent = 'Original Title';
    const cardTarget = document.createElement('div');
    cardTarget.id = 'glass-card-proposal';
    const decidedTarget = document.createElement('div');
    decidedTarget.id = 'glass-card-decided';
    document.body.append(hostEl, heading, cardTarget, decidedTarget);

    try {
      const state = OverlayStateManager.getInstance();
      state.setActiveElement(heading);
      state.updateElementText('Refined Title');
      state.addComment('Tighten vertical rhythm', heading);
      state.variantSets = [
        {
          id: 'set_pending',
          targetSelector: '#glass-card-proposal',
          label: 'Proposal Card',
          status: 'pending',
          createdAt: Date.now(),
          variants: [
            {
              id: 'v1',
              name: 'Clean Glass',
              styles: { borderRadius: '12px' },
              rationale: 'Sharp',
            },
          ],
        },
        {
          id: 'set_decided',
          targetSelector: '#glass-card-decided',
          label: 'Decided Card',
          status: 'pending',
          createdAt: Date.now(),
          variants: [
            {
              id: 'v2',
              name: 'High Contrast',
              styles: { opacity: '1' },
              rationale: 'Clear',
            },
          ],
        },
      ];
      state.decideVariant('set_decided', 'v2');
      state.setDrawerOpen(true);

      await act(() => {
        render(h(EditReviewDrawer, {}), shadowRoot!);
      });

      const iconButtons = Array.from(shadowRoot!.querySelectorAll('.ve-card-icon-btn'));
      expect(iconButtons.length).toBe(6);

      for (const btn of iconButtons) {
        expect(btn.querySelector('svg')).not.toBeNull();
        expect(btn.textContent?.trim()).toBe('');
        expect(btn.getAttribute('aria-label')?.trim().length).toBeGreaterThan(0);
      }

      const labels = iconButtons.map((btn) => btn.getAttribute('aria-label'));
      expect(labels).toEqual([
        expect.stringContaining('Revert edit'),
        'Edit comment 1',
        'Delete comment 1',
        'Dismiss proposal for Proposal Card',
        'Change variant option for #glass-card-decided',
        'Delete variant selection for #glass-card-decided',
      ]);
    } finally {
      OverlayStateManager.resetInstance();
    }
  });

  it('renders subtle update badge + hover popover on launcher and keeps drawer update pill active after dismissal', async () => {
    const storageMap = new Map<string, string>();
    const mockStorage = {
      getItem: (key: string) => storageMap.get(key) ?? null,
      setItem: (key: string, val: string) => {
        storageMap.set(key, String(val));
      },
      removeItem: (key: string) => storageMap.delete(key),
      clear: () => storageMap.clear(),
      get length() {
        return storageMap.size;
      },
      key: (i: number) => Array.from(storageMap.keys())[i] ?? null,
    };
    const origLocalStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
    Object.defineProperty(globalThis, 'localStorage', { value: mockStorage, configurable: true });
    Object.defineProperty(window, 'localStorage', { value: mockStorage, configurable: true });
    OverlayStateManager.resetInstance();
    OverlayStateManager.setWorkbenchMode(false);
    const writeText = vi.fn().mockResolvedValue(undefined);
    const origClipboard = Object.getOwnPropertyDescriptor(navigator, 'clipboard');
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    });

    hostEl = document.createElement('div');
    shadowRoot = hostEl.attachShadow({ mode: 'open' });
    document.body.appendChild(hostEl);

    try {
      const state = OverlayStateManager.getInstance();
      state.updateInfo = {
        currentVersion: '0.19.1',
        latestVersion: '0.20.0',
        updateAvailable: true,
        changelogUrl: 'https://github.com/David-Sat/lux-edit/releases/tag/lux-edit-v0.20.0',
      };

      await act(() => {
        render(h(DockMenu, {}), shadowRoot!);
      });

      const launcher = shadowRoot!.querySelector('.ve-launcher-btn') as HTMLButtonElement | null;
      expect(launcher).not.toBeNull();
      expect(launcher!.querySelector('.ve-update-badge')).not.toBeNull();
      expect(shadowRoot!.querySelector('.ve-update-popover')).toBeNull();

      await act(() => {
        launcher!.dispatchEvent(new MouseEvent('mouseenter', { bubbles: true }));
      });

      const popover = shadowRoot!.querySelector('.ve-update-popover') as HTMLElement | null;
      expect(popover).not.toBeNull();
      expect(popover!.textContent).toContain('LUX v0.20.0 available');
      expect(popover!.textContent).toContain('v0.19.1 → v0.20.0');
      expect(popover!.textContent).toContain('Tell your coding agent to update LUX');

      const copyBtn = shadowRoot!.querySelector('.ve-update-copy-btn') as HTMLButtonElement | null;
      expect(copyBtn).not.toBeNull();
      await act(async () => {
        copyBtn!.click();
        await Promise.resolve();
      });
      expect(writeText).toHaveBeenCalledWith(
        'Please update lux-edit to v0.20.0 (run "lux update").'
      );

      const dismissBtn = shadowRoot!.querySelector(
        '.ve-update-dismiss-btn'
      ) as HTMLButtonElement | null;
      expect(dismissBtn).not.toBeNull();
      await act(() => {
        dismissBtn!.click();
      });

      await act(() => {
        render(h(DockMenu, {}), shadowRoot!);
      });

      expect(storageMap.get(STORAGE_KEYS.DISMISSED_UPDATE_VERSION)).toBe('0.20.0');
      expect(shadowRoot!.querySelector('.ve-update-badge')).toBeNull();
      expect(shadowRoot!.querySelector('.ve-update-popover')).toBeNull();
      expect(state.isUpdateNoticeVisible()).toBe(false);

      // Drawer update pill stays visible even after overlay badge is dismissed
      state.setDrawerOpen(true);
      await act(() => {
        render(h(EditReviewDrawer, {}), shadowRoot!);
      });

      const drawerPill = shadowRoot!.querySelector('.ve-update-pill') as HTMLButtonElement | null;
      expect(drawerPill).not.toBeNull();
      await act(() => {
        drawerPill!.dispatchEvent(new MouseEvent('mouseenter', { bubbles: true }));
      });

      const drawerPopover = shadowRoot!.querySelector('.ve-update-popover') as HTMLElement | null;
      expect(drawerPopover).not.toBeNull();
      expect(drawerPopover!.textContent).toContain('LUX v0.20.0 available');

      writeText.mockClear();
      await act(async () => {
        drawerPill!.click();
        await Promise.resolve();
      });
      expect(writeText).toHaveBeenCalledWith(
        'Please update lux-edit to v0.20.0 (run "lux update").'
      );

      // A newer version re-enables the overlay badge notice
      state.updateInfo = {
        ...state.updateInfo,
        latestVersion: '0.21.0',
      };
      expect(state.isUpdateNoticeVisible()).toBe(true);
    } finally {
      if (origClipboard) {
        Object.defineProperty(navigator, 'clipboard', origClipboard);
      } else {
        delete (navigator as unknown as { clipboard?: unknown }).clipboard;
      }
      if (origLocalStorage) {
        Object.defineProperty(globalThis, 'localStorage', origLocalStorage);
        Object.defineProperty(window, 'localStorage', origLocalStorage);
      }
      OverlayStateManager.resetInstance();
    }
  });

  it('supports hybrid pin Q&A inline popover, follow-up reply, ThreadPanel expand, and conditional dock icon resolve flow', async () => {
    OverlayStateManager.resetInstance();
    OverlayStateManager.setWorkbenchMode(true);
    hostEl = document.createElement('div');
    shadowRoot = hostEl.attachShadow({ mode: 'open' });
    const card = document.createElement('section');
    card.id = 'qa-target-card';
    card.textContent = 'Target Section';
    card.getBoundingClientRect = () =>
      ({
        x: 120,
        y: 160,
        top: 160,
        left: 120,
        right: 420,
        bottom: 280,
        width: 300,
        height: 120,
        toJSON: () => ({}),
      }) as DOMRect;
    document.body.append(hostEl, card);

    const renderHybrid = () =>
      h(
        'div',
        { class: 've-root ve-glass-liquid' },
        h(CommentPins, {}),
        h(DockMenu, {}),
        h(ThreadPanel, {})
      );

    try {
      const state = OverlayStateManager.getInstance();
      state.isDockMenuOpen = true;
      state.reviewMode = 'batch';
      state.annotations = [
        {
          id: 'ann_hybrid_1',
          timestamp: Date.now() - 60_000,
          type: 'element',
          targetSelector: '#qa-target-card',
          bounds: { x: 120, y: 160, width: 300, height: 120 },
          pathname: state.getCurrentPathname(),
          comment: 'Why does this card use uppercase labels?',
          answeredAt: Date.now() - 10_000,
          hasUnreadReply: true,
          thread: [
            {
              id: 'msg_hybrid_a1',
              author: 'agent',
              agentId: 'LUX Agent',
              timestamp: Date.now() - 10_000,
              message: 'Uppercase headers follow `section-eyebrow` spacing.',
            },
          ],
        },
      ];

      await act(() => {
        render(renderHybrid(), shadowRoot!);
      });

      const pin = shadowRoot!.querySelector('.ve-pin') as HTMLElement | null;
      expect(pin).not.toBeNull();
      expect(pin!.querySelector('.ve-pin-reply-badge.is-unread')).not.toBeNull();
      expect(shadowRoot!.querySelector('.ve-dock-thread-badge')).not.toBeNull();

      // Clicking answered pin opens inline Q&A tooltip with follow-up input and marks read
      await act(() => {
        pin!.click();
      });

      expect(state.getUnreadThreadCount()).toBe(0);
      const inlineTooltip = shadowRoot!.querySelector('.ve-pin-tooltip--thread') as HTMLElement | null;
      expect(inlineTooltip).not.toBeNull();
      expect(inlineTooltip!.querySelector(':scope > .ve-glass-surface')).toBeNull();
      expect(inlineTooltip!.querySelectorAll('.ve-thread-msg--floating')).toHaveLength(2);
      expect(inlineTooltip!.textContent).toContain('Why does this card use uppercase labels?');
      expect(inlineTooltip!.textContent).toContain('section-eyebrow');

      // Send an inline follow-up inside the pin popover
      const inlineTextarea = inlineTooltip!.querySelector('.ve-thread-input') as HTMLTextAreaElement | null;
      const sendBtn = inlineTooltip!.querySelector('.ve-thread-send-btn') as HTMLButtonElement | null;
      expect(inlineTextarea).not.toBeNull();
      expect(sendBtn).not.toBeNull();

      await act(() => {
        inlineTextarea!.value = 'Can we keep Sentence case instead?';
        inlineTextarea!.dispatchEvent(new Event('input', { bubbles: true }));
      });
      await act(() => {
        sendBtn!.click();
      });

      expect(state.annotations[0].thread).toHaveLength(2);
      expect(state.annotations[0].thread![1].message).toBe('Can we keep Sentence case instead?');

      // Adding a 4th total turn in inline pin collapses older messages into an expander pill
      await act(() => {
        state.addAnnotationFollowUp('ann_hybrid_1', 'Also tighten top padding?');
      });
      const moreBtn = shadowRoot!.querySelector('.ve-pin-thread-more-btn') as HTMLButtonElement | null;
      expect(moreBtn).not.toBeNull();
      expect(moreBtn!.textContent).toContain('↑ 2 earlier');
      expect(inlineTooltip!.querySelectorAll('.ve-thread-msg--floating')).toHaveLength(2);

      // Expand from inline pin popover into the dedicated free-floating Thread Panel
      const expandBtn = shadowRoot!.querySelector('.ve-pin-tooltip-expand-btn') as HTMLButtonElement | null;
      expect(expandBtn).not.toBeNull();
      await act(() => {
        expandBtn!.click();
      });

      expect(state.isThreadPanelOpen).toBe(true);
      expect(state.activeThreadId).toBe('ann_hybrid_1');
      const threadDrawer = shadowRoot!.querySelector('.ve-thread-drawer') as HTMLElement | null;
      expect(threadDrawer).not.toBeNull();
      expect(threadDrawer!.classList.contains('ve-drawer')).toBe(false);
      expect(threadDrawer!.querySelector(':scope > .ve-glass-surface')).toBeNull();
      expect(threadDrawer!.textContent).toContain('Can we keep Sentence case instead?');
      expect(threadDrawer!.textContent).toContain('Also tighten top padding?');
      // Each floating island owns its own decoupled GlassChrome surface
      const floatingBubbles = Array.from(threadDrawer!.querySelectorAll('.ve-thread-msg--floating'));
      expect(floatingBubbles).toHaveLength(4);
      for (const bubble of floatingBubbles) {
        expect(bubble.querySelector(':scope > .ve-glass-surface')).not.toBeNull();
      }
      expect(threadDrawer!.querySelector('.ve-thread-input-shell > .ve-glass-surface')).not.toBeNull();
      expect(threadDrawer!.querySelector('.ve-thread-pin-btn > .ve-glass-surface')).not.toBeNull();
      // Verify zero nested buttons exist inside thread UI
      expect(threadDrawer!.querySelectorAll('button button')).toHaveLength(0);

      // Navigate Back to All Threads list view and verify zero nested buttons there too
      const backBtn = threadDrawer!.querySelector('[aria-label="All threads"]') as HTMLButtonElement | null;
      expect(backBtn).not.toBeNull();
      await act(() => {
        backBtn!.click();
      });
      expect(state.activeThreadId).toBeNull();
      expect(threadDrawer!.querySelector('.ve-thread-header-pill > .ve-glass-surface')).not.toBeNull();
      const listItem = shadowRoot!.querySelector('.ve-thread-list-item') as HTMLElement | null;
      expect(listItem).not.toBeNull();
      expect(listItem!.querySelector(':scope > .ve-glass-surface')).not.toBeNull();
      expect(listItem!.querySelectorAll('button button')).toHaveLength(0);

      // Resolve the thread from the list -> removes pin, closes panel, hides conditional dock Threads icon
      const resolveBtn = listItem!.querySelector('.ve-thread-list-resolve-btn') as HTMLButtonElement | null;
      expect(resolveBtn).not.toBeNull();
      await act(() => {
        resolveBtn!.click();
      });

      expect(state.annotations).toHaveLength(0);
      expect(state.isThreadPanelOpen).toBe(false);
      expect(shadowRoot!.querySelector('.ve-thread-drawer')).toBeNull();
      expect(shadowRoot!.querySelector('.ve-dock-thread-badge')).toBeNull();
    } finally {
      OverlayStateManager.setWorkbenchMode(false);
      OverlayStateManager.resetInstance();
    }
  });

  it('SelectionBox renders zero-distortion luminous frames with adaptive radius across Edit and Comment states', async () => {
    OverlayStateManager.resetInstance();
    OverlayStateManager.setWorkbenchMode(true);
    hostEl = document.createElement('div');
    shadowRoot = hostEl.attachShadow({ mode: 'open' });

    const makeRectTarget = (
      id: string,
      width: number,
      height: number,
      borderRadius = '0px'
    ): HTMLElement => {
      const el = document.createElement('div');
      el.id = id;
      el.style.borderRadius = borderRadius;
      el.getBoundingClientRect = () =>
        ({
          x: 40,
          y: 80,
          left: 40,
          top: 80,
          width,
          height,
          right: 40 + width,
          bottom: 80 + height,
          toJSON: () => ({}),
        }) as DOMRect;
      return el;
    };

    const card = makeRectTarget('sel-card', 220, 140, '16px');
    const wideBanner = makeRectTarget('sel-wide', 420, 48);
    document.body.append(hostEl, card, wideBanner);

    try {
      const state = OverlayStateManager.getInstance();
      state.setTool('edit');
      state.hoveredElement = card;

      await act(() => {
        render(h(SelectionBox, {}), shadowRoot!);
      });

      const hoverBox = shadowRoot!.querySelector('.ve-highlight-box') as HTMLElement | null;
      expect(hoverBox).not.toBeNull();
      expect(hoverBox!.classList.contains('ve-active')).toBe(false);
      expect(hoverBox!.classList.contains('ve-comment-mode')).toBe(false);
      expect(hoverBox!.style.borderRadius).toBe('16px');
      expect(hoverBox!.querySelector('.ve-glass-surface')).toBeNull();
      expect(hoverBox!.querySelector('.ve-glass-bevel')).toBeNull();

      // Default 6px radius when computed radius is 0px, plus active Edit state
      state.hoveredElement = null;
      state.setActiveElement(wideBanner);
      await act(() => {
        render(h(SelectionBox, {}), shadowRoot!);
      });

      const activeEditBox = shadowRoot!.querySelector('.ve-highlight-box.ve-active') as HTMLElement | null;
      expect(activeEditBox).not.toBeNull();
      expect(activeEditBox!.classList.contains('ve-comment-mode')).toBe(false);
      expect(activeEditBox!.style.borderRadius).toBe('6px');
      expect(activeEditBox!.querySelector('.ve-glass-surface')).toBeNull();
      expect(activeEditBox!.querySelector('.ve-glass-bevel')).toBeNull();

      // Comment mode hover + active target boxes
      state.setActiveElement(null);
      state.setTool('comment');
      state.commentTargetElement = card;
      state.hoveredElement = wideBanner;
      await act(() => {
        render(h(SelectionBox, {}), shadowRoot!);
      });

      const commentHoverBox = shadowRoot!.querySelector(
        '.ve-highlight-box.ve-comment-mode:not(.ve-active)'
      ) as HTMLElement | null;
      const commentActiveBox = shadowRoot!.querySelector(
        '.ve-highlight-box.ve-comment-mode.ve-active'
      ) as HTMLElement | null;
      expect(commentHoverBox).not.toBeNull();
      expect(commentActiveBox).not.toBeNull();
      expect(commentHoverBox!.querySelector('.ve-glass-surface')).toBeNull();
      expect(commentActiveBox!.querySelector('.ve-glass-surface')).toBeNull();

      // Liquid Glass CSS must not apply backdrop-filter to .ve-highlight-box
      expect(LIQUID_GLASS_CSS).not.toMatch(/\.ve-highlight-box[^{]*\{[^}]*backdrop-filter/i);
    } finally {
      OverlayStateManager.setWorkbenchMode(false);
      OverlayStateManager.resetInstance();
    }
  });
});
