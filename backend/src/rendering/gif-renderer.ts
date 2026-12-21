import { Inject, Injectable } from '@nestjs/common';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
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

export interface GifRenderInput {
  template: TemplateDefinition;
  values: ResolvedValues;
  options?: RenderOptions;
  profile: AnimationProfile;
  height: number;
}

const GIF_FILTER = '[0:v]split[a][b];[a]palettegen[p];[b][p]paletteuse[v]';

@Injectable()
export class GifRenderer {
  constructor(
    private readonly browser: BrowserRenderer,
    private readonly transformer: ImageTransformer,
    @Inject(FFMPEG_RUNNER) private readonly ffmpeg: FfmpegRunner,
  ) {}

  async render(input: GifRenderInput): Promise<Buffer> {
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

    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'badge-gif-'));
    try {
      for (const [index, frame] of rendered.entries()) {
        const png = await this.transformer.transform(
          frame,
          'png',
          input.height,
          input.template.resizeKernel,
        );
        const name = `frame${String(index + 1).padStart(4, '0')}.png`;
        fs.writeFileSync(path.join(dir, name), png);
      }
      return await this.ffmpeg.run([
        '-framerate',
        String(fps),
        '-i',
        path.join(dir, 'frame%04d.png'),
        '-filter_complex',
        GIF_FILTER,
        '-map',
        '[v]',
        '-loop',
        '0',
        '-f',
        'gif',
        'pipe:1',
      ]);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }
}
