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
const TIMEOUT_MS = 12000;

function prepareTemplate(mutate?: (html: string) => string): string {
  let html = fs.readFileSync(SOURCE_TEMPLATE, 'utf8');
  html = html
    .replace(/\{\{LEFT\}\}/g, 'LEFT')
    .replace(/\{\{RIGHT\}\}/g, 'RIGHT')
    .replace(/\{\{COLOR\}\}/g, '#7EC17E')
    .replace(/\{\{TEXT_COLOR\}\}/g, '#e8e6df')
    .replace(/\{\{EARS_POSITION\}\}/g, 'left');
  if (mutate) html = mutate(html);
  const tempPath = path.join(TEMPLATE_DIR, `jitter-test-${randomUUID()}.html`);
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

async function callWithTimeout(page: Page, t: number): Promise<string> {
  const call = page
    .evaluate(
      (time) =>
        (
          window as unknown as {
            setBadgeTime(t: number, slug: string): void | Promise<void>;
          }
        ).setBadgeTime(time, 'jitter'),
      t,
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
    const errors: string[] = [];
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text());
    });
    page.on('pageerror', (error) => errors.push(error.message));

    await page.evaluate(() =>
      (
        window as unknown as {
          setBadgeTime(t: number, slug: string): void | Promise<void>;
        }
      ).setBadgeTime(0, 'jitter'),
    );
    expect(
      await page.evaluate(
        () =>
          (
            window as unknown as {
              __jitterReady?: boolean;
            }
          ).__jitterReady,
      ),
    ).toBe(true);
    await twoFrames(page);
    const first = await page
      .locator('.github-badge')
      .screenshot({ type: 'png', omitBackground: true });

    await page.evaluate(() =>
      (
        window as unknown as {
          setBadgeTime(t: number, slug: string): void | Promise<void>;
        }
      ).setBadgeTime(500, 'jitter'),
    );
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
        'const fontResponse = await fetch(fontUrl);',
        "throw new Error('forced init failure');",
      ),
    );

    const results = await Promise.all([
      callWithTimeout(page, 0),
      callWithTimeout(page, 500),
    ]);

    expect(results).toEqual(['rejected', 'rejected']);
    expect(
      await page.evaluate(
        () =>
          (
            window as unknown as {
              __jitterFailed?: boolean;
            }
          ).__jitterFailed,
      ),
    ).toBe(true);
    await page.close();
  }, 60000);
});
