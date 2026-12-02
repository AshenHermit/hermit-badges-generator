/**
 * Generic shader post-processing primitives.
 *
 * Reusable, effect-agnostic browser helpers built on PIXI.js: default shaders,
 * PIXI application/filter factories, and the live-preview capture canvas used
 * as a shader source. Profiles supply their own shader text and parameters.
 */

import * as PIXI from 'pixi.js';
import './types.js';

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

/** A shader uniform value: scalar, vec2 or vec4. */
export type ShaderUniformValue =
  | number
  | [number, number]
  | [number, number, number, number];

/** Create a PIXI Application. */
export function createShaderApp(width: number, height: number): PIXI.Application {
  void width;
  void height;
  return new PIXI.Application();
}

/** Create a PIXI Filter from GLSL vertex/fragment sources and initial uniforms. */
export function createShaderFilter(
  vertex: string,
  fragment: string,
  uniforms: Record<string, ShaderUniformValue> = {},
): PIXI.Filter {
  const filter = new PIXI.Filter({ vertex, fragment } as unknown as ConstructorParameters<typeof PIXI.Filter>[0]);
  const target = (filter as unknown as { uniforms?: Record<string, unknown> }).uniforms;
  if (target) {
    for (const [key, value] of Object.entries(uniforms)) {
      target[key] = value;
    }
  }
  return filter;
}

/**
 * Create an offscreen canvas that mirrors the target element using the
 * experimental `drawElementImage` canvas API. The canvas is stored in
 * `window.__liveBadgeSource` so the effect controller can sample it.
 *
 * Returns the canvas, or `null` when a 2D context is unavailable.
 */
export function startLivePreview(target: HTMLElement): HTMLCanvasElement | null {
  const dpr = window.devicePixelRatio || 1;
  const rect = target.getBoundingClientRect();

  const canvas = document.createElement('canvas');
  canvas.setAttribute('data-badge-live-source', '');
  canvas.style.display = 'block';
  canvas.style.width = `${rect.width}px`;
  canvas.style.height = `${rect.height}px`;
  canvas.width = Math.ceil(rect.width * dpr);
  canvas.height = Math.ceil(rect.height * dpr);

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    console.warn('Live preview: 2D canvas context is unavailable');
    return null;
  }

  window.__liveBadgeSource = canvas;

  function paintFrame() {
    try {
      ctx!.reset();
      ctx!.scale(dpr, dpr);
      (ctx as CanvasRenderingContext2D & {
        drawElementImage(element: Element, x: number, y: number, w: number, h: number): void;
      }).drawElementImage(target, 0, 0, target.offsetWidth, target.offsetHeight);
    } catch (error) {
      console.warn('Live preview paint failed:', error);
    }
  }

  target.parentNode?.insertBefore(canvas, target);
  canvas.appendChild(target);
  paintFrame();

  const animation = () => {
    requestAnimationFrame(animation);
    paintFrame();
  };
  requestAnimationFrame(animation);

  return canvas;
}
