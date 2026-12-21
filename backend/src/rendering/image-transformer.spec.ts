import sharp from 'sharp';
import { ImageTransformer } from './image-transformer';

describe('ImageTransformer', () => {
  let source: Buffer;
  let checkerboard: Buffer;
  const originalWebpEnv = {
    quality: process.env.WEBP_QUALITY,
    lossless: process.env.WEBP_LOSSLESS,
    compressionLevel: process.env.WEBP_COMPRESSION_LEVEL,
  };

  afterEach(() => {
    for (const [key, value] of Object.entries(originalWebpEnv)) {
      const name = `WEBP_${key.toUpperCase()}`;
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
    jest.restoreAllMocks();
  });

  beforeAll(async () => {
    source = await sharp({
      create: {
        width: 302,
        height: 181,
        channels: 4,
        background: { r: 0, g: 0, b: 0, alpha: 0 },
      },
    })
      .png()
      .toBuffer();
    checkerboard = await sharp(
      Buffer.from([0, 0, 0, 255, 255, 255, 255, 255, 255, 0, 0, 0]),
      { raw: { width: 2, height: 2, channels: 3 } },
    )
      .png()
      .toBuffer();
  });

  const transformer = new ImageTransformer();

  it('resizes PNG to the requested height, preserving aspect ratio and alpha', async () => {
    const output = await transformer.transform(source, 'png', 60);
    const metadata = await sharp(output).metadata();

    expect(metadata.height).toBe(60);
    expect(metadata.hasAlpha).toBe(true);
    expect(Math.abs(metadata.width! / metadata.height! - 302 / 181)).toBeLessThan(0.02);
  });

  it('emits PNG magic bytes for png output', async () => {
    const output = await transformer.transform(source, 'png', 60);

    expect(output.subarray(0, 8)).toEqual(
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    );
  });

  it('emits a RIFF/WEBP container for webp output', async () => {
    const output = await transformer.transform(source, 'webp', 60);
    const metadata = await sharp(output).metadata();

    expect(output.subarray(0, 4).toString('ascii')).toBe('RIFF');
    expect(output.subarray(8, 12).toString('ascii')).toBe('WEBP');
    expect(metadata.hasAlpha).toBe(true);
  });

  it('produces byte-identical output for identical requests', async () => {
    const first = await transformer.transform(source, 'png', 60);
    const second = await transformer.transform(source, 'png', 60);

    expect(first.equals(second)).toBe(true);
  });

  it('nearest keeps hard edges while cubic blends them', async () => {
    const nearest = await sharp(
      await transformer.transform(checkerboard, 'png', 4, 'nearest'),
    )
      .raw()
      .toBuffer();
    const smooth = await sharp(
      await transformer.transform(checkerboard, 'png', 4, 'cubic'),
    )
      .raw()
      .toBuffer();

    expect([...new Set(nearest)].sort()).toEqual([0, 255]);
    expect([...smooth].some((value) => value !== 0 && value !== 255)).toBe(true);
  });

  it('applies the kernel to webp output as well', async () => {
    const nearest = await sharp(
      await transformer.transform(checkerboard, 'webp', 4, 'nearest'),
    )
      .raw()
      .toBuffer();
    const smooth = await sharp(
      await transformer.transform(checkerboard, 'webp', 4, 'cubic'),
    )
      .raw()
      .toBuffer();
    const midTones = (pixels: Buffer) =>
      [...pixels].filter((value) => value > 50 && value < 205).length;

    expect(midTones(nearest)).toBe(0);
    expect(midTones(smooth)).toBeGreaterThan(10);
  });

  it('keeps default static webp byte-identical to the previous sharp output', async () => {
    delete process.env.WEBP_QUALITY;
    delete process.env.WEBP_LOSSLESS;
    delete process.env.WEBP_COMPRESSION_LEVEL;
    const expected = await sharp(source).resize({ height: 60 }).webp({ quality: 90 }).toBuffer();

    const output = await transformer.transform(source, 'webp', 60);

    expect(output.equals(expected)).toBe(true);
  });

  it('uses WEBP_* env overrides for static webp encoding', async () => {
    process.env.WEBP_QUALITY = '70';
    process.env.WEBP_LOSSLESS = 'false';
    process.env.WEBP_COMPRESSION_LEVEL = '6';
    const webp = jest.spyOn(
      Object.getPrototypeOf(sharp(checkerboard)),
      'webp',
    );

    await transformer.transform(checkerboard, 'webp', 4);

    expect(webp).toHaveBeenCalledWith({
      quality: 70,
      lossless: false,
      effort: 6,
    });
  });
});
