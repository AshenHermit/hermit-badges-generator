import { describe, expect, it } from 'vitest';
import { perlinNoiseGlsl } from './shader-primitives.js';

describe('perlinNoiseGlsl', () => {
  it('provides gradient-noise helpers in GLSL ES 3.0', () => {
    expect(perlinNoiseGlsl).toContain('vec2 perlinFade(vec2 t)');
    expect(perlinNoiseGlsl).toContain('vec2 perlinGrad(vec2 p)');
    expect(perlinNoiseGlsl).toContain('float perlinNoise(vec2 p)');
    expect(perlinNoiseGlsl).toContain('t * (t * 6.0 - 15.0) + 10.0');
    expect(perlinNoiseGlsl).toContain('0.5 + 0.5 * mix');
    expect(perlinNoiseGlsl).not.toMatch(/\battribute\b|\bvarying\b|texture2D\s*\(/);
  });

  it('stays effect-agnostic', () => {
    expect(perlinNoiseGlsl).not.toMatch(/jitter/i);
  });
});
