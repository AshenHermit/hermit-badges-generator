import { describe, expect, it } from 'vitest';
import { defineProfile, type Values } from './define-profile.js';

const INVALID = /Invalid profile manifest/;

const BASE_VARIABLES = [{ name: 'left', type: 'string', required: true }] as const;

describe('defineProfile validation', () => {
  it.each(['', '1', '1.2', '1.2.3.4', '01.2.3', '1.02.3', '-1.0.0', 'v1.0.0'])(
    'rejects an invalid version %j',
    (version) => {
      expect(() =>
        defineProfile({
          id: 'test',
          version,
          variables: [...BASE_VARIABLES],
        }),
      ).toThrow(/Invalid profile manifest: version:/);
    },
  );

  it('rejects a non-string version', () => {
    expect(() =>
      defineProfile({
        id: 'test',
        version: 1 as never,
        variables: [...BASE_VARIABLES],
      }),
    ).toThrow(/Invalid profile manifest: version:/);
  });

  it('rejects a missing version', () => {
    expect(() =>
      defineProfile({
        id: 'test',
        variables: [...BASE_VARIABLES],
      } as never),
    ).toThrow(/Invalid profile manifest: version:/);
  });

  it('accepts a semver version', () => {
    expect(() =>
      defineProfile({
        id: 'test',
        version: '1.2.3',
        variables: [...BASE_VARIABLES],
      }),
    ).not.toThrow();
  });

  it('rejects a reserved variable name', () => {
    expect(() =>
      defineProfile({
        id: 'test',

        version: '1.0.0',
        variables: [{ name: 'template', type: 'string', required: true }],
      }),
    ).toThrow(INVALID);
  });

  it('rejects duplicate variable names', () => {
    expect(() =>
      defineProfile({
        id: 'test',

        version: '1.0.0',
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

        version: '1.0.0',
        variables: [{ name: 'left', type: 'string', required: true, default: 'x' }],
      }),
    ).toThrow(INVALID);
  });

  it('rejects an optional variable without a default', () => {
    expect(() =>
      defineProfile({
        id: 'test',

        version: '1.0.0',
        variables: [{ name: 'left', type: 'string', required: false }],
      }),
    ).toThrow(INVALID);
  });

  it('rejects a select default outside its options', () => {
    expect(() =>
      defineProfile({
        id: 'test',

        version: '1.0.0',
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

  it('accepts a float variable with range, step, default and slider UI', () => {
    const config = defineProfile({
      id: 'test',
      version: '1.0.0',
      variables: [
        {
          name: 'opacity',
          type: 'float',
          required: false,
          default: 0.5,
          min: 0,
          max: 1,
          step: 0.1,
          ui: 'slider',
        },
      ],
    });

    expect(config.variables[0]).toEqual({
      name: 'opacity',
      type: 'float',
      required: false,
      default: 0.5,
      min: 0,
      max: 1,
      step: 0.1,
      ui: 'slider',
    });
  });

  it.each([true, false])('accepts a boolean variable with a boolean default %j', (value) => {
    const config = defineProfile({
      id: 'test',
      version: '1.0.0',
      variables: [
        { name: 'enabled', type: 'boolean', required: false, default: value },
      ],
    });

    expect(config.variables[0]).toEqual({
      name: 'enabled',
      type: 'boolean',
      required: false,
      default: value,
    });
  });

  it('accepts a boolean variable with a canonical string default', () => {
    const config = defineProfile({
      id: 'test',
      version: '1.0.0',
      variables: [
        { name: 'enabled', type: 'boolean', required: false, default: 'false' },
      ],
    });

    expect(config.variables[0]).toEqual({
      name: 'enabled',
      type: 'boolean',
      required: false,
      default: 'false',
    });
  });

  it.each([
    { step: 0 },
    { step: -1 },
    { step: Number.NaN },
    { min: Number.POSITIVE_INFINITY },
    { max: Number.NEGATIVE_INFINITY },
    { min: 1, max: 0 },
  ])('rejects an invalid float range %j', (extra) => {
    expect(() =>
      defineProfile({
        id: 'test',
        version: '1.0.0',
        variables: [
          {
            name: 'opacity',
            type: 'float',
            required: false,
            default: 0.5,
            ...extra,
          },
        ],
      } as never),
    ).toThrow(INVALID);
  });

  it.each([
    { options: [{ value: 'a', label: 'A' }] },
    { min: 0 },
    { max: 1 },
    { step: 1 },
    { ui: 'slider' },
    { default: 1 },
    { default: 'yes' },
  ])('rejects invalid boolean metadata %j', (extra) => {
    expect(() =>
      defineProfile({
        id: 'test',
        version: '1.0.0',
        variables: [
          {
            name: 'enabled',
            type: 'boolean',
            required: false,
            default: 'false',
            ...extra,
          },
        ],
      } as never),
    ).toThrow(INVALID);
  });

  it('rejects ui metadata on a non-float variable', () => {
    expect(() =>
      defineProfile({
        id: 'test',
        version: '1.0.0',
        variables: [
          { name: 'left', type: 'string', required: true, ui: 'slider' },
        ],
      } as never),
    ).toThrow(INVALID);
  });

  it('rejects an invalid float UI mode', () => {
    expect(() =>
      defineProfile({
        id: 'test',
        version: '1.0.0',
        variables: [
          {
            name: 'opacity',
            type: 'float',
            required: false,
            default: 0.5,
            ui: 'dial',
          },
        ],
      } as never),
    ).toThrow(INVALID);
  });

  it('rejects fps of 0', () => {
    expect(() =>
      defineProfile({
        id: 'test',

        version: '1.0.0',
        variables: [...BASE_VARIABLES],
        animations: [{ slug: 'hue', fps: 0, durationMs: 2000 }],
      }),
    ).toThrow(INVALID);
  });

  it('rejects durationMs of 10001', () => {
    expect(() =>
      defineProfile({
        id: 'test',

        version: '1.0.0',
        variables: [...BASE_VARIABLES],
        animations: [{ slug: 'hue', fps: 60, durationMs: 10001 }],
      }),
    ).toThrow(INVALID);
  });

  it('rejects an animation slug that breaks the slug pattern', () => {
    expect(() =>
      defineProfile({
        id: 'test',

        version: '1.0.0',
        variables: [...BASE_VARIABLES],
        animations: [{ slug: 'Bad_Slug' }],
      }),
    ).toThrow(INVALID);
  });

  it('rejects duplicate animation slugs', () => {
    expect(() =>
      defineProfile({
        id: 'test',

        version: '1.0.0',
        variables: [...BASE_VARIABLES],
        animations: [{ slug: 'none' }, { slug: 'none' }],
      }),
    ).toThrow(INVALID);
  });

  it('rejects an animation variable colliding with a base variable', () => {
    expect(() =>
      defineProfile({
        id: 'test',

        version: '1.0.0',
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

  it('rejects a non-boolean livePreview flag', () => {
    expect(() =>
      defineProfile({
        id: 'test',

        version: '1.0.0',
        variables: [...BASE_VARIABLES],
        animations: [{ slug: 'hue', fps: 24, durationMs: 2000, livePreview: 'yes' as never }],
      }),
    ).toThrow(INVALID);
  });

  it('rejects a non-boolean sourceFromDom flag', () => {
    expect(() =>
      defineProfile({
        id: 'test',

        version: '1.0.0',
        variables: [...BASE_VARIABLES],
        animations: [{ slug: 'hue', fps: 24, durationMs: 2000, sourceFromDom: 1 as never }],
      }),
    ).toThrow(INVALID);
  });

  it('rejects an authored frame pattern without the index placeholder', () => {
    expect(() =>
      defineProfile({
        id: 'test',

        version: '1.0.0',
        variables: [...BASE_VARIABLES],
        animations: [
          {
            slug: 'hue',
            fps: 24,
            durationMs: 2000,
            authoredFrames: {
              dir: 'frames',
              filePattern: 'frame.png',
            },
          },
        ],
      }),
    ).toThrow(INVALID);
  });

  it('rejects an authored frame directory that escapes the assets root', () => {
    expect(() =>
      defineProfile({
        id: 'test',

        version: '1.0.0',
        variables: [...BASE_VARIABLES],
        animations: [
          {
            slug: 'hue',
            fps: 24,
            durationMs: 2000,
            authoredFrames: {
              dir: '../frames',
              filePattern: 'frame{index}.png',
            },
          },
        ],
      }),
    ).toThrow(INVALID);
  });

  it('preserves an authored frame manifest', () => {
    const config = defineProfile({
      id: 'test',

      version: '1.0.0',
      variables: [...BASE_VARIABLES],
      animations: [
        {
          slug: 'hue',
          fps: 24,
          durationMs: 2000,
          authoredFrames: {
            dir: 'frames',
            filePattern: 'frame{index}.png',
          },
        },
      ],
    });

    expect(config.animations?.[0].authoredFrames).toEqual({
      dir: 'frames',
      filePattern: 'frame{index}.png',
    });
  });

  it('accepts an array of authored frame manifests', () => {
    const config = defineProfile({
      id: 'test',
      version: '1.0.0',
      variables: [...BASE_VARIABLES],
      animations: [
        {
          slug: 'idle',
          fps: 24,
          durationMs: 2000,
          authoredFrames: [
            { dir: 'frames/back', filePattern: 'back{index}.png' },
            { dir: 'frames/front', filePattern: 'front{index}.png', startIndex: 0, pad: 2 },
          ],
        },
      ],
    });

    expect(config.animations?.[0].authoredFrames).toEqual([
      { dir: 'frames/back', filePattern: 'back{index}.png' },
      { dir: 'frames/front', filePattern: 'front{index}.png', startIndex: 0, pad: 2 },
    ]);
  });

  it('rejects an empty authored frame array', () => {
    expect(() =>
      defineProfile({
        id: 'test',
        version: '1.0.0',
        variables: [...BASE_VARIABLES],
        animations: [
          { slug: 'idle', fps: 24, durationMs: 2000, authoredFrames: [] },
        ],
      }),
    ).toThrow(INVALID);
  });

  it('rejects an invalid entry inside an authored frame array', () => {
    expect(() =>
      defineProfile({
        id: 'test',
        version: '1.0.0',
        variables: [...BASE_VARIABLES],
        animations: [
          {
            slug: 'idle',
            fps: 24,
            durationMs: 2000,
            authoredFrames: [
              { dir: 'frames', filePattern: 'frame{index}.png' },
              { dir: '../escape', filePattern: 'frame{index}.png' },
            ],
          },
        ],
      }),
    ).toThrow(INVALID);
  });

  it('preserves host capability flags on a valid animation', () => {
    const config = {
      id: 'test',

      version: '1.0.0',
      variables: [...BASE_VARIABLES],
      animations: [
        { slug: 'hue', fps: 8, durationMs: 1000, livePreview: true, sourceFromDom: true },
      ],
    };

    expect(defineProfile(config)).toEqual(config);
  });

  it('rejects a non-string captureSelector', () => {
    expect(() =>
      defineProfile({
        id: 'test',

        version: '1.0.0',
        variables: [...BASE_VARIABLES],
        captureSelector: 42 as unknown as string,
      }),
    ).toThrow(/captureSelector: must be a non-empty string/);
  });

  it('rejects an empty captureSelector', () => {
    expect(() =>
      defineProfile({
        id: 'test',

        version: '1.0.0',
        variables: [...BASE_VARIABLES],
        captureSelector: '   ',
      }),
    ).toThrow(/captureSelector: must be a non-empty string/);
  });

  it('preserves a valid captureSelector', () => {
    const config = defineProfile({
      id: 'test',

      version: '1.0.0',
      variables: [...BASE_VARIABLES],
      captureSelector: '.character',
    });
    expect(config.captureSelector).toBe('.character');
  });

  it('accepts fps 60 and durationMs 10000 (exactly 600 frames)', () => {
    expect(() =>
      defineProfile({
        id: 'test',

        version: '1.0.0',
        variables: [...BASE_VARIABLES],
        animations: [{ slug: 'hue', fps: 60, durationMs: 10000 }],
      }),
    ).not.toThrow();
  });

  describe('presets', () => {
    const PRESET = {
      name: 'Idle Glow',
      slug: 'idle-glow',
      description: 'Idle animation with neon frame',
      params: 'animation=idle&color=%2399C9CF&template=mglaroute-badge',
    };

    const withPresets = (presets: unknown) =>
      defineProfile({
        id: 'test',
        version: '1.0.0',
        variables: [
          ...BASE_VARIABLES,
          { name: 'color', type: 'color', required: false, default: '#99C9CF' },
        ],
        animations: [
          {
            slug: 'idle',
            fps: 24,
            durationMs: 2000,
            variables: [{ name: 'hueShift', type: 'integer', required: false, default: 0 }],
          },
        ],
        presets,
      } as never);

    it('accepts a valid preset with a template param that is ignored', () => {
      const config = withPresets([PRESET]);
      expect(config.presets).toEqual([PRESET]);
    });

    it('accepts reserved and animation params', () => {
      const config = withPresets([
        {
          ...PRESET,
          params: 'format=gif&height=80&animation=idle&hueShift=10&_processor=%7B%7D&_=1',
        },
      ]);
      expect(config.presets?.[0].params).toContain('_processor=');
    });

    it('accepts an empty description', () => {
      const config = withPresets([{ ...PRESET, description: '' }]);
      expect(config.presets?.[0].description).toBe('');
    });

    it.each([
      { label: 'duplicate slug', presets: [PRESET, { ...PRESET, name: 'Other' }] },
      { label: 'invalid slug', presets: [{ ...PRESET, slug: 'Bad_Slug' }] },
      { label: 'empty name', presets: [{ ...PRESET, name: '' }] },
      { label: 'empty params', presets: [{ ...PRESET, params: '' }] },
      { label: 'leading ?', presets: [{ ...PRESET, params: '?animation=idle' }] },
      { label: 'leading slash', presets: [{ ...PRESET, params: '/api/v1/generate?animation=idle' }] },
      { label: 'absolute url', presets: [{ ...PRESET, params: 'http://localhost/api/v1/generate?animation=idle' }] },
      { label: 'hash', presets: [{ ...PRESET, params: 'animation=idle#top' }] },
      { label: 'duplicate key', presets: [{ ...PRESET, params: 'animation=idle&animation=hue' }] },
      { label: 'unknown key', presets: [{ ...PRESET, params: 'animation=idle&unknown=1' }] },
      { label: 'non-array', presets: PRESET },
      { label: 'invalid entry', presets: [{ ...PRESET, slug: 42 }] },
    ])('rejects $label', ({ presets }) => {
      expect(() => withPresets(presets)).toThrow(/Invalid profile manifest: presets/);
    });
  });
});

// Compile-time assertions for Values<>: checked by `check-types`, not at runtime.
const valuesManifest = defineProfile({
  id: 'values-check',

  version: '1.0.0',
  variables: [
    { name: 'left', type: 'string', required: true },
    {
      name: 'tone',
      type: 'select',
      required: false,
      default: 'a',
      options: [{ value: 'a', label: 'A' }],
    },
  ],
  animations: [
    { slug: 'none' },
    {
      slug: 'hue',
      fps: 24,
      durationMs: 2000,
      variables: [
        { name: 'hueShift', type: 'integer', required: false, default: 0, min: 0, max: 360 },
        { name: 'hueMode', type: 'string', required: true },
      ],
    },
  ],
});

type TestValues = Values<typeof valuesManifest>;

// @ts-expect-error `tone` is a base variable: required even though it has a default.
const missingBaseWithDefault: TestValues = { left: 'x' };

// Animation variable with a default is optional; the required one is supplied.
const animationDefaultOmitted: TestValues = { left: 'x', tone: 'a', hueMode: 'fast' };

// @ts-expect-error `hueMode` is animation-scoped without a default, so it is required.
const missingAnimationRequired: TestValues = { left: 'x', tone: 'a' };

void missingBaseWithDefault;
void animationDefaultOmitted;
void missingAnimationRequired;
