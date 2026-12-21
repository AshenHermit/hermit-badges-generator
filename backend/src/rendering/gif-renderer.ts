import { Inject, Injectable } from '@nestjs/common';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import {
  AnimationProfile,
  NO_ANIMATION,
  RenderOptions,
  TemplateDefinition,
} from '../templates/template-definition';
import { ResolvedValues } from '../templates/template-params.service';
import {
  AuthoredFrameResolver,
  BrowserRenderer,
  RenderFrame,
} from './browser-renderer';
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

/** Build a frame reader from the animation's declared authored frame manifest. */
function authoredFrameResolver(
  template: TemplateDefinition,
  profile: AnimationProfile,
  fps: number,
  frameCount: number,
): AuthoredFrameResolver | undefined {
  const declared = profile.authoredFrames;
  if (!declared) return undefined;
  const sequences = Array.isArray(declared) ? declared : [declared];
  if (sequences.length === 0) return undefined;

  const readers = sequences.map((sequence) => {
    const start = sequence.startIndex ?? 1;
    const pad = sequence.pad ?? 4;
    const dir = path.join(template.assetDir, sequence.dir);
    return (index: number) => {
      const number = String(start + index).padStart(pad, '0');
      const name = sequence.filePattern.replaceAll('{index}', number);
      return fs.readFileSync(path.join(dir, name));
    };
  });

  if (readers.length === 1) {
    const read = readers[0];
    return (time: number) => {
      const index = Math.round(time / (1000 / fps)) % frameCount;
      return read(index);
    };
  }

  return (time: number) => {
    const index = Math.round(time / (1000 / fps)) % frameCount;
    return readers.map((read) => read(index));
  };
}

function requireTiming(
  profile: AnimationProfile,
  field: 'fps' | 'durationMs',
): number {
  const value = profile[field];
  if (value === undefined) {
    throw new Error(`animation profile "${profile.slug}" is missing ${field}`);
  }
  return value;
}

@Injectable()
export class GifRenderer {
  constructor(
    private readonly browser: BrowserRenderer,
    private readonly transformer: ImageTransformer,
    @Inject(FFMPEG_RUNNER) private readonly ffmpeg: FfmpegRunner,
  ) {}

  async render(input: GifRenderInput): Promise<Buffer> {
    const { profile } = input;
    const animated = profile.slug !== NO_ANIMATION;
    const fps = animated ? requireTiming(profile, 'fps') : 1;
    const durationMs = animated ? requireTiming(profile, 'durationMs') : 0;
    const frameCount = animated
      ? Math.max(1, Math.round((fps * durationMs) / 1000))
      : 1;

    const frames: RenderFrame[] = Array.from({ length: frameCount }, (_, n) => ({
      time: Math.round((n * durationMs) / frameCount),
      ...(animated ? { slug: profile.slug } : {}),
    }));

    const authoredFrame = animated
      ? authoredFrameResolver(input.template, profile, fps, frameCount)
      : undefined;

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
