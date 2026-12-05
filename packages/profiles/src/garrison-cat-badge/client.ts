// Browser-only client for the garrison-cat-badge profile.
//
// Imports jimp and colorjs.io as real npm packages. In generate mode (no React
// runtime on the client) this module starts the shader effect directly via
// startShaderEffect. In live-preview mode (React frontend) PostProcessContainer
// starts the shader instead. No inline JS strings; this module is bundled at
// build time.

import { readBadgeConfig } from '../badge-client-runtime.ts';
import { installSetBadgeTime } from '../effects/set-badge-time.ts';
import { startShaderEffect } from '../effects/effect-controller.ts';
import { jitterVertex, jitterFragment, jitterUniformGroupName, defaultUniforms } from '../effects/shaders/jitter-shaders.ts';

// Jimp + colour maths are bundled with the client (the build's `external` keeps
// the shared 4 MB browser-libs chunk out; this import is the source it reads).
type JimpModule = typeof import('../../js/browser-libs.mjs');
type JimpApi = Pick<JimpModule, 'Jimp' | 'Color'>;
type JimpImage = Awaited<ReturnType<JimpApi['Jimp']['read']>>;
type ColorConstructor = JimpApi['Color'];

/** Resolve the bundled Jimp/Color pair from the shared browser-libs chunk. */
async function loadJimp(): Promise<JimpApi> {
  const mod = await import('../../js/browser-libs.mjs');
  return { Jimp: mod.Jimp, Color: mod.Color };
}

/** Default frame outline color used by the garrison profile. */
const DEFAULT_COLOR = '#7EC17E';

/** Texture division factor for responsive sizing. */
const TEXTURES_DIVISION = 4;

/** Recolour a Jimp image from one HSL color to another. */
function change_color(
  image: JimpImage,
  currentColor: string,
  newColor: string,
  Color: ColorConstructor,
): JimpImage {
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
  image: JimpImage,
  varId: string,
  rect: { x: number; y: number; width: number; height: number },
): Promise<void> {
  const part = image.clone().crop({ x: rect.x, y: rect.y, w: rect.width, h: rect.height });
  const frameData = await part.getBase64('image/png');
  document.documentElement.style.setProperty(varId, `url("${frameData}")`);
}

/** Initialize the badge: page prep, image processing, shader effect setup. */
async function init(options: { color: string; earsPosition: string }): Promise<void> {
  window.__badgeEffectMode =
    window.__badgeEffectMode || (window.__badgeLivePreview === true ? 'live' : 'offscreen');
  window.__badgeInit = 'start';
  // The host ticker starts before this module runs; install the hook first so
  // early frames are dropped instead of throwing.
  installSetBadgeTime();
  document.documentElement.style.setProperty('--tex-div', String(TEXTURES_DIVISION));

  // Jimp is heavy (~4 MB): load it lazily so the frame hook exists long before
  // the images are ready, and the first host tick never throws.
  const { Jimp, Color } = await loadJimp();

  const badge = document.querySelector('.github-badge');
  if (!(badge instanceof HTMLElement)) return;

  const image = await Jimp.read('./garrison-cat-badge-frame.png');
  window.__badgeInit = 'frame-loaded';
  const earsImage = await Jimp.read('./garrison-cat-badge-ears.png');
  window.__badgeInit = 'ears-loaded';

  change_color(image, DEFAULT_COLOR, options.color, Color);
  change_color(earsImage, DEFAULT_COLOR, options.color, Color);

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

  // React hosts drive the effect through PostProcessContainer; the generated
  // HTML and the preview iframe have no React runtime, so start it here.
  if (window.__badgeLivePreview !== true && document.querySelector('[data-reactroot], #root')) {
    window.__badgeInit = 'done';
    return;
  }

  // Generated HTML has no React runtime, so startShaderEffect must run here in
  // both modes. PostProcessContainer provides the same effect for React hosts;
  // the iframe uses this module, exactly like 0.3.0's template client.
  const effect = startShaderEffect({
    target: badge,
    vertex: jitterVertex,
    fragment: jitterFragment,
    uniforms: { ...defaultUniforms },
    uniformGroupName: jitterUniformGroupName,
    livePreview: window.__badgeLivePreview === true,
    onFrame: (timeSeconds, uniforms) => {
      uniforms.uTime = timeSeconds;
    },
  });
  // 0.3.0 hosts wait on these profile flags before screenshotting / driving.
  // Declared here (not in the shared effects library) to keep that library
  // effect-agnostic.
  const legacyWindow = window as Window & {
    __jitterReady?: boolean;
    __jitterFailed?: boolean;
  };
  void effect.ready.then(
    () => {
      legacyWindow.__jitterReady = true;
    },
    () => {
      legacyWindow.__jitterFailed = true;
    },
  );

  document.documentElement.style.setProperty('--tex-div', String(TEXTURES_DIVISION));
  window.__badgeInit = 'done';
}

// Module entry: read config and initialize.
(function bootstrap(): void {
  const config = readBadgeConfig<{ color?: string; earsPosition?: string }>(document);
  if (!config) {
    console.warn('garrison-cat-badge: failed to parse badge-config');
    return;
  }
  void init({
    color: config.color ?? DEFAULT_COLOR,
    earsPosition: config.earsPosition ?? 'left',
  }).then(
    () => {
      window.__badgeInit = 'done';
    },
    (error) => {
      window.__badgeInit = 'failed: ' + (error instanceof Error ? error.message : String(error));
      console.warn('garrison-cat-badge: init failed', error);
    },
  );
})();
