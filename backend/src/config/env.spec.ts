import { getWebpEncodingOptions } from './env';

describe('getWebpEncodingOptions', () => {
  const original = { ...process.env };

  afterEach(() => {
    process.env = { ...original };
  });

  it('returns the documented defaults', () => {
    delete process.env.WEBP_QUALITY;
    delete process.env.WEBP_LOSSLESS;
    delete process.env.WEBP_COMPRESSION_LEVEL;

    expect(getWebpEncodingOptions()).toEqual({
      quality: 90,
      lossless: true,
      compressionLevel: 4,
    });
  });

  it('keeps static webp lossy by default when requested', () => {
    delete process.env.WEBP_QUALITY;
    delete process.env.WEBP_LOSSLESS;
    delete process.env.WEBP_COMPRESSION_LEVEL;

    expect(getWebpEncodingOptions(false)).toEqual({
      quality: 90,
      lossless: false,
      compressionLevel: 4,
    });
  });

  it('parses valid overrides', () => {
    process.env.WEBP_QUALITY = '70';
    process.env.WEBP_LOSSLESS = 'false';
    process.env.WEBP_COMPRESSION_LEVEL = '6';

    expect(getWebpEncodingOptions()).toEqual({
      quality: 70,
      lossless: false,
      compressionLevel: 6,
    });
  });

  it.each([
    ['WEBP_QUALITY', '101', '0-100'],
    ['WEBP_QUALITY', 'nope', 'integer'],
    ['WEBP_COMPRESSION_LEVEL', '9', '0-6'],
    ['WEBP_COMPRESSION_LEVEL', 'nope', '0-6'],
    ['WEBP_LOSSLESS', 'maybe', 'boolean'],
  ])('rejects invalid %s=%s', (name, value, hint) => {
    process.env[name] = value;

    expect(() => getWebpEncodingOptions()).toThrow(name);
    expect(() => getWebpEncodingOptions()).toThrow(hint);
  });
});
