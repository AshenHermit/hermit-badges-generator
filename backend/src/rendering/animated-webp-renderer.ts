import { Inject, Injectable } from '@nestjs/common';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { getWebpEncodingOptions } from '../config/env';
import {
  AnimationProfile,
  RenderOptions,
  TemplateDefinition,
} from '../templates/template-definition';
import { ResolvedValues } from '../templates/template-params.service';
import { getFramePlan } from './animation-frames';
import { BrowserRenderer } from './browser-renderer';
import { FFMPEG_RUNNER, FfmpegRunner } from './ffmpeg-runner';
import { ImageTransformer } from './image-transformer';

export interface AnimatedWebpRenderInput {
  template: TemplateDefinition;
  values: ResolvedValues;
  options?: RenderOptions;
  profile: AnimationProfile;
  height: number;
}

@Injectable()
export class AnimatedWebpRenderer {
  constructor(
    private readonly browser: BrowserRenderer,
    private readonly transformer: ImageTransformer,
    @Inject(FFMPEG_RUNNER) private readonly ffmpeg: FfmpegRunner,
  ) {}

  async render(input: AnimatedWebpRenderInput): Promise<Buffer> {
    const { profile } = input;
    const { fps, frames, authoredFrame } = getFramePlan(
      input.template,
      profile,
    );

    const rendered = await this.browser.renderFrames({
      template: input.template,
      values: input.values,
      options: { ...input.options, animation: profile.slug },
      frames,
      authoredFrame,
    });

    const { quality, lossless, compressionLevel } = getWebpEncodingOptions();
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'badge-webp-'));
    try {
      for (const [index, frame] of rendered.entries()) {
        const png = await this.transformer.transform(
          frame,
          'png',
          input.height,
          input.template.resizeKernel,
        );
        const name = `frame${String(index).padStart(4, '0')}.png`;
        fs.writeFileSync(path.join(dir, name), png);
      }
      return await this.ffmpeg.run([
        '-framerate',
        String(fps),
        '-i',
        path.join(dir, 'frame%04d.png'),
        '-c:v',
        'libwebp_anim',
        '-lossless',
        lossless ? '1' : '0',
        '-quality',
        String(quality),
        '-compression_level',
        String(compressionLevel),
        '-loop',
        '0',
        '-f',
        'webp',
        'pipe:1',
      ]);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }
}
