import { describe, expect, it } from 'vitest';
import {
  jitterVertex,
  jitterFragment,
  jitterUniformGroupName,
  defaultUniforms,
} from './shaders.js';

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
});
