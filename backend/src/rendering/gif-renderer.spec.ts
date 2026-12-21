import fs = require('node:fs');
import * as os from 'node:os';
import * as path from 'node:path';
import {
  AnimationProfile,
  NO_ANIMATION,
  TemplateDefinition,
} from '../templates/template-definition';
import { TemplateManifestService } from '../templates/template-manifest.service';
import { TemplateParamsService } from '../templates/template-params.service';
import { BrowserRenderer, RenderFrame, RenderFramesInput } from './browser-renderer';
import { FfmpegRunner } from './ffmpeg-runner';
import { GifRenderer } from './gif-renderer';
import { ImageTransformer } from './image-transformer';

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4]);
const GIF = Buffer.from('GIF89a');
const TEMP_DIR = path.join(os.tmpdir(), 'badge-gif-test');
const HUE: AnimationProfile = { slug: 'hue', fps: 24, durationMs: 2000 };
const NONE: AnimationProfile = { slug: NO_ANIMATION };
const FILTER = '[0:v]split[a][b];[a]palettegen[p];[b][p]paletteuse[v]';
const HEIGHT = 60;

const definition: TemplateDefinition = new TemplateManifestService().get('mglaroute-badge');
const values = new TemplateParamsService().resolve(definition, {
  left: 'Hello',
  right: 'World',
});

interface Fakes {
  renderer: GifRenderer;
  browser: { renderFrames: jest.Mock };
  transformer: { transform: jest.Mock };
  ffmpeg: { run: jest.Mock };
}

function fakeRenderer(): Fakes {
  const browser = {
    renderFrames: jest
      .fn()
      .mockImplementation(async (input: RenderFramesInput) =>
        input.frames.map(() => PNG),
      ),
  };
  const transformer = {
    transform: jest.fn().mockImplementation(async (png: Buffer) => png),
  };
  const ffmpeg = { run: jest.fn().mockResolvedValue(GIF) };
  return {
    renderer: new GifRenderer(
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
  const mkdtemp = jest.spyOn(fs, 'mkdtempSync').mockReturnValue(TEMP_DIR);
  const write = jest.spyOn(fs, 'writeFileSync').mockReturnValue(undefined);
  const rm = jest.spyOn(fs, 'rmSync').mockReturnValue(undefined);
  return { mkdtemp, write, rm };
}

describe('GifRenderer', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('renders every hue frame, resizes it and pipes the encoded gif', async () => {
    const { renderer, browser, transformer, ffmpeg } = fakeRenderer();
    const { mkdtemp, write, rm } = stubFileSystem();

    const result = await renderer.render({
      template: definition,
      values,
      profile: HUE,
      height: HEIGHT,
    });

    expect(mkdtemp).toHaveBeenCalledWith(path.join(os.tmpdir(), 'badge-gif-'));
    expect(browser.renderFrames).toHaveBeenCalledTimes(1);
    const input = browser.renderFrames.mock.calls[0][0] as RenderFramesInput;
    expect(input.options).toEqual({ animation: 'hue' });
    const { frames } = input;
    expect(frames).toHaveLength(48);
    expect(frames[0]).toEqual({ time: 0, slug: 'hue' });
    expect(frames[47]).toEqual({ time: 1958, slug: 'hue' });
    expect(frames.every((frame: RenderFrame) => frame.slug === 'hue')).toBe(true);

    expect(transformer.transform).toHaveBeenCalledTimes(48);
    expect(transformer.transform).toHaveBeenNthCalledWith(
      1,
      PNG,
      'png',
      HEIGHT,
      definition.resizeKernel,
    );

    expect(write).toHaveBeenCalledTimes(48);
    expect(
      write.mock.calls.map(([file]) => path.basename(String(file))),
    ).toEqual(
      Array.from({ length: 48 }, (_, index) =>
        `frame${String(index + 1).padStart(4, '0')}.png`,
      ),
    );
    expect(path.dirname(String(write.mock.calls[0][0]))).toBe(TEMP_DIR);

    expect(ffmpeg.run).toHaveBeenCalledTimes(1);
    expect(ffmpeg.run).toHaveBeenCalledWith([
      '-framerate',
      '24',
      '-i',
      path.join(TEMP_DIR, 'frame%04d.png'),
      '-filter_complex',
      FILTER,
      '-map',
      '[v]',
      '-loop',
      '0',
      '-f',
      'gif',
      'pipe:1',
    ]);
    expect(result).toBe(GIF);
    expect(rm).toHaveBeenCalledTimes(1);
    expect(rm).toHaveBeenCalledWith(TEMP_DIR, { recursive: true, force: true });
  });

  it('supplies each crab authored frame exactly once', async () => {
    const { renderer, browser } = fakeRenderer();
    stubFileSystem();
    const read = jest.spyOn(fs, 'readFileSync').mockReturnValue(PNG);
    const crabDefinition = new TemplateManifestService().get('crab-badge');
    const crabValues = new TemplateParamsService().resolve(crabDefinition, {
      left: 'Hello',
      right: 'World',
    });

    const profile = crabDefinition.animations?.find(
      (item) => item.slug === 'idle',
    );
    if (!profile) throw new Error('crab-badge is missing the idle animation');

    await renderer.render({
      template: crabDefinition,
      values: crabValues,
      profile,
      height: HEIGHT,
    });

    const input = browser.renderFrames.mock.calls[0][0] as RenderFramesInput;
    expect(input.frames).toHaveLength(50);
    expect(input.authoredFrame).toEqual(expect.any(Function));
    const authoredFrame = input.authoredFrame as (time: number) => Buffer;
    for (const frame of input.frames) {
      expect(authoredFrame(frame.time)).toBe(PNG);
    }
    expect(read.mock.calls.map(([file]) => path.basename(String(file)))).toEqual(
      Array.from(
        { length: 50 },
        (_, index) => `frame${String(index + 1).padStart(4, '0')}.png`,
      ),
    );
  });

  it('reads authored frames from the profile manifest without template-specific knowledge', async () => {
    const { renderer, browser } = fakeRenderer();
    stubFileSystem();
    const read = jest.spyOn(fs, 'readFileSync').mockReturnValue(PNG);
    const profile: AnimationProfile = {
      slug: 'hue',
      fps: 24,
      durationMs: 2083,
      authoredFrames: {
        dir: 'custom/frames',
        filePattern: 'f-{index}.png',
        startIndex: 0,
        pad: 2,
      },
    };

    await renderer.render({
      template: definition,
      values,
      profile,
      height: HEIGHT,
    });

    const input = browser.renderFrames.mock.calls[0][0] as RenderFramesInput;
    expect(input.frames).toHaveLength(50);
    expect(input.authoredFrame).toEqual(expect.any(Function));
    const authoredFrame = input.authoredFrame as (time: number) => Buffer;
    for (const frame of input.frames) {
      authoredFrame(frame.time);
    }
    expect(read.mock.calls.map(([file]) => path.relative(definition.assetDir, String(file)))).toEqual(
      Array.from(
        { length: 50 },
        (_, index) => path.join('custom', 'frames', `f-${String(index).padStart(2, '0')}.png`),
      ),
    );
  });

  it('reads every authored frame set in manifest order', async () => {
    const { renderer, browser } = fakeRenderer();
    stubFileSystem();
    const read = jest.spyOn(fs, 'readFileSync').mockReturnValue(PNG);
    const profile: AnimationProfile = {
      slug: 'hue',
      fps: 24,
      durationMs: 2083,
      authoredFrames: [
        { dir: 'frames/back', filePattern: 'back{index}.png', startIndex: 0, pad: 2 },
        { dir: 'frames/front', filePattern: 'front{index}.png' },
      ],
    };

    await renderer.render({
      template: definition,
      values,
      profile,
      height: HEIGHT,
    });

    const input = browser.renderFrames.mock.calls[0][0] as RenderFramesInput;
    const authoredFrame = input.authoredFrame as (time: number) => Buffer[];
    expect(authoredFrame(input.frames[0].time)).toEqual([PNG, PNG]);
    expect(read.mock.calls.slice(0, 2).map(([file]) => path.relative(definition.assetDir, String(file)))).toEqual([
      path.join('frames', 'back', 'back00.png'),
      path.join('frames', 'front', 'front0001.png'),
    ]);
  });

  it('synthesizes a single hook-free frame for the none profile', async () => {
    const { renderer, browser, ffmpeg } = fakeRenderer();
    stubFileSystem();

    await renderer.render({
      template: definition,
      values,
      profile: NONE,
      height: HEIGHT,
    });

    const { frames } = browser.renderFrames.mock.calls[0][0] as RenderFramesInput;
    expect(frames).toEqual([{ time: 0 }]);
    expect('slug' in frames[0]).toBe(false);

    expect(ffmpeg.run).toHaveBeenCalledTimes(1);
    const args = ffmpeg.run.mock.calls[0][0] as string[];
    expect(args.slice(0, 2)).toEqual(['-framerate', '1']);
  });

  it('produces at least one frame for a sub-millisecond profile', async () => {
    const { renderer, browser } = fakeRenderer();
    stubFileSystem();

    await renderer.render({
      template: definition,
      values,
      profile: { slug: 'hue', fps: 1, durationMs: 1 },
      height: HEIGHT,
    });

    const { frames } = browser.renderFrames.mock.calls[0][0] as RenderFramesInput;
    expect(frames).toEqual([{ time: 0, slug: 'hue' }]);
  });

  it('propagates ffmpeg failures and removes the temporary directory', async () => {
    const { renderer, ffmpeg } = fakeRenderer();
    const { rm } = stubFileSystem();
    const failure = new Error('ffmpeg failed: boom');
    ffmpeg.run.mockRejectedValue(failure);

    await expect(
      renderer.render({
        template: definition,
        values,
        profile: HUE,
        height: HEIGHT,
      }),
    ).rejects.toBe(failure);

    expect(rm).toHaveBeenCalledTimes(1);
    expect(rm).toHaveBeenCalledWith(TEMP_DIR, { recursive: true, force: true });
  });
});
