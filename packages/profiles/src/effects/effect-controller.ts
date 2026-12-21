/**
 * Generic shader post-processing controller.
 *
 * Owns the PIXI application, texture/sprite/filter wiring, the live-preview
 * source canvas and the render path. Effect-agnostic: profiles provide the
 * shader text, initial uniforms and an `onFrame` callback that mutates their
 * own uniforms based on time.
 *
 * Two texture modes:
 * - `livePreview`: the target is mirrored into a drawable canvas and sampled
 *   live (used inside the frontend iframe preview).
 * - default: the host passes a PNG data URL of the rendered badge on the first
 *   `setBadgeTime` call; it becomes the shader texture (used for GIF export).
 *
 * Sizing follows the known-good 0.3.0 implementation: the PIXI app is created
 * with the *source image's* natural dimensions, the source is rasterized onto
 * a 2x backing canvas, the sprite uses the source dimensions, and the shader
 * canvas fills its container with `width/height: 100%`. Mixing target rect
 * dimensions with source dimensions stretches/crops the animated badge.
 */

import * as PIXI from 'pixi.js';
import {
  createShaderApp,
  createShaderFilter,
  startLivePreview,
  type LivePreviewHandle,
  type ShaderFilterHandle,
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
  /** Name of the PIXI v8 resource group that carries the custom uniforms. */
  uniformGroupName?: string;
  /** Mirror `target` into `__liveBadgeSource` and sample from it. */
  livePreview?: boolean;
  /**
   * Rasterization source used when no PNG data URL is provided. Defaults to
   * `target`. Use it to capture a child element while a CSS filter such as
   * `hue-rotate` is applied to the outer badge container.
   */
  filterTarget?: HTMLElement;
  /** Called each applied frame with elapsed seconds and the live uniform bag. */
  onFrame?: (timeSeconds: number, uniforms: Record<string, ShaderUniformValue>) => void;
};

export type ShaderEffectHandle = {
  readonly ready: Promise<void>;
  /** Frame pipeline order; shader must sample after CSS writes. */
  frameOrder?: number;
  /** Render one frame at the given animation time (ms). */
  apply(timeMs: number, sourceDataUrl?: string, sourceDataUrls?: string[]): void;
  /** Tear down the app and detach the host hook. */
  destroy(): void;
};

type ShaderSource = {
  canvas: HTMLCanvasElement;
  width: number;
  height: number;
};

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
 * Draw an already-loaded image onto a 2x canvas. The 2x backing store matches
 * the 0.3.0 reference: PIXI's filter samples the full source while the sprite
 * is sized to the image's natural dimensions.
 */
function rasterize(image: HTMLImageElement): ShaderSource {
  const width = image.naturalWidth;
  const height = image.naturalHeight;
  const canvas = document.createElement('canvas');
  canvas.width = width * 2;
  canvas.height = height * 2;
  const ctx =
    canvas.getContext('2d') ??
    (() => {
      throw new Error('2d context unavailable for badge texture');
    })();
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  return { canvas, width, height };
}

/** Load the host PNG (if any) into a shader source. */
function prepareSource(sourceDataUrl?: string): Promise<ShaderSource | null> {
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
 * The PIXI app is created lazily on the first frame, once the source image is
 * known, so the renderer dimensions always match the texture.
 */
export function startShaderEffect(config: ShaderEffectConfig): ShaderEffectHandle {
  const uniforms: Record<string, ShaderUniformValue> = { ...(config.uniforms ?? {}) };
  const groupName = config.uniformGroupName ?? 'effectUniforms';

  let settled = false;
  let resolveReady: () => void = () => {};
  let rejectReady: (error: Error) => void = () => {};
  const ready = new Promise<void>((resolve, reject) => {
    resolveReady = resolve;
    rejectReady = reject;
  });
  ready.catch(() => {});

  const app = createShaderApp(1, 1);
  let appInited = false;
  let texture: PIXI.Texture | null = null;
  let sprite: PIXI.Sprite | null = null;
  let liveUniforms: Record<string, ShaderUniformValue> | null = null;
  let filter: PIXI.Filter | null = null;
  let live: LivePreviewHandle | null = null;
  let disposed = false;
  /** Most recent animation time, reused when the live DOM repaints. */
  let lastTimeMs = 0;
  /** In-flight first mount (live pin or PNG source); frames wait for it. */
  let mounting: Promise<void> | null = null;
  /** The live mirror repainted since the last successful texture upload. */
  let liveDirty = false;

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

  /** Create the PIXI renderer at the source dimensions (0.3.0 scheme). */
  async function ensureApp(width: number, height: number): Promise<void> {
    if (appInited) return;
    await app.init({
      width,
      height,
      backgroundAlpha: 0,
      antialias: true,
      preference: 'webgl',
    } as Parameters<typeof app.init>[0]);
    appInited = true;
  }

  /** Build the sprite/filter against a source and stage the shader canvas. */
  function mount(source: ShaderSource, overlayStyle: Partial<CSSStyleDeclaration>): void {
    texture = PIXI.Texture.from(source.canvas);
    sprite = new PIXI.Sprite(texture);
    sprite.width = source.width;
    sprite.height = source.height;
    app.stage.addChild(sprite);

    const handle: ShaderFilterHandle = createShaderFilter(
      config.vertex ?? '',
      config.fragment,
      uniforms,
      groupName,
    );
    filter = handle.filter;
    liveUniforms = handle.uniforms;
    sprite.filters = [filter];

    Object.assign(app.canvas.style, {
      position: 'absolute',
      left: '0',
      top: '0',
      pointerEvents: 'none',
      display: 'none',
      ...overlayStyle,
    });
  }

  /** Hide the original badge children so only the shader canvas is visible. */
  function hideBadgeChildren(): void {
    for (const child of Array.from(config.target.children ?? [])) {
      if (child !== app.canvas) {
        (child as HTMLElement).style.visibility = 'hidden';
      }
    }
  }

  /** Replace the shader texture with a fresh PNG source (per-frame updates). */
  async function replaceSource(sourceDataUrl: string): Promise<void> {
    const source = await prepareSource(sourceDataUrl);
    if (!source || !sprite || !appInited || disposed) return;
    const next = PIXI.Texture.from(source.canvas);
    const previous = texture;
    sprite.texture = next;
    sprite.width = source.width;
    sprite.height = source.height;
    texture = next;
    previous?.destroy(true);
  }

  function render(timeMs: number): void {
    try {
      lastTimeMs = timeMs;
      if (!appInited || !filter || !liveUniforms) return;
      if (liveDirty) tryLiveUpdate();
      config.onFrame?.(timeMs / 1000, liveUniforms);
      app.render();
      app.canvas.style.display = 'block';
      if (config.livePreview) {
        // Hide the drawable source canvas (which contains the original badge)
        // and show the sibling shader canvas, matching the 0.3.0 live path.
        if (live?.canvas) live.canvas.style.opacity = '0';
      } else {
        hideBadgeChildren();
      }
      if (!settled) {
        settled = true;
        window.__badgeEffectReady = true;
        resolveReady();
      }
    } catch (error) {
      fail(error);
    }
  }

  /** Stage the shader canvas as an overlay on top of the badge. */
  function stage(source: ShaderSource, liveMode: boolean): void {
    if (!liveMode) {
      // Place the canvas inside the badge so screenshots of .github-badge
      // capture the shader output. The badge must establish a positioning
      // context so the absolutely-positioned canvas doesn't stretch outside it.
      const pos = getComputedStyle(config.target).position;
      if (pos !== 'relative' && pos !== 'absolute' && pos !== 'fixed') {
        config.target.style.position = 'relative';
      }
      config.target.appendChild(app.canvas);
      mount(source, { width: '100%', height: '100%' });
      return;
    }

    // Live mode: the drawable source canvas now hosts the badge. Put the
    // shader canvas directly after it and cover it exactly, as in 0.3.0.
    const liveCanvas = live?.canvas;
    const parent = liveCanvas?.parentNode;
    const rect = liveCanvas?.getBoundingClientRect();
    const overlayStyle: Partial<CSSStyleDeclaration> = {
      width: `${source.width}px`,
      height: `${source.height}px`,
      display: 'block',
    };
    if (liveCanvas && parent && rect) {
      // Live preview hosts query the shader canvas by this attribute.
      app.canvas.setAttribute?.('data-badge-live-shader', '');
      Object.assign(app.canvas.style, {
        left: `${rect.left + window.scrollX}px`,
        top: `${rect.top + window.scrollY}px`,
      });
      parent.insertBefore(app.canvas, liveCanvas.nextSibling);
    }
    mount(source, overlayStyle);
  }

  /** Latest frame requested by the host, so deferred mounts render it. */
  let pendingTimeMs = 0;

  /** Refresh the live texture and re-render the shader on every DOM paint. */
  function updateLiveRender(): void {
    if (!live || disposed) return;
    // A repaint invalidates the paint record; the next capture may land before
    // the browser caches it, so hold the last good texture until one succeeds.
    liveDirty = true;
    tryLiveUpdate();
  }

  /** Re-render from the live texture only when the last capture succeeded. */
  function tryLiveUpdate(): void {
    if (!live || disposed || !liveDirty) return;
    const rect = live.canvas.getBoundingClientRect();
    const width = Math.max(1, Math.round(rect.width));
    const height = Math.max(1, Math.round(rect.height));
    if (appInited && sprite && (sprite.width !== width || sprite.height !== height)) {
      app.renderer.resize(width, height);
      sprite.width = width;
      sprite.height = height;
      app.canvas.style.width = `${width}px`;
      app.canvas.style.height = `${height}px`;
    }
    try {
      if (texture?.source && typeof texture.source.update === 'function') {
        texture.source.update();
      }
    } catch {
      // `No cached paint record` right after requestPaint; retry on the next
      // successful `onUpdate` instead of uploading a blank texture.
      return;
    }
    liveDirty = false;
    render(lastTimeMs);
  }

  /** Live mode: copy the DOM into a pinned canvas; null if unsupported. */
  async function pinLiveSource(): Promise<ShaderSource | null> {
    if (!config.livePreview || live) {
      if (!live) return null;
    } else {
      live = startLivePreview(config.target, { onUpdate: updateLiveRender });
      if (!live) return null;
      try {
        await live.firstPaint;
      } catch (error) {
        // A failed first capture must not leave the source canvas wrapped
        // around the badge: fall back to the plain DOM before reporting it.
        live.dispose();
        live = null;
        throw error;
      }
      if (disposed) return null;
      // 0.3.0 exposed this so hosts can drive live frames synchronously.
      (window as unknown as { __liveBadgeRender?: (t: number) => void }).__liveBadgeRender = (
        t: number,
      ) => render(t);
    }
    // The badge may still be reflowing while its client initializes, so size
    // the mirror from the DOM target's integer layout box instead of a
    // fractional bounding rect; the mirror is already styled to those dims.
    const rect = config.target.getBoundingClientRect();
    const width = config.target.offsetWidth || Math.max(1, Math.round(rect.width));
    const height = config.target.offsetHeight || Math.max(1, Math.round(rect.height));
    return { canvas: live.canvas, width, height };
  }

  function apply(timeMs: number, sourceDataUrl?: string): void {
    if (window.__badgeEffectFailed) return;
    pendingTimeMs = timeMs;

    if (filter) {
      // Live mode owns its texture through the DOM mirror; only generated
      // frames replace the texture from a supplied PNG source.
      if (sourceDataUrl && !config.livePreview) {
        void replaceSource(sourceDataUrl).then(() => render(lastTimeMs));
      }
      render(timeMs);
      return;
    }
    if (mounting) return;

    // Generate mode has no DOM capture of its own: wait for the host to send
    // the PNG source instead of rasterizing (drawElementImage needs a drawable
    // canvas the badge DOM does not have).
    if (!config.livePreview && !sourceDataUrl) return;

    mounting = (async () => {
      try {
        let source: ShaderSource | null;
        if (config.livePreview) {
          source = await pinLiveSource();
        } else {
          source = await prepareSource(sourceDataUrl);
        }
        if (disposed || !source) return;
        await ensureApp(source.width, source.height);
        stage(source, config.livePreview === true);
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

  // Live mode has no host PNG: start the first frame immediately so `ready`
  // resolves and the shader overlay appears without waiting for a tick.
  if (config.livePreview) apply(0);

  return {
    ready,
    frameOrder: 1,
    apply,
    destroy() {
      disposed = true;
      live?.dispose();
      if (window.__badgeEffectApply === apply) window.__badgeEffectApply = null;
      const w = window as unknown as { __liveBadgeRender?: (t: number) => void };
      if (typeof w.__liveBadgeRender === 'function') w.__liveBadgeRender = undefined;
      if (appInited) void app.destroy(true, { children: true });
    },
  };
}
