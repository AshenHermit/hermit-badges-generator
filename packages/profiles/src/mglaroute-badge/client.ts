// Browser-only client for the mglaroute-badge profile.
// All logic is real TypeScript - no inline JS strings.
// SVG path data is imported from frame-data.ts as data constants.

import {
  path0, path1, path2, path3, path4, path5, path6, path7, path8, path9,
} from './frame-data.js';

type FrameColors = {
  border: string;
  leftBg: string;
  rightBg: string;
};

/** Build an SVG frame part document with color substitutions applied. */
function buildFrameSvg(props: string, colors: FrameColors): string {
  const svg = [
    '<svg',
    '  xmlns="http://www.w3.org/2000/svg"',
    '  xmlns:xlink="http://www.w3.org/1999/xlink"',
    '  version="1.1"',
    props,
    '>',
    '  <desc>Created with SVGMaker Editor 3.5.0</desc>',
    '  <defs></defs>',
  ].join('\n');

  let result = svg;
  result = result.replaceAll('rgb(41,39,45)', colors.border);
  result = result.replaceAll('rgb(53,52,62)', colors.leftBg);
  result = result.replaceAll('rgb(140,48,101)', colors.rightBg);
  return result;
}

/** Generate frame part data URL and set it as a CSS custom property. */
export function generateFramePartData(
  varId: string,
  props: string,
  colors: FrameColors,
): void {
  const svgText = buildFrameSvg(props, colors);
  const blob = new Blob([svgText], { type: 'image/svg+xml' });
  const url = URL.createObjectURL(blob);
  document.documentElement.style.setProperty(varId, 'url(' + url + ')');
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
  if (Number.isFinite(hueShift) && hueShift !== 0) {
    const badge = document.querySelector('.github-badge');
    if (badge instanceof HTMLElement) {
      badge.style.filter = 'hue-rotate(' + hueShift + 'deg)';
    }
  }
}

/** Initialize the badge: apply frame colors and set up setBadgeTime API. */
export function init(frameColors: FrameColors, hueShift: number): void {
  frameCalls(frameColors);

  document.getAnimations().forEach((animation) => animation.pause());

  window.setBadgeTime = async function setBadgeTime(
    t: number,
    slug: string,
  ): Promise<void> {
    const badge = document.querySelector('.github-badge');
    if (!badge) return;
    if (slug === 'hue') {
      (badge as HTMLElement).style.filter = 'hue-rotate(' + ((t / 2000) * 360 + hueShift) + 'deg)';
    } else if (slug === 'none') {
      (badge as HTMLElement).style.filter = '';
    }
  };

  // Apply initial hue for static renders.
  initialHue(hueShift);
}

// Auto-bootstrap: read config from #badge-config and init.
(function bootstrap(): void {
  const configEl = document.getElementById('badge-config');
  if (!configEl) {
    console.warn('mglaroute-badge: no badge-config element found');
    return;
  }
  let config: { borderColor?: string; leftBgColor?: string; rightBgColor?: string; hueShift?: number };
  try {
    config = JSON.parse(configEl.textContent ?? '{}');
  } catch {
    console.warn('mglaroute-badge: failed to parse badge-config');
    return;
  }
  void init(
    {
      border: config.borderColor ?? 'rgb(41,39,45)',
      leftBg: config.leftBgColor ?? 'rgb(53,52,62)',
      rightBg: config.rightBgColor ?? 'rgb(140,48,101)',
    },
    config.hueShift ?? 0,
  );
})();
