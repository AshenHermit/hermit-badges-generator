/**
 * Jitter effect GLSL and default shader parameters.
 *
 * This is the only place the jitter effect's shader lives. The shared effects
 * library knows nothing about it; the profile feeds these strings and the
 * `defaultUniforms` bag to `startShaderEffect`.
 */

/** Pass-through vertex shader. */
export const jitterVertex = `
attribute vec2 aVertexPosition;
attribute vec2 aTextureCoord;

uniform mat3 projectionMatrix;

varying vec2 vTextureCoord;

void main(void) {
  gl_Position = vec4((projectionMatrix * vec3(aVertexPosition, 1.0)).xy, 0.0, 1.0);
  vTextureCoord = aTextureCoord;
}
`;

/**
 * Horizontal sine jitter. `uTime` (seconds) drives the animation; `uAmp` scales
 * the displacement and `uFreq` controls the wave frequency over the y axis.
 */
export const jitterFragment = `
varying vec2 vTextureCoord;
uniform sampler2D uSampler;
uniform float uTime;
uniform float uAmp;
uniform float uFreq;

void main(void) {
  vec2 uv = vTextureCoord;
  uv.x += sin(uv.y * uFreq + uTime) * uAmp;
  gl_FragColor = texture2D(uSampler, uv);
}
`;

/** Default animation parameters for the jitter effect. */
export const defaultUniforms = {
  uTime: 0,
  uAmp: 0.01,
  uFreq: 10,
} as const;
