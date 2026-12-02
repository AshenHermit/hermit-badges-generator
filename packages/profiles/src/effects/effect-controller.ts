/**
 * Generic shader post-processing controller.
 *
 * Owns the PIXI application, DPR sizing, texture/sprite/filter wiring, the
 * live-preview source canvas and the render path. Effect-agnostic: profiles
 * provide the shader text, initial uniforms and an `onFrame` callback that
 * mutates their own uniforms based on time.
 */

import * as PIXI from 'pixi.js';
import {
  createShaderApp,
  createShaderFilter,
  startLivePreview,
  type ShaderUniformValue,
} from './shader-primitives.js';
import './types.js';

export type ShaderEffectConfig = {
  /** Element to render into (hosted inside / mirrored). */
  target: HTMLElement;
  /** Vertex shader source; defaults to a pass-through in the filter factory. */
  vertex?: string;
  /** Fragment shader source. */
  fragment: string;
  /** Initial uniform values; `onFrame` may mutate this same record. */
  uniforms?: Record<string, ShaderUniformValue>;
  /** Mirror `target` into `__liveBadgeSource` and sample from it. */
  livePreview?: boolean;
  /** Called each applied frame with elapsed seconds and the live uniform bag. */
  onFrame?: (timeSeconds: number, uniforms: Record<string, ShaderUniformValue>) => void;
};

export type ShaderEffectHandle = {
  readonly ready: Promise<void>;
  /** Render one frame at the given animation time (ms). */
  apply(timeMs: number): void;
  /** Tear down the app and detach the host hook. */
  destroy(): void;
};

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

  const app = createShaderApp(width, height);
  const initPromise = app.init({
    width,
    height,
    backgroundAlpha: 0,
    antialias: true,
    preference: 'webgl',
  } as Parameters<typeof app.init>[0]);

  const source = config.livePreview
    ? startLivePreview(config.target)
    : window.__liveBadgeSource;

  const texture = PIXI.Texture.from(source as unknown as HTMLCanvasElement);
  const sprite = new PIXI.Sprite(texture);
  app.stage.addChild(sprite);

  const filter = createShaderFilter(
    config.vertex ?? '',
    config.fragment,
    uniforms,
  );
  sprite.filters = [filter];

  // Host the canvas around the target so output overlays it.
  config.target.parentNode?.insertBefore(app.canvas, config.target);
  app.canvas.appendChild(config.target);

  let settled = false;
  let resolveReady: () => void = () => {};
  let rejectReady: (error: Error) => void = () => {};
  const ready = new Promise<void>((resolve, reject) => {
    resolveReady = resolve;
    rejectReady = reject;
  });
  // Avoid unhandled-rejection noise when the caller ignores `ready`.
  ready.catch(() => {});

  function copyUniforms(): void {
    const target = (filter as unknown as { uniforms?: Record<string, unknown> }).uniforms;
    if (!target) return;
    for (const [key, value] of Object.entries(uniforms)) {
      target[key] = value;
    }
  }

  function fail(error: unknown): void {
    window.__badgeEffectFailed = true;
    window.__badgeEffectReady = false;
    window.__badgeEffectApply = null;
    if (!settled) {
      settled = true;
      rejectReady(error instanceof Error ? error : new Error(String(error)));
    }
  }

  function apply(timeMs: number): void {
    if (window.__badgeEffectFailed) return;
    try {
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

  window.__badgeEffectApply = apply;

  // Render an initial frame once the app is initialized so `ready` settles
  // without requiring the host to call `apply` first.
  Promise.resolve(initPromise as Promise<void> | undefined)
    .catch(() => undefined)
    .then(() => apply(0));

  return {
    ready,
    apply,
    destroy() {
      if (window.__badgeEffectApply === apply) window.__badgeEffectApply = null;
      app.destroy();
    },
  };
}
