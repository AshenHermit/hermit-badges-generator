const TRUTHY_VALUES = ['1', 'true', 'yes'];
const FALSY_VALUES = ['0', 'false', 'no'];

export function isTruthyEnv(name: string): boolean {
  return TRUTHY_VALUES.includes((process.env[name] ?? '').trim().toLowerCase());
}

export interface WebpEncodingOptions {
  /** 0-100, sharp quality and ffmpeg -quality. */
  quality: number;
  /** Preserve all colour/alpha detail; ffmpeg -lossless, sharp lossless. */
  lossless: boolean;
  /** 0-6, sharp effort and ffmpeg -compression_level. */
  compressionLevel: number;
}

function parseWebpInt(name: string, raw: string | undefined, min: number, max: number, fallback: number): number {
  if (raw === undefined || raw.trim() === '') return fallback;
  const value = Number(raw.trim());
  if (!Number.isInteger(value)) {
    throw new Error(`${name}: must be an integer in range ${min}-${max}`);
  }
  if (value < min || value > max) {
    throw new Error(`${name}: must be in range ${min}-${max}`);
  }
  return value;
}

function parseWebpBoolean(name: string, raw: string | undefined, fallback: boolean): boolean {
  if (raw === undefined || raw.trim() === '') return fallback;
  const value = raw.trim().toLowerCase();
  if (TRUTHY_VALUES.includes(value)) return true;
  if (FALSY_VALUES.includes(value)) return false;
  throw new Error(`${name}: must be a boolean (1/true/yes or 0/false/no)`);
}

/**
 * WebP encoding knobs are operator settings, not request parameters.
 * Animated WebP defaults to lossless; static WebP passes `false` to preserve the
 * previous sharp output unless the operator explicitly sets WEBP_LOSSLESS.
 */
export function getWebpEncodingOptions(defaultLossless = true): WebpEncodingOptions {
  return {
    quality: parseWebpInt('WEBP_QUALITY', process.env.WEBP_QUALITY, 0, 100, 90),
    lossless: parseWebpBoolean('WEBP_LOSSLESS', process.env.WEBP_LOSSLESS, defaultLossless),
    compressionLevel: parseWebpInt(
      'WEBP_COMPRESSION_LEVEL',
      process.env.WEBP_COMPRESSION_LEVEL,
      0,
      6,
      4,
    ),
  };
}

/** WATCH short-circuits both bypass flags; existing env flags stay authoritative when it is off. */
export function isWatchMode(): boolean {
  return isTruthyEnv('WATCH');
}

export function isCacheDisabled(): boolean {
  return isWatchMode() || isTruthyEnv('CACHE_DISABLED');
}

/** FRESH_TEMPLATE wins when present (even if falsy value); FRESH_MANIFEST is its deprecated alias. */
export function isFreshTemplate(): boolean {
  if (isWatchMode()) return true;
  const raw = process.env.FRESH_TEMPLATE || process.env.FRESH_MANIFEST || '';
  return TRUTHY_VALUES.includes(raw.trim().toLowerCase());
}
