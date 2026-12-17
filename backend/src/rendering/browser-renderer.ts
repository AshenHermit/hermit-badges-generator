import {
  BadRequestException,
  Inject,
  Injectable,
  OnModuleDestroy,
  Optional,
} from '@nestjs/common';
import * as fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright-core';
import { Renderer, RenderInput } from './renderer';
import { TemplateService } from './template.service';

export const BROWSER_TOKEN = 'PLAYWRIGHT_BROWSER';

export interface PageLike {
  goto(url: string): Promise<unknown>;
  evaluate<T>(fn: (arg: T) => unknown, arg?: T): Promise<unknown>;
  locator(selector: string): {
    screenshot(options: {
      path: undefined;
      type: 'png';
      omitBackground: boolean;
    }): Promise<Buffer>;
  };
  screenshot(options: {
    path: undefined;
    type: 'png';
    omitBackground: boolean;
    clip: { x: number; y: number; width: number; height: number };
  }): Promise<Buffer>;
  close(): Promise<void>;
}

export interface BrowserLike {
  newPage(): Promise<PageLike>;
  close(): Promise<void>;
}

export interface RenderFrame {
  /** Milliseconds from the start of the animation loop. */
  time: number;
  /** Animation profile slug; absent for a static frame. */
  slug?: string;
}

/** Supplies an authored PNG for a frame, bypassing DOM source capture. */
export type AuthoredFrameResolver = (
  time: number,
) => Promise<Buffer | undefined> | Buffer | undefined;

export interface RenderFramesInput extends RenderInput {
  /** Optional authored frame source (crab badge sprite frames). */
  authoredFrame?: AuthoredFrameResolver;
  frames: RenderFrame[];
}

const CLIENT_INIT_TIMEOUT_MS = 10_000;

/**
 * Wait until the profile's browser client has applied its images/frames.
 * A failed init is reported immediately instead of burning the whole timeout.
 */
async function waitForBadgeClient(page: PageLike): Promise<void> {
  const deadline = Date.now() + CLIENT_INIT_TIMEOUT_MS;
  while (Date.now() < deadline) {
    const state = (await page.evaluate(() => {
      const value = (window as unknown as { __badgeInit?: unknown }).__badgeInit;
      return typeof value === 'string' ? value : '';
    })) as string;
    if (state === 'done') return;
    if (state.startsWith('failed:')) {
      throw new Error(
        `badge client failed to initialise: ${state.slice('failed:'.length).trim()}`,
      );
    }
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  throw new Error('badge client did not initialise (__badgeInit !== done)');
}

@Injectable()
export class BrowserRenderer implements Renderer, OnModuleDestroy {
  private browser?: BrowserLike;
  private launchPromise?: Promise<BrowserLike>;

  constructor(
    private readonly templates: TemplateService,
    @Optional() @Inject(BROWSER_TOKEN) browser?: BrowserLike,
  ) {
    this.browser = browser;
  }

  async render(input: RenderInput): Promise<Buffer> {
    const browser = await this.getBrowser();
    const page = await browser.newPage();
    let tempPath: string | undefined;
    try {
      tempPath = this.templates.prepare(input.template, input.values);
      await page.goto(pathToFileURL(tempPath).href);
      await page.evaluate(() => document.fonts.ready);
      const fontLoaded = await page.evaluate(() =>
        document.fonts.check('50px "Lipstick Rage"'),
      );
      if (fontLoaded !== true) {
        throw new Error('Lipstick Rage font failed to load from the badge template');
      }
      // The profile client loads frame/ears images asynchronously (Jimp reads
      // them by URL). Screenshot before it finishes and only text is visible.
      await waitForBadgeClient(page);
      return await page.locator('.github-badge').screenshot({
        path: undefined,
        type: 'png',
        omitBackground: true,
      });
    } finally {
      await page.close().catch(() => undefined);
      if (tempPath !== undefined) {
        try {
          fs.unlinkSync(tempPath);
        } catch {
          // Best effort: a failed render must not be masked by temp-file cleanup.
        }
      }
    }
  }

  async renderFrames(input: RenderFramesInput): Promise<Buffer[]> {
    const browser = await this.getBrowser();
    const page = await browser.newPage();
    let tempPath: string | undefined;
    try {
      tempPath = this.templates.prepare(input.template, input.values);
      await page.goto(pathToFileURL(tempPath).href);
      await page.evaluate(() => document.fonts.ready);
      const fontLoaded = await page.evaluate(() =>
        document.fonts.check('50px "Lipstick Rage"'),
      );
      if (fontLoaded !== true) {
        throw new Error('Lipstick Rage font failed to load from the badge template');
      }
      await waitForBadgeClient(page);
      if (input.frames.some((frame) => frame.slug !== undefined)) {
        const hookAvailable = await page.evaluate(
          () =>
            typeof (window as unknown as { setBadgeTime?: unknown })
              .setBadgeTime === 'function',
        );
        if (hookAvailable !== true) {
          throw new BadRequestException(
            'template: does not support animation (window.setBadgeTime is missing)',
          );
        }
      }
      const sourceSlugs = new Set(
        (input.template.animations ?? [])
          .filter((profile) => profile.sourceFromDom === true)
          .map((profile) => profile.slug),
      );
      const screenshots: Buffer[] = [];
      for (const frame of input.frames) {
        const slug = frame.slug;
        if (slug !== undefined) {
          const authored = await input.authoredFrame?.(frame.time);
          const needsSource = sourceSlugs.has(slug) && authored === undefined;
          // Let the profile apply its own animation frame before capturing the
          // DOM texture for the shader.
          if (needsSource) {
            await page.evaluate(
              ({
                t,
                slug: profile,
              }: {
                t: number;
                slug: string;
              }) => {
                return (
                  window as unknown as {
                    setBadgeTime(
                      t: number,
                      slug: string,
                    ): void | Promise<void>;
                  }
                ).setBadgeTime(t, profile);
              },
              { t: frame.time, slug },
            );
          }
          const source =
            authored ??
            (needsSource
              ? await page.locator('.github-badge').screenshot({
                  path: undefined,
                  type: 'png',
                  omitBackground: true,
                })
              : undefined);
          const sourceData = source
            ? `data:image/png;base64,${source.toString('base64')}`
            : undefined;
          await page.evaluate(
            ({
              t,
              slug: profile,
              source: sourceData,
            }: {
              t: number;
              slug: string;
              source?: string;
            }) => {
              return (
                window as unknown as {
                  setBadgeTime(
                    t: number,
                    slug: string,
                    source?: string,
                  ): void | Promise<void>;
                }
              ).setBadgeTime(t, profile, sourceData);
            },
            { t: frame.time, slug, source: sourceData },
          );
        }
        await page.evaluate(
          () =>
            new Promise<void>((resolve) => {
              requestAnimationFrame(() =>
                requestAnimationFrame(() => resolve()),
              );
            }),
        );
        screenshots.push(
          await page.locator('.github-badge').screenshot({
            path: undefined,
            type: 'png',
            omitBackground: true,
          }),
        );
      }
      return screenshots;
    } finally {
      await page.close().catch(() => undefined);
      if (tempPath !== undefined) {
        try {
          fs.unlinkSync(tempPath);
        } catch {
          // Best effort: a failed render must not be masked by temp-file cleanup.
        }
      }
    }
  }

  private async getBrowser(): Promise<BrowserLike> {
    if (this.browser) {
      return this.browser;
    }
    if (!this.launchPromise) {
      this.launchPromise = chromium
        .launch({
          executablePath: chromium.executablePath(),
          args: ['--allow-file-access-from-files'],
          headless: true,
        })
        .then((launched) => {
          this.browser = launched as unknown as BrowserLike;
          return this.browser;
        })
        .catch((error: unknown) => {
          this.launchPromise = undefined;
          throw error;
        });
    }
    return this.launchPromise;
  }

  async onModuleDestroy(): Promise<void> {
    const browser = this.browser;
    this.browser = undefined;
    this.launchPromise = undefined;
    if (browser) {
      await browser.close();
    }
  }
}
