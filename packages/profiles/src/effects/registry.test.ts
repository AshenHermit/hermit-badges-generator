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

  it('routes frames to the most recently registered source', async () => {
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
    expect(second).toEqual([10]);
    expect(first).toEqual([]);

    // Removing a non-active source keeps the current one wired.
    unregisterFrameSource(cssSource);
    expect(window.__badgeEffectApply).not.toBeNull();

    unregisterFrameSource(shaderSource);
    expect(window.__badgeEffectApply).toBeNull();
  });

  it('passes the PNG source only to the shader controller', async () => {
    const { registerFrameSource } = await import('./registry.js');
    const seen: Array<[number, string | undefined]> = [];
    registerFrameSource({
      ready: Promise.resolve(),
      apply: (t: number, url?: string) => seen.push([t, url]),
      destroy() {},
    });

    window.__badgeEffectApply?.(42, 'data:image/png;base64,AA');
    expect(seen).toEqual([[42, 'data:image/png;base64,AA']]);
  });
});
