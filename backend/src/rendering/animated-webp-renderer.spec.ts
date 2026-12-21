import fs = require('node:fs');
import * as os from 'node:os';
import * as path from 'node:path';
import { AnimationProfile, TemplateDefinition } from '../templates/template-definition';
import { TemplateManifestService } from '../templates/template-manifest.service';
import { TemplateParamsService } from '../templates/template-params.service';
import { AnimatedWebpRenderer } from './animated-webp-renderer';
import { BrowserRenderer, RenderFramesInput } from './browser-renderer';
import { FfmpegRunner } from './ffmpeg-runner';
import { ImageTransformer } from './image-transformer';

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const WEBP = Buffer.from('RIFF....WEBP');
const TEMP_DIR = path.join(os.tmpdir(), 'badge-webp-test');
const HUE: AnimationProfile = { slug: 'hue', fps: 24, durationMs: 2000 };
const HEIGHT = 60;
const definition: TemplateDefinition = new TemplateManifestService().get('mglaroute-badge');
const values = new TemplateParamsService().resolve(definition, {
  left: 'Hello',
  right: 'World',
});

interface Fakes {
  renderer: AnimatedWebpRenderer;
  browser: { renderFrames: jest.Mock };
  transformer: { transform: jest.Mock };
  ffmpeg: { run: jest.Mock };
}

function fakeRenderer(): Fakes {
  const browser = {
    renderFrames: jest.fn().mockImplementation(async (input: RenderFramesInput) =>
      input.frames.map(() => PNG),
    ),
  };
  const transformer = {
    transform: jest.fn().mockImplementation(async (png: Buffer) => png),
  };
  const ffmpeg = { run: jest.fn().mockResolvedValue(WEBP) };
  return {
    renderer: new AnimatedWebpRenderer(
      browser as unknown as BrowserRenderer,
      transformer as unknown as ImageTransformer,
      ffmpeg as unknown as FfmpegRunner,
    ),
    browser,
    transformer,
    ffmpeg,
  };
}

function stubFileSystem(): {
  mkdtemp: jest.SpyInstance;
  write: jest.SpyInstance;
  rm: jest.SpyInstance;
} {
  return {
    mkdtemp: jest.spyOn(fs, 'mkdtempSync').mockReturnValue(TEMP_DIR),
    write: jest.spyOn(fs, 'writeFileSync').mockReturnValue(undefined),
    rm: jest.spyOn(fs, 'rmSync').mockReturnValue(undefined),
  };
}

describe('AnimatedWebpRenderer', () => {
  const env = { ...process.env };

  afterEach(() => {
    process.env = { ...env };
    jest.restoreAllMocks();
  });

  it('renders frames and pipes a lossless animated webp with alpha', async () => {
    const { renderer, browser, transformer, ffmpeg } = fakeRenderer();
    const { mkdtemp, write, rm } = stubFileSystem();

    const result = await renderer.render({
      template: definition,
      values,
      profile: HUE,
      height: HEIGHT,
    });

    expect(result).toEqual(WEBP);
    expect(mkdtemp).toHaveBeenCalledWith(path.join(os.tmpdir(), 'badge-webp-'));
    const input = browser.renderFrames.mock.calls[0][0] as RenderFramesInput;
    expect(input.options).toEqual({ animation: 'hue' });
    expect(input.frames).toHaveLength(48);
    expect(input.frames[0]).toEqual({ time: 0, slug: 'hue' });
    expect(transformer.transform).toHaveBeenCalledTimes(48);
    expect(transformer.transform).toHaveBeenCalledWith(PNG, 'png', HEIGHT, undefined);
    expect(write).toHaveBeenCalledTimes(48);
    expect(write).toHaveBeenCalledWith(path.join(TEMP_DIR, 'frame0000.png'), PNG);
    expect(ffmpeg.run).toHaveBeenCalledWith([
      '-framerate', '24',
      '-i', path.join(TEMP_DIR, 'frame%04d.png'),
      '-c:v', 'libwebp_anim',
      '-lossless', '1',
      '-quality', '90',
      '-compression_level', '4',
      '-loop', '0',
      '-f', 'webp',
      'pipe:1',
    ]);
    expect(rm).toHaveBeenCalledWith(TEMP_DIR, { recursive: true, force: true });
  });

  it('uses WEBP_* env overrides for ffmpeg encoding', async () => {
    process.env.WEBP_QUALITY = '70';
    process.env.WEBP_LOSSLESS = 'false';
    process.env.WEBP_COMPRESSION_LEVEL = '6';
    const { renderer, ffmpeg } = fakeRenderer();
    stubFileSystem();

    await renderer.render({
      template: definition,
      values,
      profile: HUE,
      height: HEIGHT,
    });

    const args = ffmpeg.run.mock.calls[0][0] as string[];
    expect(args).toContain('-lossless');
    expect(args[args.indexOf('-lossless') + 1]).toBe('0');
    expect(args[args.indexOf('-quality') + 1]).toBe('70');
    expect(args[args.indexOf('-compression_level') + 1]).toBe('6');
  });

  it('removes the temp directory when ffmpeg fails', async () => {
    const { renderer, ffmpeg } = fakeRenderer();
    ffmpeg.run.mockRejectedValue(new Error('ffmpeg failed'));
    const { rm } = stubFileSystem();

    await expect(
      renderer.render({
        template: definition,
        values,
        profile: HUE,
        height: HEIGHT,
      }),
    ).rejects.toThrow('ffmpeg failed');
    expect(rm).toHaveBeenCalledWith(TEMP_DIR, { recursive: true, force: true });
  });
});
