import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { TemplateDefinition } from '../templates/template-definition';
import { TemplateManifestService } from '../templates/template-manifest.service';
import { TemplateParamsService } from '../templates/template-params.service';
import { TemplateService } from './template.service';

function readBadgeProps(html: string): Record<string, string> {
  const raw = /<script id="badge-props" type="application\/json">([\s\S]*?)<\/script>/.exec(html)?.[1];
  if (raw === undefined) throw new Error('badge props script not found');
  return JSON.parse(JSON.parse(raw)) as Record<string, string>;
}

describe('TemplateService', () => {
  const manifests = new TemplateManifestService();
  const params = new TemplateParamsService();
  const definition: TemplateDefinition = manifests.get('mglaroute-badge');

  function values(overrides: Record<string, string> = {}) {
    return params.resolve(definition, { left: 'L', right: 'R', ...overrides });
  }

  it('passes user text to the client as inert JSON props, not HTML', () => {
    const service = new TemplateService();

    const html = service.renderHtml(
      definition,
      values({ left: '<b>&"', right: "x'y" }),
    );

    const propsScript = /<script id="badge-props" type="application\/json">([\s\S]*?)<\/script>/.exec(html)?.[1];
    expect(propsScript).toBeDefined();
    expect(propsScript).toContain('\\u003cb>');
    expect(html).not.toContain('<b>');
    expect(readBadgeProps(html)).toMatchObject({ left: '<b>&"', right: "x'y" });
  });

  it('substitutes normalized colors into props and the document body color', () => {
    const html = new TemplateService().renderHtml(
      definition,
      values({
        borderColor: '#ff0000',
        leftBgColor: 'rgb(1,2,3)',
        rightBgColor: '#0f0',
        textColor: '#ffffff',
      }),
    );

    expect(readBadgeProps(html)).toMatchObject({
      borderColor: 'rgb(255, 0, 0)',
      leftBgColor: 'rgb(1, 2, 3)',
      rightBgColor: 'rgb(0, 255, 0)',
      textColor: 'rgb(255, 255, 255)',
    });
    expect(html).toContain('<body style="color: rgb(255, 255, 255)">');
  });

  it('forwards render options as inert client props', () => {
    const html = new TemplateService().renderHtml(definition, values(), {
      format: 'gif',
      height: '80',
      animation: 'idle',
    });

    expect(readBadgeProps(html)).toMatchObject({
      format: 'gif',
      height: '80',
      animation: 'idle',
    });
  });

  it('renders the base shell without token placeholders', () => {
    const html = new TemplateService().renderHtml(definition, values());

    expect(html).toContain('<div id="badge-root"></div>');
    expect(html).toContain('<script type="module">');
    // The inlined client bundle contains unrelated `{{...}}` snippets from
    // pixi.js shader helpers, so only check that no template token survived.
    expect(html).not.toMatch(/\{\{\s*(left|right|textColor|borderColor|leftBgColor|rightBgColor|hueShift)\s*\}\}/);
  });

  it('creates the template asset directory when preparing a badge', () => {
    const missingDir = path.join(os.tmpdir(), `badge-missing-${Date.now()}`);
    const newDefinition: TemplateDefinition = {
      ...definition,
      id: 'crab-badge',
      assetDir: missingDir,
    };

    try {
      const prepared = new TemplateService().prepare(newDefinition, values());
      expect(fs.existsSync(prepared)).toBe(true);
    } finally {
      fs.rmSync(missingDir, { recursive: true, force: true });
    }
  });

  it('includes the underlying failure and target path in prepare errors', () => {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'badge-template-'));
    const templateError = Object.assign(new Error('write failed'), {
      code: 'ENOTDIR',
      syscall: 'open',
      path: path.join(tempDir, 'template.html'),
    });
    const brokenDefinition: TemplateDefinition = {
      ...definition,
      id: 'crab-badge',
      assetDir: tempDir,
      render: () => {
        throw templateError;
      },
    };

    try {
      expect(() => new TemplateService().prepare(brokenDefinition, values())).toThrow(
        /badge HTML prepare failed.*template "crab-badge".*ENOTDIR.*write failed/u,
      );
    } finally {
      fs.rmSync(tempDir, { recursive: true, force: true });
    }
  });
});
