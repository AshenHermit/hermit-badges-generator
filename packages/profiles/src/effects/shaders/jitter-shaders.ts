/**
 * Jitter effect GLSL and default shader parameters.
 *
 * Perlin-noise jitter: the fragment shader samples the badge texture with
 * a pseudorandom offset that drifts over time, producing a shaky, hand-drawn
 * look. Noise comes from the shared `perlinNoiseGlsl` snippet.
 * Written for PIXI v8 (GLSL ES 3.0): uses `uInputSize.zw` for the
 * pixel-to-UV conversion and PIXI's built-in `filterVertexPosition` helpers.
 *
 * Uniforms live in a named resource group (`jitterUniforms`) so PIXI can bind
 * them as a uniform block; see `createShaderFilter` in shader-primitives.
 */

import { perlinNoiseGlsl } from '../shader-primitives.js';

/** PIXI v8 filter vertex shader (GLSL ES 3.0, built-in filter helpers). */
export const jitterVertex = `
#version 300 es
in vec2 aPosition;
out vec2 vTextureCoord;

uniform vec4 uInputSize;
uniform vec4 uOutputFrame;
uniform vec4 uOutputTexture;

vec4 filterVertexPosition(void)
{
    vec2 position = aPosition * uOutputFrame.zw + uOutputFrame.xy;
    position.x = position.x * (2.0 / uOutputTexture.x) - 1.0;
    position.y = position.y * (2.0 * uOutputTexture.z / uOutputTexture.y) - uOutputTexture.z;
    return vec4(position, 0.0, 1.0);
}

vec2 filterTextureCoord(void)
{
    return aPosition * (uOutputFrame.zw * uInputSize.zw);
}

void main(void)
{
    gl_Position = filterVertexPosition();
    vTextureCoord = filterTextureCoord();
}
`;

/**
 * Godot-style noise jitter fragment shader (PIXI v8 / GLSL ES 3.0).
 *
 * Displaces texture sampling coordinates by a pseudorandom vector derived from
 * 2D Perlin gradient noise, animated over uTime. Fully opaque source pixels are
 * preserved; transparent pixels are discarded.
 */
export const jitterFragment = `
#version 300 es
precision highp float;
in vec2 vTextureCoord;
out vec4 finalColor;

uniform sampler2D uTexture;
uniform vec4 uInputSize;
uniform float uTime;
uniform float uAmplitude;
uniform float uNoiseScale;
uniform float uNoiseSpeed;

vec2 sizeFactor = vec2(443.0, 68.0) / 68.0;

${perlinNoiseGlsl}

float makeNoise(vec3 coord){
  uint seed = 42u;
  return perlinNoise(coord, 1, 0.5, 1.0, seed);
}

void main(void) {
    vec2 uv = vTextureCoord;
    vec2 uvS = vTextureCoord;
    vec4 orig = texture(uTexture, uv);

    // float t = ceil(uTime);
    float t = uTime;
    // float nx = perlinNoise(uvS * uNoiseScale + vec2(t * uNoiseSpeed, 0.0));
    float nx = makeNoise(vec3(uvS * uNoiseScale, t * uNoiseSpeed));
    float ny = makeNoise(vec3(uvS * uNoiseScale, -t * uNoiseSpeed));
    vec2 randDir = vec2(nx * 2.0 - 1.0, ny * 2.0 - 1.0);
    float len = length(randDir);
    randDir = len > 0.00001 ? randDir / len : vec2(0.0);
    // float n = perlinNoise(uvS * uNoiseScale + vec2(t * uNoiseSpeed));
    float n = makeNoise(vec3(uvS * uNoiseScale, (t * uNoiseSpeed) + + 5.0));
    float offsetAmount = (n * 2.0 - 1.0) * uAmplitude;
    vec2 uv2 = uv + vec2(nx, ny) * uAmplitude * uInputSize.zw;
    finalColor = texture(uTexture, uv2);
    if (finalColor.a <= 0.0) discard;
}
`;

/** Name of the uniform resource group in the PIXI filter. */
export const jitterUniformGroupName = 'jitterUniforms';

/** Default animation parameters for the jitter effect. */
export const defaultUniforms = {
  uTime: 0,
  uAmplitude: 3.0,
  uNoiseScale: 8.0,
  uNoiseSpeed: 5.0,

} as const;
