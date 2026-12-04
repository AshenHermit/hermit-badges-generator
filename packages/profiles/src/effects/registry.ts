/**
 * Shared frame registry: connects the host animation clock to ONE effect.
 *
 * The host always calls `window.setBadgeTime(t, slug, sourceDataUrl)`. Which
 * approach renders the frame is decided by the profile, not the host:
 *
 * - `shader`: complex post-processing (pixi.js filter over a texture).
 * - `css`:    cheap styles / custom properties (hue, transforms, positions of
 *             individual DOM nodes) applied by the browser itself.
 *
 * Both receive the same `(timeSeconds, sourceDataUrl)` frame contract, so an
 * effect can be swapped without touching the generation pipeline.
 */

import type { ShaderEffectHandle } from './effect-controller.js';
import type { CssEffectHandle } from './css-controller.js';
import './types.js';

export type FrameSource = ShaderEffectHandle | CssEffectHandle;

let active: FrameSource | null = null;

/** Register the effect that should receive subsequent frames. */
export function registerFrameSource(source: FrameSource): void {
  active = source;
  window.__badgeEffectApply = (t, sourceDataUrl) => {
    // Only the shader controller consumes the optional PNG source.
    if ('ready' in source) source.apply(t, sourceDataUrl);
    else source.apply(t);
  };
}

/** Detach the active effect (used on teardown). */
export function unregisterFrameSource(source: FrameSource): void {
  if (active !== source) return;
  active = null;
  window.__badgeEffectApply = null;
}
