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
const TIMEOUT_MS = 12000;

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
  if (mutate) html = mutate(html);
  const tempPath = path.join(
    definition.assetDir,
    `jitter-test-${randomUUID()}.html`,
  );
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

async function sourceFor(page: Page): Promise<string> {
  const png = await page
    .locator('.github-badge')
    .screenshot({ type: 'png', omitBackground: true });
  return `data:image/png;base64,${png.toString('base64')}`;
}

async function callWithTimeout(
  page: Page,
  t: number,
  source: string,
): Promise<string> {
  const call = page
    .evaluate(
      ({ time, sourceData }) =>
        (
          window as unknown as {
            setBadgeTime(
              t: number,
              slug: string,
              source?: string,
            ): void | Promise<void>;
          }
        ).setBadgeTime(time, 'jitter', sourceData),
      { time: t, sourceData: source },
    )
    .then(
      () => 'resolved',
      () => 'rejected',
    );
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<string>((resolve) => {
    timer = setTimeout(() => resolve('timeout'), TIMEOUT_MS);
  });
  try {
    return await Promise.race([call, timeout]);
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}

describe('garrison jitter hook failure handling', () => {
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
    const source = await sourceFor(page);
    const errors: string[] = [];
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text());
    });
    page.on('pageerror', (error) => errors.push(error.message));

    await page.evaluate((sourceData) =>
      (
        window as unknown as {
          setBadgeTime(t: number, slug: string, source?: string): void | Promise<void>;
        }
      ).setBadgeTime(0, 'jitter', sourceData),
    source);
    expect(
      await page.evaluate(
        () =>
          (
            window as unknown as {
              __badgeEffectReady?: boolean;
            }
          ).__badgeEffectReady,
      ),
    ).toBe(true);
    await twoFrames(page);
    const first = await page
      .locator('.github-badge')
      .screenshot({ type: 'png', omitBackground: true });

    await page.evaluate((sourceData) =>
      (
        window as unknown as {
          setBadgeTime(t: number, slug: string, source?: string): void | Promise<void>;
        }
      ).setBadgeTime(500, 'jitter', sourceData),
    source);
    await twoFrames(page);
    const second = await page
      .locator('.github-badge')
      .screenshot({ type: 'png', omitBackground: true });

    expect(Buffer.compare(first, second)).not.toBe(0);
    expect(errors).toEqual([]);
    await page.close();
  }, 60000);

  it('rejects every later jitter frame when initialization fails', async () => {
    const page = await open((html) =>
      html.replace(
        'window.__badgeEffectApply = apply;',
        'window.__badgeEffectApply = function () { fail(new Error("forced init failure")); throw new Error("forced init failure"); };',
      ),
    );
    const source = await sourceFor(page);

    const results = await Promise.all([
      callWithTimeout(page, 0, source),
      callWithTimeout(page, 500, source),
    ]);

    expect(results).toEqual(['rejected', 'rejected']);
    expect(
      await page.evaluate(
        () =>
          (
            window as unknown as {
              __badgeEffectFailed?: boolean;
            }
          ).__badgeEffectFailed,
      ),
    ).toBe(true);
    await page.close();
  }, 60000);
});
