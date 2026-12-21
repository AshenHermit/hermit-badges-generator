import { BadgeCache } from '../cache/badge-cache';
import { CacheKeyFactory } from '../cache/cache-key.factory';
import { ImageTransformer } from '../rendering/image-transformer';
import { RendererRegistry } from '../rendering/renderer.registry';
import { TemplateService } from '../rendering/template.service';
import { TemplateManifestService } from '../templates/template-manifest.service';
import { TemplateParamsService } from '../templates/template-params.service';
import { GenerationService } from './generation.service';

describe('GenerationService resize kernel', () => {
  const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47]);
  let transformer: { transform: jest.Mock };
  let service: GenerationService;
  let keySpy: jest.SpyInstance;

  beforeEach(() => {
    transformer = {
      transform: jest.fn().mockImplementation((png: Buffer) => Promise.resolve(png)),
    };
    const cache = {
      get: jest.fn().mockResolvedValue(undefined),
      set: jest.fn().mockResolvedValue(undefined),
    };
    const renderer = {
      render: jest.fn().mockResolvedValue(PNG),
    };
    const registry = {
      get: jest.fn().mockReturnValue(renderer),
    };
    const templates = {} as TemplateService;
    service = new GenerationService(
      cache as unknown as BadgeCache,
      registry as unknown as RendererRegistry,
      transformer as unknown as ImageTransformer,
      new TemplateManifestService(),
      new TemplateParamsService(),
      templates,
      { render: jest.fn() } as never,
      { render: jest.fn() } as never,
    );
    keySpy = jest.spyOn(CacheKeyFactory, 'create');
  });

  afterEach(() => {
    keySpy.mockRestore();
  });

  it('passes the manifest kernel to the transformer', async () => {
    await service.generate({ template: 'garrison-cat-badge', left: 'Hi', right: 'Yo' });

    expect(transformer.transform).toHaveBeenCalledWith(
      PNG,
      'png',
      60,
      'nearest',
    );
    expect(CacheKeyFactory.create).toHaveBeenCalledWith(
      '/api/v1/generate',
      expect.objectContaining({ template: 'garrison-cat-badge' }),
    );
  });

  it('omits the kernel for templates without the field', async () => {
    await service.generate({ template: 'mglaroute-badge', left: 'Hi', right: 'Yo' });

    expect(transformer.transform).toHaveBeenCalledWith(
      PNG,
      'png',
      60,
      undefined,
    );
  });
});
