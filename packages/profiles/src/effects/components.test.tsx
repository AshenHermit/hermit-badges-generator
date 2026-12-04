import { describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { EffectPageSetup, EffectStyle } from './index.js';

describe('effect React components', () => {
  it('EffectPageSetup renders an inline module script', () => {
    const html = renderToStaticMarkup(createElement(EffectPageSetup, { script: 'console.log(1)' }));
    expect(html).toContain('<script type="module">');
    expect(html).toContain('console.log(1)');
  });

  it('EffectStyle renders the provided css text', () => {
    const html = renderToStaticMarkup(createElement(EffectStyle, { css: 'body{color:red}' }));
    expect(html).toBe('<style>body{color:red}</style>');
  });
});

describe('effects barrel', () => {
  it('re-exports the public surface', async () => {
    const mod = await import('./index.js');
    expect(typeof mod.prepareEffectPage).toBe('function');
    expect(typeof mod.startShaderEffect).toBe('function');
    expect(typeof mod.installSetBadgeTime).toBe('function');
    expect(typeof mod.EffectPageSetup).toBe('function');
    expect(typeof mod.EffectStyle).toBe('function');
  });
});
