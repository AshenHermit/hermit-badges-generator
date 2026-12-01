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

    expect(html).toContain('"rgb(41,39,45)": "rgb(255, 0, 0)"');
    expect(html).toContain('"rgb(53,52,62)": "rgb(1, 2, 3)"');
    expect(html).toContain('"rgb(140,48,101)": "rgb(0, 255, 0)"');
    expect(html).toContain('color: rgb(255, 255, 255);');
  });

  it('returns rendered markup without token placeholders', () => {
    const html = new TemplateService().renderHtml(definition, values());

    expect(typeof html).toBe('string');
    expect(html).not.toContain('{{');
  });
});
