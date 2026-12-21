/**
 * Shared frame registry: connects the host animation clock to every registered
 * effect.
 *
 * The host always calls `window.setBadgeTime(t, slug, sourceDataUrl)`. A profile
 * may combine approaches in one badge:
 *
 * - `css`:    cheap styles / custom properties (hue, transforms, positions of
 *             individual DOM nodes) applied by the browser itself.
 * - `shader`: post-processing (pixi.js filter over a texture). It samples the
 *             DOM live, so CSS must run first in the same frame.
 *
 * Both receive the same `(timeSeconds, sourceDataUrl)` frame contract. Sources
 * are called in registration order; each registration owns its own detach.
 */

import type { ShaderEffectHandle } from './effect-controller.js';
import type { CssEffectHandle } from './css-controller.js';
import './types.js';

export type FrameSource = ShaderEffectHandle | CssEffectHandle;
export type FrameSourceRegistration = () => void;

const sources: FrameSource[] = [];

function sourceOrder(source: FrameSource): number {
  if ('frameOrder' in source && typeof source.frameOrder === 'number') {
    return source.frameOrder;
  }
  // Shader handles expose `ready`; CSS handles do not. Shader must sample the
  // DOM after CSS writes, independent of React's child-before-parent effects.
  return 'ready' in source ? 1 : 0;
}

function orderedSources(): FrameSource[] {
  return sources
    .map((source, index) => ({ source, index }))
    .sort((a, b) => sourceOrder(a.source) - sourceOrder(b.source) || a.index - b.index)
    .map(({ source }) => source);
}

function syncApplyHook(): void {
  if (sources.length === 0) {
    window.__badgeEffectApply = null;
    window.__badgeApplyCssFrame = null;
    return;
  }

  const ordered = orderedSources();
  window.__badgeEffectApply = (t, sourceDataUrl, sourceDataUrls) => {
    for (const source of ordered) {
      if (sourceDataUrls === undefined) source.apply(t, sourceDataUrl);
      else source.apply(t, sourceDataUrl, sourceDataUrls);
    }
  };
  const css = ordered.filter((source) => sourceOrder(source) === 0);
  window.__badgeApplyCssFrame = (t, sourceDataUrl, sourceDataUrls) => {
    for (const source of css) {
      if (sourceDataUrls === undefined) source.apply(t, sourceDataUrl);
      else source.apply(t, sourceDataUrl, sourceDataUrls);
    }
  };
}

/** Apply only DOM/CSS sources, so a host can capture a clean shader texture. */
export function applyCssFrame(
  t: number,
  sourceDataUrl?: string,
  sourceDataUrls?: string[],
): void {
  window.__badgeApplyCssFrame?.(t, sourceDataUrl, sourceDataUrls);
}

/** Add an effect to the host frame pipeline; returns its detach function. */
export function registerFrameSource(source: FrameSource): FrameSourceRegistration {
  sources.push(source);
  syncApplyHook();

  let detached = false;
  return () => {
    if (detached) return;
    detached = true;
    const index = sources.lastIndexOf(source);
    if (index >= 0) sources.splice(index, 1);
    syncApplyHook();
  };
}

/** Detach every registration for one effect (used by simple teardown paths). */
export function unregisterFrameSource(source: FrameSource): void {
  let index = sources.lastIndexOf(source);
  while (index >= 0) {
    sources.splice(index, 1);
    index = sources.lastIndexOf(source);
  }
  syncApplyHook();
}
