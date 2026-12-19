/**
 * Page preparation for shader post-processing effects.
 *
 * Initializes the generic `window.__badgeEffect*` global surface to a known
 * state. Effect-agnostic: it does not know which profile or animation is in
 * use. Called once when a badge's client script initializes.
 */

import './types.js';

/** Initialize the generic effect globals. No-op outside a browser. */
export function prepareEffectPage(): void {
  if (typeof window === 'undefined') return;
  const wasLivePreview = window.__badgeLivePreview === true;
  window.__badgeEffectReady = false;
  window.__badgeEffectFailed = false;
  window.__badgeEffectApply = null;
  window.__badgeApplyCssFrame = null;
  // Set by the host bootstrap before the client module runs; never clobber it or
  // the effect loses the live/offscreen distinction mid-init.
  window.__badgeLivePreview = wasLivePreview;
  window.__liveBadgeSource = null;
}
