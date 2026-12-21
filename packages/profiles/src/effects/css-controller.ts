/**
 * CSS-frame controller: one approach of the shared frame pipeline.
 *
 * The badge's animation clock (`window.setBadgeTime(t, slug, sourceDataUrl)`)
 * is shared by every approach; this one writes CSS custom properties / inline
 * styles instead of running a shader. Use it for cheap effects the browser can
 * animate on the compositor (hue rotation, transforms, opacity, positions of
 * individual DOM nodes, CSS variables consumed by a stylesheet).
 *
 * The shader approach lives in `effect-controller.ts`; both plug into the same
 * frame registry (`effects/registry.ts`) so a profile only swaps the strategy
 * and the host keeps calling the same `setBadgeTime` hook.
 */

export type CssEffectConfig = {
  /** Element the frame callback receives (the badge root by default). */
  target: HTMLElement;
  /**
   * Called for every applied frame with elapsed seconds. Mutate styles or CSS
   * custom properties here; the browser handles the rest.
   */
  onFrame: (
    timeSeconds: number,
    target: HTMLElement,
    sourceDataUrl?: string,
    sourceDataUrls?: string[],
  ) => void;
  /**
   * Apply one static frame immediately, before any `setBadgeTime` call. Static
   * renders never call the hook, so the initial frame must be applied here.
   */
  applyInitial?: () => void;
};

export type CssEffectHandle = {
  /** Frame pipeline order; CSS writes must run before shader sampling. */
  frameOrder?: number;
  /** Render one frame at the given animation time (ms) and optional source. */
  apply(timeMs: number, sourceDataUrl?: string, sourceDataUrls?: string[]): void;
  /** Restore nothing but drop the callback; styles are left as-is. */
  destroy(): void;
};

/** Start a CSS-driven animation frame source. */
export function startCssEffect(config: CssEffectConfig): CssEffectHandle {
  let disposed = false;

  function apply(
    timeMs: number,
    sourceDataUrl?: string,
    sourceDataUrls?: string[],
  ): void {
    if (disposed || !Number.isFinite(timeMs)) return;
    config.onFrame(timeMs / 1000, config.target, sourceDataUrl, sourceDataUrls);
  }

  config.applyInitial?.();
  // Keep the shared host hook in sync (same contract as the shader controller).
  const ownedApply = (
    t: number,
    sourceDataUrl?: string,
    sourceDataUrls?: string[],
  ) => apply(t, sourceDataUrl, sourceDataUrls);
  window.__badgeEffectApply = ownedApply;

  return {
    frameOrder: 0,
    apply,
    destroy() {
      disposed = true;
      if (window.__badgeEffectApply === ownedApply) window.__badgeEffectApply = null;
    },
  };
}
