import { describe, expect, it } from 'vitest';
import { perlinNoiseGlsl } from './shader-primitives.js';

describe('perlinNoiseGlsl', () => {
  it('provides hash-based noise helpers in GLSL ES 3.0', () => {
    expect(perlinNoiseGlsl).toContain('uint hash(uvec3 key, uint seed)');
    expect(perlinNoiseGlsl).toContain('float perlinNoise(vec3 position');
    expect(perlinNoiseGlsl).toContain('vec3 gradient(uint h)');
    expect(perlinNoiseGlsl).not.toMatch(/\battribute\b|\bvarying\b|texture2D\s*\(/);
  });

  it('stays effect-agnostic', () => {
    expect(perlinNoiseGlsl).not.toMatch(/jitter/i);
    expect(perlinNoiseGlsl).not.toContain('uAmplitude');
  });
});
