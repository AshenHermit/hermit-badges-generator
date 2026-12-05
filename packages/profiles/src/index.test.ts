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

describe('garrison-cat-badge config', () => {
  function readConfig(html: string): Record<string, string> {
    const body = /<script id="badge-config" type="application\/json">([\s\S]*?)<\/script>/.exec(
      html,
    )?.[1];
    expect(body).toBeDefined();
    // `scriptJson` wraps the payload in a JSON string, so clients unwrap twice.
    const once: unknown = JSON.parse(body as string);
    const parsed = typeof once === 'string' ? JSON.parse(once) : once;
    return parsed as Record<string, string>;
  }

  it('round-trips earsPosition for every select option', () => {
    for (const earsPosition of ['left', 'center', 'right']) {
      const html = renderProfile('garrison-cat-badge', {
        left: 'Hello',
        right: 'World',
        earsPosition,
      });
      expect(html).toContain(`class="ears ears-pos-${earsPosition}"`);
      expect(readConfig(html).earsPosition).toBe(earsPosition);
    }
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
