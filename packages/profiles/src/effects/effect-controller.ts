/**
 * Generic shader post-processing controller.
 *
 * Owns the PIXI application, DPR sizing, texture/sprite/filter wiring, the
 * live-preview source canvas and the render path. Effect-agnostic: profiles
 * provide the shader text, initial uniforms and an `onFrame` callback that
 * mutates their own uniforms based on time.
 *
 * Two texture modes:
 * - `livePreview`: the target is mirrored into a drawable canvas and sampled
 *   live (used inside the frontend iframe preview).
 * - default: the host passes a PNG data URL of the rendered badge on the first
 *   `setBadgeTime` call; it becomes the shader texture (used for GIF export).
 */

import * as PIXI from 'pixi.js';
import {
  createShaderApp,
  createShaderFilter,
  startLivePreview,
  type LivePreviewHandle,
  type ShaderUniformValue,
} from './shader-primitives.js';
import './types.js';

export type ShaderEffectConfig = {
  /** Element whose rendered appearance the shader post-processes. */
  target: HTMLElement;
  /** Vertex shader source; defaults to a pass-through in the filter factory. */
  vertex?: string;
  /** Fragment shader source. */
  fragment: string;
  /** Initial uniform values; `onFrame` may mutate this same record. */
  uniforms?: Record<string, ShaderUniformValue>;
  /** Mirror `target` into `__liveBadgeSource` and sample from it. */
  livePreview?: boolean;
  /**
   * Rasterization source used when no PNG data URL is provided (e.g. the live
   * HTML preview, which never has a pre-rendered source image). Defaults to
   * `target`. Use it to capture a child element while a CSS filter such as
   * `hue-rotate` is applied to the outer badge container.
   */
  filterTarget?: HTMLElement;
  /** Called each applied frame with elapsed seconds and the live uniform bag. */
  onFrame?: (timeSeconds: number, uniforms: Record<string, ShaderUniformValue>) => void;
};

export type ShaderEffectHandle = {
  readonly ready: Promise<void>;
  /** Render one frame at the given animation time (ms). */
  apply(timeMs: number, sourceDataUrl?: string): void;
  /** Tear down the app and detach the host hook. */
  destroy(): void;
};

type PIXIApp = PIXI.Application;

/** Load a PNG data URL into an `HTMLImageElement`. */
function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('badge source image failed to load'));
    image.src = url;
  });
}

/**
 * Draw an already-loaded HTMLImageElement onto a 2x canvas PIXI can sample.
 * Supplying the loaded image (rather than a URL) means drawing is synchronous,
 * so the texture is ready on the very frame the source arrives.
 */
function rasterize(image: HTMLImageElement): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = image.naturalWidth * 2;
  canvas.height = image.naturalHeight * 2;
  const ctx =
    canvas.getContext('2d') ??
    (() => {
      throw new Error('2d context unavailable for badge texture');
    })();
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas;
}

/** Draw a live DOM element into a 2x canvas PIXI can sample. */
function rasterizeElement(element: HTMLElement): HTMLCanvasElement {
  const domRect = element.getBoundingClientRect();
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.ceil(domRect.width * 2));
  canvas.height = Math.max(1, Math.ceil(domRect.height * 2));
  const ctx =
    canvas.getContext('2d') ??
    (() => {
      throw new Error('2d context unavailable for badge texture');
    })();
  const drawable = ctx as unknown as {
    drawElementImage?: (el: Element, x: number, y: number, w: number, h: number) => void;
  };
  if (typeof drawable.drawElementImage !== 'function') {
    throw new Error('drawElementImage is unavailable for element capture');
  }
  // Scale the element (CSS pixels) up to the 2x backing store.
  ctx.scale(domRect.width > 0 ? canvas.width / domRect.width : 2, domRect.height > 0 ? canvas.height / domRect.height : 2);
  drawable.drawElementImage(element, 0, 0, domRect.width, domRect.height);
  return canvas;
}

/** Load the host PNG (if any) and capture the DOM, so the shader always runs. */
function prepareSource(sourceDataUrl?: string): Promise<HTMLCanvasElement | null> {
  return (sourceDataUrl ? loadImage(sourceDataUrl).then(rasterize) : Promise.resolve(null)).catch(
    (error) => {
      console.warn('badge effect: source image failed to load', error);
      return null;
    },
  );
}

/**
 * Start a shader post-processing pipeline for `config.target`.
 *
 * Returns a handle whose `ready` promise resolves after the first successful
 * render and rejects if any render throws (also setting `__badgeEffectFailed`).
 */
export function startShaderEffect(config: ShaderEffectConfig): ShaderEffectHandle {
  const uniforms: Record<string, ShaderUniformValue> = { ...(config.uniforms ?? {}) };

  const dpr = window.devicePixelRatio || 1;
  const rect = config.target.getBoundingClientRect();
  const width = Math.max(1, Math.ceil(rect.width * dpr));
  const height = Math.max(1, Math.ceil(rect.height * dpr));

  const app = createShaderApp(Math.ceil(rect.width), Math.ceil(rect.height));

  let settled = false;
  let resolveReady: () => void = () => {};
  let rejectReady: (error: Error) => void = () => {};
  const ready = new Promise<void>((resolve, reject) => {
    resolveReady = resolve;
    rejectReady = reject;
  });
  // Avoid unhandled-rejection noise when the caller ignores `ready`.
  ready.catch(() => {});

  let filter: PIXI.Filter | null = null;
  let texture: PIXI.Texture | null = null;
  let live: LivePreviewHandle | null = null;
  let appReady = false;
  let disposed = false;
  /** In-flight first mount (live pin or PNG source); frames wait for it. */
  let mounting: Promise<void> | null = null;

  const stageWidth = Math.max(1, Math.round(rect.width));
  const stageHeight = Math.max(1, Math.round(rect.height));

  function copyUniforms(): void {
    const target = (filter as unknown as { uniforms?: Record<string, unknown> } | null)
      ?.uniforms;
    if (!target) return;
    for (const [key, value] of Object.entries(uniforms)) {
      target[key] = value;
    }
  }

  function fail(error: unknown): void {
    window.__badgeEffectFailed = true;
    window.__badgeEffectReady = false;
    window.__badgeEffectApply = null;
    console.warn('badge effect failed:', error);
    if (!settled) {
      settled = true;
      rejectReady(error instanceof Error ? error : new Error(String(error)));
    }
  }

  /** Build the sprite/filter against a texture and stage the shader canvas. */
  function mount(source: HTMLCanvasElement, overlayStyle: Partial<CSSStyleDeclaration>): void {
    texture = PIXI.Texture.from(source);
    const sprite = new PIXI.Sprite(texture);
    sprite.width = stageWidth;
    sprite.height = stageHeight;
    app.stage.addChild(sprite);

    filter = createShaderFilter(config.vertex ?? '', config.fragment, uniforms);
    sprite.filters = [filter];

    Object.assign(app.canvas.style, {
      position: 'absolute',
      pointerEvents: 'none',
      ...overlayStyle,
    });
  }

  function render(timeMs: number): void {
    try {
      if (!appReady || !filter) return;
      config.onFrame?.(timeMs / 1000, uniforms);
      copyUniforms();
      app.render();
      if (!settled) {
        settled = true;
        window.__badgeEffectReady = true;
        resolveReady();
      }
    } catch (error) {
      fail(error);
    }
  }

  // ---- Initialise PIXI app + live-preview source ---------------------------
  if (config.livePreview) {
    // Pin the live DOM into a canvas right away (before image preprocessing
    // changes the DOM) and mount once the GL app is ready. When the
    // experimental API is missing `apply` falls back to element capture.
    mounting = pinLiveSource().then((source) => {
      if (!source || disposed || !appReady) return;
      const liveRect = source.getBoundingClientRect();
      source.style.position = 'absolute';
      source.style.left = '0';
      source.style.top = '0';
      source.style.width = `${liveRect.width}px`;
      source.style.height = `${liveRect.height}px`;
      const parent = source.parentNode;
      if (parent) parent.insertBefore(app.canvas, source.nextSibling);
      mount(source, {
        left: '0',
        top: '0',
        width: `${liveRect.width}px`,
        height: `${liveRect.height}px`,
      });
      render(0);
    });
    mounting.finally(() => {
      mounting = null;
    });
  }

  void (async () => {
    try {
      await app.init({
        width: width,
        height: height,
        backgroundAlpha: 0,
        antialias: true,
        preference: 'webgl',
      } as Parameters<typeof app.init>[0]);
      appReady = true;
    } catch (error) {
      fail(error);
    }
  })();

  /** Stage the shader canvas as an overlay on top of the badge. */
  function stage(canvas: HTMLCanvasElement): void {
    const parent = config.target.parentNode;
    if (parent) {
      parent.insertBefore(app.canvas, config.target.nextSibling);
    }
    const r = config.target.getBoundingClientRect();
    mount(canvas, {
      left: `${r.left + window.scrollX}px`,
      top: `${r.top + window.scrollY}px`,
      width: `${r.width}px`,
      height: `${r.height}px`,
    });
  }

  /** Latest frame requested by the host, so deferred mounts render it. */
  let pendingTimeMs = 0;

  /** Live mode: copy the DOM into a pinned canvas; null if unsupported. */
  async function pinLiveSource(): Promise<HTMLCanvasElement | null> {
    if (!config.livePreview || live) return live?.canvas ?? null;
    live = startLivePreview(config.target);
    if (!live) return null;
    await live.firstPaint;
    if (disposed) return null;
    return live.canvas;
  }

  function apply(timeMs: number, sourceDataUrl?: string): void {
    if (window.__badgeEffectFailed) return;
    pendingTimeMs = timeMs;

    if (filter) {
      render(timeMs);
      return;
    }
    if (!appReady) return;
    if (mounting) return;

    // First frame of a non-live run: wait for the host PNG once so the
    // texture is the real rendered badge, never a mid-animation capture.
    let sourcePromise: Promise<HTMLCanvasElement | null>;
    if (config.livePreview) {
      sourcePromise = pinLiveSource();
    } else {
      sourcePromise = prepareSource(sourceDataUrl);
    }

    mounting = (async () => {
      try {
        const source = (await sourcePromise) ?? rasterizeElement(config.filterTarget ?? config.target);
        if (disposed || !appReady) return;
        stage(source);
        render(pendingTimeMs);
      } catch (error) {
        fail(error);
      } finally {
        mounting = null;
      }
    })();
  }

  // Keep the shared global in sync with whichever controller owns the badge.
  window.__badgeEffectApply = apply;

  return {
    ready,
    apply,
    destroy() {
      disposed = true;
      live?.dispose();
      if (window.__badgeEffectApply === apply) window.__badgeEffectApply = null;
      try {
        app.destroy(true, { children: true });
      } catch {
        /* already gone */
      }
    },
  };
}
