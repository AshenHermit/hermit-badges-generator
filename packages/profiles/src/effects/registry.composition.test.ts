import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { registerFrameSource } from './registry.js';
import { startCssEffect } from './css-controller.js';
import { installSetBadgeTime } from './set-badge-time.js';
import type { FrameSource } from './registry.js';

function setupWindow() {
  vi.stubGlobal('window', {
    __badgeEffectReady: false,
    __badgeEffectFailed: false,
    __badgeEffectApply: null,
    __badgeLivePreview: false,
    __liveBadgeSource: null,
  });
}

beforeEach(setupWindow);
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('composed CSS + shader frame sources', () => {
  it('routes one tick through CSS before shader even when shader registers first', async () => {
    const order: string[] = [];
    const shader: FrameSource = {
      ready: Promise.resolve(),
      apply: vi.fn(() => order.push('shader')),
      destroy() {},
    };
    const css: FrameSource = {
      apply: vi.fn(() => order.push('css')),
      destroy() {},
    };

    // React registers child effects (shader container) before parent effects
    // (CSS wheel hook). The shader must still sample the updated DOM.
    const unregisterShader = registerFrameSource(shader);
    const unregisterCss = registerFrameSource(css);

    installSetBadgeTime();
    await window.setBadgeTime(500, 'washing-machine-badge', 'data:image/png;base64,AA');

    expect(order).toEqual(['css', 'shader']);
    expect(css.apply).toHaveBeenCalledWith(500, 'data:image/png;base64,AA');
    expect(shader.apply).toHaveBeenCalledWith(500, 'data:image/png;base64,AA');

    unregisterShader();
    await window.setBadgeTime(500, 'washing-machine-badge', 'data:image/png;base64,BB');
    expect(order).toEqual(['css', 'shader', 'css']);
    expect(shader.apply).toHaveBeenCalledTimes(1);

    unregisterCss();
    expect(window.__badgeEffectApply).toBeNull();
  });

  it('keeps the registry dispatcher when a CSS effect is destroyed after shader registration', async () => {
    const shaderApply = vi.fn();
    const unregisterShader = registerFrameSource({
      ready: Promise.resolve(),
      frameOrder: 1,
      apply: shaderApply,
      destroy() {},
    });

    const style = { transform: '' };
    const css = startCssEffect({
      target: { style } as unknown as HTMLElement,
      onFrame() {},
    });
    const unregisterCss = registerFrameSource(css);

    installSetBadgeTime();
    css.destroy();
    await window.setBadgeTime(500, 'washing-machine-badge');
    expect(shaderApply).toHaveBeenCalledWith(500, undefined);

    unregisterCss();
    unregisterShader();
    expect(window.__badgeEffectApply).toBeNull();
  });
});
