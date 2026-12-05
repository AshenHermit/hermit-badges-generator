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
#version 300 es
precision highp float;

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
#version 300 es
precision highp float;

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
  // fast high-quality hash https://www.shadertoy.com/view/wfVczm
  uint hash(uvec3 key, uint seed) {
      uvec3 k = key;
      k *= 0x27d4eb2fu;
      k ^= k >> 16;
      k *= 0x85ebca77u;
      uint h = seed;
      h ^= k.x;
      h ^= h >> 16;
      h *= 0x9e3779b1u;
      h ^= k.y;
      h ^= h >> 16;
      h *= 0x9e3779b1u;
      h ^= k.z;
      h ^= h >> 16;
      h *= 0x9e3779b1u;
      h ^= h >> 16;
      h *= 0xed5ad4bbu;
      h ^= h >> 16;
      return h;
  }

  // generates a distinct seed for each octave
  // that will behave like a 4th coordinate
  // when mixed into the final hash
  uint hash(uint key, uint seed) {
      uint k = key;
      k *= 0x27d4eb2fu;
      k ^= k >> 16;
      k *= 0x85ebca77u;
      uint h = seed;
      h ^= k;
      h ^= h >> 16;
      h *= 0x9e3779b1u;
      return h;
  }

  vec3 gradient(uint h) {
      const vec3 gradients[12] = vec3[12](
          vec3(1, 1, 0), vec3(-1, 1, 0), vec3(1, -1, 0), vec3(-1, -1, 0),
          vec3(1, 0, 1), vec3(-1, 0, 1), vec3(1, 0, -1), vec3(-1, 0, -1),
          vec3(0, 1, 1), vec3(0, -1, 1), vec3(0, 1, -1), vec3(0, -1, -1)
      );
      return gradients[int(h % 12u)];
  }

  float interpolate(float value1, float value2, float value3, float value4, float value5, float value6, float value7, float value8, vec3 t) {
      return mix(
          mix(mix(value1, value2, t.x), mix(value3, value4, t.x), t.y),
          mix(mix(value5, value6, t.x), mix(value7, value8, t.x), t.y),
          t.z
      );
  }

  vec3 fade(vec3 t) {
      // 6t^5 - 15t^4 + 10t^3
	return t * t * t * (t * (t * 6.0 - 15.0) + 10.0);
  }

  float perlinNoise2(vec3 position, uint seed) {
      vec3 floorPosition = floor(position);
      vec3 fractPosition = position - floorPosition;
      uvec3 cellCoordinates = uvec3(ivec3(floorPosition));
      float value1 = dot(gradient(hash(cellCoordinates, seed)), fractPosition);
      float value2 = dot(gradient(hash(cellCoordinates + uvec3(1, 0, 0), seed)), fractPosition - vec3(1, 0, 0));
      float value3 = dot(gradient(hash(cellCoordinates + uvec3(0, 1, 0), seed)), fractPosition - vec3(0, 1, 0));
      float value4 = dot(gradient(hash(cellCoordinates + uvec3(1, 1, 0), seed)), fractPosition - vec3(1, 1, 0));
      float value5 = dot(gradient(hash(cellCoordinates + uvec3(0, 0, 1), seed)), fractPosition - vec3(0, 0, 1));
      float value6 = dot(gradient(hash(cellCoordinates + uvec3(1, 0, 1), seed)), fractPosition - vec3(1, 0, 1));
      float value7 = dot(gradient(hash(cellCoordinates + uvec3(0, 1, 1), seed)), fractPosition - vec3(0, 1, 1));
      float value8 = dot(gradient(hash(cellCoordinates + uvec3(1, 1, 1), seed)), fractPosition - vec3(1, 1, 1));
      return interpolate(value1, value2, value3, value4, value5, value6, value7, value8, fade(fractPosition));
  }

  float perlinNoise(vec3 position, int octaveCount, float persistence, float lacunarity, uint seed) {
      float value = 0.0;
      float amplitude = 1.0;
      for (int i = 0; i < octaveCount; i++) {
          uint s = hash(uint(i), seed);
          value += perlinNoise2(position, s) * amplitude;
          amplitude *= persistence;
          position *= lacunarity;
      }
      return value;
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

  const canvas = document.createElement('canvas');
  canvas.setAttribute('data-badge-live-source', '');
  canvas.setAttribute('content', 'drawable');
  canvas.setAttribute('layoutsubtree', '');
  canvas.style.display = 'block';
  canvas.style.width = `${target.offsetWidth}px`;
  canvas.style.height = `${target.offsetHeight}px`;
  canvas.width = Math.ceil(target.offsetWidth * dpr);
  canvas.height = Math.ceil(target.offsetHeight * dpr);

  const ctx = canvas.getContext('2d') as DrawableContext | null;
  if (!ctx) {
    console.warn('Live preview: 2D canvas context is unavailable');
    return null;
  }
  const drawableCanvas = canvas as DrawableCanvas;

  window.__liveBadgeSource = canvas;

  let resolveFirstPaint: (() => void) | null = null;
  let rejectFirstPaint: ((error: unknown) => void) | null = null;
  const firstPaint = new Promise<void>((resolve, reject) => {
    resolveFirstPaint = resolve;
    rejectFirstPaint = reject;
  });

  /** Failure counter for transient `No cached paint record` errors. */
  let failures = 0;
  let disposed = false;

  const onPaint = () => {
    // `drawElementImage` may report success while the drawable subtree is still
    // unsized (e.g. during font loading), which yields an empty capture. Skip
    // notifying the shader until the mirror has a real size, then repaint.
    const width = target.offsetWidth;
    const height = target.offsetHeight;
    if (!width || !height) {
      if (!disposed) drawableCanvas.requestPaint?.();
      return;
    }
    try {
      ctx.reset();
      ctx.scale(dpr, dpr);
      (ctx as DrawableContext).drawElementImage(target, 0, 0, width, height);
      failures = 0;
      if (resolveFirstPaint) {
        const resolve = resolveFirstPaint;
        resolveFirstPaint = null;
        rejectFirstPaint = null;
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
      if (rejectFirstPaint) {
        const reject = rejectFirstPaint;
        resolveFirstPaint = null;
        rejectFirstPaint = null;
        reject(error);
        return;
      }
      // A persistent failure after the first paint can no longer be reported
      // through `firstPaint`. Fall back to the plain DOM so the badge stays
      // usable instead of leaving an empty canvas in front of it.
      dispose();
      options.onUpdate?.();
    }
  };

  parent.insertBefore(canvas, target);
  canvas.appendChild(target);
  target.setAttribute('drawable', '');

  /** Size the mirror canvas to the badge box (CSS and backing pixels). */
  const syncCanvasSize = (): void => {
    // Match the badge's integer layout box; a fractional bounding rect makes
    // the mirror one CSS pixel off from `offsetWidth`/`offsetHeight`.
    const width = target.offsetWidth;
    const height = target.offsetHeight;
    if (!width || !height) return;
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    canvas.width = Math.ceil(width * dpr);
    canvas.height = Math.ceil(height * dpr);
  };

  // `drawElementImage` throws `No cached paint record` when it captures the
  // element before the browser has laid it out inside the drawable canvas.
  // Keep requesting paints (with a fresh size) until the first capture lands.
  let paintAttempts = 0;
  const requestPaint = (): void => {
    if (disposed) return;
    paintAttempts += 1;
    syncCanvasSize();
    drawableCanvas.requestPaint?.();
  };

  // Poll the badge size until it is measurable (fonts/images may still load),
  // then start the throttled repaint loop. Capturing a 0x0 target produces an
  // empty texture even though `drawElementImage` does not throw.
  let rafId = 0;
  let activeFrames = 0;
  let lastPaintTime = 0;
  let observed = false;
  const schedulePaint = (now: number) => {
    if (disposed) return;
    activeFrames += 1;
    if (activeFrames >= 3 && now - lastPaintTime >= 500) {
      lastPaintTime = now;
      requestPaint();
    }
    rafId = requestAnimationFrame(schedulePaint);
  };
  const startLoop = (): void => {
    if (rafId) return;
    activeFrames = 0;
    lastPaintTime = performance.now();
    rafId = requestAnimationFrame(schedulePaint);
  };
  const maybeStart = (): void => {
    if (observed || disposed) return;
    if (!target.offsetWidth || !target.offsetHeight) return;
    observed = true;
    resizeObserver.observe(target);
    drawableCanvas.onpaint = onPaint;
    requestPaint();
    startLoop();
  };

  // Track badge resizes (borderBoxSize mirrors the 0.3.0 implementation).
  const resizeObserver = new ResizeObserver((entries) => {
    const entry = entries[0];
    if (!entry) return;
    const box = entry.borderBoxSize?.[0];
    const width = target.offsetWidth || box?.inlineSize || 0;
    const height = target.offsetHeight || box?.blockSize || 0;
    if (!width || !height) return;
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    canvas.width = Math.ceil(width * dpr);
    canvas.height = Math.ceil(height * dpr);
    // The canvas was just cleared by the resize; repaint instead of handing an
    // empty texture to the shader.
    requestPaint();
  });
  // Fonts and images can settle after the client script runs; keep polling
  // until the badge has a measurable box, then start observing it.
  const pollId = window.setInterval(maybeStart, 100);
  setTimeout(() => window.clearInterval(pollId), 15000);

  function dispose(): void {
    if (disposed) return;
    disposed = true;
    window.clearInterval(pollId);
    cancelAnimationFrame(rafId);
    resizeObserver.disconnect();
    drawableCanvas.onpaint = null;
    if (target.parentNode === canvas && canvas.parentNode) {
      canvas.parentNode.insertBefore(target, canvas);
    }
    target.removeAttribute('drawable');
    canvas.remove();
    if (window.__liveBadgeSource === canvas) window.__liveBadgeSource = null;
  }

  return { canvas, firstPaint, dispose };
}
