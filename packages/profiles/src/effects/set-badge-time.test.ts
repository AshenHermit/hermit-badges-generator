import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

function setupWindow() {
  vi.stubGlobal('window', {
    __badgeEffectReady: true,
    __badgeEffectFailed: false,
    __badgeEffectApply: null as ((t: number) => void) | null,
    __badgeLivePreview: false,
    __liveBadgeSource: null,
  });
}

beforeEach(setupWindow);
afterEach(() => vi.unstubAllGlobals());

describe('installSetBadgeTime', () => {
  it('forwards the time to __badgeEffectApply for any slug', async () => {
    const { installSetBadgeTime } = await import('./set-badge-time.js');
    installSetBadgeTime();
    const apply = vi.fn();
    window.__badgeEffectApply = apply;

    await window.setBadgeTime(250, 'anything');
    await window.setBadgeTime(500, 'whatever-slug-at-all');

    expect(apply).toHaveBeenNthCalledWith(1, 250);
    expect(apply).toHaveBeenNthCalledWith(2, 500);
  });

  it('rejects when the effect has failed', async () => {
    const { installSetBadgeTime } = await import('./set-badge-time.js');
    installSetBadgeTime();
    window.__badgeEffectFailed = true;

    await expect(window.setBadgeTime(0, 'any')).rejects.toThrow(/failed/i);
  });

  it('resolves without an apply hook and with no source', async () => {
    const { installSetBadgeTime } = await import('./set-badge-time.js');
    installSetBadgeTime();
    await expect(window.setBadgeTime(0, 'any')).resolves.toBeUndefined();
  });
});
