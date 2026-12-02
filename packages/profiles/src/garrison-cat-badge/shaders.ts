/**
 * Jitter effect GLSL and default shader parameters.
 *
 * Godot-style noise jitter: the fragment shader samples the badge texture with
 * a pseudorandom offset that drifts over time, producing a shaky, hand-drawn
 * look. Written for PIXI v8 (GLSL ES 3.0): uses `uInputSize.zw` for the
 * pixel-to-UV conversion and PIXI's built-in `filterVertexPosition` helpers.
 *
 * Uniforms live in a named resource group (`jitterUniforms`) so PIXI can bind
 * them as a uniform block; see `createShaderFilter` in shader-primitives.
 */

/** PIXI v8 filter vertex shader (GLSL ES 3.0, built-in filter helpers). */
export const jitterVertex = `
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
 * 2D value noise, animated over uTime. Fully opaque source pixels are
 * preserved; transparent pixels are discarded.
 */
export const jitterFragment = `
precision highp float;
in vec2 vTextureCoord;
out vec4 finalColor;

uniform sampler2D uTexture;
uniform vec4 uInputSize;
uniform float uTime;
uniform float uAmplitude;
uniform float uNoiseScale;
uniform float uNoiseSpeed;

float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
}

float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
        mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
        mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
        u.y
    );
}

void main(void) {
    vec2 uv = vTextureCoord;
    vec4 orig = texture(uTexture, uv);
    if (orig.a <= 0.0) discard;

    float t = uTime;
    float nx = noise(uv * uNoiseScale + vec2(t * uNoiseSpeed, 0.0));
    float ny = noise(uv * uNoiseScale + vec2(0.0, t * uNoiseSpeed));
    vec2 randDir = vec2(nx * 2.0 - 1.0, ny * 2.0 - 1.0);
    float len = length(randDir);
    randDir = len > 0.00001 ? randDir / len : vec2(0.0);
    float n = noise(uv * uNoiseScale + vec2(t * uNoiseSpeed));
    float offsetAmount = (n * 2.0 - 1.0) * uAmplitude;
    vec2 uv2 = uv + randDir * offsetAmount * uInputSize.zw;
    finalColor = texture(uTexture, uv2);
}
`;

/** Name of the uniform resource group in the PIXI filter. */
export const jitterUniformGroupName = 'jitterUniforms';

/** Default animation parameters for the jitter effect. */
export const defaultUniforms = {
  uTime: 0,
  uAmplitude: 5.0,
  uNoiseScale: 20.0,
  uNoiseSpeed: 20.0,
} as const;
