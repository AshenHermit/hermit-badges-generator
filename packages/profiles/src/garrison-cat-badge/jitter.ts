/**
 * Jitter effect painter for the garrison profile.
 *
 * The illusion: split the badge into thin horizontal slices and slide each one
 * sideways along a sine wave. Pure 2D canvas work driven by the host clock
 * (`setBadgeTime`), so it runs anywhere - no WebGL context required, which keeps
 * both the live preview and the headless GIF renderer happy.
 *
 * Frame source, in order of preference:
 * 1. the PNG the host hands to `setBadgeTime` (generate mode - always present);
 * 2. a canvas rasterized by the effect itself from its own DOM snapshot taken
 *    at settle time (live preview / direct HTML view). The snapshot is serialized
 *    to SVG so it decodes exactly like the host PNG: no experimental canvas
 *    element-capture API and no cross-origin taint.
 */

import { prepareEffectPage } from '../effects/prepare-page.js';
import { installSetBadgeTime } from '../effects/set-badge-time.js';
import { requestOverlayCanvas, type OverlayCanvas } from '../effects/overlay-canvas.js';

/** Default animation parameters for the jitter effect. */
export const defaultUniforms = {
  uTime: 0,
  /** Max horizontal displacement as a fraction of badge width. */
  uAmp: 0.012,
  /** Wave frequency over the y axis. */
  uFreq: 10,
} as const;

/** Number of horizontal slices the badge is sheared into. */
const SLICES = 200;

/** Anything `canvas.drawImage` can sample. */
type DrawSource = HTMLCanvasElement | HTMLImageElement;

type JitterState = {
  target: HTMLElement;
  overlay: OverlayCanvas;
  /** Canvas captured synchronously from the settled DOM, before the overlay. */
  capture: HTMLCanvasElement | null;
  /** Snapshot gathered before image preprocessing ran (raw template DOM). */
  snapshot: { html: string; css: string; width: number; height: number } | null;
  /** Loaded PNG supplied by the host (generate mode). */
  image: HTMLImageElement | null;
  imageSrc: string | null;
  /** Frame that arrived while the PNG was still decoding. */
  pending: number | null;
  /** True while the SVG snapshot is being decoded into `capture`. */
  captureQueued: boolean;
};

let state: JitterState | null = null;

/** Inline the document stylesheets so the snapshot renders standalone. */
function collectStyles(): string {
  let css = '';
  for (const sheet of Array.from(document.styleSheets)) {
    try {
      css += Array.from(sheet.cssRules)
        .map((rule) => rule.cssText)
        .join('\n');
    } catch {
      // Cross-origin sheet: skip rather than taint the raster.
    }
  }
  return css;
}

/** Decode an image URL straight into a canvas we can sample per frame. */
export function decodeToCanvas(url: string): Promise<HTMLCanvasElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => {
      const scale = 2;
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('2d context unavailable'));
        return;
      }
      ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
      resolve(canvas);
    };
    image.onerror = () => reject(new Error('snapshot failed to decode'));
    image.src = url;
  });
}

/** Capture handle for the badge: a canvas the snapshot decodes into. */
function captureElement(element: HTMLElement): HTMLCanvasElement | null {
  const rect = element.getBoundingClientRect();
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(rect.width * 2));
  canvas.height = Math.max(1, Math.round(rect.height * 2));
  return canvas;
}

/** Draw one jitter frame from `source` into the overlay. */
function paint(source: DrawSource, timeMs: number): void {
  if (!state) return;
  const { canvas } = state.overlay;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const width = canvas.width / (window.devicePixelRatio || 1);
  const height = canvas.height / (window.devicePixelRatio || 1);
  if (width < 1 || height < 1) return;

  const { uAmp, uFreq } = defaultUniforms;
  const time = timeMs / 1000;
  const sw = source instanceof HTMLImageElement ? source.naturalWidth : source.width;
  const sh = source instanceof HTMLImageElement ? source.naturalHeight : source.height;
  const band = height / SLICES;

  ctx.clearRect(0, 0, width, height);
  // Stretch the whole badge into the overlay with copy mode so the PNG's pixel
  // grid (2x host raster or 2x snapshot) lines up with the displayed size.
  ctx.imageSmoothingEnabled = false;
  for (let i = 0; i < SLICES; i += 1) {
    const top = i * band;
    const offset = Math.sin((i / SLICES) * uFreq + time) * uAmp * width;
    ctx.drawImage(
      source,
      0,
      (top / height) * sh,
      sw,
      Math.max(1, (band / height) * sh),
      offset,
      top,
      width,
      band + 1,
    );
  }
}

/** Show the overlay once a real source is painted. */
function reveal(): void {
  if (!state) return;
  state.overlay.canvas.style.visibility = 'visible';
}

/** Render one frame at `timeMs`, optionally from a host-supplied PNG. */
export function renderJitterFrame(timeMs: number, sourceDataUrl?: string): void {
  if (!state) return;

  if (sourceDataUrl) {
    if (state.imageSrc !== sourceDataUrl) {
      state.imageSrc = sourceDataUrl;
      const image = new Image();
      image.onload = () => {
        if (!state || state.imageSrc !== sourceDataUrl) return;
        state.image = image;
        const pending = state.pending;
        state.pending = null;
        if (pending !== null) {
          paint(image, pending);
          reveal();
          window.__liveBadgeFrame?.();
        }
        ensureCapture();
      };
      image.onerror = () => {
        if (state?.imageSrc === sourceDataUrl) state.imageSrc = null;
        console.warn('garrison-cat-badge: badge PNG failed to load');
      };
      image.src = sourceDataUrl;
    }
    if (state.image) {
      paint(state.image, timeMs);
      reveal();
    } else {
      state.pending = timeMs;
      ensureCapture();
    }
    return;
  }

  const source = state.image ?? state.capture;
  if (source) {
    paint(source, timeMs);
    reveal();
    return;
  }
  // No source yet: start the self-snapshot and keep the DOM badge visible.
  state.pending = timeMs;
  ensureCapture();
}

/** Kick off the SVG self-snapshot if we still have no usable source. */
function ensureCapture(): void {
  if (!state || state.captureQueued || state.image || state.capture) return;
  const snapshot = state.snapshot;
  if (!snapshot) return;
  state.captureQueued = true;
  const url = elementSnapshotFrom(snapshot);
  void decodeToCanvas(url)
    .then((canvas) => {
      if (!state) return;
      state.capture = canvas;
      const pending = state.pending;
      if (pending !== null) {
        paint(canvas, pending);
        reveal();
        window.__liveBadgeFrame?.();
      }
    })
    .catch((error) => {
      console.warn('garrison-cat-badge: snapshot capture failed', error);
    })
    .finally(() => {
      if (state) state.captureQueued = false;
    });
}

/** Build the data URL from a stored snapshot record. */
function elementSnapshotFrom(snapshot: {
  html: string;
  css: string;
  width: number;
  height: number;
}): string {
  const { html, css, width, height } = snapshot;
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">` +
    `<foreignObject width="100%" height="100%">` +
    `<div xmlns="http://www.w3.org/1999/xhtml" style="width:${width}px;height:${height}px">` +
    `<style>${css}</style>${html}</div>` +
    `</foreignObject></svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

/**
 * Start the jitter effect on `target`; call as early as possible, before image
 * preprocessing changes the DOM, so the self-snapshot is the clean template.
 */
export function startJitterEffect(target: HTMLElement): void {
  prepareEffectPage();
  installSetBadgeTime();

  // Snapshot the settled DOM before the overlay canvas is appended to target,
  // so the snapshot HTML does not include the canvas element itself.
  let snapshot: JitterState['snapshot'] = null;
  try {
    const rect = target.getBoundingClientRect();
    snapshot = {
      html: target.outerHTML,
      css: collectStyles(),
      width: Math.max(1, Math.ceil(rect.width)),
      height: Math.max(1, Math.ceil(rect.height)),
    };
  } catch (error) {
    console.warn('garrison-cat-badge: DOM snapshot unavailable', error);
  }

  const overlay = requestOverlayCanvas(target);
  overlay.canvas.style.visibility = 'hidden';

  state = {
    target,
    overlay,
    capture: captureElement(target),
    snapshot,
    image: null,
    imageSrc: null,
    pending: null,
    captureQueued: false,
  };
}

/** Stop painting and remove the overlay. */
export function stopJitterEffect(): void {
  state?.overlay.dispose();
  state = null;
}

/**
 * Handle one animation frame: paint and report a redraw so the live preview
 * keeps ticking (the shader controller's shared loop used to do that).
 */
export function renderJitterFrameAsync(timeMs: number, sourceDataUrl?: string): void {
  renderJitterFrame(timeMs, sourceDataUrl);
  if (state?.overlay.canvas.style.visibility === 'visible') {
    window.__liveBadgeFrame?.();
  }
}
