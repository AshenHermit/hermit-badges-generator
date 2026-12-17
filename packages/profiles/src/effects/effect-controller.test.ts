import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Texture } from 'pixi.js';

// Hoisted so the vi.mock factory can read it. A single fake PIXI.Application
// instance is reused across tests; its `render` is swapped per-test to model
// success/failure.
const state = vi.hoisted(() => ({
  render: vi.fn(),
  createShaderFilter: vi.fn((_v: string, _f: string, uniforms: Record<string, unknown> = {}) => ({
    filter: { apply: vi.fn() },
    uniforms: { ...uniforms },
  })),
}));

vi.mock('pixi.js', () => {
  class Application {
    stage = { addChild: vi.fn() };
    canvas = { appendChild: vi.fn() } as unknown as HTMLCanvasElement;
    init = vi.fn(async () => undefined);
    render = vi.fn(() => state.render());
  }
  class Sprite {
    filters: unknown[] = [];
    constructor(public texture: unknown) {}
  }
  class Texture {
    static from = vi.fn((src: unknown) => ({ src, destroy: vi.fn() }));
  }
  class Filter {
    uniforms: Record<string, unknown> = {};
    apply = vi.fn();
    constructor(_opts: unknown) {}
  }
  return { Application, Sprite, Texture, Filter };
});

vi.mock('./shader-primitives.js', () => ({
  defaultVertex: 'vertex',
  defaultFragment: 'fragment',
  createShaderApp: () => new (class {
    stage = { addChild: vi.fn() };
    canvas = {
      appendChild: vi.fn(),
      style: {} as CSSStyleDeclaration,
      parentNode: { insertBefore: vi.fn() },
    } as unknown as HTMLCanvasElement;
    init = vi.fn(async () => undefined);
    render = vi.fn(() => state.render());
  })(),
  createShaderFilter: state.createShaderFilter,
  startLivePreview: (_target: HTMLElement) => {
    const canvas = {
      style: {} as CSSStyleDeclaration,
      parentNode: { insertBefore: vi.fn() },
      nextSibling: null,
      getBoundingClientRect: () => ({ width: 100, height: 40, left: 0, top: 0 }),
    } as unknown as HTMLCanvasElement;
    (window as unknown as { __liveBadgeSource: unknown }).__liveBadgeSource = canvas;
    return {
      canvas,
      firstPaint: Promise.resolve(),
      dispose: vi.fn(),
    };
  },
}));

function makeTarget(): HTMLElement {
  return {
    getBoundingClientRect: () => ({ width: 100, height: 40, left: 0, top: 0 }),
    parentNode: { insertBefore: vi.fn() },
    nextSibling: null,
    offsetWidth: 100,
    offsetHeight: 40,
    appendChild: vi.fn(),
    children: [],
  } as unknown as HTMLElement;
}

beforeEach(() => {
  state.render = vi.fn();
  state.createShaderFilter.mockClear();
  vi.stubGlobal('window', {
    devicePixelRatio: 1,
    scrollX: 0,
    scrollY: 0,
    __badgeEffectReady: false,
    __badgeEffectFailed: false,
    __badgeEffectApply: null,
    __liveBadgeSource: null,
  });
  vi.stubGlobal('document', {
    createElement: () => ({
      getContext: () => ({ drawImage: vi.fn(), scale: vi.fn() }),
      width: 0,
      height: 0,
    }),
  });
  vi.stubGlobal('Image', class {
    naturalWidth = 2;
    naturalHeight = 2;
    onload: (() => void) | null = null;
    onerror: (() => void) | null = null;
    set src(_value: string) {
      setTimeout(() => this.onload?.(), 0);
    }
  });
  vi.stubGlobal('getComputedStyle', () => ({ position: 'relative' }));
  (Texture.from as unknown as { mockClear: () => void }).mockClear();
});
afterEach(() => vi.unstubAllGlobals());

describe('startShaderEffect', () => {
  it('resolves ready, installs __badgeEffectApply and drives onFrame in seconds', async () => {
    const { startShaderEffect } = await import('./effect-controller.js');
    const onFrame = vi.fn();
    const handle = startShaderEffect({
      target: makeTarget(),
      fragment: 'void main(){}',
      uniforms: { uAmp: 0.01, uTime: 0 },
      livePreview: true,
      onFrame,
    });

    await handle.ready;
    expect(window.__badgeEffectReady).toBe(true);
    expect(typeof window.__badgeEffectApply).toBe('function');

    handle.apply(500);
    expect(onFrame).toHaveBeenCalledWith(0.5, expect.objectContaining({ uAmp: 0.01 }));
  });

  it('swaps the texture when a later frame supplies a new PNG source', async () => {
    const { startShaderEffect } = await import('./effect-controller.js');
    const handle = startShaderEffect({
      target: makeTarget(),
      fragment: 'void main(){}',
      uniforms: {},
    });

    handle.apply(0, 'data:image/png;base64,AA');
    await handle.ready;
    const firstTexture = (Texture.from as unknown as { mock: { calls: unknown[][] } }).mock
      .calls.length;

    handle.apply(100, 'data:image/png;base64,BB');
    // Wait for the async source decode/swap to finish.
    await new Promise((resolve) => setTimeout(resolve, 0));

    const secondTexture = (Texture.from as unknown as { mock: { calls: unknown[][] } }).mock
      .calls.length;
    expect(secondTexture).toBeGreaterThan(firstTexture);
  });

  it('waits for a host PNG source in generate mode before mounting', async () => {
    const { startShaderEffect } = await import('./effect-controller.js');
    const handle = startShaderEffect({
      target: makeTarget(),
      fragment: 'void main(){}',
    });

    handle.apply(0);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(Texture.from).not.toHaveBeenCalled();

    handle.apply(100, 'data:image/png;base64,AA');
    await handle.ready;
    expect(Texture.from).toHaveBeenCalled();
  });

  it('ignores host PNG sources in live-preview mode', async () => {
    const { startShaderEffect } = await import('./effect-controller.js');
    const handle = startShaderEffect({
      target: makeTarget(),
      fragment: 'void main(){}',
      livePreview: true,
    });
    await handle.ready;
    const before = (Texture.from as unknown as { mock: { calls: unknown[][] } }).mock
      .calls.length;

    handle.apply(100, 'data:image/png;base64,BB');
    await new Promise((resolve) => setTimeout(resolve, 0));

    const after = (Texture.from as unknown as { mock: { calls: unknown[][] } }).mock
      .calls.length;
    expect(after).toBe(before);
  });

  it('rejects ready and sets the failure flag when rendering throws', async () => {
    const { startShaderEffect } = await import('./effect-controller.js');
    state.render = vi.fn(() => {
      throw new Error('boom');
    });
    const handle = startShaderEffect({
      target: makeTarget(),
      fragment: 'void main(){}',
      livePreview: true,
    });
    await expect(handle.ready).rejects.toThrow(/boom|render/i);
    expect(window.__badgeEffectFailed).toBe(true);
  });

  it('passes a custom vertex shader through to the filter factory', async () => {
    const { startShaderEffect } = await import('./effect-controller.js');
    const customVertex = 'attribute vec2 aPos; void main(){ gl_Position = vec4(aPos,0,1); }';
    const handle = startShaderEffect({
      target: makeTarget(),
      vertex: customVertex,
      fragment: 'void main(){}',
      livePreview: true,
    });
    await handle.ready;
    expect(state.createShaderFilter).toHaveBeenCalledWith(
      customVertex,
      'void main(){}',
      expect.anything(),
      'effectUniforms',
    );
  });
});
