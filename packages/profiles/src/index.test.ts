import { describe, expect, it } from 'vitest';
import { getProfile, profiles, renderProfile, scriptJson } from './index.js';

describe('profiles registry', () => {
  it('exposes an array of profiles', () => {
    expect(Array.isArray(profiles)).toBe(true);
  });

  it('returns undefined for an unknown id', () => {
    expect(getProfile('missing')).toBeUndefined();
  });

  it('throws when rendering an unknown profile', () => {
    expect(() => renderProfile('missing', {})).toThrow(/Unknown profile/);
  });
});

describe('scriptJson', () => {
  it('escapes markup and line separators', () => {
    const result = scriptJson('a</script>\u2028');
    expect(typeof result).toBe('string');
    expect(result).not.toContain('<');
    expect(result).not.toContain('\u2028');
  });
});
