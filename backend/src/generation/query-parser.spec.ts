import { BadRequestException } from '@nestjs/common';
import { TemplateManifestService } from '../templates/template-manifest.service';
import { TemplateParamsService } from '../templates/template-params.service';
import { parseGenerateParams } from './query-parser';

describe('parseGenerateParams', () => {
  const manifests = new TemplateManifestService();
  const params = new TemplateParamsService();

  const parse = (query: Record<string, unknown>) =>
    parseGenerateParams(query, manifests, params);
  const badge = { template: 'mglaroute-badge', left: 'Hello', right: 'World' };
  const cat = { template: 'garrison-cat-badge', left: 'Hello', right: 'World' };

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('requires a template id', () => {
    expect(() => parse({})).toThrow(BadRequestException);
    expect(() => parse({})).toThrow(/template/);
  });

  it('defaults animation to the declared none profile', () => {
    const result = parse(badge);

    expect(result.templateId).toBe('mglaroute-badge');
    expect(result.animation).toBe('none');
    expect(result.variables).toEqual({
      ...params.resolve(manifests.get('mglaroute-badge'), {
        left: 'Hello',
        right: 'World',
      }),
      format: 'png',
      height: '60',
      animation: 'none',
    });
  });

  it('resolves animation-scoped variables for every format', () => {
    const result = parse({ ...badge, animation: 'hue', hueShift: '90' });

    const effective = result as unknown as {
      definition: { variables: { name: string }[] };
    };
    expect(effective.definition.variables.map((v) => v.name)).toContain(
      'hueShift',
    );
    expect(result.variables.hueShift).toBe('90');
    expect(
      parse({ ...badge, animation: 'hue', hueShift: '90', format: 'gif' })
        .variables.hueShift,
    ).toBe('90');
  });

  it('does not leak animation-scoped variables into other profiles', () => {
    expect(parse(badge).variables).not.toHaveProperty('hueShift');
  });

  it('validates animation-scoped variables', () => {
    expect(() =>
      parse({ ...badge, animation: 'hue', hueShift: '400' }),
    ).toThrow(/at most 360/);
  });

  it('accepts an explicit none animation when the profile is declared', () => {
    expect(parse({ ...badge, animation: 'none' }).animation).toBe('none');
  });

  it('ignores the reserved cache-buster parameter', () => {
    expect(parse({ ...badge, _: '1' }).variables).toEqual({
      ...params.resolve(manifests.get('mglaroute-badge'), {
        left: 'Hello',
        right: 'World',
      }),
      format: 'png',
      height: '60',
      animation: 'none',
    });
  });

  it('forwards format, height and animation as inert client props', () => {
    expect(parse({ ...badge, format: 'webp', height: '120', animation: 'hue' })).toMatchObject({
      variables: { format: 'webp', height: '120', animation: 'hue' },
      definition: {
        variables: expect.arrayContaining([
          expect.objectContaining({ name: 'hueShift' }),
        ]),
      },
    });
    expect(
      parse({ ...badge, format: 'webp', height: '120', animation: 'hue' })
        .definition.variables.map((variable) => variable.name),
    ).not.toContain('format');
  });

  it('defaults to the first profile and rejects none when none is not declared', () => {
    const definition = {
      ...manifests.get('mglaroute-badge'),
      animations: [{ slug: 'hue', fps: 24, durationMs: 2000 }],
    };
    jest.spyOn(manifests, 'get').mockReturnValue(definition);

    expect(parse(badge).animation).toBe('hue');
    expect(() => parse({ ...badge, animation: 'none' })).toThrow(
      /unknown animation slug "none"/,
    );
  });

  it('rejects an unknown animation slug', () => {
    expect(() => parse({ ...badge, animation: 'spin' })).toThrow(
      /unknown animation slug "spin"/,
    );
  });

  const withoutProfiles = () => ({
    ...manifests.get('garrison-cat-badge'),
    animations: [],
  });

  it('rejects any animation for a template without profiles', () => {
    jest.spyOn(manifests, 'get').mockReturnValue(withoutProfiles());

    expect(() => parse({ ...cat, animation: 'none' })).toThrow(
      /unknown animation slug "none"/,
    );
    expect(() => parse({ ...cat, animation: 'hue' })).toThrow(
      /unknown animation slug "hue"/,
    );
  });

  it('uses an empty animation sentinel for a template without profiles', () => {
    jest.spyOn(manifests, 'get').mockReturnValue(withoutProfiles());

    expect(parse(cat).animation).toBe('');
  });

  it('accepts gif and rejects other formats', () => {
    expect(parse({ ...badge, format: 'gif' }).format).toBe('gif');
    expect(() => parse({ ...badge, format: 'jpg' })).toThrow(
      /png, webp or gif/,
    );
  });

  it('keeps the height bounds 1-1000', () => {
    expect(parse({ ...badge, height: '1' }).height).toBe(1);
    expect(parse({ ...badge, height: '1000' }).height).toBe(1000);
    expect(() => parse({ ...badge, height: '0' })).toThrow(/1 and 1000/);
    expect(() => parse({ ...badge, height: '1001' })).toThrow(/1 and 1000/);
  });

  it('resolves variables declared by the selected animation profile', () => {
    const definition = {
      ...manifests.get('mglaroute-badge'),
      animations: [
        { slug: 'none' },
        {
          slug: 'hue',
          fps: 24,
          durationMs: 2000,
          variables: [
            {
              name: 'hueShift',
              type: 'integer' as const,
              required: true,
              min: 0,
              max: 360,
            },
          ],
        },
      ],
    };
    jest.spyOn(manifests, 'get').mockReturnValue(definition);

    const result = parse({
      template: 'mglaroute-badge',
      left: 'A',
      right: 'B',
      format: 'png',
      animation: 'hue',
      hueShift: '90',
    });

    expect(result.variables).toHaveProperty('hueShift', '90');
    expect(() =>
      parse({
        template: 'mglaroute-badge',
        left: 'A',
        right: 'B',
        animation: 'hue',
      }),
    ).toThrow(/is required/);
    expect(definition.variables.map((variable) => variable.name)).not.toContain(
      'hueShift',
    );
  });

  it('keeps animation as a client prop while preserving animation-scoped variables', () => {
    const result = parse({ ...badge, animation: 'hue', hueShift: '90' });

    expect(result.variables.animation).toBe('hue');
    expect(result.variables.hueShift).toBe('90');
    expect(result.definition.variables.map((variable) => variable.name)).not.toContain(
      'animation',
    );
  });
});
