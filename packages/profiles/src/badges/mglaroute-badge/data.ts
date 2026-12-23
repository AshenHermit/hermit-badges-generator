/** Frame SVG construction for the mglaroute-badge client. */

import { svgDataUrl, setCssFrameVar } from '../../client/svg-frame.js';
import { framePaths } from './frame-data.js';

export type FrameColors = {
  border: string;
  leftBg: string;
  rightBg: string;
};

/** Build one SVG frame part document with color substitutions applied. */
export function buildFrameSvg(attributes: string, colors: FrameColors): string {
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
    attributes,
    '>',
    '  <desc>Created with SVGMaker Editor 3.5.0</desc>',
    '  <defs></defs>',
    ...paths,
    '</svg>',
  ].join('\n');
}

/** Generate a frame part data URL and publish it as a CSS custom property. */
export function generateFramePartData(
  varId: string,
  attributes: string,
  colors: FrameColors,
): void {
  setCssFrameVar(varId, svgDataUrl(buildFrameSvg(attributes, colors)));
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
