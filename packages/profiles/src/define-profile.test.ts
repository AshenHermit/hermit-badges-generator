import { describe, expect, it } from 'vitest';
import { defineProfile } from './define-profile.js';

const INVALID = /Invalid profile manifest/;

const BASE_VARIABLES = [{ name: 'left', type: 'string', required: true }] as const;

describe('defineProfile validation', () => {
  it('rejects a reserved variable name', () => {
    expect(() =>
      defineProfile({
        id: 'test',
        variables: [{ name: 'template', type: 'string', required: true }],
      }),
    ).toThrow(INVALID);
  });

  it('rejects duplicate variable names', () => {
    expect(() =>
      defineProfile({
        id: 'test',
        variables: [
          { name: 'left', type: 'string', required: true },
          { name: 'left', type: 'string', required: true },
        ],
      }),
    ).toThrow(INVALID);
  });

  it('rejects a required variable that declares a default', () => {
    expect(() =>
      defineProfile({
        id: 'test',
        variables: [{ name: 'left', type: 'string', required: true, default: 'x' }],
      }),
    ).toThrow(INVALID);
  });

  it('rejects an optional variable without a default', () => {
    expect(() =>
      defineProfile({
        id: 'test',
        variables: [{ name: 'left', type: 'string', required: false }],
      }),
    ).toThrow(INVALID);
  });

  it('rejects a select default outside its options', () => {
    expect(() =>
      defineProfile({
        id: 'test',
        variables: [
          {
            name: 'choice',
            type: 'select',
            required: false,
            default: 'x',
            options: [{ value: 'a', label: 'A' }],
          },
        ],
      }),
    ).toThrow(INVALID);
  });

  it('rejects fps of 0', () => {
    expect(() =>
      defineProfile({
        id: 'test',
        variables: [...BASE_VARIABLES],
        animations: [{ slug: 'hue', fps: 0, durationMs: 2000 }],
      }),
    ).toThrow(INVALID);
  });

  it('rejects durationMs of 10001 when it exceeds the frame cap', () => {
    expect(() =>
      defineProfile({
        id: 'test',
        variables: [...BASE_VARIABLES],
        animations: [{ slug: 'hue', fps: 60, durationMs: 10001 }],
      }),
    ).toThrow(INVALID);
  });

  it('rejects an animation slug that breaks the slug pattern', () => {
    expect(() =>
      defineProfile({
        id: 'test',
        variables: [...BASE_VARIABLES],
        animations: [{ slug: 'Bad_Slug' }],
      }),
    ).toThrow(INVALID);
  });

  it('rejects duplicate animation slugs', () => {
    expect(() =>
      defineProfile({
        id: 'test',
        variables: [...BASE_VARIABLES],
        animations: [{ slug: 'none' }, { slug: 'none' }],
      }),
    ).toThrow(INVALID);
  });

  it('rejects an animation variable colliding with a base variable', () => {
    expect(() =>
      defineProfile({
        id: 'test',
        variables: [...BASE_VARIABLES],
        animations: [
          {
            slug: 'hue',
            fps: 24,
            durationMs: 2000,
            variables: [{ name: 'left', type: 'integer', required: true }],
          },
        ],
      }),
    ).toThrow(INVALID);
  });

  it('accepts fps 24 and durationMs 25000 (exactly 600 frames)', () => {
    expect(() =>
      defineProfile({
        id: 'test',
        variables: [...BASE_VARIABLES],
        animations: [{ slug: 'hue', fps: 24, durationMs: 25000 }],
      }),
    ).not.toThrow();
  });
});
