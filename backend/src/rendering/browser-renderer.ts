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

/**
 * Supplies authored PNGs for a frame, bypassing DOM source capture. Returns a
 * single buffer for one authored set or an ordered array for multiple sets.
 */
export type AuthoredFrameResolver = (
  time: number,
) =>
  | Promise<Buffer | Buffer[] | undefined>
  | Buffer
  | Buffer[]
  | undefined;

export interface RenderFramesInput extends RenderInput {
  /** Optional authored frame source (crab badge sprite frames). */
  authoredFrame?: AuthoredFrameResolver;
  frames: RenderFrame[];
}

const CLIENT_INIT_TIMEOUT_MS = 10_000;

type CaptureRect = { x: number; y: number; width: number; height: number };

const DEFAULT_CAPTURE_SELECTOR = '.github-badge';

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
      tempPath = this.templates.prepare(input.template, input.values, input.options);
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
      return await this.captureBadge(page, input.template.captureSelector);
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
      tempPath = this.templates.prepare(input.template, input.values, input.options);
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
      const waitForPaint = () =>
        page.evaluate(
          () =>
            new Promise<void>((resolve) => {
              requestAnimationFrame(() =>
                requestAnimationFrame(() => resolve()),
              );
            }),
        );
      const cssHookAvailable = await page.evaluate(
        () =>
          typeof (
            window as unknown as { __badgeApplyCssFrame?: unknown }
          ).__badgeApplyCssFrame === 'function',
      );
      const domSources: Array<string | undefined> = input.frames.map(
        () => undefined,
      );

      if (cssHookAvailable === true) {
        // Capture every DOM source before the first shader frame mounts. CSS
        // sources are applied without the shader; otherwise the shader overlay
        // (which hides the original badge) would become its own next texture.
        for (const [index, frame] of input.frames.entries()) {
          const slug = frame.slug;
          if (slug === undefined || !sourceSlugs.has(slug)) continue;
          const authored = await input.authoredFrame?.(frame.time);
          if (authored !== undefined) continue;
          await page.evaluate(
            ({ t }: { t: number }) => {
              (
                window as unknown as {
                  __badgeApplyCssFrame?: (t: number) => void;
                }
              ).__badgeApplyCssFrame?.(t);
            },
            { t: frame.time },
          );
          await waitForPaint();
          const sourcePng = await this.captureBadge(
            page,
            input.template.captureSelector,
          );
          domSources[index] = `data:image/png;base64,${sourcePng.toString('base64')}`;
        }
      } else {
        // Older templates expose no CSS-only hook: preserve the single static
        // DOM source captured before the shader overlay appears.
        let domSource: string | undefined;
        for (const frame of input.frames) {
          const slug = frame.slug;
          if (slug === undefined || !sourceSlugs.has(slug)) continue;
          const authored = await input.authoredFrame?.(frame.time);
          if (authored !== undefined || domSource !== undefined) continue;
          const sourcePng = await this.captureBadge(
            page,
            input.template.captureSelector,
          );
          domSource = `data:image/png;base64,${sourcePng.toString('base64')}`;
        }
        for (let index = 0; index < input.frames.length; index += 1) {
          domSources[index] = domSource;
        }
      }

      for (const [index, frame] of input.frames.entries()) {
        const slug = frame.slug;
        if (slug !== undefined) {
          const authored = await input.authoredFrame?.(frame.time);
          const authoredSources = authored
            ? (Array.isArray(authored) ? authored : [authored]).map(
                (png) => `data:image/png;base64,${png.toString('base64')}`,
              )
            : undefined;
          const sourceData = authoredSources?.[0] ??
            (sourceSlugs.has(slug) ? domSources[index] : undefined);
          await page.evaluate(
            ({
              t,
              slug: profile,
              source: sourceData,
              sources: authoredSources,
            }: {
              t: number;
              slug: string;
              source?: string;
              sources?: string[];
            }) => {
              return (
                window as unknown as {
                  setBadgeTime(
                    t: number,
                    slug: string,
                    source?: string,
                    sources?: string[],
                  ): void | Promise<void>;
                }
              ).setBadgeTime(t, profile, sourceData, authoredSources);
            },
            { t: frame.time, slug, source: sourceData, sources: authoredSources },
          );
        }
        await waitForPaint();
        screenshots.push(
          await this.captureBadge(page, input.template.captureSelector),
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

  private async measureRect(
    page: PageLike,
    selector: string,
  ): Promise<CaptureRect | null> {
    const rect = (await page.evaluate((sel: string) => {
      const el = document.querySelector(sel);
      if (!el) return null;
      let r = el.getBoundingClientRect();
      if (r.width <= 0 || r.height <= 0) return null;
      // Some profiles position artwork partly offscreen. Shift the document so
      // the element's pixels stay identical but its clip lies inside viewport.
      const dx = Math.max(0, Math.ceil(-r.x));
      const dy = Math.max(0, Math.ceil(-r.y));
      if (dx > 0 || dy > 0) {
        const body = document.body;
        const style = window.getComputedStyle(body);
        body.style.marginLeft = `${(parseFloat(style.marginLeft) || 0) + dx}px`;
        body.style.marginTop = `${(parseFloat(style.marginTop) || 0) + dy}px`;
        r = el.getBoundingClientRect();
      }
      return { x: r.x, y: r.y, width: r.width, height: r.height };
    }, selector)) as CaptureRect | null;
    return rect;
  }

  private async captureBadge(page: PageLike, selector?: string): Promise<Buffer> {
    let rect =
      (await this.measureRect(page, selector ?? DEFAULT_CAPTURE_SELECTOR)) ??
      (await this.measureRect(page, DEFAULT_CAPTURE_SELECTOR));
    if (!rect) {
      throw new BadRequestException('capture: .github-badge element not found');
    }

    // Playwright rejects clips partly or fully outside the viewport. Clamp the
    // measured rect to the page before snapping it outward to whole pixels;
    // a fully offscreen element falls back to the badge container.
    const viewport = (await page.evaluate(() => ({
      width: window.innerWidth,
      height: window.innerHeight,
    }))) as { width: number; height: number };
    const left = Math.max(0, Math.floor(rect.x));
    const top = Math.max(0, Math.floor(rect.y));
    const right = Math.min(viewport.width, Math.ceil(rect.x + rect.width));
    const bottom = Math.min(viewport.height, Math.ceil(rect.y + rect.height));
    if (right <= left || bottom <= top) {
      const fallback =
        (await this.measureRect(page, DEFAULT_CAPTURE_SELECTOR)) ?? undefined;
      if (!fallback) {
        throw new BadRequestException('capture: .github-badge element not found');
      }
      const fx = Math.max(0, Math.floor(fallback.x));
      const fy = Math.max(0, Math.floor(fallback.y));
      const fr = Math.min(viewport.width, Math.ceil(fallback.x + fallback.width));
      const fb = Math.min(viewport.height, Math.ceil(fallback.y + fallback.height));
      if (fr <= fx || fb <= fy) {
        throw new BadRequestException('capture: .github-badge element is offscreen');
      }
      return page.screenshot({
        path: undefined,
        type: 'png',
        omitBackground: true,
        clip: { x: fx, y: fy, width: fr - fx, height: fb - fy },
      });
    }
    const clip: CaptureRect = {
      x: left,
      y: top,
      width: right - left,
      height: bottom - top,
    };
    return page.screenshot({
      path: undefined,
      type: 'png',
      omitBackground: true,
      clip,
    });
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
