/**
 * Type declarations for the generic `window.__badgeEffect*` global surface used
 * by the shader post-processing infrastructure. This contract is effect-agnostic:
 * any profile may supply its own shader and parameters on top of it.
 */

declare global {
  interface Window {
    /** True once the effect controller has rendered its first frame. */
    __badgeEffectReady: boolean;
    /** True once the effect has irrecoverably failed to initialize. */
    __badgeEffectFailed: boolean;
    /** Installed by the controller; applies one frame at a given time in ms. */
    __badgeEffectApply: ((t: number) => void) | null;
    /** Set by the host bootstrap when a live (in-browser) preview is active. */
    __badgeLivePreview: boolean;
    /** Offscreen canvas that mirrors the DOM target for shader sampling. */
    __liveBadgeSource: HTMLCanvasElement | null;
    /** Public host hook: reports animation time for a given slug. */
    setBadgeTime: (t: number, slug: string, sourceDataUrl?: string) => Promise<void>;
  }
}

export {};
