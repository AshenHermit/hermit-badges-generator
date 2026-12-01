import { describe, expect, it } from 'vitest';
import { getProfile, renderProfile } from './index.js';

const values = {
  left: 'LEFT',
  right: 'RIGHT',
  color: '#7EC17E',
  textColor: '#e8e6df',
  earsPosition: 'left',
};

describe('garrison-cat-badge SSR', () => {
  it('interpolates values without token placeholders', () => {
    const html = renderProfile('garrison-cat-badge', values);

    expect(html).toContain('<script type="module">');
    expect(html).toContain('async function initJitter() {');
    expect(html).toContain('ears-pos-left');
    expect(html).toContain('LEFT');
    expect(html).toContain('RIGHT');
    expect(html).toContain('change_color(image, DEFAULT_COLOR, "#7EC17E")');
    expect(html).not.toContain('{{');
  });

  it('escapes script values through scriptJson', () => {
    const html = renderProfile('garrison-cat-badge', {
      ...values,
      color: '</script>',
    });

    // scriptJson escapes '<' (and U+2028/U+2029) but not '>'.
    expect(html).toContain('\\u003c/script>');
    expect(html).not.toContain('"</script>"');
  });

  it('declares nearest resizing and jitter timing', () => {
    const profile = getProfile('garrison-cat-badge');

    expect(profile?.resizeKernel).toBe('nearest');
    expect(profile?.animations?.map((animation) => animation.slug)).toEqual(['none', 'jitter']);
    expect(profile?.animations?.find((animation) => animation.slug === 'jitter')).toMatchObject({
      fps: 24,
      durationMs: 2000,
    });
  });
});
