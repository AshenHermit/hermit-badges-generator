import * as fs from 'node:fs';
import * as path from 'node:path';
import {
  TEMPLATES_DIR,
  TemplateManifestService,
  parseAnimations,
  parseResizeKernel,
  parseVariable,
} from './template-manifest.service';
import { defaultAnimationSlug } from './template-definition';

const base = { name: 'theme', placeholder: 'THEME', type: 'select', required: true };

it('parses select options', () => {
  expect(
    parseVariable({
      ...base,
      options: [
        { value: 'dark', label: 'Тёмная' },
        { value: 'light', label: 'Светлая' },
      ],
    }),
  ).toMatchObject({
    type: 'select',
    options: [
      { value: 'dark', label: 'Тёмная' },
      { value: 'light', label: 'Светлая' },
    ],
  });
});

it.each([
  ['missing options', {}],
  ['empty options', { options: [] }],
  ['non-array options', { options: 'dark' }],
  [
    'duplicate values',
    {
      options: [
        { value: 'dark', label: 'A' },
        { value: 'dark', label: 'B' },
      ],
    },
  ],
  ['empty value', { options: [{ value: '', label: 'A' }] }],
  ['empty label', { options: [{ value: 'dark', label: '' }] }],
  ['non-string label', { options: [{ value: 'dark', label: 1 }] }],
])('rejects %s', (_name, extra) => {
  expect(() => parseVariable({ ...base, ...extra })).toThrow(
    /Invalid template manifest/,
  );
});

it('rejects a default outside options', () => {
  expect(() =>
    parseVariable({
      ...base,
      required: false,
      default: 'other',
      options: [{ value: 'dark', label: 'A' }],
    }),
  ).toThrow(/default/);
});

it('rejects a numeric default for select', () => {
  expect(() =>
    parseVariable({
      ...base,
      required: false,
      default: 1,
      options: [{ value: 'dark', label: 'A' }],
    }),
  ).toThrow(/default/);
});

it('accepts a default equal to an option value', () => {
  expect(
    parseVariable({
      ...base,
      required: false,
      default: 'dark',
      options: [{ value: 'dark', label: 'A' }],
    }),
  ).toMatchObject({ default: 'dark' });
});

it('rejects options on non-select variables', () => {
  expect(() =>
    parseVariable({
      name: 'left',
      placeholder: 'LEFT',
      type: 'string',
      required: true,
      options: [{ value: 'a', label: 'A' }],
    }),
  ).toThrow(/options/);
});

it.each(['nearest', 'cubic', 'mitchell', 'lanczos2', 'lanczos3'])(
  'accepts kernel %s',
  (value) => {
    expect(parseResizeKernel(value)).toBe(value);
  },
);

it.each([undefined, 'bogus', 'Nearest', 7, null])(
  'rejects or ignores kernel %p',
  (value) => {
    if (value === undefined) {
      expect(parseResizeKernel(value)).toBeUndefined();
    } else {
      expect(() => parseResizeKernel(value)).toThrow(/resizeKernel/);
    }
  },
);

it('leaves animations undefined when the field is absent', () => {
  expect(parseAnimations(undefined)).toBeUndefined();
});

it('keeps an explicitly empty animations array', () => {
  expect(parseAnimations([])).toEqual([]);
});

it('parses animation profiles and ignores unknown keys', () => {
  expect(
    parseAnimations([
      { slug: 'none', label: 'Static' },
      { slug: 'hue', fps: 24, durationMs: 2000, label: 'Rotate hue' },
    ]),
  ).toEqual([{ slug: 'none' }, { slug: 'hue', fps: 24, durationMs: 2000 }]);
});

// fps <= 60 and durationMs <= 10000 cap the frame count at exactly 600, so this
// is the largest profile the frame budget can ever see.
it('accepts the maximum frame budget', () => {
  expect(parseAnimations([{ slug: 'hue', fps: 60, durationMs: 10000 }])).toEqual([
    { slug: 'hue', fps: 60, durationMs: 10000 },
  ]);
});

it.each([
  ['a non-array', 'hue'],
  ['a non-object entry', [null]],
  ['a string entry', ['hue']],
  ['an uppercase slug', [{ slug: 'Hue' }]],
  ['a slug with invalid characters', [{ slug: 'hue!' }]],
  ['an empty slug', [{ slug: '' }]],
  [
    'a duplicate slug',
    [
      { slug: 'hue', fps: 24, durationMs: 2000 },
      { slug: 'hue', fps: 24, durationMs: 2000 },
    ],
  ],
  ['none with fps', [{ slug: 'none', fps: 24 }]],
  ['none with durationMs', [{ slug: 'none', durationMs: 2000 }]],
  ['an animated profile without fps', [{ slug: 'hue', durationMs: 2000 }]],
  ['an animated profile without durationMs', [{ slug: 'hue', fps: 24 }]],
  ['fps 0', [{ slug: 'hue', fps: 0, durationMs: 2000 }]],
  ['fps 61', [{ slug: 'hue', fps: 61, durationMs: 2000 }]],
  ['fractional fps', [{ slug: 'hue', fps: 1.5, durationMs: 2000 }]],
  ['durationMs 0', [{ slug: 'hue', fps: 24, durationMs: 0 }]],
  ['durationMs 10001', [{ slug: 'hue', fps: 24, durationMs: 10001 }]],
  ['fractional durationMs', [{ slug: 'hue', fps: 24, durationMs: 1.5 }]],
])('rejects %s', (_name, raw) => {
  expect(() => parseAnimations(raw)).toThrow(/Invalid template manifest/);
});

it('returns the only animation slug as the default', () => {
  expect(
    defaultAnimationSlug([{ slug: 'hue', fps: 24, durationMs: 2000 }]),
  ).toBe('hue');
});

it('prefers none when it is listed first', () => {
  expect(
    defaultAnimationSlug([
      { slug: 'none' },
      { slug: 'hue', fps: 24, durationMs: 2000 },
    ]),
  ).toBe('none');
});

it('prefers none when it is listed later', () => {
  expect(
    defaultAnimationSlug([
      { slug: 'hue', fps: 24, durationMs: 2000 },
      { slug: 'none' },
    ]),
  ).toBe('none');
});

it('returns no default without profiles', () => {
  expect(defaultAnimationSlug(undefined)).toBeUndefined();
  expect(defaultAnimationSlug([])).toBeUndefined();
});

it('parses profile variables with their own placeholders', () => {
  const variable = {
    name: 'hueShift',
    placeholder: 'HUE_SHIFT',
    type: 'integer',
    required: false,
    default: 0,
    min: 0,
    max: 360,
  };

  expect(
    parseAnimations([
      { slug: 'hue', fps: 24, durationMs: 2000, variables: [variable] },
    ]),
  ).toEqual([
    { slug: 'hue', fps: 24, durationMs: 2000, variables: [variable] },
  ]);
});

it('reports the profile and index when a profile variable is invalid', () => {
  expect(() =>
    parseAnimations([
      { slug: 'hue', fps: 24, durationMs: 2000, variables: [{ name: 'left' }] },
    ]),
  ).toThrow(/animation "hue" variables\[0\]/);
});

it('rejects duplicate names and placeholders inside one profile', () => {
  const variable = {
    name: 'hueShift',
    placeholder: 'HUE_SHIFT',
    type: 'integer',
    required: false,
    default: 0,
  };

  expect(() =>
    parseAnimations([
      {
        slug: 'hue',
        fps: 24,
        durationMs: 2000,
        variables: [variable, variable],
      },
    ]),
  ).toThrow(/duplicate variable "hueShift"/);
});

it('allows different profiles to reuse the same variable name and placeholder', () => {
  const variable = {
    name: 'hueShift',
    placeholder: 'HUE_SHIFT',
    type: 'integer',
    required: false,
    default: 0,
  };

  expect(
    parseAnimations([
      { slug: 'hue', fps: 24, durationMs: 2000, variables: [variable] },
      { slug: 'spin', fps: 24, durationMs: 2000, variables: [variable] },
    ]),
  ).toEqual([
    { slug: 'hue', fps: 24, durationMs: 2000, variables: [variable] },
    { slug: 'spin', fps: 24, durationMs: 2000, variables: [variable] },
  ]);
});

it('accepts variables on the none profile without timings', () => {
  const variables = [
    {
      name: 'hueShift',
      placeholder: 'HUE_SHIFT',
      type: 'integer' as const,
      required: false,
      default: 0,
    },
  ];

  expect(parseAnimations([{ slug: 'none', variables }])).toEqual([
    { slug: 'none', variables },
  ]);
});

describe('profile variable collisions', () => {
  let dir: string | undefined;

  afterEach(() => {
    if (dir) fs.rmSync(dir, { recursive: true, force: true });
    dir = undefined;
  });

  const load = (variable: Record<string, unknown>) => {
    const id = `collision-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    dir = path.resolve(TEMPLATES_DIR, id);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.resolve(dir, 'template.html'), '');
    fs.writeFileSync(
      path.resolve(dir, 'manifest.json'),
      JSON.stringify({
        id,
        template: 'template.html',
        variables: [
          { name: 'left', placeholder: 'LEFT', type: 'string', required: true },
        ],
        animations: [
          {
            slug: 'hue',
            fps: 24,
            durationMs: 2000,
            variables: [variable],
          },
        ],
      }),
    );
    return () => new TemplateManifestService().get(id);
  };

  it('rejects a profile variable colliding with a base name', () => {
    expect(
      load({
        name: 'left',
        placeholder: 'OTHER',
        type: 'string',
        required: true,
      }),
    ).toThrow(/collides with a base variable name/);
  });

  it('rejects a profile placeholder colliding with a base placeholder', () => {
    expect(
      load({
        name: 'hueShift',
        placeholder: 'LEFT',
        type: 'string',
        required: true,
      }),
    ).toThrow(/collides with a base placeholder/);
  });
});

describe('manifest animations', () => {
  const manifests = new TemplateManifestService();

  it('exposes the declared animation profiles', () => {
    expect(manifests.get('mglaroute-badge').animations).toEqual([
      { slug: 'none' },
      {
        slug: 'hue',
        fps: 24,
        durationMs: 2000,
        variables: [
          {
            name: 'hueShift',
            placeholder: 'HUE_SHIFT',
            type: 'integer',
            required: false,
            default: 0,
            min: 0,
            max: 360,
          },
        ],
      },
    ]);
  });

  it('exposes the jitter profile with its typed variables', () => {
    const definition = manifests.get('garrison-cat-badge');
    expect(definition.animations).toEqual([
      { slug: 'none' },
      expect.objectContaining({
        slug: 'jitter',
        fps: 24,
        durationMs: 2000,
        variables: expect.arrayContaining([
          expect.objectContaining({ name: 'paintStrength', type: 'string' }),
          expect.objectContaining({ name: 'jitterFrames', type: 'integer' }),
          expect.objectContaining({ name: 'disable', type: 'select' }),
        ]),
      }),
    ]);
    expect(defaultAnimationSlug(definition.animations)).toBe('none');
  });
});
