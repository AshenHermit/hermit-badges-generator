import { BadRequestException } from '@nestjs/common';
import { defaultAnimationSlug } from './template-definition';
import { TemplateManifestService } from './template-manifest.service';

describe('TemplateManifestService', () => {
  const manifests = new TemplateManifestService();

  it('lists the registered profile ids', () => {
    expect(manifests.list()).toEqual(
      expect.arrayContaining([
        'mglaroute-badge',
        'garrison-cat-badge',
        'crab-badge',
        'berserk',
      ]),
    );
    expect(manifests.list().length).toBeGreaterThanOrEqual(4);
  });

  it('returns a definition with variables and animations but no placeholder', () => {
    const definition = manifests.get('mglaroute-badge');

    expect(definition.id).toBe('mglaroute-badge');
    expect(definition.variables.every((v) => !('placeholder' in v))).toBe(true);
    expect(definition.animations).toEqual([
      { slug: 'none' },
      {
        slug: 'hue',
        fps: 24,
        durationMs: 2000,
        variables: [
          {
            name: 'hueShift',
            type: 'integer',
            required: false,
            default: 0,
            min: 0,
            max: 360,
          },
        ],
      },
    ]);
    expect(defaultAnimationSlug(definition.animations)).toBe('none');
  });

  it('exposes the jitter profile without shader variables', () => {
    const definition = manifests.get('garrison-cat-badge');

    expect(definition.animations).toEqual([
      { slug: 'none' },
      { slug: 'jitter', fps: 8, durationMs: 1000, livePreview: true, sourceFromDom: true },
    ]);
    expect(defaultAnimationSlug(definition.animations)).toBe('none');
  });

  it('rejects unknown and malformed ids', () => {
    expect(() => manifests.get('missing')).toThrow(
      new BadRequestException('template: unknown template "missing"'),
    );
    expect(() => manifests.get('bad id!')).toThrow(
      new BadRequestException('template: invalid id'),
    );
  });
});

describe('defaultAnimationSlug', () => {
  it('returns the only animation slug as the default', () => {
    expect(
      defaultAnimationSlug([{ slug: 'hue', fps: 24, durationMs: 2000 }]),
    ).toBe('hue');
  });

  it('prefers none wherever it is listed', () => {
    const hue = { slug: 'hue', fps: 24, durationMs: 2000 };
    expect(defaultAnimationSlug([{ slug: 'none' }, hue])).toBe('none');
    expect(defaultAnimationSlug([hue, { slug: 'none' }])).toBe('none');
  });

  it('returns no default without profiles', () => {
    expect(defaultAnimationSlug(undefined)).toBeUndefined();
    expect(defaultAnimationSlug([])).toBeUndefined();
  });
});
