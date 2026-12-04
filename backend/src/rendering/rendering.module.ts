import { Module } from '@nestjs/common';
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
    { provide: FFMPEG_RUNNER, useExisting: SpawnFfmpegRunner },
  ],
  exports: [RendererRegistry, ImageTransformer, TemplateService, GifRenderer],
})
export class RenderingModule {}
