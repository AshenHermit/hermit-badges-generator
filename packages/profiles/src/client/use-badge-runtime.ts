/**
 * Client runtime hooks for generated badges.
 *
 * Profiles use these to report init progress through the generic
 * `window.__badge*` globals. The contract for `done` is: assets applied, CSS
 * effect created, `setBadgeTime` installed. Never wait on `effect.ready` before
 * marking done — in generate mode the host only sends the first frame after
 * `done`, so waiting would deadlock.
 */

import '../effects/types.js';

/** Mark badge initialization as in progress. */
export function markBadgeLoading(): void {
  const state = window.__badgeInit;
  if (state === 'done' || state?.startsWith('failed:')) return;
  window.__badgeInit = 'loading';
}

/** Mark badge initialization as complete. */
export function markBadgeDone(): void {
  window.__badgeInit = 'done';
}

/** Mark badge initialization as failed with a human-readable reason. */
export function markBadgeFailed(error: unknown): void {
  const message = error instanceof Error ? error.message : String(error);
  window.__badgeInit = `failed: ${message}`;
  window.__badgeEffectFailed = true;
}

/**
 * Install the generic runtime globals once on mount and report whether the
 * host currently drives a live browser preview.
 */
export function useBadgeRuntime(): { livePreview: boolean } {
  // Set this during render, before child effects can mark the badge done.
  markBadgeLoading();

  const livePreview =
    typeof window !== 'undefined' && window.__badgeLivePreview === true;
  return { livePreview };
}
