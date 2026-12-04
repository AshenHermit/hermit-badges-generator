import { isCacheDisabled, isFreshTemplate, isTruthyEnv, isWatchMode } from './env';

describe('env helpers', () => {
  const KEYS = ['WATCH', 'CACHE_DISABLED', 'FRESH_TEMPLATE', 'FRESH_MANIFEST'] as const;
  const originals = new Map<string, string | undefined>();

  beforeEach(() => {
    for (const key of KEYS) {
      originals.set(key, process.env[key]);
      delete process.env[key];
    }
  });

  afterEach(() => {
    for (const key of KEYS) {
      const value = originals.get(key);
      if (value === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = value;
      }
    }
  });

  it('WATCH=1 makes cache disabled and fresh template true even when legacy flags are false', () => {
    process.env.WATCH = '1';
    process.env.CACHE_DISABLED = 'false';
    process.env.FRESH_TEMPLATE = 'false';
    process.env.FRESH_MANIFEST = 'false';
    expect(isWatchMode()).toBe(true);
    expect(isCacheDisabled()).toBe(true);
    expect(isFreshTemplate()).toBe(true);
  });

  it('legacy flags still work without WATCH', () => {
    process.env.CACHE_DISABLED = 'YeS';
    process.env.FRESH_MANIFEST = 'true';
    expect(isWatchMode()).toBe(false);
    expect(isCacheDisabled()).toBe(true);
    expect(isFreshTemplate()).toBe(true);
  });

  it('FRESH_TEMPLATE wins over FRESH_MANIFEST when both set', () => {
    process.env.FRESH_TEMPLATE = 'false';
    process.env.FRESH_MANIFEST = 'true';
    expect(isFreshTemplate()).toBe(false);
  });

  it('all flags unset means neither bypass', () => {
    expect(isCacheDisabled()).toBe(false);
    expect(isFreshTemplate()).toBe(false);
  });

  it('isTruthyEnv trims and lowercases before matching', () => {
    process.env.WATCH = ' TRUE ';
    expect(isTruthyEnv('WATCH')).toBe(true);
    expect(isTruthyEnv('MISSING_FLAG')).toBe(false);
  });
});
