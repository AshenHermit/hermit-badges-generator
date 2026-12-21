/**
 * Installs the public `window.setBadgeTime(t, slug, sourceDataUrl)` host hook.
 *
 * Effect-agnostic: the slug is treated as an opaque label and does not change
 * behaviour. The hook forwards the animation time to the active effect, and
 * optionally decodes a caller-supplied PNG data URL into the live source canvas
 * before applying.
 */

import './types.js';
import { applyCssFrame } from './registry.js';

/** Install the generic badge-time host hook. */
export function installSetBadgeTime(): void {
  window.__badgeApplyCssFrame = applyCssFrame;
  window.setBadgeTime = async function setBadgeTime(
    t: number,
    _slug: string,
    sourceDataUrl?: string,
    sourceDataUrls?: string[],
  ): Promise<void> {
    if (window.__badgeEffectFailed) {
      throw new Error('badge effect failed');
    }

    // The effect controller decides what to do with the optional PNG source:
    // generate mode rasterizes it once; live-preview mode ignores it. The
    // ordered list carries every authored frame set to effects that use layers.
    if (sourceDataUrls === undefined) {
      window.__badgeEffectApply?.(t, sourceDataUrl);
    } else {
      window.__badgeEffectApply?.(t, sourceDataUrl, sourceDataUrls);
    }
    // Await paints that decode asynchronously so callers can screenshot right
    // after this resolves.
    await Promise.resolve();
  };
}
