import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium, type Browser, type Page } from 'playwright-core';

const TEMPLATE_DIR = path.resolve(
  __dirname,
  '../assets/templates/garrison-cat-badge',
);
const SOURCE_TEMPLATE = path.join(TEMPLATE_DIR, 'template.html');

function prepareTemplate(mutate?: (html: string) => string): string {
  let html = fs.readFileSync(SOURCE_TEMPLATE, 'utf8');
  html = html
    .replace(/\{\{LEFT\}\}/g, 'LEFT')
    .replace(/\{\{RIGHT\}\}/g, 'RIGHT')
    .replace(/\{\{COLOR\}\}/g, '#7EC17E')
    .replace(/\{\{TEXT_COLOR\}\}/g, '#e8e6df')
    .replace(/\{\{EARS_POSITION\}\}/g, 'left');
  html = html.replace(
    '<script type="module">',
    '<script>window.__badgeLivePreview = true;</script><script type="module">',
  );
  if (mutate) html = mutate(html);
  const tempPath = path.join(TEMPLATE_DIR, `live-canvas-test-${randomUUID()}.html`);
  fs.writeFileSync(tempPath, html, 'utf8');
  return tempPath;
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
    await page.goto(pathToFileURL(tempPath).href);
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
        ready: w.__jitterReady,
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
    await page.waitForTimeout(1200);
    expect(await page.locator('canvas[data-badge-live-source]').count()).toBe(0);
    expect(await page.locator('canvas[data-badge-live-shader]').count()).toBe(0);
    expect(await page.locator('.github-badge').isVisible()).toBe(true);
    expect(errors).toEqual([]);
    await page.close();
  }, 60000);

  it('settles setBadgeTime when the preview module never starts', async () => {
    const page = await open((html) =>
      html.replace(/<script type="module">[\s\S]*?<\/script>/, ''),
    );
    const result = await page.evaluate(async () => {
      const promise = (window as any)
        .setBadgeTime(0, 'jitter')
        .then(() => 'settled');
      return await Promise.race([
        promise,
        new Promise((resolve) => setTimeout(() => resolve('timeout'), 4500)),
      ]);
    });
    expect(result).toBe('settled');
    await page.close();
  }, 10000);
});
