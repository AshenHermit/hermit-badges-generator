import {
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

describe('manifest animations', () => {
  const manifests = new TemplateManifestService();

  it('exposes the declared animation profiles', () => {
    expect(manifests.get('mglaroute-badge').animations).toEqual([
      { slug: 'none' },
      { slug: 'hue', fps: 24, durationMs: 2000 },
    ]);
  });

  it('leaves animations absent when the manifest omits them', () => {
    expect(manifests.get('garrison-cat-badge')).not.toHaveProperty('animations');
  });
});
