import {
  HttpException,
  Inject,
  Injectable,
  InternalServerErrorException,
  Logger,
} from '@nestjs/common';
import { BADGE_CACHE, BadgeCache } from '../cache/badge-cache';
import { CacheKeyFactory } from '../cache/cache-key.factory';
import { isFreshTemplate, isWatchMode } from '../config/env';
import { AnimatedWebpRenderer } from '../rendering/animated-webp-renderer';
import { describeError } from '../rendering/describe-error';
import { GifRenderer } from '../rendering/gif-renderer';
import { ImageFormat, ImageTransformer } from '../rendering/image-transformer';
import { RendererRegistry } from '../rendering/renderer.registry';
import { TemplateService } from '../rendering/template.service';
import { NO_ANIMATION } from '../templates/template-definition';
import { TemplateManifestService } from '../templates/template-manifest.service';
import { TemplateParamsService } from '../templates/template-params.service';
import { fetchDatasources } from './datasource-fetcher';
import { evaluateProcessor } from './processor-evaluator';
import { decodeProcessorConfig } from './processor-config';
import {
  GenerateParams,
  ParseOverrides,
  parseGenerateParams,
} from './query-parser';

export interface GeneratedImage {
  image: Buffer;
  format: ImageFormat;
}

@Injectable()
export class GenerationService {
  private static readonly ENDPOINT = '/api/v1/generate';

  private readonly logger = new Logger(GenerationService.name);
  private readonly fresh: boolean;

  constructor(
    @Inject(BADGE_CACHE) private readonly badgeCache: BadgeCache,
    private readonly rendererRegistry: RendererRegistry,
    private readonly imageTransformer: ImageTransformer,
    private readonly manifests: TemplateManifestService,
    private readonly params: TemplateParamsService,
    private readonly templates: TemplateService,
    private readonly gifRenderer: GifRenderer,
    private readonly animatedWebpRenderer: AnimatedWebpRenderer,
  ) {
    this.fresh = isFreshTemplate();
  }

  private literalValues(rawQuery: Record<string, unknown>): Record<string, string> {
    const values: Record<string, string> = {};
    for (const [key, value] of Object.entries(rawQuery)) {
      if (
        key === 'template' ||
        key === 'format' ||
        key === 'height' ||
        key === 'animation' ||
        key === '_' ||
        key === '_processor'
      ) {
        continue;
      }
      if (typeof value === 'string') values[key] = value;
    }
    return values;
  }

  private async resolveProcessor(rawQuery: Record<string, unknown>): Promise<{
    overrides: ParseOverrides;
    fingerprint?: string;
  }> {
    const config = decodeProcessorConfig(rawQuery._processor);
    const fetched = await fetchDatasources(config);
    const evaluated = await evaluateProcessor(
      config,
      this.literalValues(rawQuery),
      fetched.sources,
    );
    return {
      overrides: {
        animation: config?.expressionMode.animation
          ? evaluated.values.animation
          : undefined,
        variables: evaluated.values,
      },
      fingerprint: fetched.failed
        ? `fallback:${Math.floor(Date.now() / 60000)}`
        : fetched.fingerprint,
    };
  }

  async generate(rawQuery: Record<string, unknown>): Promise<GeneratedImage> {
    const { overrides, fingerprint } = await this.resolveProcessor(rawQuery);
    const query = this.parse(rawQuery, overrides, fingerprint);
    try {
      return await this.generateParsed(query);
    } catch (error) {
      this.logger.error(
        `badge build failed: template="${query.templateId}" format="${query.format}" animation="${query.animation}" height="${query.height}" cause='${describeError(error)}'`,
      );
      if (error instanceof HttpException) throw error;
      throw new InternalServerErrorException('badge build failed');
    }
  }

  private async generateParsed(query: GenerateParams): Promise<GeneratedImage> {
    const renderOptions = {
      format: query.format,
      height: String(query.height),
      animation: query.animation,
    };
    const key = CacheKeyFactory.create(GenerationService.ENDPOINT, {
      template: query.templateId,
      ...renderOptions,
      ...query.variables,
      _ds: query.fingerprint ?? 'none',
      _v: query.definition.version,
    });

    if (!this.fresh) {
      const cached = await this.badgeCache.get(key);
      if (cached) {
        return { image: cached, format: query.format };
      }
    }

    const definition = query.definition;
    const profile =
      definition.animations?.find((item) => item.slug === query.animation) ??
      { slug: NO_ANIMATION };
    const timed =
      profile.slug !== NO_ANIMATION &&
      profile.fps !== undefined &&
      profile.durationMs !== undefined;

    if (query.format === 'gif' || (query.format === 'webp' && timed)) {
      const renderer =
        query.format === 'gif' ? this.gifRenderer : this.animatedWebpRenderer;
      const image = await renderer.render({
        template: definition,
        values: query.variables,
        options: renderOptions,
        profile,
        height: query.height,
      });
      if (!this.fresh) {
        await this.badgeCache.set(key, image);
      }
      return { image, format: query.format };
    }

    const png = await this.rendererRegistry.get('png').render({
      template: definition,
      values: query.variables,
      options: renderOptions,
    });
    const image = await this.imageTransformer.transform(
      png,
      query.format,
      query.height,
      definition.resizeKernel,
    );
    if (!this.fresh) {
      await this.badgeCache.set(key, image);
    }
    return { image, format: query.format };
  }

  async generateHtml(rawQuery: Record<string, unknown>): Promise<string> {
    const { overrides } = await this.resolveProcessor(rawQuery);
    const query = this.parse(rawQuery, overrides);
    const html = this.templates.withBase(
      this.templates.renderHtml(query.definition, query.variables, {
        format: query.format,
        height: String(query.height),
        animation: query.animation,
      }),
      query.definition.id,
    );
    const profile = query.definition.animations?.find(
      (item) => item.slug === query.animation,
    );
    const liveBootstrap =
      isWatchMode() && profile?.livePreview === true
        ? `<script data-badge-live-preview="${profile.slug}">window.__badgeLivePreview = true;</script>\n`
        : '';
    if (
      !profile ||
      profile.slug === NO_ANIMATION ||
      profile.fps === undefined ||
      profile.durationMs === undefined
    ) {
      return `${liveBootstrap}${html}`;
    }
    const script = `${liveBootstrap}<script data-badge-animation="${profile.slug}">\nconst badgeStart = performance.now();\nfunction tick(now) { requestAnimationFrame(tick); window.setBadgeTime?.((now - badgeStart) % ${profile.durationMs}, "${profile.slug}"); }\nrequestAnimationFrame(tick);\n</script>`;
    return html.replace(/<\/body>/i, `${script}</body>`);
  }

  parse(
    rawQuery: Record<string, unknown>,
    overrides: ParseOverrides = {},
    fingerprint?: string,
  ): GenerateParams {
    const parsed = parseGenerateParams(rawQuery, this.manifests, this.params, overrides);
    return { ...parsed, fingerprint };
  }
}
