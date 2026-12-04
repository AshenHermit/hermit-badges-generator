import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

function setupWindow() {
  vi.stubGlobal('window', {
    __badgeEffectReady: true,
    __badgeEffectFailed: false,
    __badgeEffectApply: null as ((t: number, sourceDataUrl?: string) => void) | null,
    __badgeLivePreview: false,
    __liveBadgeSource: null,
  });
}

beforeEach(setupWindow);
afterEach(() => vi.unstubAllGlobals());

describe('startCssEffect', () => {
  let target: HTMLElement;
  let style: { filter: string };

  beforeEach(() => {
    // The effect library runs in a real browser; unit tests only need the tiny
    // slice of DOM it touches (the target element and its inline style).
    style = { filter: '' };
    target = { style } as unknown as HTMLElement;
  });

  it('applies the initial frame synchronously and exposes the shared hook', async () => {
    const { startCssEffect } = await import('./css-controller.js');
    const frames: number[] = [];

    const handle = startCssEffect({
      target,
      applyInitial: () => frames.push(-1),
      onFrame(seconds) {
        frames.push(seconds);
      },
    });

    expect(frames).toEqual([-1]);
    expect(typeof window.__badgeEffectApply).toBe('function');

    window.__badgeEffectApply?.(1500);
    window.__badgeEffectApply?.(3000);
    expect(frames).toEqual([-1, 1.5, 3]);

    handle.destroy();
    expect(window.__badgeEffectApply).toBeNull();
  });

  it('writes styles per frame and skips repeated values', async () => {
    const { startCssEffect } = await import('./css-controller.js');
    const writes: string[] = [];

    startCssEffect({
      target,
      onFrame(seconds) {
        const filter = `hue-rotate(${seconds * 180}deg)`;
        if (style.filter === filter) return;
        style.filter = filter;
        writes.push(filter);
      },
    });

    window.__badgeEffectApply?.(1000);
    window.__badgeEffectApply?.(1000);
    window.__badgeEffectApply?.(2000);
    expect(writes).toEqual([
      'hue-rotate(180deg)',
      'hue-rotate(360deg)',
    ]);
    expect(style.filter).toBe('hue-rotate(360deg)');
  });

  it('ignores frames after destroy', async () => {
    const { startCssEffect } = await import('./css-controller.js');
    const onFrame = vi.fn();
    const handle = startCssEffect({ target, onFrame });

    handle.destroy();
    handle.apply(1000);
    expect(onFrame).not.toHaveBeenCalled();
  });
});
