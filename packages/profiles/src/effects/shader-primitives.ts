/**
 * Generic shader post-processing primitives.
 *
 * Reusable, effect-agnostic browser helpers built on PIXI.js: default shaders,
 * PIXI application/filter factories, and the live-preview capture canvas used
 * as a shader source. Profiles supply their own shader text and parameters.
 */

import * as PIXI from 'pixi.js';
import './types.js';

/** A 3x3 matrix value usable as a shader uniform. */
export type Mat3 = [number, number, number, number, number, number, number, number, number];

/** Default vertex shader pass-through. */
export const defaultVertex = `
attribute vec2 aVertexPosition;
attribute vec2 aTextureCoord;

uniform mat3 projectionMatrix;

varying vec2 vTextureCoord;

void main(void) {
  gl_Position = vec4((projectionMatrix * vec3(aVertexPosition, 1.0)).xy, 0.0, 1.0);
  vTextureCoord = aTextureCoord;
}
`;

/** Default fragment shader pass-through. */
export const defaultFragment = `
varying vec2 vTextureCoord;
uniform sampler2D uSampler;

void main(void) {
  gl_FragColor = texture2D(uSampler, vTextureCoord);
}
`;

/** A shader uniform value: scalar, vec2, mat3 or vec4. */
export type ShaderUniformValue =
  | number
  | [number, number]
  | Mat3
  | [number, number, number, number];

/** Create a PIXI Application. */
export function createShaderApp(width: number, height: number): PIXI.Application {
  void width;
  void height;
  return new PIXI.Application();
}

/** A PIXI v8 filter plus the live uniform bag used by its resource group. */
export type ShaderFilterHandle = {
  filter: PIXI.Filter;
  /** Live values in the filter's uniform group; mutate these each frame. */
  uniforms: Record<string, ShaderUniformValue>;
};

/** Map a uniform value to its PIXI v8 WGSL/GLSL type string. */
function uniformType(value: ShaderUniformValue): string {
  if (typeof value === 'number') return 'f32';
  if (Array.isArray(value)) {
    if (value.length === 2) return 'vec2<f32>';
    if (value.length === 4) return 'vec4<f32>';
    if (value.length === 9) return 'mat3x3<f32>';
  }
  return 'f32';
}

/**
 * Create a PIXI v8 Filter from GLSL ES 3.0 sources and initial uniforms.
 *
 * PIXI v8 binds custom uniforms through a named resource group (not the old
 * `filter.uniforms` object), so we build the group here and hand back its live
 * uniform bag for per-frame updates.
 */
export function createShaderFilter(
  vertex: string,
  fragment: string,
  initialUniforms: Record<string, ShaderUniformValue> = {},
  groupName = 'effectUniforms',
): ShaderFilterHandle {
  const group: Record<string, { value: ShaderUniformValue; type: string }> = {};
  for (const [key, value] of Object.entries(initialUniforms)) {
    group[key] = {
      value: Array.isArray(value) ? ([...value] as ShaderUniformValue) : value,
      type: uniformType(value),
    };
  }
  const filter = PIXI.Filter.from({
    gl: { vertex, fragment },
    resources: { [groupName]: group },
  } as Parameters<typeof PIXI.Filter.from>[0]);
  const resources = (filter as unknown as {
    resources: Record<string, { uniforms: Record<string, ShaderUniformValue> }>;
  }).resources;
  const uniforms = resources[groupName]?.uniforms ?? {};
  return { filter, uniforms };
}

/**
 * Build a pass-through fragment shader plus a `uHueMatrix` mat3 uniform that
 * rotates hue. Use `hueRotationMatrix()` for the uniform value each frame.
 */
export function hueRotationShader(): { fragment: string; uniforms: Record<string, ShaderUniformValue> } {
  return {
    fragment: `
varying vec2 vTextureCoord;
uniform sampler2D uSampler;
uniform mat3 uHueMatrix;

void main(void) {
  vec4 color = texture2D(uSampler, vTextureCoord);
  vec3 rgb = uHueMatrix * color.rgb;
  gl_FragColor = vec4(rgb, color.a);
}
`,
    uniforms: { uHueMatrix: [1, 0, 0, 0, 1, 0, 0, 0, 1] as Mat3 },
  };
}

/** Build a 3x3 hue-rotation matrix (row-major, CSS filter formula). */
export function hueRotationMatrix(degrees: number): Mat3 {
  const radians = (degrees * Math.PI) / 180;
  const cos = Math.cos(radians);
  const sin = Math.sin(radians);  return [
    0.213 + cos * 0.787 - sin * 0.213,
    0.715 - cos * 0.715 - sin * 0.715,
    0.072 - cos * 0.072 + sin * 0.928,
    0.213 - cos * 0.213 + sin * 0.143,
    0.715 + cos * 0.285 + sin * 0.14,
    0.072 - cos * 0.072 - sin * 0.283,
    0.213 - cos * 0.213 - sin * 0.787,
    0.715 - cos * 0.715 + sin * 0.715,
    0.072 + cos * 0.928 + sin * 0.072,
  ];
}

/**
 * Generic 2D gradient (Perlin) noise for profile fragment shaders.
 *
 * Interpolate this into a GLSL ES 3.0 shader that needs smooth, tileable-ish
 * noise. `perlinNoise` maps the signed gradient result into [0, 1] so callers
 * can use it like the old value-noise helpers.
 */
export const perlinNoiseGlsl = `
vec2 perlinFade(vec2 t) {
    return t * t * t * (t * (t * 6.0 - 15.0) + 10.0);
}

vec2 perlinGrad(vec2 p) {
    float angle = fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123) * 6.28318530718;
    return vec2(cos(angle), sin(angle));
}

float perlinNoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);

    float a = dot(perlinGrad(i), f);
    float b = dot(perlinGrad(i + vec2(1.0, 0.0)), f - vec2(1.0, 0.0));
    float c = dot(perlinGrad(i + vec2(0.0, 1.0)), f - vec2(0.0, 1.0));
    float d = dot(perlinGrad(i + vec2(1.0, 1.0)), f - vec2(1.0, 1.0));

    vec2 u = perlinFade(f);
    return 0.5 + 0.5 * mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}
`;

/**
 * Live-preview capture handle: a `<canvas>` that hosts and rasterizes the
 * target element via the experimental `drawElementImage` API.
 */
export type LivePreviewHandle = {
  /** Canvas that receives the target's pixels; use as the shader texture. */
  canvas: HTMLCanvasElement;
  /** Resolves after the first successful paint. */
  firstPaint: Promise<void>;
  /** Remove the canvas and restore the target to its original position. */
  dispose(): void;
};

/** Options for {@link startLivePreview}. */
export type LivePreviewOptions = {
  /**
   * Called after every successful paint (including the first) so the shader
   * texture can be refreshed and re-rendered against the live DOM.
   */
  onUpdate?: () => void;
};

type DrawableCanvas = HTMLCanvasElement & {
  requestPaint?: () => void;
  onpaint?: (() => void) | null;
};

type DrawableContext = CanvasRenderingContext2D & {
  drawElementImage(
    element: Element,
    x: number,
    y: number,
    w: number,
    h: number,
  ): void;
};

/**
 * Mirror `target` into a drawable `<canvas>` for live (in-browser) preview.
 *
 * Moves `target` inside a canvas tagged `content="drawable"` + `layoutsubtree`
 * and marks it `drawable`, then repaints on every `onpaint` so the shader can
 * sample the live DOM. The caller is responsible for showing/hiding the DOM
 * children so the shader canvas can overlay them.
 *
 * Returns `null` when a 2D context is unavailable or the API is unsupported.
 * The canvas is stored in `window.__liveBadgeSource`.
 */
export function startLivePreview(
  target: HTMLElement,
  options: LivePreviewOptions = {},
): LivePreviewHandle | null {
  const parent = target.parentNode;
  if (!parent) return null;
  const proto = CanvasRenderingContext2D.prototype as unknown as DrawableContext;
  if (typeof proto.drawElementImage !== 'function') {
    console.warn('Live preview unavailable: drawElementImage is not supported');
    return null;
  }

  const dpr = window.devicePixelRatio || 1;
  const rect = target.getBoundingClientRect();

  const canvas = document.createElement('canvas');
  canvas.setAttribute('data-badge-live-source', '');
  canvas.setAttribute('content', 'drawable');
  canvas.setAttribute('layoutsubtree', '');
  canvas.style.display = 'block';
  canvas.style.width = `${rect.width}px`;
  canvas.style.height = `${rect.height}px`;
  canvas.width = Math.ceil(rect.width * dpr);
  canvas.height = Math.ceil(rect.height * dpr);

  const ctx = canvas.getContext('2d') as DrawableContext | null;
  if (!ctx) {
    console.warn('Live preview: 2D canvas context is unavailable');
    return null;
  }
  const drawableCanvas = canvas as DrawableCanvas;

  window.__liveBadgeSource = canvas;

  let resolveFirstPaint: (() => void) | null = null;
  const firstPaint = new Promise<void>((resolve) => {
    resolveFirstPaint = resolve;
  });

  /** Failure counter for transient `No cached paint record` errors. */
  let failures = 0;
  let disposed = false;

  const onPaint = () => {
    try {
      ctx.reset();
      ctx.scale(dpr, dpr);
      (ctx as DrawableContext).drawElementImage(
        target,
        0,
        0,
        target.offsetWidth,
        target.offsetHeight,
      );
      failures = 0;
      if (resolveFirstPaint) {
        const resolve = resolveFirstPaint;
        resolveFirstPaint = null;
        resolve();
      }
      options.onUpdate?.();
    } catch (error) {
      failures += 1;
      // Chromium sometimes paints before its cached paint record is ready.
      // Retry instead of rejecting; a real failure is eventually reported by
      // the first-paint timeout or a persistent error.
      if (
        error instanceof Error &&
        /no cached paint record/i.test(error.message)
      ) {
        if (!disposed) drawableCanvas.requestPaint?.();
        return;
      }
      console.warn('Live preview paint failed:', error);
    }
  };

  parent.insertBefore(canvas, target);
  canvas.appendChild(target);
  target.setAttribute('drawable', '');
  drawableCanvas.onpaint = onPaint;
  drawableCanvas.requestPaint?.();

  // Keep repainting the live DOM (0.3.0 used a ~500ms throttle after the first
  // few frames). `onpaint` refreshes the canvas the shader samples.
  let activeFrames = 0;
  let lastPaintTime = 0;
  let rafId = 0;
  const schedulePaint = (now: number) => {
    if (disposed) return;
    activeFrames += 1;
    if (activeFrames >= 3 && now - lastPaintTime >= 500) {
      lastPaintTime = now;
      drawableCanvas.requestPaint?.();
    }
    rafId = requestAnimationFrame(schedulePaint);
  };
  rafId = requestAnimationFrame(schedulePaint);

  // Track badge resizes (borderBoxSize mirrors the 0.3.0 implementation).
  const resizeObserver = new ResizeObserver((entries) => {
    const entry = entries[0];
    if (!entry) return;
    const box = entry.borderBoxSize?.[0];
    const width = box ? box.inlineSize : target.getBoundingClientRect().width;
    const height = box ? box.blockSize : target.getBoundingClientRect().height;
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    canvas.width = Math.ceil(width * dpr);
    canvas.height = Math.ceil(height * dpr);
    options.onUpdate?.();
  });
  resizeObserver.observe(target);

  return {
    canvas,
    firstPaint,
    dispose() {
      disposed = true;
      cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      drawableCanvas.onpaint = null;
      if (target.parentNode === canvas && canvas.parentNode) {
        canvas.parentNode.insertBefore(target, canvas);
      }
      target.removeAttribute('drawable');
      canvas.remove();
      if (window.__liveBadgeSource === canvas) window.__liveBadgeSource = null;
    },
  };
}
