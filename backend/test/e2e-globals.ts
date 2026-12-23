// Ambient Window extensions used by browser-side e2e assertions.
declare global {
  interface Window {
    __badgeInit?: string;
    __badgeEffectReady?: boolean;
    __badgeEffectFailed?: boolean;
    __badgeEffectApply?: (t: number, source?: string, sources?: string[]) => void | Promise<void>;
    __liveBadgeRender?: () => void;
    __liveBadgeFrame?: () => void;
    __badgeLivePreview?: boolean;
    __unhandledRejections?: string[];
    __showPane?: () => void;
    __failNextDraw?: boolean;
    setBadgeTime: (
      t: number,
      slug: string,
      source?: string,
      sources?: string[],
    ) => Promise<void>;
  }
}

export {};
