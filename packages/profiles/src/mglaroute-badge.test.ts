import { describe, expect, it } from 'vitest';
import { getProfile, renderProfile } from './index.js';
import clientScript from './badges/mglaroute-badge/client-script.ts';

const values = {
  left: 'Hello',
  right: 'World',
  textColor: 'rgb(255, 255, 255)',
  borderColor: 'rgb(255, 0, 0)',
  leftBgColor: 'rgb(255, 0, 0)',
  rightBgColor: 'rgb(255, 255, 255)',
  hueShift: '0',
};

describe('mglaroute-badge client shell', () => {
  it('renders a shell document with a mount root and props payload', () => {
    const html = renderProfile('mglaroute-badge', values);

    expect(
      html.startsWith(
        '<!doctype html><html style="width: fit-content; height: fit-content">',
      ),
    ).toBe(true);
    expect(html).toContain('<div id="badge-root"></div>');
    expect(html).toContain('<script id="badge-props" type="application/json">');
    expect(html).toContain('<script type="module">');
    expect(html).toContain('Hello');
    expect(html).toContain('World');
    expect(html).toContain('rgb(255, 0, 0)');
    expect(html).toMatch(/<body[^>]*color:\s*rgb\(255, 255, 255\)/);
    expect(html).not.toContain('__textColor__');
    expect(html).not.toContain('{{');
  });

  it('passes format, height and animation into the props payload', () => {
    const html = renderProfile('mglaroute-badge', values, {
      format: 'gif',
      height: '90',
      animation: 'hue',
    });
    const raw = /<script id="badge-props" type="application\/json">([\s\S]*?)<\/script>/.exec(html)?.[1];
    if (raw === undefined) throw new Error('badge props script not found');
    const props = JSON.parse(JSON.parse(raw)) as Record<string, string>;

    expect(props).toMatchObject({
      format: 'gif',
      height: '90',
      animation: 'hue',
      left: 'Hello',
    });
  });

  it('bundles the React client with the badge runtime globals', () => {
    expect(clientScript).toContain('createRoot');
    expect(clientScript).toContain('setBadgeTime');
    expect(clientScript).toContain('__badgeInit');
  });

  it('escapes props values through scriptJson', () => {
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
