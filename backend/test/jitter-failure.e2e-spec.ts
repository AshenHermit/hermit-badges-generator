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

const TIMEOUT_MS = 12000;

function prepareTemplate(mutate?: (html: string) => string): string {
  const definition = new TemplateManifestService().get(FIXTURE_ID);
  const normalized = new TemplateParamsService().resolve(definition, {
    left: 'LEFT',
    right: 'RIGHT',
  });
  let html = new TemplateService().renderHtml(definition, normalized, {
    animation: 'jitter',
  });
  if (mutate) html = mutate(html);
  fs.mkdirSync(FIXTURE_DIR, { recursive: true });
  const tempPath = path.join(FIXTURE_DIR, `jitter-test-${randomUUID()}.html`);
  fs.writeFileSync(tempPath, html, 'utf8');
  return tempPath;
}

async function twoFrames(page: Page): Promise<void> {
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
      }),
  );
}

async function callWithTimeout(
  page: Page,
  t: number,
  source?: string,
): Promise<'resolved' | 'rejected' | 'timeout'> {
  const call = page.evaluate(
    ({ time, sourceData }) =>
      window.setBadgeTime(time, 'jitter', sourceData).then(
        () => 'resolved',
        () => 'rejected',
      ),
    { time: t, sourceData: source },
  );
  return Promise.race([
    call as Promise<'resolved' | 'rejected' | 'timeout'>,
    new Promise<'timeout'>((resolve) => setTimeout(() => resolve('timeout'), TIMEOUT_MS)),
  ]);
}

describe('jitter effect failure handling', () => {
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

  it('reports no console errors and renders changing frames for jitter', async () => {
    const page = await open();
    const errors: string[] = [];
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text());
    });
    page.on('pageerror', (error) => errors.push(error.message));

    await page.evaluate(() => window.setBadgeTime(0, 'jitter'));
    expect(await page.evaluate(() => window.__badgeEffectReady)).toBe(true);
    await twoFrames(page);
    const first = await page.locator('.github-badge').screenshot({ type: 'png', omitBackground: true });

    await page.evaluate(() => window.setBadgeTime(125, 'jitter'));
    await twoFrames(page);
    const second = await page.locator('.github-badge').screenshot({ type: 'png', omitBackground: true });

    expect(Buffer.compare(first, second)).not.toBe(0);
    expect(errors).toEqual([]);
    await page.close();
  }, 60000);

  it('rejects every later jitter frame when initialization fails', async () => {
    const page = await open((html) =>
      html.replace(
        'window.__badgeEffectApply = apply;',
        'window.__badgeEffectApply = function () { window.__badgeEffectFailed = true; throw new Error("forced init failure"); };',
      ),
    );

    const results = await Promise.all([
      callWithTimeout(page, 0),
      callWithTimeout(page, 500),
    ]);

    expect(results).toEqual(['rejected', 'rejected']);
    expect(await page.evaluate(() => window.__badgeEffectFailed)).toBe(true);
    await page.close();
  }, 60000);
});
