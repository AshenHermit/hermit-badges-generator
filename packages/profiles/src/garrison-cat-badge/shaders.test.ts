import { describe, expect, it } from 'vitest';
import {
  jitterVertex,
  jitterFragment,
  jitterUniformGroupName,
  defaultUniforms,
} from '../effects/shaders/jitter-shaders.ts';

describe('garrison jitter shaders', () => {
  it('uses PIXI v8 GLSL ES 3.0 syntax', () => {
    expect(jitterVertex).toContain('in vec2 aPosition');
    expect(jitterVertex).toContain('filterVertexPosition');
    expect(jitterVertex).toContain('uInputSize');
    expect(jitterFragment).toContain('in vec2 vTextureCoord');
    expect(jitterFragment).toContain('out vec4 finalColor');
    expect(jitterFragment).toContain('texture(uTexture');
  });

  it('animates via uTime and exposes noise params', () => {
    expect(jitterFragment).toContain('uTime');
    expect(jitterFragment).toContain('uAmplitude');
    expect(jitterFragment).toContain('uNoiseScale');
    expect(jitterFragment).toContain('uNoiseSpeed');
    expect(jitterFragment).toContain('uInputSize.zw');
  });

  it('declares matching default uniforms in the resource group', () => {
    expect(jitterUniformGroupName).toBe('jitterUniforms');
    expect(defaultUniforms).toHaveProperty('uTime');
    expect(defaultUniforms).toHaveProperty('uAmplitude');
    expect(defaultUniforms).toHaveProperty('uNoiseScale');
    expect(defaultUniforms).toHaveProperty('uNoiseSpeed');
  });

  it('makes the noise seekable in time (no frame quantization)', () => {
    // Deterministic per-frame frames: the renderer may sample arbitrary times,
    // so the shader must not quantize `uTime` behind a commented-out ceil.
    expect(jitterFragment).toContain('float t = uTime;');
  });

  it('uses the shared uint-hash noise instead of the old value/perlin helpers', () => {
    expect(jitterFragment).not.toContain('perlinFade(');
    expect(jitterFragment).not.toContain('3.0 - 2.0 * f');
    expect(jitterFragment).toContain('uint hash(uvec3 key, uint seed)');
    expect(jitterFragment).toContain('makeNoise(vec3(uvS * uNoiseScale');
  });

  it('discards fully transparent samples', () => {
    expect(jitterFragment).toContain('discard');
  });
});
