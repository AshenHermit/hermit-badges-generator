import { describe, expect, it } from 'vitest';
import { getProfile, renderProfile } from './index.js';

const values = {
  left: 'Hello',
  right: 'World',
  borderColor: 'rgb(255, 0, 0)',
  leftBgColor: 'rgb(1, 2, 3)',
  rightBgColor: 'rgb(0, 255, 0)',
  textColor: 'rgb(255, 255, 255)',
  hueShift: '90',
};

describe('mglaroute-badge SSR', () => {
  it('interpolates values without token placeholders', () => {
    const html = renderProfile('mglaroute-badge', values);

    expect(html.startsWith('<!doctype html>')).toBe(true);
    expect(html).toContain('"rgb(255, 0, 0)"');
    expect(html).toContain('Number("90")');
    expect(html).toContain('Hello');
    expect(html).toContain('World');
    expect(html).toContain('color: rgb(255, 255, 255);');
    expect(html).not.toContain('color: "rgb(');
    expect(html).not.toContain('{{');
  });

  it('escapes markup in text nodes', () => {
    const html = renderProfile('mglaroute-badge', {
      ...values,
      left: '</script><script>alert(1)</script>',
    });

    expect(html).not.toContain('<script>alert(1)</script>');
    expect(html).toContain('&lt;script&gt;');
  });

  it('escapes script values through scriptJson', () => {
    const html = renderProfile('mglaroute-badge', {
      ...values,
      borderColor: '</script><script>alert(1)</script>',
      hueShift: '1\u2028<script>\u2029alert(2)</script>',
    });

    expect(html).not.toContain('<script>alert(1)</script>');
    expect(html).not.toContain('<script>alert(2)</script>');
    expect(html).toContain('"\\u003c/script>');
    expect(html).not.toContain('\u2028');
    expect(html).not.toContain('\u2029');
  });

  it('declares both animation slugs with hue timing', () => {
    const profile = getProfile('mglaroute-badge');

    expect(profile?.animations?.map((animation) => animation.slug)).toEqual(['none', 'hue']);
    expect(profile?.animations?.find((animation) => animation.slug === 'hue')).toMatchObject({
      fps: 24,
      durationMs: 2000,
    });
  });
});
