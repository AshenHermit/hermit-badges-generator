const TRUTHY_VALUES = ['1', 'true', 'yes'];

export function isTruthyEnv(name: string): boolean {
  return TRUTHY_VALUES.includes((process.env[name] ?? '').trim().toLowerCase());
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
