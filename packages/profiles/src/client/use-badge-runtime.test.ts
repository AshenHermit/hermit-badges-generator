import { afterEach, describe, expect, it, vi } from 'vitest';
import { markBadgeDone, markBadgeLoading } from './use-badge-runtime.js';

describe('badge runtime state', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('sets loading without overwriting a terminal state', () => {
    vi.stubGlobal('window', { __badgeInit: undefined });
    const host = globalThis.window as unknown as { __badgeInit?: string };

    markBadgeLoading();
    expect(host.__badgeInit).toBe('loading');

    markBadgeDone();
    markBadgeLoading();
    expect(host.__badgeInit).toBe('done');
  });
});
