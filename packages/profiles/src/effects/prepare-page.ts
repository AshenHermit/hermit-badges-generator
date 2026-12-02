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
  window.__badgeEffectReady = false;
  window.__badgeEffectFailed = false;
  window.__badgeEffectApply = null;
  window.__badgeLivePreview = false;
  window.__liveBadgeSource = null;
}
