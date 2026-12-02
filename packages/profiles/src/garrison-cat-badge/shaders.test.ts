import { describe, expect, it } from 'vitest';
import { jitterVertex, jitterFragment, defaultUniforms } from './shaders.js';

describe('garrison jitter shaders', () => {
  it('exposes a vertex and fragment source', () => {
    expect(jitterVertex).toContain('gl_Position');
    expect(jitterFragment).toContain('gl_FragColor');
  });

  it('animates via uTime and exposes amplitude/frequency params', () => {
    expect(jitterFragment).toContain('uTime');
    expect(jitterFragment).toContain('uAmp');
    expect(jitterFragment).toContain('uFreq');
  });

  it('declares matching default uniforms', () => {
    expect(defaultUniforms).toHaveProperty('uTime');
    expect(defaultUniforms).toHaveProperty('uAmp');
    expect(defaultUniforms).toHaveProperty('uFreq');
  });
});
