import { describe, expect, it } from 'vitest';
import { getProfile, renderProfile } from './index.js';
import clientScript from './mglaroute-badge/client-script.ts';

const values = {
  left: 'Hello',
  right: 'World',
  textColor: 'rgb(255, 255, 255)',
  borderColor: 'rgb(255, 0, 0)',
  leftBgColor: 'rgb(255, 0, 0)',
  rightBgColor: 'rgb(255, 255, 255)',
  hueShift: '0',
};

describe('mglaroute-badge SSR', () => {
  it('renders a full HTML document', () => {
    const html = renderProfile('mglaroute-badge', values);

    expect(html).toMatch(/^<!doctype html>/);
  });

  it('interpolates values without token placeholders', () => {
    const html = renderProfile('mglaroute-badge', values);

    expect(html).toContain('<script type="module">');
    expect(html).toContain('Hello');
    expect(html).toContain('World');
    expect(html).toContain('rgb(255, 0, 0)');
    // Text color is applied as an inline body style, not a CSS token.
    expect(html).toMatch(/<body[^>]*color:\s*rgb\(255, 255, 255\)/);
    expect(html).not.toContain('__textColor__');
    expect(html).not.toContain('{{');
  });

  it('signals client readiness to the renderer', () => {
    expect(clientScript).toContain('__badgeInit = "done"');
  });

  it('escapes script values through scriptJson', () => {
    const html = renderProfile('mglaroute-badge', {
      ...values,
      textColor: '</script>',
    });

    // scriptJson escapes '<' as '\u003c', '>' as '\u003e'.
    expect(html).toContain('\\u003c/script>');
    expect(html).not.toContain('"</script>"');
  });

  it('declares hue animation', () => {
    const profile = getProfile('mglaroute-badge');

    expect(profile?.animations?.map((animation) => animation.slug)).toEqual(['none', 'hue']);
  });
});
