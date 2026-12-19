import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

function setupWindow() {
  vi.stubGlobal('window', {
    __badgeEffectReady: false,
    __badgeEffectFailed: false,
    __badgeEffectApply: null,
  });
}

beforeEach(setupWindow);
afterEach(() => vi.unstubAllGlobals());

describe('frame registry', () => {

  it('routes frames to every registered source in registration order', async () => {
    const { registerFrameSource, unregisterFrameSource } = await import('./registry.js');
    const first: number[] = [];
    const second: number[] = [];
    const cssSource = { apply: (t: number) => first.push(t), destroy() {} };
    const shaderSource = {
      ready: Promise.resolve(),
      apply: (t: number) => second.push(t),
      destroy() {},
    };

    registerFrameSource(cssSource);
    registerFrameSource(shaderSource);
    window.__badgeEffectApply?.(10);
    expect(first).toEqual([10]);
    expect(second).toEqual([10]);

    // Removing one source keeps the other wired.
    unregisterFrameSource(cssSource);
    window.__badgeEffectApply?.(20);
    expect(first).toEqual([10]);
    expect(second).toEqual([10, 20]);

    unregisterFrameSource(shaderSource);
    expect(window.__badgeEffectApply).toBeNull();
  });

  it('applies CSS-only frames without running shader sources', async () => {
    const { registerFrameSource, unregisterFrameSource, applyCssFrame } = await import('./registry.js');
    const css: number[] = [];
    const shader: number[] = [];
    const cssSource = { apply: (t: number) => css.push(t), destroy() {} };
    const shaderSource = {
      ready: Promise.resolve(),
      apply: (t: number) => shader.push(t),
      destroy() {},
    };
    registerFrameSource(cssSource);
    registerFrameSource(shaderSource);

    applyCssFrame(250);

    expect(css).toEqual([250]);
    expect(shader).toEqual([]);
    unregisterFrameSource(cssSource);
    unregisterFrameSource(shaderSource);
  });

  it('passes the same source URL to every registered effect', async () => {
    const { registerFrameSource } = await import('./registry.js');
    const cssSeen: Array<[number, string | undefined]> = [];
    const shaderSeen: Array<[number, string | undefined]> = [];
    registerFrameSource({
      apply: (t: number, url?: string) => cssSeen.push([t, url]),
      destroy() {},
    });
    registerFrameSource({
      ready: Promise.resolve(),
      apply: (t: number, url?: string) => shaderSeen.push([t, url]),
      destroy() {},
    });

    window.__badgeEffectApply?.(42, 'data:image/png;base64,AA');
    expect(cssSeen).toEqual([[42, 'data:image/png;base64,AA']]);
    expect(shaderSeen).toEqual([[42, 'data:image/png;base64,AA']]);
  });
});
