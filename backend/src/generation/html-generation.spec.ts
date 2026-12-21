import { BadgeCache } from '../cache/badge-cache';
import { ImageTransformer } from '../rendering/image-transformer';
import { RendererRegistry } from '../rendering/renderer.registry';
import { TemplateService } from '../rendering/template.service';
import { TemplateManifestService } from '../templates/template-manifest.service';
import { TemplateParamsService } from '../templates/template-params.service';
import { GenerationService } from './generation.service';

function readBadgeProps(html: string): Record<string, string> {
  const raw = /<script id="badge-props" type="application\/json">([\s\S]*?)<\/script>/.exec(html)?.[1];
  if (raw === undefined) throw new Error('badge props script not found');
  return JSON.parse(JSON.parse(raw)) as Record<string, string>;
}

describe('GenerationService.generateHtml', () => {
  const originalWatch = process.env.WATCH;
  const manifests = new TemplateManifestService();
  const params = new TemplateParamsService();
  const templates = new TemplateService();
  let badgeCache: { get: jest.Mock; set: jest.Mock };
  let rendererRegistry: { get: jest.Mock };
  let imageTransformer: { transform: jest.Mock };
  let gifRenderer: { render: jest.Mock };
  let service: GenerationService;

  const query = {
    template: 'garrison-cat-badge',
    left: 'Hello',
    right: 'World',
  };

  beforeEach(() => {
    delete process.env.WATCH;
    badgeCache = { get: jest.fn(), set: jest.fn() };
    rendererRegistry = { get: jest.fn() };
    imageTransformer = { transform: jest.fn() };
    gifRenderer = { render: jest.fn() };
    service = new GenerationService(
      badgeCache as unknown as BadgeCache,
      rendererRegistry as unknown as RendererRegistry,
      imageTransformer as unknown as ImageTransformer,
      manifests,
      params,
      templates,
      gifRenderer as never,
      { render: jest.fn() } as never,
    );
  });

  afterEach(() => {
    if (originalWatch === undefined) {
      delete process.env.WATCH;
    } else {
      process.env.WATCH = originalWatch;
    }
  });

  it('returns substituted HTML with the asset base tag', async () => {
    const html = await service.generateHtml(query);

    expect(html).toContain('Hello');
    expect(html).toContain('World');
    expect(html).toContain(
      '<base href="/api/v1/assets/templates/garrison-cat-badge/">',
    );
  });

  it('substitutes animation variables and drives the animation in the preview', async () => {
    const html = await service.generateHtml({
      template: 'mglaroute-badge',
      left: 'Hello',
      right: 'World',
      animation: 'hue',
      hueShift: '90',
    });

    // The inlined client bundle contains unrelated `{{...}}` snippets from
    // pixi.js shader helpers, so only check that no template token survived.
    expect(html).not.toMatch(
      /\{\{\s*(left|right|textColor|borderColor|leftBgColor|rightBgColor|hueShift|animation)\s*\}\}/,
    );
    // Values are double-JSON-encoded in the inert #badge-props script; the
    // client parses them and coerces the integer with Number(...).
    expect(readBadgeProps(html).hueShift).toBe('90');
    expect(html).toContain('data-badge-animation="hue"');
  });

  it('does not drive a preview without an animated profile', async () => {
    const html = await service.generateHtml({
      template: 'mglaroute-badge',
      left: 'Hello',
      right: 'World',
      animation: 'none',
    });

    expect(html).not.toContain('data-badge-animation=');
  });

  it('does not render, transform, or cache the HTML', async () => {
    await service.generateHtml(query);

    expect(rendererRegistry.get).not.toHaveBeenCalled();
    expect(badgeCache.get).not.toHaveBeenCalled();
    expect(badgeCache.set).not.toHaveBeenCalled();
    expect(imageTransformer.transform).not.toHaveBeenCalled();
    expect(gifRenderer.render).not.toHaveBeenCalled();
  });

  it('rejects invalid queries', async () => {
    await expect(
      service.generateHtml({ ...query, template: 'nope' }),
    ).rejects.toThrow();
    await expect(
      service.generateHtml({ ...query, color: 'red' }),
    ).rejects.toThrow();
    await expect(
      service.generateHtml({ ...query, mystery: 'x' }),
    ).rejects.toThrow();
  });

  it('injects the live-preview bootstrap for a flagged animation in WATCH mode', async () => {
    process.env.WATCH = 'true';

    const html = await service.generateHtml({
      template: 'garrison-cat-badge',
      left: 'Hello',
      right: 'World',
      animation: 'jitter',
    });

    expect(html).toContain(
      '<script data-badge-live-preview="jitter">window.__badgeLivePreview = true;</script>',
    );
  });

  it('does not inject the live-preview bootstrap outside WATCH mode', async () => {
    const html = await service.generateHtml({
      template: 'garrison-cat-badge',
      left: 'Hello',
      right: 'World',
      animation: 'jitter',
    });

    expect(html).not.toContain('data-badge-live-preview');
  });

  it('does not inject the live-preview bootstrap for an unflagged animation in WATCH mode', async () => {
    process.env.WATCH = 'true';

    const html = await service.generateHtml({
      template: 'mglaroute-badge',
      left: 'Hello',
      right: 'World',
      animation: 'hue',
    });

    expect(html).not.toContain('data-badge-live-preview');
  });
});
