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

describe('installSetBadgeTime', () => {
  it('forwards the time and source data url to __badgeEffectApply', async () => {
    const { installSetBadgeTime } = await import('./set-badge-time.js');
    installSetBadgeTime();
    const apply = vi.fn();
    window.__badgeEffectApply = apply;

    await window.setBadgeTime(250, 'anything');
    await window.setBadgeTime(500, 'whatever-slug-at-all', 'data:image/png;base64,AAAA');

    expect(apply).toHaveBeenNthCalledWith(1, 250, undefined);
    expect(apply).toHaveBeenNthCalledWith(2, 500, 'data:image/png;base64,AAAA');
  });

  it('forwards an ordered list of authored sources to __badgeEffectApply', async () => {
    const { installSetBadgeTime } = await import('./set-badge-time.js');
    installSetBadgeTime();
    const apply = vi.fn();
    window.__badgeEffectApply = apply;
    const urls = ['data:image/png;base64,AAAA', 'data:image/png;base64,BBBB'];

    await window.setBadgeTime(750, 'idle', urls[0], urls);

    expect(apply).toHaveBeenCalledWith(750, urls[0], urls);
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
