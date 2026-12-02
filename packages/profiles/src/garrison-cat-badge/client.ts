// Browser-only client for the garrison-cat-badge profile.
//
// Imports jimp and colorjs.io as real npm packages, and uses the shared,
// effect-agnostic effects library for all shader/PIXI plumbing. The jitter
// effect itself (shader text + parameter animation) lives here, in the profile.
// No inline JS strings; this module is bundled at build time.

import { Jimp, Color } from '../../js/browser-libs.mjs';
import {
  prepareEffectPage,
  startShaderEffect,
  installSetBadgeTime,
} from '../effects/index.js';
import { jitterVertex, jitterFragment, defaultUniforms } from './shaders.js';

/** Default frame outline color used by the garrison profile. */
const DEFAULT_COLOR = '#7EC17E';

/** Texture division factor for responsive sizing. */
const TEXTURES_DIVISION = 4;

/** Recolour a Jimp image from one HSL color to another. */
function change_color(image: any, currentColor: string, newColor: string): any {
  const current = new Color(currentColor).to('hsl').coords as number[];
  const target = new Color(newColor).to('hsl').coords as number[];

  let hue = target[0] - current[0];
  if (hue > 180) hue -= 360;
  if (hue < -180) hue += 360;

  const saturation = target[1] - current[1];
  const lightness = target[2] - current[2];

  const operations: any[] = [{ apply: 'hue', params: [hue] }];
  if (saturation > 0) operations.push({ apply: 'saturate', params: [saturation] });
  else if (saturation < 0) operations.push({ apply: 'desaturate', params: [-saturation] });
  if (lightness > 0) operations.push({ apply: 'lighten', params: [lightness] });
  else if (lightness < 0) operations.push({ apply: 'darken', params: [-lightness] });

  image.color(operations);
  return image;
}

/** Crop a Jimp image to a rect and set it as a CSS `url()` custom property. */
async function generateFramePartData(
  image: any,
  varId: string,
  rect: { x: number; y: number; width: number; height: number },
): Promise<void> {
  const part = image.clone().crop({ x: rect.x, y: rect.y, w: rect.width, h: rect.height });
  const frameData = await part.getBase64('image/png');
  document.documentElement.style.setProperty(varId, `url("${frameData}")`);
}

/** Initialize the badge: page prep, image processing, jitter effect setup. */
async function init(options: { color: string; textColor: string; earsPosition: string }): Promise<void> {
  prepareEffectPage();

  const image = await Jimp.read('./garrison-cat-badge-frame.png');
  const earsImage = await Jimp.read('./garrison-cat-badge-ears.png');

  change_color(image, DEFAULT_COLOR, options.color);
  change_color(earsImage, DEFAULT_COLOR, options.color);

  await generateFramePartData(image, '--left-frame-data', {
    x: 0,
    y: 0,
    width: 629 / TEXTURES_DIVISION,
    height: 422 / TEXTURES_DIVISION,
  });
  await generateFramePartData(image, '--right-frame-data', {
    x: 629 / TEXTURES_DIVISION,
    y: 0,
    width: 651 / TEXTURES_DIVISION,
    height: 422 / TEXTURES_DIVISION,
  });

  const earsData = await earsImage.getBase64('image/png');
  const ears = document.querySelector('.ears');
  if (ears instanceof HTMLImageElement) {
    ears.src = earsData;
    ears.className = `ears ears-pos-${options.earsPosition}`;
  }

  installSetBadgeTime();

  const badge = document.querySelector('.github-badge');
  if (!(badge instanceof HTMLElement)) return;

  // Configure the jitter effect: shader text + parameters only. All PIXI,
  // preview, sizing and render-loop plumbing is owned by the shared library.
  const handle = startShaderEffect({
    target: badge,
    vertex: jitterVertex,
    fragment: jitterFragment,
    uniforms: { ...defaultUniforms },
    livePreview: window.__badgeLivePreview === true,
  });

  handle.ready.then(
    () => {
      window.__jitterReady = true;
    },
    () => {
      window.__jitterFailed = true;
    },
  );
}

// Module entry: read config and initialize.
(function bootstrap(): void {
  const configEl = document.getElementById('badge-config');
  if (!configEl) {
    console.warn('garrison-cat-badge: no badge-config element found');
    return;
  }
  let config: { color?: string; textColor?: string; earsPosition?: string };
  try {
    config = JSON.parse(configEl.textContent ?? '{}');
  } catch {
    console.warn('garrison-cat-badge: failed to parse badge-config');
    return;
  }
  void init({
    color: config.color ?? DEFAULT_COLOR,
    textColor: config.textColor ?? '#e8e6df',
    earsPosition: config.earsPosition ?? 'left',
  });
})();
