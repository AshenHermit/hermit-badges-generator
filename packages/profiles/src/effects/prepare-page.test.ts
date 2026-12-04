import { afterEach, describe, expect, it, vi } from 'vitest';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('prepareEffectPage', () => {
  it('initializes generic effect globals on window', async () => {
    vi.stubGlobal('window', {} as Window & typeof globalThis);
    const { prepareEffectPage } = await import('./prepare-page.js');
    prepareEffectPage();
    const w = window as unknown as Record<string, unknown>;
    expect(w.__badgeEffectReady).toBe(false);
    expect(w.__badgeEffectFailed).toBe(false);
    expect(w.__badgeEffectApply).toBeNull();
    expect(w.__liveBadgeSource).toBeNull();
  });

  it('is a no-op when window is undefined', async () => {
    vi.stubGlobal('window', undefined);
    const { prepareEffectPage } = await import('./prepare-page.js');
    expect(() => prepareEffectPage()).not.toThrow();
  });
});
