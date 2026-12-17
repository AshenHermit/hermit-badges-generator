import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium, type Browser, type Page } from 'playwright-core';
import { TemplateManifestService } from '../src/templates/template-manifest.service';
import { TemplateService } from '../src/rendering/template.service';
import { TemplateParamsService } from '../src/templates/template-params.service';

const TEMPLATE_DIR = path.resolve(
  __dirname,
  '../assets/templates/garrison-cat-badge',
);

function prepareTemplate(mutate?: (html: string) => string): string {
  const definition = new TemplateManifestService().get('garrison-cat-badge');
  const normalized = new TemplateParamsService().resolve(definition, {
    left: 'LEFT',
    right: 'RIGHT',
    color: '#7EC17E',
    textColor: '#e8e6df',
    earsPosition: 'left',
  });
  let html = new TemplateService().renderHtml(definition, normalized);
  // GenerationService injects this bootstrap in WATCH mode. This harness renders
  // the profile directly, so install the flag here to exercise the live path.
  html = html.replace(
    '<script type="module">',
    '<script data-badge-live-preview="jitter">window.__badgeLivePreview = true;</script><script type="module">',
  );
  if (mutate) html = mutate(html);
  const tempPath = path.join(
    definition.assetDir,
    `live-canvas-test-${randomUUID()}.html`,
  );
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
  const harnessPath = path.join(
    TEMPLATE_DIR,
    `live-canvas-hidden-${randomUUID()}.html`,
  );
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

  async function open(
    mutate?: (html: string) => string,
    initScript?: string,
  ): Promise<Page> {
    const tempPath = prepareTemplate(mutate);
    tempPaths.push(tempPath);
    const page = await browser.newPage();
    if (initScript) await page.addInitScript(initScript);
    await page.goto(pathToFileURL(tempPath).href, {
      waitUntil: 'commit',
      timeout: 60000,
    });
    await page.evaluate(() => document.fonts.ready);
    return page;
  }

  it('draws the live badge DOM into a drawable canvas', async () => {
    const page = await open();
    await page.waitForSelector('canvas[data-badge-live-source]', {
      timeout: 10000,
    });
    const result = await page.evaluate(() => {
      const canvas = document.querySelector(
        'canvas[data-badge-live-source]',
      ) as HTMLCanvasElement;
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
    await page.waitForSelector('canvas[data-badge-live-shader]', {
      timeout: 10000,
    });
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
    await page.waitForSelector('canvas[data-badge-live-source]', {
      timeout: 10000,
    });
    const before = await page.evaluate(() =>
      (document.querySelector('canvas[data-badge-live-source]') as HTMLCanvasElement).toDataURL(),
    );
    await page.evaluate(() => {
      (document.querySelector('.badge-left-part span') as HTMLElement).textContent =
        'EDITED IN DEVTOOLS';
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
    await page.waitForTimeout(800);
    expect(await page.locator('canvas[data-badge-live-source]').count()).toBe(0);
    expect(await page.locator('.github-badge').isVisible()).toBe(true);
    await page.close();
  }, 60000);

  it('initializes the shader from the live canvas without a backend screenshot', async () => {
    const page = await open();
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.waitForSelector('canvas[data-badge-live-shader]', {
      timeout: 10000,
    });
    const result = await page.evaluate(() => {
      const w = window as any;
      return {
        ready: w.__badgeEffectReady,
        hasRender: typeof w.__liveBadgeRender === 'function',
      };
    });
    const screenshot = await page
      .locator('canvas[data-badge-live-shader]')
      .screenshot();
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
    await page.waitForSelector('canvas[data-badge-live-shader]', {
      timeout: 10000,
    });
    await page.evaluate(() =>
      (window as any).setBadgeTime(0, 'jitter'),
    );
    expect(errors).toEqual([]);
    await page.close();
  }, 60000);

  it('shades the current DOM when uTime is fixed', async () => {
    const page = await open();
    await page.waitForSelector('canvas[data-badge-live-shader]', {
      timeout: 10000,
    });
    const shader = page.locator('canvas[data-badge-live-shader]');
    await page.evaluate(async () => {
      await (window as any).setBadgeTime(0, 'jitter');
    });
    const before = await shader.screenshot();
    await page.evaluate(() => {
      (document.querySelector('.badge-left-part span') as HTMLElement).textContent = 'NEW TEXT';
    });
    await page.waitForTimeout(700);
    await page.evaluate(async () => {
      await (window as any).setBadgeTime(0, 'jitter');
    });
    const after = await shader.screenshot();
    expect(Buffer.compare(before, after)).not.toBe(0);
    await page.close();
  }, 60000);

  it('settles setBadgeTime without unhandled rejections when drawElementImage is unavailable', async () => {
    const page = await open(
      (html) =>
        html.replace(
          '<script type="module">',
          '<script>delete CanvasRenderingContext2D.prototype.drawElementImage;</script><script type="module">',
        ),
      `window.__unhandledRejections = []; window.addEventListener('unhandledrejection', function (event) { window.__unhandledRejections.push(String(event.reason)); });`,
    );
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.waitForTimeout(1000);
    await page.evaluate(() => {
      void (window as any).setBadgeTime(0, 'jitter');
    });
    await page.waitForTimeout(500);
    const unhandled = await page.evaluate(
      () => (window as any).__unhandledRejections,
    );
    expect(unhandled).toEqual([]);
    expect(errors).toEqual([]);
    expect(await page.locator('canvas[data-badge-live-source]').count()).toBe(0);
    expect(await page.locator('canvas[data-badge-live-shader]').count()).toBe(0);
    expect(await page.locator('.github-badge').isVisible()).toBe(true);
    await page.close();
  }, 60000);

  it('keeps the shader clock pinned between explicit setBadgeTime calls', async () => {
    const page = await open();
    await page.waitForSelector('canvas[data-badge-live-shader]', {
      timeout: 10000,
    });
    const shader = page.locator('canvas[data-badge-live-shader]');
    // The first drawable capture settles after the client starts; the live
    // repaint loop then redraws the same pixels. Wait for that settle so the
    // comparison measures clock pinning, not texture warm-up.
    let previous = await shader.screenshot();
    let settled = false;
    for (let attempt = 0; attempt < 12; attempt += 1) {
      await page.waitForTimeout(350);
      const next = await shader.screenshot();
      if (Buffer.compare(previous, next) === 0) {
        settled = true;
        break;
      }
      previous = next;
    }
    expect(settled).toBe(true);
    await page.evaluate(async () => {
      await (window as any).setBadgeTime(0, 'jitter');
    });
    const first = await shader.screenshot();
    await page.waitForTimeout(800);
    const second = await shader.screenshot();
    expect(Buffer.compare(first, second)).toBe(0);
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
    await page.waitForTimeout(5000);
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
    // The hook is installed by the inline client entry. Without that module
    // there is no stale fallback promise to settle and no effect to fail.
    expect(await page.evaluate(() => typeof (window as any).setBadgeTime)).toBe(
      'undefined',
    );
    expect(await page.locator('canvas[data-badge-live-source]').count()).toBe(0);
    expect(await page.locator('canvas[data-badge-live-shader]').count()).toBe(0);
    // Nothing mounts without the client entry, so the root stays empty.
    expect(await page.locator('#badge-root').evaluate((el) => el.children.length)).toBe(0);
    expect(errors).toEqual([]);
    await page.close();
  }, 20000);

  it('survives a transient draw failure and keeps shading later DOM edits', async () => {
    const page = await open((html) =>
      html.replace(
        '<script type="module">',
        `<script>
          window.__failNextDraw = false;
          (function () {
            var original = CanvasRenderingContext2D.prototype.drawElementImage;
            CanvasRenderingContext2D.prototype.drawElementImage = function () {
              if (window.__failNextDraw) {
                window.__failNextDraw = false;
                throw new Error('No cached paint record for element');
              }
              return original.apply(this, arguments);
            };
          })();
        </script><script type="module">`,
      ),
    );
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.waitForSelector('canvas[data-badge-live-shader]', {
      timeout: 10000,
    });
    const shader = page.locator('canvas[data-badge-live-shader]');
    await page.evaluate(async () => {
      await (window as any).setBadgeTime(0, 'jitter');
    });
    const before = await shader.screenshot();
    // Font/layout settling can resize the mirror by a pixel right after the
    // first frame. Wait for a stable size before checking transient-failure
    // behavior so the assertion is about the failure, not font warm-up.
    let sizeBefore = await shader.evaluate((element) => ({
      width: (element as HTMLCanvasElement).width,
      height: (element as HTMLCanvasElement).height,
    }));
    let sizeSettled = false;
    for (let attempt = 0; attempt < 10; attempt += 1) {
      await page.waitForTimeout(350);
      const next = await shader.evaluate((element) => ({
        width: (element as HTMLCanvasElement).width,
        height: (element as HTMLCanvasElement).height,
      }));
      if (next.width === sizeBefore.width && next.height === sizeBefore.height) {
        sizeSettled = true;
        break;
      }
      sizeBefore = next;
    }
    expect(sizeSettled).toBe(true);

    await page.evaluate(() => {
      (window as any).__failNextDraw = true;
      (
        document.querySelector('canvas[data-badge-live-source]') as any
      ).requestPaint();
    });
    await page.waitForTimeout(400);

    expect(await page.locator('canvas[data-badge-live-source]').count()).toBe(1);
    const sizeAfter = await shader.evaluate((element) => ({
      width: (element as HTMLCanvasElement).width,
      height: (element as HTMLCanvasElement).height,
    }));
    // The drawable mirror rounds its measured box, so a repaint can move the
    // shader backing height by one subpixel-derived unit. What matters is that
    // a transient failure does not resize the overlay materially.
    expect(sizeAfter.width).toBe(sizeBefore.width);
    expect(Math.abs(sizeAfter.height - sizeBefore.height)).toBeLessThanOrEqual(1);
    expect(errors).toEqual([]);

    await page.evaluate(() => {
      (document.querySelector('.badge-left-part span') as HTMLElement).textContent =
        'AFTER FAILURE';
    });
    await page.waitForTimeout(900);
    const after = await shader.screenshot();
    expect(Buffer.compare(before, after)).not.toBe(0);
    await page.close();
  }, 60000);

  it('waits for a visible iframe before initializing the live shader', async () => {
    const templatePath = prepareTemplate();
    tempPaths.push(templatePath);
    const harnessPath = prepareHiddenPaneHarness(templatePath);
    tempPaths.push(harnessPath);
    const page = await browser.newPage();
    const frameAttached = page.waitForEvent('frameattached');
    await page.goto(pathToFileURL(harnessPath).href, {
      waitUntil: 'commit',
      timeout: 60000,
    });
    const frame = await frameAttached;
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    const logs: string[] = [];
    page.on('console', (message) => {
      if (message.type() === 'warning' || message.type() === 'error') {
        logs.push(message.text());
      }
    });

    await page.waitForTimeout(8000);
    expect(await frame.locator('canvas[data-badge-live-source]').count()).toBe(1);
    expect(await frame.locator('canvas[data-badge-live-shader]').count()).toBe(0);

    await page.evaluate(() => (window as any).__showPane());
    await frame.waitForSelector('canvas[data-badge-live-shader]', {
      timeout: 10000,
    });
    const shader = frame.locator('canvas[data-badge-live-shader]');
    expect((await shader.screenshot()).length).toBeGreaterThan(1000);
    expect(logs.filter((line) => line.includes('live badge preview unavailable'))).toEqual([]);
    expect(errors).toEqual([]);
    await page.close();
  }, 60000);
});
