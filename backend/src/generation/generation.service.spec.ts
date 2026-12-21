import { Logger } from '@nestjs/common';
import { BadgeCache } from '../cache/badge-cache';
import { CacheKeyFactory } from '../cache/cache-key.factory';
import { BrowserLike, BrowserRenderer, PageLike } from '../rendering/browser-renderer';
import { ImageTransformer } from '../rendering/image-transformer';
import { RendererRegistry } from '../rendering/renderer.registry';
import { TemplateService } from '../rendering/template.service';
import { TemplateManifestService } from '../templates/template-manifest.service';
import { TemplateParamsService } from '../templates/template-params.service';
import { GenerationService } from './generation.service';
import { fetchDatasources } from './datasource-fetcher';
import { encodeProcessorConfig } from './processor-config';

jest.mock('./datasource-fetcher');
const mockedFetchDatasources = fetchDatasources as jest.MockedFunction<typeof fetchDatasources>;

describe('GenerationService', () => {
  const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const TEMP_HTML = 'C:\\badges\\template-generation.html';
  const originalFreshTemplate = process.env.FRESH_TEMPLATE;
  const originalFreshManifest = process.env.FRESH_MANIFEST;
  const originalWatch = process.env.WATCH;

  let badgeCache: { get: jest.Mock; set: jest.Mock };
  let rendererRegistry: { get: jest.Mock };
  let transformer: { transform: jest.Mock };
  let gifRenderer: { render: jest.Mock };
  let animatedWebpRenderer: { render: jest.Mock };
  let renderer: BrowserRenderer;
  let render: jest.SpyInstance;
  let templateService: TemplateService;
  let prepare: jest.SpyInstance;
  let createKeySpy: jest.SpyInstance;
  let service: GenerationService;
  const manifests = new TemplateManifestService();
  // WATCH-mode reload replaces definition objects; re-read for each test.
  let definition = manifests.get('mglaroute-badge');

  function queryWith(overrides: Record<string, unknown> = {}): Record<string, string> {
    // HTTP query strings are always strings; keep unit inputs realistic.
    const stringified = Object.fromEntries(
      Object.entries(overrides).map(([key, value]) => [key, String(value)]),
    );
    return { template: 'mglaroute-badge', left: 'Hello', right: 'World', ...stringified };
  }

  function expectedValues(
    overrides: Record<string, string> = {},
    props: Record<string, string> = {},
  ) {
    const { format: _format, height: _height, animation: _animation, ...vars } =
      overrides;
    void _format;
    void _height;
    void _animation;
    const animationVars = definition.animations?.[1]?.variables ?? [];
    const needsAnimationVars = Object.keys(vars).some((key) =>
      animationVars.some((variable) => variable.name === key),
    );
    const effective = needsAnimationVars
      ? {
          ...definition,
          variables: [...definition.variables, ...animationVars],
        }
      : definition;
    return {
      ...new TemplateParamsService().resolve(effective, {
        left: 'Hello',
        right: 'World',
        ...vars,
      }),
      format: 'png',
      height: '60',
      animation: 'none',
      ...props,
    };
  }

  function expectedOptions(overrides: Partial<{
    format: string;
    height: string;
    animation: string;
  }> = {}) {
    return { format: 'png', height: '60', animation: 'none', ...overrides };
  }

  function fakeBrowser(): BrowserLike {
    const page = {
      goto: jest.fn().mockResolvedValue(undefined),
      evaluate: jest.fn().mockImplementation((fn: unknown) =>
        Promise.resolve(String(fn).includes('__badgeInit') ? 'done' : true),
      ),
      screenshot: jest.fn().mockResolvedValue(PNG),
      close: jest.fn().mockResolvedValue(undefined),
    } as unknown as PageLike;
    return {
      newPage: jest.fn().mockResolvedValue(page),
      close: jest.fn().mockResolvedValue(undefined),
    } as unknown as BrowserLike;
  }

  function makeService(): GenerationService {
    return new GenerationService(
      badgeCache as unknown as BadgeCache,
      rendererRegistry as unknown as RendererRegistry,
      transformer as unknown as ImageTransformer,
      manifests,
      new TemplateParamsService(),
      templateService,
      gifRenderer as never,
      animatedWebpRenderer as never,
    );
  }

  beforeEach(() => {
    delete process.env.FRESH_TEMPLATE;
    delete process.env.FRESH_MANIFEST;
    delete process.env.WATCH;
    definition = manifests.get('mglaroute-badge');
    badgeCache = {
      get: jest.fn().mockResolvedValue(undefined),
      set: jest.fn().mockResolvedValue(undefined),
    };
    templateService = new TemplateService();
    prepare = jest.spyOn(templateService, 'prepare').mockReturnValue(TEMP_HTML);
    renderer = new BrowserRenderer(templateService, fakeBrowser());
    render = jest.spyOn(renderer, 'render');
    rendererRegistry = { get: jest.fn().mockReturnValue(renderer) };
    transformer = {
      transform: jest.fn().mockImplementation((png: Buffer) => Promise.resolve(png)),
    };
    gifRenderer = { render: jest.fn() };
    animatedWebpRenderer = { render: jest.fn() };
    service = makeService();
    mockedFetchDatasources.mockReset();
    mockedFetchDatasources.mockResolvedValue({
      sources: {},
      fingerprint: 'none',
      failed: false,
    });
    createKeySpy = jest.spyOn(CacheKeyFactory, 'create').mockReturnValue('cache-key');
  });

  afterEach(() => {
    createKeySpy.mockRestore();
    if (originalFreshTemplate === undefined) delete process.env.FRESH_TEMPLATE;
    else process.env.FRESH_TEMPLATE = originalFreshTemplate;
    if (originalFreshManifest === undefined) delete process.env.FRESH_MANIFEST;
    else process.env.FRESH_MANIFEST = originalFreshManifest;
    if (originalWatch === undefined) delete process.env.WATCH;
    else process.env.WATCH = originalWatch;
  });

  it('renders, transforms and caches on a cache miss', async () => {
    const result = await service.generate(queryWith());

    expect(result).toEqual({ image: PNG, format: 'png' });
    expect(CacheKeyFactory.create).toHaveBeenCalledWith(
      '/api/v1/generate',
      expect.objectContaining({
        template: 'mglaroute-badge',
        format: 'png',
        height: '60',
        left: 'Hello',
        right: 'World',
      }),
    );
    expect(badgeCache.get).toHaveBeenCalledWith('cache-key');
    expect(rendererRegistry.get).toHaveBeenCalledWith('png');
    expect(render).toHaveBeenCalledWith({
      template: definition,
      values: expectedValues(),
      options: expectedOptions(),
    });
    expect(transformer.transform).toHaveBeenCalledWith(PNG, 'png', 60, undefined);
    expect(prepare).toHaveBeenCalledTimes(1);
    expect(badgeCache.set).toHaveBeenCalledWith('cache-key', PNG);
  });

  it('logs the concrete cause and request context when a badge build fails', async () => {
    const logger = jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    const cause = Object.assign(new Error('no such directory'), {
      code: 'ENOENT',
      syscall: 'open',
      path: TEMP_HTML,
    });
    animatedWebpRenderer.render.mockRejectedValueOnce(cause);

    await expect(
      service.generate(queryWith({ format: 'webp', animation: 'hue', height: '80' })),
    ).rejects.toThrow();

    expect(logger).toHaveBeenCalledWith(
      expect.stringContaining('badge build failed'),
    );
    const log = logger.mock.calls[0][0] as string;
    expect(log).toContain('template="mglaroute-badge"');
    expect(log).toContain('format="webp"');
    expect(log).toContain('animation="hue"');
    expect(log).toContain('height="80"');
    expect(log).toContain("cause='ENOENT open: no such directory");
    expect(log).toContain(TEMP_HTML);
    logger.mockRestore();
  });

  it('returns the cached buffer without rendering or transforming on a hit', async () => {
    badgeCache.get.mockResolvedValue(PNG);

    const result = await service.generate(queryWith());

    expect(result.image).toBe(PNG);
    expect(render).not.toHaveBeenCalled();
    expect(transformer.transform).not.toHaveBeenCalled();
    expect(prepare).not.toHaveBeenCalled();
    expect(badgeCache.set).not.toHaveBeenCalled();
  });

  it('renders PNG, transforms to WebP and caches the transformed bytes', async () => {
    const WEBP = Buffer.from([0x52, 0x49, 0x46, 0x46]);
    transformer.transform.mockResolvedValue(WEBP);

    const result = await service.generate(queryWith({ format: 'webp', height: 80 }));

    expect(rendererRegistry.get).toHaveBeenCalledWith('png');
    expect(transformer.transform).toHaveBeenCalledWith(PNG, 'webp', 80, undefined);
    expect(result).toEqual({ image: WEBP, format: 'webp' });
    expect(badgeCache.set).toHaveBeenCalledWith('cache-key', WEBP);
  });

  it('includes colors and template id in the cache key', async () => {
    await service.generate(queryWith({ borderColor: '#f00', textColor: '#fff' }));

    expect(createKeySpy).toHaveBeenCalledWith(
      '/api/v1/generate',
      expect.objectContaining({
        template: 'mglaroute-badge',
        borderColor: 'rgb(255, 0, 0)',
        textColor: 'rgb(255, 255, 255)',
      }),
    );
  });

  it('includes the manifest version in the cache key', async () => {
    await service.generate(queryWith());

    expect(createKeySpy).toHaveBeenCalledWith(
      '/api/v1/generate',
      expect.objectContaining({ _v: definition.version }),
    );
  });

  it('changes the cache key when the manifest version changes', async () => {
    createKeySpy.mockRestore();
    const getSpy = jest.spyOn(manifests, 'get');
    await service.generate(queryWith());
    getSpy.mockReturnValue({ ...definition, version: '1.0.1' });
    await service.generate(queryWith());

    const firstKey = (badgeCache.get as jest.Mock).mock.calls[0][0];
    const secondKey = (badgeCache.get as jest.Mock).mock.calls[1][0];
    expect(firstKey).not.toBe(secondKey);
    expect(badgeCache.set).toHaveBeenCalledTimes(2);
    getSpy.mockRestore();
    createKeySpy = jest.spyOn(CacheKeyFactory, 'create').mockReturnValue('cache-key');
  });

  it('rejects a user-supplied version query parameter instead of using it for the cache key', async () => {
    await expect(service.generate(queryWith({ version: '9.9.9' }))).rejects.toThrow(
      /unknown query parameter/,
    );
    expect(createKeySpy).not.toHaveBeenCalled();
  });

  it('rejects a user-supplied _v query parameter instead of using it for the cache key', async () => {
    await expect(service.generate(queryWith({ _v: '9.9.9' }))).rejects.toThrow(
      /unknown query parameter/,
    );
    expect(createKeySpy).not.toHaveBeenCalled();
  });

  it('passes distinct format and height values to the cache key factory', async () => {
    await service.generate(queryWith());
    await service.generate(queryWith({ format: 'webp', height: 80 }));

    expect(createKeySpy).toHaveBeenNthCalledWith(
      1,
      '/api/v1/generate',
      expect.objectContaining({ format: 'png', height: '60' }),
    );
    expect(createKeySpy).toHaveBeenNthCalledWith(
      2,
      '/api/v1/generate',
      expect.objectContaining({ format: 'webp', height: '80' }),
    );
  });

  it('uses height 60 when the field is absent from the query', async () => {
    await service.generate(queryWith());

    expect(transformer.transform).toHaveBeenCalledWith(PNG, 'png', 60, undefined);
  });

  it('rejects an unknown template, an invalid color and an unknown template parameter', async () => {
    await expect(
      service.generate(queryWith({ template: 'nope' })),
    ).rejects.toThrow();
    await expect(
      service.generate(queryWith({ borderColor: 'red' })),
    ).rejects.toThrow();
    await expect(
      service.generate(queryWith({ mystery: 'x' })),
    ).rejects.toThrow();
    expect(render).not.toHaveBeenCalled();
  });

  it('bypasses the response cache when FRESH_TEMPLATE is set', async () => {
    process.env.FRESH_TEMPLATE = '1';
    badgeCache.get.mockResolvedValue(PNG);
    const freshService = makeService();

    await freshService.generate(queryWith());
    await freshService.generate(queryWith({ right: 'There' }));

    expect(badgeCache.get).not.toHaveBeenCalled();
    expect(badgeCache.set).not.toHaveBeenCalled();
    expect(prepare).toHaveBeenCalledTimes(2);
    expect(prepare).toHaveBeenNthCalledWith(
      1,
      definition,
      expectedValues(),
      expectedOptions(),
    );
    expect(prepare).toHaveBeenNthCalledWith(
      2,
      definition,
      expectedValues({ right: 'There' }),
      expectedOptions(),
    );
  });

  it('bypasses the response cache when WATCH=1 even if FRESH_TEMPLATE is false', async () => {
    process.env.WATCH = '1';
    process.env.FRESH_TEMPLATE = 'false';
    badgeCache.get.mockResolvedValue(PNG);
    const freshService = makeService();

    await freshService.generate(queryWith());

    expect(badgeCache.get).not.toHaveBeenCalled();
    expect(badgeCache.set).not.toHaveBeenCalled();
    expect(prepare).toHaveBeenCalledTimes(1);
  });

  it('renders a gif through GifRenderer and includes animation in the cache key', async () => {
    const GIF = Buffer.from('GIF89a');
    gifRenderer.render.mockResolvedValue(GIF);

    const result = await service.generate(queryWith({ format: 'gif', animation: 'hue' }));

    expect(result).toEqual({ image: GIF, format: 'gif' });
    expect(CacheKeyFactory.create).toHaveBeenCalledWith(
      '/api/v1/generate',
      expect.objectContaining({
        template: 'mglaroute-badge',
        format: 'gif',
        animation: 'hue',
      }),
    );
    expect(rendererRegistry.get).not.toHaveBeenCalled();
    expect(transformer.transform).not.toHaveBeenCalled();
    expect(gifRenderer.render).toHaveBeenCalledWith({
      template: {
        ...definition,
        variables: [...definition.variables, ...definition.animations![1].variables!],
      },
      values: expectedValues(
        { hueShift: '0' },
        { format: 'gif', animation: 'hue' },
      ),
      options: expectedOptions({ format: 'gif', animation: 'hue' }),
      profile: {
        slug: 'hue',
        fps: 24,
        durationMs: 2000,
        variables: definition.animations?.[1].variables,
      },
      height: 60,
    });
    expect(badgeCache.set).toHaveBeenCalledWith('cache-key', GIF);
  });

  it('renders animated webp through AnimatedWebpRenderer', async () => {
    const WEBP = Buffer.from('RIFF....WEBP');
    animatedWebpRenderer.render.mockResolvedValue(WEBP);

    const result = await service.generate(
      queryWith({ format: 'webp', animation: 'hue' }),
    );

    expect(result).toEqual({ image: WEBP, format: 'webp' });
    expect(CacheKeyFactory.create).toHaveBeenCalledWith(
      '/api/v1/generate',
      expect.objectContaining({
        template: 'mglaroute-badge',
        format: 'webp',
        animation: 'hue',
      }),
    );
    expect(rendererRegistry.get).not.toHaveBeenCalled();
    expect(transformer.transform).not.toHaveBeenCalled();
    expect(gifRenderer.render).not.toHaveBeenCalled();
    expect(animatedWebpRenderer.render).toHaveBeenCalledWith({
      template: expect.objectContaining({ id: 'mglaroute-badge' }),
      values: expect.objectContaining({ left: 'Hello', right: 'World' }),
      options: expectedOptions({ format: 'webp', animation: 'hue' }),
      profile: expect.objectContaining({ slug: 'hue', fps: 24, durationMs: 2000 }),
      height: 60,
    });
    expect(badgeCache.set).toHaveBeenCalledWith('cache-key', WEBP);
  });

  it('passes animation-scoped variables to the PNG renderer', async () => {
    await service.generate(queryWith({ animation: 'hue', hueShift: '90' }));

    expect(render).toHaveBeenCalledWith({
      template: {
        ...definition,
        variables: [...definition.variables, ...definition.animations![1].variables!],
      },
      values: expectedValues(
        { hueShift: '90' },
        { animation: 'hue' },
      ),
      options: expectedOptions({ animation: 'hue' }),
    });
  });

  it('uses distinct cache keys for distinct animation variable values', async () => {
    const keys: string[] = [];
    createKeySpy.mockImplementation((_endpoint, params) => {
      const key = String(params.hueShift);
      keys.push(key);
      return key;
    });

    await service.generate(queryWith({ animation: 'hue', hueShift: '90' }));
    await service.generate(queryWith({ animation: 'hue', hueShift: '180' }));

    expect(keys).toEqual(['90', '180']);
  });

  it('synthesizes a none profile for gif when animation is omitted', async () => {
    const GIF = Buffer.from('GIF89a');
    gifRenderer.render.mockResolvedValue(GIF);

    await service.generate(queryWith({ format: 'gif' }));

    expect(gifRenderer.render).toHaveBeenCalledWith(
      expect.objectContaining({
        profile: { slug: 'none' },
        options: expectedOptions({ format: 'gif' }),
      }),
    );
  });

  it('validates animation but keeps the png path for non-gif formats', async () => {
    await service.generate(queryWith({ animation: 'hue' }));

    expect(CacheKeyFactory.create).toHaveBeenCalledWith(
      '/api/v1/generate',
      expect.objectContaining({ animation: 'hue', format: 'png' }),
    );
    expect(render).toHaveBeenCalledWith({
      template: {
        ...definition,
        variables: [...definition.variables, ...definition.animations![1].variables!],
      },
      values: expectedValues(
        { hueShift: '0' },
        { animation: 'hue' },
      ),
      options: expectedOptions({ animation: 'hue' }),
    });
    expect(rendererRegistry.get).toHaveBeenCalledWith('png');
    expect(transformer.transform).toHaveBeenCalledWith(PNG, 'png', 60, undefined);
    expect(gifRenderer.render).not.toHaveBeenCalled();
  });

  it('accepts FRESH_MANIFEST as an alias for FRESH_TEMPLATE', async () => {
    process.env.FRESH_MANIFEST = 'yes';
    badgeCache.get.mockResolvedValue(PNG);
    const freshService = makeService();

    await freshService.generate(queryWith());

    expect(badgeCache.get).not.toHaveBeenCalled();
    expect(badgeCache.set).not.toHaveBeenCalled();
    expect(prepare).toHaveBeenCalledTimes(1);
  });

  it('resolves expressions including animation at generation time', async () => {
    const processor = encodeProcessorConfig({
      version: 1,
      datasources: [],
      code: 'let name = "Expressed"; let slug = "hue";',
      expressionMode: { left: true, animation: true },
      expressions: { left: 'name', animation: 'slug' },
    });

    await service.generate(queryWith({ _processor: processor }));

    expect(render).toHaveBeenCalledWith(
      expect.objectContaining({
        values: expect.objectContaining({ left: 'Expressed' }),
        options: expectedOptions({ animation: 'hue' }),
      }),
    );
  });

  it('includes datasource fingerprint in the cache key', async () => {
    mockedFetchDatasources.mockResolvedValueOnce({
      sources: {},
      fingerprint: 'changed-fingerprint',
      failed: false,
    });
    const processor = encodeProcessorConfig({
      version: 1,
      datasources: [],
      code: '',
      expressionMode: {},
      expressions: {},
    });

    await service.generate(queryWith({ _processor: processor }));

    expect(CacheKeyFactory.create).toHaveBeenCalledWith(
      '/api/v1/generate',
      expect.objectContaining({ _ds: 'changed-fingerprint' }),
    );
  });

  it('uses a minute-bucket fallback key when datasources fail', async () => {
    mockedFetchDatasources.mockResolvedValueOnce({
      sources: {},
      fingerprint: 'ignored',
      failed: true,
    });
    const processor = encodeProcessorConfig({
      version: 1,
      datasources: [],
      code: '',
      expressionMode: {},
      expressions: {},
    });

    await service.generate(queryWith({ _processor: processor }));

    expect(CacheKeyFactory.create).toHaveBeenCalledWith(
      '/api/v1/generate',
      expect.objectContaining({ _ds: expect.stringMatching(/^fallback:\d+$/) }),
    );
  });
});
