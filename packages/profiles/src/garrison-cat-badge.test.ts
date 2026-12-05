import { describe, expect, it } from 'vitest';
import { getProfile, renderProfile } from './index.js';
import clientScript from './garrison-cat-badge/client-script.ts';

const values = {
  left: 'LEFT',
  right: 'RIGHT',
  color: '#7EC17E',
  textColor: '#e8e6df',
  earsPosition: 'left',
};

describe('garrison-cat-badge SSR', () => {
  it('renders badge DOM from the static stylesheet without tokens', () => {
    const html = renderProfile('garrison-cat-badge', values);

    expect(html).toContain('badge-left-part');
    expect(html).toContain('badge-right-part');
    expect(html).toContain('LEFT');
    expect(html).toContain('RIGHT');
    // Text color is applied via inline style, not a CSS token.
    expect(html).not.toContain('__textColor__');
  });

  it('drives the jitter effect through the shared library', () => {
    // Function names are inlined by the bundler, so assert on stable artifacts:
    // the shader uniform names (inside the GLSL string literal) and the
    // shared readiness flag set by startShaderEffect.
    expect(clientScript).toContain('uAmplitude');
    expect(clientScript).toContain('uNoiseScale');
    expect(clientScript).toContain('uNoiseSpeed');
    expect(clientScript).toContain('jitterUniforms');
    expect(clientScript).toContain('__badgeEffectReady');
    // Profile asset paths prove the real client (not a string stub) was bundled.
    expect(clientScript).toContain('garrison-cat-badge-frame.png');
    // The shared chunk stays an external runtime import; editor-facing types
    // come from src/browser-libs.ts via js/browser-libs.d.mts.
    expect(clientScript).toContain('../../js/browser-libs.mjs');
  });

  it('escapes script values through scriptJson', () => {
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
      fps: 24,
      durationMs: 2000,
      livePreview: true,
      sourceFromDom: true,
    });
  });
});
