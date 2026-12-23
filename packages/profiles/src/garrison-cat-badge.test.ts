import { describe, expect, it } from 'vitest';
import { getProfile, renderProfile } from './index.js';
import clientScript from './badges/garrison-cat-badge/client-script.ts';

const values = {
  left: 'LEFT',
  right: 'RIGHT',
  color: '#7EC17E',
  textColor: 'rgb(255, 255, 255)',
  earsPosition: 'left',
};

describe('garrison-cat-badge client shell', () => {
  it('renders a shell document with a mount root and props payload', () => {
    const html = renderProfile('garrison-cat-badge', values);

    expect(
      html.startsWith(
        '<!doctype html><html style="width: fit-content; height: fit-content">',
      ),
    ).toBe(true);
    expect(html).toContain('<div id="badge-root"></div>');
    expect(html).toContain('<script id="badge-props" type="application/json">');
    expect(html).toMatch(/<body[^>]*color:\s*rgb\(255, 255, 255\)/);
    expect(html).not.toContain('__textColor__');
  });

  it('drives the jitter effect through the shared library', () => {
    // Function names are inlined by the bundler, so assert on stable artifacts:
    // the shader uniform names (inside the GLSL string literal) and the
    // shared readiness flag set by startShaderEffect.
    expect(clientScript).toContain('createRoot');
    expect(clientScript).toContain('setBadgeTime');
    expect(clientScript).toContain('__badgeInit');
    expect(clientScript).toContain('uAmplitude');
    expect(clientScript).toContain('uNoiseScale');
    expect(clientScript).toContain('uNoiseSpeed');
    expect(clientScript).toContain('jitterUniforms');
    expect(clientScript).toContain('__badgeEffectReady');
    expect(clientScript).toContain('__badgeEffectFailed');
    expect(clientScript).not.toContain('__jitterReady');
    expect(clientScript).not.toContain('__jitterFailed');
    expect(clientScript).toContain('font-probe');
    // Profile asset paths prove the real client (not a string stub) was bundled.
    expect(clientScript).toContain('garrison-cat-badge-frame.png');
    // The shared chunk stays an external runtime import; editor-facing types
    // come from src/browser-libs.ts via js/browser-libs.d.mts.
    expect(clientScript).toContain('../../js/browser-libs.mjs');
  });

  it('escapes props values through scriptJson', () => {
    const html = renderProfile('garrison-cat-badge', {
      ...values,
      color: '</script>',
    });

    expect(html).toContain('\\u003c/script>');
    expect(html).not.toContain('"</script>"');
  });

  it('declares nearest resizing and jitter timing', () => {
    const profile = getProfile('garrison-cat-badge');

    expect(profile?.resizeKernel).toBe('nearest');
    expect(profile?.animations?.map((animation) => animation.slug)).toEqual(['none', 'jitter']);
    expect(profile?.animations?.find((animation) => animation.slug === 'jitter')).toMatchObject({
      fps: 8,
      durationMs: 1000,
      livePreview: true,
      sourceFromDom: true,
    });
  });
});
