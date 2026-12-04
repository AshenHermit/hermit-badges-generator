// Browser-only client for the mglaroute-badge profile.
// All logic is real TypeScript - no inline JS strings.
// SVG path data is imported from frame-data.ts as data constants.

import { framePaths } from './frame-data.js';
import { installSetBadgeTime, registerFrameSource, startCssEffect } from '../effects/index.js';

type FrameColors = {
  border: string;
  leftBg: string;
  rightBg: string;
};

/** Build an SVG frame part document with color substitutions applied. */
function buildFrameSvg(props: string, colors: FrameColors): string {
  const replacement: Record<string, string> = {
    'rgb(41,39,45)': colors.border,
    'rgb(53,52,62)': colors.leftBg,
    'rgb(140,48,101)': colors.rightBg,
  };

  const paths = framePaths.map(
    (path) =>
      `<path style="fill: ${replacement[path.fill] ?? path.fill}" stroke-linecap="round"\n        d="${path.d}" />`,
  );

  return [
    '<svg',
    '  xmlns="http://www.w3.org/2000/svg"',
    '  xmlns:xlink="http://www.w3.org/1999/xlink"',
    '  version="1.1"',
    props,
    '>',
    '  <desc>Created with SVGMaker Editor 3.5.0</desc>',
    '  <defs></defs>',
    ...paths,
    '</svg>',
  ].join('\n');
}

/** Generate frame part data URL and set it as a CSS custom property. */
export function generateFramePartData(
  varId: string,
  props: string,
  colors: FrameColors,
): void {
  const svgText = buildFrameSvg(props, colors);
  const frameData = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgText)}`;
  document.documentElement.style.setProperty(varId, 'url("' + frameData + '")');
}

/** Apply frame data for both left and right badge parts. */
export function frameCalls(colors: FrameColors): void {
  generateFramePartData(
    '--left-frame-data',
    'width="309" height="181" viewBox="251 30 309 181"',
    colors,
  );
  generateFramePartData(
    '--right-frame-data',
    'width="309" height="181" viewBox="560 30 309 181"',
    colors,
  );
}

/** Apply initial hue rotation for static renders. */
export function initialHue(hueShift: number): void {
  // Template values arrive as strings from JSON; coerce before testing.
  const shift = typeof hueShift === 'number' ? hueShift : Number(hueShift);
  if (Number.isFinite(shift) && shift !== 0) {
    const badge = document.querySelector('.github-badge');
    if (badge instanceof HTMLElement) {
      badge.style.filter = 'hue-rotate(' + shift + 'deg)';
    }
  }
}

/** Initialize the badge: apply frame colors and set up setBadgeTime API. */
export function init(frameColors: FrameColors, hueShift: number): void {
  frameCalls(frameColors);
  document.getAnimations().forEach((animation) => animation.pause());

  const shift = Number(hueShift) || 0;
  const badge = document.querySelector<HTMLElement>('.github-badge');
  if (!badge) return;

  // Hue is a cheap style animation: it stays on CSS (`filter`), driven by the
  // shared frame clock. Complex effects would swap this for `startShaderEffect`
  // without touching the host pipeline.
  let lastFilter = '';
  const effect = startCssEffect({
    target: badge,
    applyInitial: () => initialHue(shift),
    onFrame(timeSeconds, target) {
      const filter = 'hue-rotate(' + ((timeSeconds / 2) * 360 + shift) + 'deg)';
      if (filter === lastFilter) return;
      lastFilter = filter;
      target.style.filter = filter;
    },
  });

  installSetBadgeTime();
  registerFrameSource(effect);
  // Shared readiness flag consumed by the backend renderer before it takes a
  // screenshot; frame data and the initial hue are applied by now.
  window.__badgeInit = 'done';
}

// Auto-bootstrap: read config from #badge-config and init.
// Guard against double execution: the client bundle is inlined once in the
// script tag but module evaluation order is not guaranteed, and a second run
// would reset the frame colors and pause animations again.
declare global {
  interface Window {
    __mglarouteBootstrapped?: boolean;
  }
}
(function bootstrap(): void {
  if (window.__mglarouteBootstrapped) return;
  const configEl = document.getElementById('badge-config');
  if (!configEl) {
    console.warn('mglaroute-badge: no badge-config element found');
    return;
  }
  let config: { borderColor?: string; leftBgColor?: string; rightBgColor?: string; hueShift?: number };
  try {
    // `scriptJson` stores the payload as a JSON-encoded string inside the
    // script body, so unwrap the outer JSON layer once before parsing config.
    const raw = configEl.textContent ?? '{}';
    const unwrapped: unknown = JSON.parse(raw);
    const parsed = typeof unwrapped === 'string' ? JSON.parse(unwrapped) : unwrapped;
    config = parsed as { borderColor?: string; leftBgColor?: string; rightBgColor?: string; hueShift?: number };
  } catch {
    console.warn('mglaroute-badge: failed to parse badge-config');
    return;
  }
  window.__mglarouteBootstrapped = true;
  void init(
    {
      border: config.borderColor ?? 'rgb(41,39,45)',
      leftBg: config.leftBgColor ?? 'rgb(53,52,62)',
      rightBg: config.rightBgColor ?? 'rgb(140,48,101)',
    },
    config.hueShift ?? 0,
  );
})();
