import { TemplateDefinition } from '../templates/template-definition';
import { TemplateManifestService } from '../templates/template-manifest.service';
import { TemplateParamsService } from '../templates/template-params.service';
import { TemplateService } from './template.service';

describe('TemplateService', () => {
  const manifests = new TemplateManifestService();
  const params = new TemplateParamsService();
  const definition: TemplateDefinition = manifests.get('mglaroute-badge');

  function values(overrides: Record<string, string> = {}) {
    return params.resolve(definition, { left: 'L', right: 'R', ...overrides });
  }

  it('escapes user text before injecting it into the rendered HTML', () => {
    const service = new TemplateService();

    const html = service.renderHtml(
      definition,
      values({ left: '<b>&"', right: "x'y" }),
    );

    expect(html).toContain('&lt;b&gt;&amp;&quot;');
    expect(html).not.toContain('<b>');
    expect(html).toContain('x&#x27;y');
  });

  it('substitutes color variables and the text color', () => {
    const service = new TemplateService();

    const html = service.renderHtml(
      definition,
      values({
        borderColor: '#ff0000',
        leftBgColor: 'rgb(1,2,3)',
        rightBgColor: '#0f0',
        textColor: '#ffffff',
      }),
    );

    // Frame paths are rebuilt in the client script from data constants, so the
    // color substitution lives as a JSON config in the inlined HTML.
    expect(html).toContain('rgb(1, 2, 3)');
    expect(html).toContain('rgb(0, 255, 0)');
    expect(html).toContain('color:rgb(255, 255, 255)');
  });

  it('returns rendered markup without token placeholders', () => {
    const html = new TemplateService().renderHtml(definition, values());

    expect(typeof html).toBe('string');
    // The inlined client bundle contains unrelated `{{...}}` snippets from
    // pixi.js shader helpers, so only check that no template token survived.
    expect(html).not.toMatch(/\{\{\s*(left|right|textColor|borderColor|leftBgColor|rightBgColor|hueShift)\s*\}\}/);
  });
});
