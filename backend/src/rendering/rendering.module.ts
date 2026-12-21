import { Module } from '@nestjs/common';
import { AnimatedWebpRenderer } from './animated-webp-renderer';
import { BrowserRenderer } from './browser-renderer';
import { FFMPEG_RUNNER, SpawnFfmpegRunner } from './ffmpeg-runner';
import { GifRenderer } from './gif-renderer';
import { ImageTransformer } from './image-transformer';
import { RendererRegistry } from './renderer.registry';
import { TemplateService } from './template.service';

@Module({
  providers: [
    TemplateService,
    BrowserRenderer,
    RendererRegistry,
    ImageTransformer,
    SpawnFfmpegRunner,
    GifRenderer,
    AnimatedWebpRenderer,
    { provide: FFMPEG_RUNNER, useExisting: SpawnFfmpegRunner },
  ],
  exports: [
    RendererRegistry,
    ImageTransformer,
    TemplateService,
    GifRenderer,
    AnimatedWebpRenderer,
  ],
})
export class RenderingModule {}
