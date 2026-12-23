import 'reflect-metadata';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { chromium } from 'playwright-core';
import { createApp } from './helpers/create-app';
import { FIXTURE_ID } from './helpers/fixture';

function readBadgeProps(html: string): Record<string, string> {
  const raw = /<script id="badge-props" type="application\/json">([\s\S]*?)<\/script>/.exec(html)?.[1];
  if (raw === undefined) throw new Error('badge props script not found');
  return JSON.parse(JSON.parse(raw)) as Record<string, string>;
}

describe('HTML badge endpoint', () => {
  let app: INestApplication;

  beforeAll(async () => {
    app = await createApp();
  });

  afterAll(async () => {
    await app.close();
  });

  const get = (url: string) => request(app.getHttpServer()).get(url);

  it('returns the prepared HTML page for iframe embedding', async () => {
    const res = await get(
      `/api/v1/generate/html?template=${FIXTURE_ID}&left=Hello&right=World`,
    ).expect(200);

    expect(res.headers['content-type']).toContain('text/html');
    expect(res.text).toContain(
      `<base href="/api/v1/assets/templates/${FIXTURE_ID}/">`,
    );
    expect(res.text).not.toContain('{{LEFT}}');
    expect(readBadgeProps(res.text).left).toBe('Hello');
    expect(readBadgeProps(res.text).right).toBe('World');
  });

  it('forwards inert render options as badge props', async () => {
    const res = await get(
      `/api/v1/generate/html?template=${FIXTURE_ID}&left=Hello&right=World&format=gif&height=90&animation=hue`,
    ).expect(200);

    const props = readBadgeProps(res.text);
    expect(props.format).toBe('gif');
    expect(props.height).toBe('90');
    expect(props.animation).toBe('hue');
  });

  it('escapes user text in the HTML response', async () => {
    const res = await get(
      `/api/v1/generate/html?template=${FIXTURE_ID}&left=%3Cscript%3E&right=World`,
    ).expect(200);

    const propsScript = /<script id="badge-props" type="application\/json">([\s\S]*?)<\/script>/.exec(res.text)?.[1];
    expect(propsScript).toContain('\\u003cscript>');
    expect(readBadgeProps(res.text).left).toBe('<script>');
  });

  it('animates the hue profile in an embedded browser', async () => {
    const res = await get(
      `/api/v1/generate/html?template=${FIXTURE_ID}&left=A&right=B&animation=hue`,
    ).expect(200);
    const browser = await chromium.launch({
      executablePath: chromium.executablePath(),
      headless: true,
    });
    try {
      const page = await browser.newPage();
      await page.setContent(res.text);
      await page.waitForFunction(
        () =>
          (document.querySelector('.github-badge') as HTMLElement)?.style.filter.includes(
            'hue-rotate',
          ),
        undefined,
        { timeout: 15000 },
      );
      const first = await page.evaluate(
        () =>
          (document.querySelector('.github-badge') as HTMLElement).style.filter,
      );
      await page.waitForTimeout(550);
      const second = await page.evaluate(
        () =>
          (document.querySelector('.github-badge') as HTMLElement).style.filter,
      );
      expect(first).toMatch(/hue-rotate/);
      expect(first).not.toBe(second);
    } finally {
      await browser.close();
    }
  }, 30000);

  it('rejects an unknown template', async () => {
    await get('/api/v1/generate/html?template=nope').expect(400);
  });

  it('serves template assets and rejects traversal', async () => {
    const font = await get('/api/v1/assets/fonts/Lipstick-Rage.ttf').expect(200);
    expect(font.headers['content-type']).toContain('font/ttf');

    const traversal = await get('/api/v1/assets/../package.json');
    expect(traversal.status).toBeGreaterThanOrEqual(400);
  });
});
