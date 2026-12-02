import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// Hoisted so the vi.mock factory can read it. A single fake PIXI.Application
// instance is reused across tests; its `render` is swapped per-test to model
// success/failure.
const state = vi.hoisted(() => ({
  render: vi.fn(),
  createShaderFilter: vi.fn((_v: string, _f: string, uniforms: Record<string, unknown> = {}) => ({
    uniforms: { ...uniforms },
    apply: vi.fn(),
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
    static from = (src: unknown) => ({ src });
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
    canvas = { appendChild: vi.fn() } as unknown as HTMLCanvasElement;
    init = vi.fn(async () => undefined);
    render = vi.fn(() => state.render());
  })(),
  createShaderFilter: state.createShaderFilter,
  startLivePreview: (_target: HTMLElement) => {
    const canvas = {} as HTMLCanvasElement;
    (window as unknown as { __liveBadgeSource: unknown }).__liveBadgeSource = canvas;
    return canvas;
  },
}));

function makeTarget(): HTMLElement {
  return {
    getBoundingClientRect: () => ({ width: 100, height: 40 }),
    parentNode: { insertBefore: vi.fn() },
    offsetWidth: 100,
    offsetHeight: 40,
  } as unknown as HTMLElement;
}

beforeEach(() => {
  state.render = vi.fn();
  state.createShaderFilter.mockClear();
  vi.stubGlobal('window', {
    devicePixelRatio: 1,
    __badgeEffectReady: false,
    __badgeEffectFailed: false,
    __badgeEffectApply: null,
    __liveBadgeSource: null,
  });
  vi.stubGlobal('document', { createElement: () => ({}) });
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

  it('rejects ready and sets the failure flag when rendering throws', async () => {
    const { startShaderEffect } = await import('./effect-controller.js');
    const handle = startShaderEffect({
      target: makeTarget(),
      fragment: 'void main(){}',
      livePreview: true,
    });
    state.render = vi.fn(() => {
      throw new Error('boom');
    });
    handle.apply(0);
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
    });
    handle.apply(0);
    await handle.ready;
    expect(state.createShaderFilter).toHaveBeenCalledWith(
      customVertex,
      'void main(){}',
      expect.anything(),
    );
  });
});
