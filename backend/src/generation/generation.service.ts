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
import { describeError } from '../rendering/describe-error';
import { GifRenderer } from '../rendering/gif-renderer';
import { ImageFormat, ImageTransformer } from '../rendering/image-transformer';
import { RendererRegistry } from '../rendering/renderer.registry';
import { TemplateService } from '../rendering/template.service';
import { NO_ANIMATION } from '../templates/template-definition';
import { TemplateManifestService } from '../templates/template-manifest.service';
import { TemplateParamsService } from '../templates/template-params.service';
import { GenerateParams, parseGenerateParams } from './query-parser';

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
  ) {
    this.fresh = isFreshTemplate();
  }

  async generate(rawQuery: Record<string, unknown>): Promise<GeneratedImage> {
    const query = this.parse(rawQuery);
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
    });

    if (!this.fresh) {
      const cached = await this.badgeCache.get(key);
      if (cached) {
        return { image: cached, format: query.format };
      }
    }

    const definition = query.definition;
    if (query.format === 'gif') {
      const profile =
        definition.animations?.find((item) => item.slug === query.animation) ??
        { slug: NO_ANIMATION };
      const image = await this.gifRenderer.render({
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

  generateHtml(rawQuery: Record<string, unknown>): string {
    const query = this.parse(rawQuery);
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
    const script = `${liveBootstrap}<script data-badge-animation="${profile.slug}">\nconst badgeStart = performance.now();\nfunction tick(now) { window.setBadgeTime((now - badgeStart) % ${profile.durationMs}, "${profile.slug}"); requestAnimationFrame(tick); }\nrequestAnimationFrame(tick);\n</script>`;
    return html.replace(/<\/body>/i, `${script}</body>`);
  }

  parse(rawQuery: Record<string, unknown>): GenerateParams {
    return parseGenerateParams(rawQuery, this.manifests, this.params);
  }
}
