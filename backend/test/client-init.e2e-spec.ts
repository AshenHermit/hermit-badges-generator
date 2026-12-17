import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium, type Browser } from 'playwright-core';
import { TemplateService } from '../src/rendering/template.service';
import { TemplateManifestService } from '../src/templates/template-manifest.service';
import { TemplateParamsService } from '../src/templates/template-params.service';

describe('badge client initialization', () => {
  let browser: Browser;

  beforeAll(async () => {
    browser = await chromium.launch({
      executablePath: chromium.executablePath(),
      headless: true,
    });
  });

  afterAll(async () => {
    await browser.close();
  });

  it('marks the crab badge done after mounting', async () => {
    const definition = new TemplateManifestService().get('crab-badge');
    const values = new TemplateParamsService().resolve(definition, {
      left: 'Hello',
      right: 'World',
    });
    const tempPath = new TemplateService().prepare(definition, values);
    const page = await browser.newPage();
    try {
      await page.goto(pathToFileURL(tempPath).href);
      await page.waitForFunction(
        () => (window as { __badgeInit?: string }).__badgeInit === 'done',
        undefined,
        { timeout: 5000 },
      );
    } finally {
      await page.close();
      fs.rmSync(tempPath, { force: true });
    }
  }, 30000);
});
