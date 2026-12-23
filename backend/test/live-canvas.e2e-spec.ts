import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium, type Browser, type Page } from 'playwright-core';
import { TemplateManifestService } from '../src/templates/template-manifest.service';
import { TemplateService } from '../src/rendering/template.service';
import { TemplateParamsService } from '../src/templates/template-params.service';
import { FIXTURE_ID, FIXTURE_DIR } from './helpers/fixture';

function prepareTemplate(mutate?: (html: string) => string): string {
  const definition = new TemplateManifestService().get(FIXTURE_ID);
  const normalized = new TemplateParamsService().resolve(definition, {
    left: 'LEFT',
    right: 'RIGHT',
  });
  let html = new TemplateService().renderHtml(definition, normalized, {
    animation: 'jitter',
  });
  // GenerationService injects this bootstrap in WATCH mode. This harness renders
  // the profile directly, so install the flag here to exercise the live path.
  html = html.replace(
    '<script type="module">',
    '<script data-badge-live-preview="jitter">window.__badgeLivePreview = true;</script><script type="module">',
  );
  if (mutate) html = mutate(html);
  fs.mkdirSync(FIXTURE_DIR, { recursive: true });
  const tempPath = path.join(FIXTURE_DIR, `live-canvas-test-${randomUUID()}.html`);
  fs.writeFileSync(tempPath, html, 'utf8');
  return tempPath;
}

function prepareHiddenPaneHarness(templatePath: string): string {
  const harness = `<!doctype html><html><body style="margin:0">
    <div id="pane" style="width:400px;height:200px;max-height:0;overflow:hidden;filter:blur(4px)" inert>
      <iframe src="${pathToFileURL(templatePath).href}" style="width:400px;height:200px;border:0"></iframe>
    </div>
    <script>
      window.__showPane = function () {
        var pane = document.getElementById('pane');
        pane.inert = false;
        pane.style.maxHeight = '200px';
        pane.style.filter = 'none';
      };
    </script>
  </body></html>`;
  fs.mkdirSync(FIXTURE_DIR, { recursive: true });
  const harnessPath = path.join(FIXTURE_DIR, `live-canvas-hidden-${randomUUID()}.html`);
  fs.writeFileSync(harnessPath, harness, 'utf8');
  return harnessPath;
}

describe('live badge source canvas', () => {
  let browser: Browser;
  const tempPaths: string[] = [];

  beforeAll(async () => {
    browser = await chromium.launch({
      executablePath: chromium.executablePath(),
      args: ['--allow-file-access-from-files'],
      headless: true,
    });
  });

  afterAll(async () => {
    await browser.close();
    for (const tempPath of tempPaths) {
      try {
        fs.unlinkSync(tempPath);
      } catch {
        // Best effort cleanup.
      }
    }
  });

  async function open(mutate?: (html: string) => string): Promise<Page> {
    const tempPath = prepareTemplate(mutate);
    tempPaths.push(tempPath);
    const page = await browser.newPage();
    await page.goto(pathToFileURL(tempPath).href);
    await page.evaluate(() => document.fonts.ready);
    return page;
  }

  it('draws the live badge DOM into a drawable canvas', async () => {
    const page = await open();
    await page.waitForSelector('canvas[data-badge-live-source]', { timeout: 10000 });
    await page.waitForFunction(() => window.__badgeEffectReady === true, { timeout: 10000 });
    const result = await page.evaluate(() => {
      const canvas = document.querySelector('canvas[data-badge-live-source]') as HTMLCanvasElement;
      const badge = document.querySelector('.github-badge') as HTMLElement;
      const data = canvas.toDataURL('image/png');
      return {
        hasDrawable: canvas.hasAttribute('content'),
        badgeMarked: badge.hasAttribute('drawable'),
        blank: data.length < 5000,
      };
    });
    expect(result.hasDrawable).toBe(true);
    expect(result.badgeMarked).toBe(true);
    expect(result.blank).toBe(false);
    await page.close();
  }, 60000);

  it('sizes the source and shader canvases to the full badge box', async () => {
    const page = await open();
    await page.waitForSelector('canvas[data-badge-live-shader]', { timeout: 10000 });
    const sizes = await page.evaluate(() => {
      const box = (selector: string) => {
        const element = document.querySelector(selector) as HTMLElement;
        const rect = element.getBoundingClientRect();
        return {
          w: Math.round(rect.width),
          h: Math.round(rect.height),
          offsetW: element.offsetWidth,
          offsetH: element.offsetHeight,
        };
      };
      return {
        badge: box('.github-badge'),
        source: box('canvas[data-badge-live-source]'),
        shader: box('canvas[data-badge-live-shader]'),
      };
    });
    expect(sizes.source.w).toBe(sizes.badge.offsetW);
    expect(sizes.source.h).toBe(sizes.badge.offsetH);
    expect(sizes.shader.w).toBe(sizes.badge.offsetW);
    expect(sizes.shader.h).toBe(sizes.badge.offsetH);
    await page.close();
  }, 60000);

  it('reflects a DOM edit in the next periodic repaint', async () => {
    const page = await open();
    await page.waitForSelector('canvas[data-badge-live-source]', { timeout: 10000 });
    const before = await page.evaluate(() =>
      (document.querySelector('canvas[data-badge-live-source]') as HTMLCanvasElement).toDataURL(),
    );
    await page.evaluate(() => {
      (document.querySelector('.badge-left-part') as HTMLElement).textContent = 'EDITED IN DEVTOOLS';
    });
    await page.waitForTimeout(700);
    const after = await page.evaluate(() =>
      (document.querySelector('canvas[data-badge-live-source]') as HTMLCanvasElement).toDataURL(),
    );
    expect(after).not.toBe(before);
    await page.close();
  }, 60000);

  it('falls back to plain DOM when drawElementImage is unavailable', async () => {
    const page = await open((html) =>
      html.replace(
        '<script type="module">',
        '<script>delete CanvasRenderingContext2D.prototype.drawElementImage;</script><script type="module">',
      ),
    );
    await page.waitForTimeout(1000);
    expect(await page.locator('canvas[data-badge-live-source]').count()).toBe(0);
    expect(await page.locator('canvas[data-badge-live-shader]').count()).toBe(0);
    expect(await page.locator('.github-badge').isVisible()).toBe(true);
    await page.close();
  }, 60000);

  it('initializes the live mirror without a backend screenshot', async () => {
    const page = await open();
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.waitForSelector('canvas[data-badge-live-shader]', { timeout: 10000 });
    const result = await page.evaluate(() => ({
      ready: window.__badgeEffectReady,
      hasRender: typeof window.__liveBadgeRender === 'function',
    }));
    const screenshot = await page.locator('canvas[data-badge-live-shader]').screenshot();
    expect(result.ready).toBe(true);
    expect(result.hasRender).toBe(true);
    expect(screenshot.length).toBeGreaterThan(1000);
    expect(errors).toEqual([]);
    await page.close();
  }, 60000);

  it('resolves setBadgeTime without a source data URL in live mode', async () => {
    const page = await open();
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.waitForSelector('canvas[data-badge-live-shader]', { timeout: 10000 });
    await page.evaluate(() => window.setBadgeTime(0, 'jitter'));
    expect(errors).toEqual([]);
    await page.close();
  }, 60000);

  it('shades the current DOM when uTime is fixed', async () => {
    const page = await open();
    await page.waitForSelector('canvas[data-badge-live-shader]', { timeout: 10000 });
    const shader = page.locator('canvas[data-badge-live-shader]');
    await page.evaluate(() => window.setBadgeTime(0, 'jitter'));
    const before = await shader.screenshot();
    await page.evaluate(() => {
      (document.querySelector('.badge-left-part') as HTMLElement).textContent = 'NEW TEXT';
    });
    await page.waitForTimeout(700);
    await page.evaluate(() => window.setBadgeTime(0, 'jitter'));
    const after = await shader.screenshot();
    expect(Buffer.compare(before, after)).not.toBe(0);
    await page.close();
  }, 60000);

  it('settles setBadgeTime without unhandled rejections when drawElementImage is unavailable', async () => {
    const page = await open((html) =>
      html.replace(
        '<script type="module">',
        '<script>delete CanvasRenderingContext2D.prototype.drawElementImage;</script><script type="module">',
      ),
    );
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.evaluate(() => {
      window.__unhandledRejections = [];
      window.addEventListener('unhandledrejection', (event) => {
        window.__unhandledRejections?.push(String(event.reason));
      });
    });
    await page.waitForTimeout(500);
    await page.evaluate(() => window.setBadgeTime(500, 'jitter'));
    expect(await page.evaluate(() => window.__unhandledRejections ?? [])).toEqual([]);
    expect(errors).toEqual([]);
    expect(await page.locator('canvas[data-badge-live-source]').count()).toBe(0);
    expect(await page.locator('canvas[data-badge-live-shader]').count()).toBe(0);
    expect(await page.locator('.github-badge').isVisible()).toBe(true);
    await page.close();
  }, 60000);

  it('keeps the shader clock pinned between explicit setBadgeTime calls', async () => {
    const page = await open();
    await page.waitForSelector('canvas[data-badge-live-shader]', { timeout: 10000 });
    const shader = page.locator('canvas[data-badge-live-shader]');
    await page.evaluate(() => window.setBadgeTime(0, 'jitter'));
    const before = await shader.screenshot();
    await page.waitForTimeout(500);
    const after = await shader.screenshot();
    expect(Buffer.compare(before, after)).toBe(0);
    await page.close();
  }, 60000);

  it('falls back to plain DOM when the live DOM draw fails', async () => {
    const page = await open((html) =>
      html.replace(
        '<script type="module">',
        '<script>CanvasRenderingContext2D.prototype.drawElementImage = function () { throw new Error("draw failed"); };</script><script type="module">',
      ),
    );
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.waitForTimeout(1000);
    expect(await page.locator('canvas[data-badge-live-source]').count()).toBe(0);
    expect(await page.locator('canvas[data-badge-live-shader]').count()).toBe(0);
    expect(await page.locator('.github-badge').isVisible()).toBe(true);
    expect(errors).toEqual([]);
    await page.close();
  }, 60000);

  it('leaves no host hook when the preview module never starts', async () => {
    const page = await open((html) =>
      html.replace(/<script type="module">[\s\S]*?<\/script>/, ''),
    );
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.waitForTimeout(1000);
    expect(await page.evaluate(() => typeof window.setBadgeTime)).toBe('undefined');
    expect(await page.locator('canvas[data-badge-live-source]').count()).toBe(0);
    expect(await page.locator('canvas[data-badge-live-shader]').count()).toBe(0);
    expect(await page.locator('#badge-root').evaluate((el) => el.children.length)).toBe(0);
    expect(errors).toEqual([]);
    await page.close();
  }, 20000);

  it('waits for a visible iframe before initializing the live shader', async () => {
    const templatePath = prepareTemplate();
    tempPaths.push(templatePath);
    const harnessPath = prepareHiddenPaneHarness(templatePath);
    tempPaths.push(harnessPath);
    const page = await browser.newPage();
    const frameAttached = page.waitForEvent('frameattached');
    await page.goto(pathToFileURL(harnessPath).href, { waitUntil: 'commit', timeout: 60000 });
    const frame = await frameAttached;
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    const logs: string[] = [];
    page.on('console', (message) => {
      if (message.type() === 'warning' || message.type() === 'error') logs.push(message.text());
    });

    await page.waitForTimeout(8000);
    expect(await frame.locator('canvas[data-badge-live-source]').count()).toBe(0);
    expect(await frame.locator('canvas[data-badge-live-shader]').count()).toBe(0);

    await page.evaluate(() => window.__showPane?.());
    await frame.waitForSelector('canvas[data-badge-live-shader]', { timeout: 10000 });
    const shader = frame.locator('canvas[data-badge-live-shader]');
    expect((await shader.screenshot()).length).toBeGreaterThan(1000);
    expect(logs.filter((line) => line.includes('live badge preview unavailable'))).toEqual([]);
    expect(errors).toEqual([]);
    await page.close();
  }, 60000);
});
