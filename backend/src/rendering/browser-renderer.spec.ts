import { BadRequestException } from '@nestjs/common';
import * as fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright-core';
import { TemplateDefinition } from '../templates/template-definition';
import { TemplateManifestService } from '../templates/template-manifest.service';
import { TemplateParamsService } from '../templates/template-params.service';
import {
  BrowserLike,
  BrowserRenderer,
  PageLike,
  RenderFrame,
} from './browser-renderer';
import { TemplateService } from './template.service';

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4]);
const TEMP_HTML = 'C:\\badges\\template-fake.html';
const RECT = { x: 0.28, y: 0.94, width: 562.89, height: 562.89 };
// Capture clips are snapped outward to whole pixels like Playwright's locator screenshots.
const CLIP = { x: 0, y: 0, width: 564, height: 564 };
const SCREENSHOT_OPTIONS = {
  path: undefined,
  type: 'png' as const,
  omitBackground: true,
  clip: CLIP,
};
const definition: TemplateDefinition = new TemplateManifestService().get('mglaroute-badge');
const sourceDefinition: TemplateDefinition = {
  ...definition,
  animations: [
    { slug: 'source-effect', fps: 8, durationMs: 1000, sourceFromDom: true },
    { slug: 'hue', fps: 24, durationMs: 2000 },
  ],
};
const values = new TemplateParamsService().resolve(definition, {
  left: 'Hello',
  right: 'World',
});

function fakePage(): {
  page: PageLike;
  goto: jest.Mock;
  evaluate: jest.Mock;
  screenshot: jest.Mock;
  close: jest.Mock;
} {
  const goto = jest.fn().mockResolvedValue(undefined);
  const evaluate = jest.fn().mockImplementation(async (fn: unknown) => {
    const source = String(fn);
    if (source.includes('fonts.check')) return true;
    if (source.includes('__badgeInit')) return 'done';
    if (source.includes('getBoundingClientRect')) return RECT;
    if (source.includes('window.innerWidth')) return { width: 1280, height: 720 };
    return undefined;
  });
  const screenshot = jest.fn().mockResolvedValue(PNG);
  const close = jest.fn().mockResolvedValue(undefined);
  return {
    page: { goto, evaluate, screenshot, close } as unknown as PageLike,
    goto,
    evaluate,
    screenshot,
    close,
  };
}

describe('BrowserRenderer with an injected browser', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('launches Chromium from file://, screenshots .github-badge and returns its PNG', async () => {
    const { page, goto, evaluate, screenshot, close } = fakePage();
    const fakeBrowser = {
      newPage: jest.fn().mockResolvedValue(page),
      close: jest.fn().mockResolvedValue(undefined),
    } as unknown as BrowserLike;
    const launch = jest.spyOn(chromium, 'launch').mockResolvedValue(fakeBrowser as never);
    const templates = {
      prepare: jest.fn().mockReturnValue(TEMP_HTML),
    } as unknown as TemplateService;
    const renderer = new BrowserRenderer(templates);

    const result = await renderer.render({ template: definition, values });

    expect(launch).toHaveBeenCalledWith({
      executablePath: chromium.executablePath(),
      args: ['--allow-file-access-from-files'],
      headless: true,
    });
    expect(templates.prepare).toHaveBeenCalledWith(definition, values, undefined);
    expect(goto).toHaveBeenCalledWith(pathToFileURL(TEMP_HTML).href);
    expect(evaluate).toHaveBeenCalledWith(expect.any(Function));
    expect(
      evaluate.mock.calls.some(
        ([fn, arg]) =>
          String(fn).includes('getBoundingClientRect') && arg === '.github-badge',
      ),
    ).toBe(true);
    expect(screenshot).toHaveBeenCalledWith(SCREENSHOT_OPTIONS);
    expect(close).toHaveBeenCalledTimes(1);
    expect(result).toBe(PNG);
  });

  it('waits for the badge client to finish initialising before a static screenshot', async () => {
    let initPolls = 0;
    const goto = jest.fn().mockResolvedValue(undefined);
    const evaluate = jest.fn().mockImplementation(async (fn: unknown) => {
      const source = String(fn);
      if (source.includes('fonts.check')) return true;
      if (source.includes('__badgeInit')) {
        initPolls += 1;
        return initPolls === 1 ? 'start' : 'done';
      }
      if (source.includes('getBoundingClientRect')) return RECT;
    if (source.includes('window.innerWidth')) return { width: 1280, height: 720 };
      return undefined;
    });
    const screenshot = jest.fn().mockImplementation(async () => {
      if (initPolls < 2) throw new Error('screenshot before client init');
      return PNG;
    });
    const close = jest.fn().mockResolvedValue(undefined);
    const page = { goto, evaluate, screenshot, close } as unknown as PageLike;
    const injected = {
      newPage: jest.fn().mockResolvedValue(page),
      close: jest.fn().mockResolvedValue(undefined),
    } as unknown as BrowserLike;
    const templates = { prepare: jest.fn().mockReturnValue(TEMP_HTML) } as unknown as TemplateService;

    await expect(
      new BrowserRenderer(templates, injected).render({ template: definition, values }),
    ).resolves.toBe(PNG);
    expect(initPolls).toBeGreaterThanOrEqual(2);
  });

  it('reports a failed badge client init instead of taking a static screenshot', async () => {
    const goto = jest.fn().mockResolvedValue(undefined);
    const evaluate = jest.fn().mockImplementation(async (fn: unknown) => {
      const source = String(fn);
      if (source.includes('fonts.check')) return true;
      if (source.includes('__badgeInit')) return 'failed: module not found';
      if (source.includes('getBoundingClientRect')) return RECT;
    if (source.includes('window.innerWidth')) return { width: 1280, height: 720 };
      return undefined;
    });
    const screenshot = jest.fn().mockResolvedValue(PNG);
    const close = jest.fn().mockResolvedValue(undefined);
    const page = { goto, evaluate, screenshot, close } as unknown as PageLike;
    const injected = {
      newPage: jest.fn().mockResolvedValue(page),
      close: jest.fn().mockResolvedValue(undefined),
    } as unknown as BrowserLike;
    const templates = { prepare: jest.fn().mockReturnValue(TEMP_HTML) } as unknown as TemplateService;

    await expect(
      new BrowserRenderer(templates, injected).render({ template: definition, values }),
    ).rejects.toThrow(/module not found/);
    expect(screenshot).not.toHaveBeenCalled();
  });

  it('uses the injected browser without launching another one', async () => {
    const { page } = fakePage();
    const injected = {
      newPage: jest.fn().mockResolvedValue(page),
      close: jest.fn().mockResolvedValue(undefined),
    } as unknown as BrowserLike;
    const launch = jest.spyOn(chromium, 'launch');
    const templates = { prepare: jest.fn().mockReturnValue(TEMP_HTML) } as unknown as TemplateService;

    await new BrowserRenderer(templates, injected).render({ template: definition, values });

    expect(launch).not.toHaveBeenCalled();
    expect(injected.newPage).toHaveBeenCalledTimes(1);
  });

  it('measures .github-badge when the profile has no captureSelector', async () => {
    const { page, evaluate, screenshot } = fakePage();
    const injected = {
      newPage: jest.fn().mockResolvedValue(page),
      close: jest.fn().mockResolvedValue(undefined),
    } as unknown as BrowserLike;
    const templates = { prepare: jest.fn().mockReturnValue(TEMP_HTML) } as unknown as TemplateService;

    await new BrowserRenderer(templates, injected).render({ template: definition, values });

    expect(
      evaluate.mock.calls.some(
        ([fn, arg]) =>
          String(fn).includes('getBoundingClientRect') && arg === '.github-badge',
      ),
    ).toBe(true);
    expect(screenshot).toHaveBeenCalledWith(SCREENSHOT_OPTIONS);
  });

  it('measures the declared captureSelector element', async () => {
    const captureDefinition: TemplateDefinition = {
      ...definition,
      captureSelector: '.character',
    };
    const { page, evaluate, screenshot } = fakePage();
    const injected = {
      newPage: jest.fn().mockResolvedValue(page),
      close: jest.fn().mockResolvedValue(undefined),
    } as unknown as BrowserLike;
    const templates = { prepare: jest.fn().mockReturnValue(TEMP_HTML) } as unknown as TemplateService;

    await new BrowserRenderer(templates, injected).render({
      template: captureDefinition,
      values,
    });

    expect(
      evaluate.mock.calls.some(
        ([fn, arg]) =>
          String(fn).includes('getBoundingClientRect') && arg === '.character',
      ),
    ).toBe(true);
    expect(screenshot).toHaveBeenCalledWith(SCREENSHOT_OPTIONS);
  });

  it('falls back to .github-badge when the selector yields no rect', async () => {
    const { page, evaluate, screenshot } = fakePage();
    evaluate.mockImplementation(async (fn: unknown, arg?: unknown) => {
      const source = String(fn);
      if (source.includes('fonts.check')) return true;
      if (source.includes('__badgeInit')) return 'done';
      if (source.includes('getBoundingClientRect') && arg === '.character') return null;
      if (source.includes('getBoundingClientRect')) return RECT;
    if (source.includes('window.innerWidth')) return { width: 1280, height: 720 };
      return undefined;
    });
    const injected = {
      newPage: jest.fn().mockResolvedValue(page),
      close: jest.fn().mockResolvedValue(undefined),
    } as unknown as BrowserLike;
    const templates = { prepare: jest.fn().mockReturnValue(TEMP_HTML) } as unknown as TemplateService;

    await new BrowserRenderer(templates, injected).render({
      template: { ...definition, captureSelector: '.character' },
      values,
    });

    const rectCalls = evaluate.mock.calls.filter(([fn]) =>
      String(fn).includes('getBoundingClientRect'),
    );
    expect(rectCalls).toHaveLength(2);
    expect(rectCalls[1][1]).toBe('.github-badge');
    expect(screenshot).toHaveBeenCalledWith(SCREENSHOT_OPTIONS);
  });

  it('falls back to .github-badge when the selector yields a degenerate rect', async () => {
    const { page, evaluate, screenshot } = fakePage();
    const globalScope = globalThis as unknown as { document?: unknown };
    evaluate.mockImplementation(async (fn: unknown, arg?: unknown) => {
      const source = String(fn);
      if (source.includes('fonts.check')) return true;
      if (source.includes('__badgeInit')) return 'done';
      if (source.includes('window.innerWidth')) return { width: 1280, height: 720 };
      if (source.includes('getBoundingClientRect')) {
        const previousDocument = globalScope.document;
        globalScope.document = {
          querySelector: (sel: string) =>
            sel === '.character'
              ? { getBoundingClientRect: () => ({ x: 0, y: 0, width: 0, height: 0 }) }
              : { getBoundingClientRect: () => RECT },
        };
        try {
          return (fn as (sel: string) => unknown)(arg as string);
        } finally {
          if (previousDocument === undefined) delete globalScope.document;
          else globalScope.document = previousDocument;
        }
      }
      return undefined;
    });
    const injected = {
      newPage: jest.fn().mockResolvedValue(page),
      close: jest.fn().mockResolvedValue(undefined),
    } as unknown as BrowserLike;
    const templates = { prepare: jest.fn().mockReturnValue(TEMP_HTML) } as unknown as TemplateService;

    await new BrowserRenderer(templates, injected).render({
      template: { ...definition, captureSelector: '.character' },
      values,
    });

    const rectCalls = evaluate.mock.calls.filter(([fn]) =>
      String(fn).includes('getBoundingClientRect'),
    );
    expect(rectCalls).toHaveLength(2);
    expect(rectCalls[1][1]).toBe('.github-badge');
    expect(screenshot).toHaveBeenCalledWith(SCREENSHOT_OPTIONS);
  });

  it('rejects with BadRequestException when no element rect can be measured', async () => {
    const { page, evaluate, screenshot, close } = fakePage();
    evaluate.mockImplementation(async (fn: unknown) => {
      const source = String(fn);
      if (source.includes('fonts.check')) return true;
      if (source.includes('__badgeInit')) return 'done';
      if (source.includes('getBoundingClientRect')) return null;
      return undefined;
    });
    const injected = {
      newPage: jest.fn().mockResolvedValue(page),
      close: jest.fn().mockResolvedValue(undefined),
    } as unknown as BrowserLike;
    const templates = { prepare: jest.fn().mockReturnValue(TEMP_HTML) } as unknown as TemplateService;

    await expect(
      new BrowserRenderer(templates, injected).render({
        template: { ...definition, captureSelector: '.character' },
        values,
      }),
    ).rejects.toThrow('capture: .github-badge element not found');
    expect(screenshot).not.toHaveBeenCalled();
    expect(close).toHaveBeenCalledTimes(1);
  });
});

describe('BrowserRenderer.renderFrames', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  function fakeFramePage(hookAvailable: boolean): {
    page: PageLike;
    goto: jest.Mock;
    evaluate: jest.Mock;
    screenshot: jest.Mock;
    close: jest.Mock;
  } {
    const goto = jest.fn().mockResolvedValue(undefined);
    const evaluate = jest.fn().mockImplementation(async (fn: unknown) => {
      const source = String(fn);
      if (source.includes('fonts.check')) return true;
      if (source.includes('__badgeInit')) return 'done';
      if (source.includes('getBoundingClientRect')) return RECT;
    if (source.includes('window.innerWidth')) return { width: 1280, height: 720 };
      if (source.includes('typeof')) {
        return source.includes('__badgeApplyCssFrame') ? false : hookAvailable;
      }
      return undefined;
    });
    const screenshot = jest.fn().mockResolvedValue(PNG);
    const close = jest.fn().mockResolvedValue(undefined);
    return {
      page: { goto, evaluate, screenshot, close } as unknown as PageLike,
      goto,
      evaluate,
      screenshot,
      close,
    };
  }

  function hookCalls(evaluate: jest.Mock): unknown[][] {
    return evaluate.mock.calls.filter(
      ([fn]) =>
        String(fn).includes('setBadgeTime') && !String(fn).includes('typeof'),
    );
  }

  it('renders one screenshot per frame after setting the badge time', async () => {
    const { page, goto, evaluate, screenshot, close } = fakeFramePage(true);
    const injected = {
      newPage: jest.fn().mockResolvedValue(page),
      close: jest.fn().mockResolvedValue(undefined),
    } as unknown as BrowserLike;
    const templates = {
      prepare: jest.fn().mockReturnValue(TEMP_HTML),
    } as unknown as TemplateService;
    const renderer = new BrowserRenderer(templates, injected);
    const frames: RenderFrame[] = [
      { time: 0, slug: 'hue' },
      { time: 42, slug: 'hue' },
    ];

    const options = { format: 'gif', height: '60', animation: 'hue' };
    const result = await renderer.renderFrames({
      template: definition,
      values,
      options,
      frames,
    });

    expect(templates.prepare).toHaveBeenCalledTimes(1);
    expect(templates.prepare).toHaveBeenCalledWith(definition, values, options);
    expect(goto).toHaveBeenCalledTimes(1);
    expect(goto).toHaveBeenCalledWith(pathToFileURL(TEMP_HTML).href);
    expect(
      evaluate.mock.calls.filter(([fn]) => String(fn).includes('fonts.check')),
    ).toHaveLength(1);
    expect(hookCalls(evaluate)).toHaveLength(2);
    expect(hookCalls(evaluate)[0][1]).toEqual({ t: 0, slug: 'hue' });
    expect(hookCalls(evaluate)[1][1]).toEqual({ t: 42, slug: 'hue' });
    expect(
      evaluate.mock.calls.filter(([fn]) =>
        String(fn).includes('requestAnimationFrame'),
      ),
    ).toHaveLength(2);
    expect(
      evaluate.mock.calls.filter(([fn]) =>
        String(fn).includes('getBoundingClientRect'),
      ),
    ).toHaveLength(2);
    expect(screenshot).toHaveBeenCalledTimes(2);
    expect(screenshot).toHaveBeenCalledWith(SCREENSHOT_OPTIONS);
    expect(close).toHaveBeenCalledTimes(1);
    expect(result).toEqual([PNG, PNG]);
  });

  it('uses an authored frame source without capturing the DOM', async () => {
    const { page, evaluate, screenshot } = fakeFramePage(true);
    const injected = {
      newPage: jest.fn().mockResolvedValue(page),
      close: jest.fn().mockResolvedValue(undefined),
    } as unknown as BrowserLike;
    const templates = { prepare: jest.fn().mockReturnValue(TEMP_HTML) } as unknown as TemplateService;
    const authored = Buffer.from('authored-png');

    const result = await new BrowserRenderer(templates, injected).renderFrames({
      template: sourceDefinition,
      values,
      frames: [{ time: 41, slug: 'source-effect' }],
      authoredFrame: () => authored,
    });

    expect(result).toEqual([PNG]);
    expect(screenshot).toHaveBeenCalledTimes(1);
    expect(
      evaluate.mock.calls.some(
        ([fn]) => String(fn).includes('getBoundingClientRect'),
      ),
    ).toBe(true);
    const sourceCall = evaluate.mock.calls.find(
      ([fn, arg]) =>
        String(fn).includes('setBadgeTime') &&
        !String(fn).includes('typeof') &&
        (arg as { source?: string } | undefined)?.source !== undefined,
    );
    expect(sourceCall?.[1]).toMatchObject({
      source: `data:image/png;base64,${authored.toString('base64')}`,
    });
  });

  it('forwards multiple authored frame sources in order', async () => {
    const { page, evaluate } = fakeFramePage(true);
    const injected = {
      newPage: jest.fn().mockResolvedValue(page),
      close: jest.fn().mockResolvedValue(undefined),
    } as unknown as BrowserLike;
    const templates = { prepare: jest.fn().mockReturnValue(TEMP_HTML) } as unknown as TemplateService;
    const back = Buffer.from('back-png');
    const front = Buffer.from('front-png');

    await new BrowserRenderer(templates, injected).renderFrames({
      template: sourceDefinition,
      values,
      frames: [{ time: 41, slug: 'source-effect' }],
      authoredFrame: () => [back, front],
    });

    const sourceCall = evaluate.mock.calls.find(
      ([fn, arg]) =>
        String(fn).includes('setBadgeTime') &&
        !String(fn).includes('typeof') &&
        (arg as { sources?: string[] } | undefined)?.sources !== undefined,
    );
    expect(sourceCall?.[1]).toMatchObject({
      source: `data:image/png;base64,${back.toString('base64')}`,
      sources: [
        `data:image/png;base64,${back.toString('base64')}`,
        `data:image/png;base64,${front.toString('base64')}`,
      ],
    });
  });

  it('awaits the setBadgeTime hook result before each screenshot', async () => {
    let resolveHook!: () => void;
    const hookPromise = new Promise<void>((resolve) => {
      resolveHook = resolve;
    });
    let hookResolved = false;
    void hookPromise.then(() => {
      hookResolved = true;
    });
    (globalThis as unknown as { window: unknown }).window = {
      setBadgeTime: () => hookPromise,
    };
    const goto = jest.fn().mockResolvedValue(undefined);
    const evaluate = jest.fn().mockImplementation(async (fn: unknown) => {
      const source = String(fn);
      if (source.includes('fonts.check')) return true;
      if (source.includes('__badgeInit')) return 'done';
      if (source.includes('getBoundingClientRect')) return RECT;
    if (source.includes('window.innerWidth')) return { width: 1280, height: 720 };
      if (source.includes('typeof')) return true;
      if (source.includes('setBadgeTime')) {
        return (fn as (arg: unknown) => unknown)({ t: 0, slug: 'hue' });
      }
      return undefined;
    });
    const screenshot = jest.fn().mockImplementation(async () => {
      if (!hookResolved) throw new Error('screenshot before hook resolved');
      return PNG;
    });
    const close = jest.fn().mockResolvedValue(undefined);
    const page = { goto, evaluate, screenshot, close } as unknown as PageLike;
    const injected = {
      newPage: jest.fn().mockResolvedValue(page),
      close: jest.fn().mockResolvedValue(undefined),
    } as unknown as BrowserLike;
    const templates = { prepare: jest.fn().mockReturnValue(TEMP_HTML) } as unknown as TemplateService;
    const renderer = new BrowserRenderer(templates, injected);

    const promise = renderer.renderFrames({
      template: definition,
      values,
      frames: [{ time: 0, slug: 'hue' }],
    });
    await new Promise<void>((resolve) => setImmediate(resolve));
    expect(hookCalls(evaluate)).toHaveLength(1);
    expect(screenshot).not.toHaveBeenCalled();

    resolveHook();
    await expect(promise).resolves.toEqual([PNG]);
    expect(screenshot).toHaveBeenCalledTimes(1);
    delete (globalThis as unknown as { window?: unknown }).window;
  });

  it('rejects with BadRequestException when the template has no setBadgeTime hook', async () => {
    const { page, screenshot, close } = fakeFramePage(false);
    const injected = {
      newPage: jest.fn().mockResolvedValue(page),
      close: jest.fn().mockResolvedValue(undefined),
    } as unknown as BrowserLike;
    const templates = {
      prepare: jest.fn().mockReturnValue(TEMP_HTML),
    } as unknown as TemplateService;
    const renderer = new BrowserRenderer(templates, injected);

    const promise = renderer.renderFrames({
      template: definition,
      values,
      frames: [{ time: 0, slug: 'hue' }],
    });

    await expect(promise).rejects.toBeInstanceOf(BadRequestException);
    await expect(promise).rejects.toThrow(/setBadgeTime/);
    expect(screenshot).not.toHaveBeenCalled();
    expect(close).toHaveBeenCalledTimes(1);
  });

  it('captures one DOM source before any shader frame renders', async () => {
    const { page, evaluate, screenshot, close } = fakeFramePage(true);
    const injected = {
      newPage: jest.fn().mockResolvedValue(page),
      close: jest.fn().mockResolvedValue(undefined),
    } as unknown as BrowserLike;
    const templates = {
      prepare: jest.fn().mockReturnValue(TEMP_HTML),
    } as unknown as TemplateService;
    const renderer = new BrowserRenderer(templates, injected);

    await renderer.renderFrames({
      template: sourceDefinition,
      values,
      frames: [
        { time: 0, slug: 'source-effect' },
        { time: 500, slug: 'source-effect' },
      ],
    });

    // One DOM capture (before the first shader frame) plus two badge screenshots.
    expect(screenshot).toHaveBeenCalledTimes(3);
    expect(screenshot).toHaveBeenCalledWith(SCREENSHOT_OPTIONS);
    expect(screenshot.mock.calls[0][0]).toEqual(SCREENSHOT_OPTIONS);
    expect(
      evaluate.mock.calls.filter(([fn]) =>
        String(fn).includes('getBoundingClientRect'),
      ),
    ).toHaveLength(3);
    const source = `data:image/png;base64,${PNG.toString('base64')}`;
    const calls = hookCalls(evaluate);
    expect(calls).toHaveLength(2);
    expect((calls[0][1] as { source?: string }).source).toBe(source);
    expect((calls[1][1] as { source?: string }).source).toBe(source);
    expect(close).toHaveBeenCalledTimes(1);
  });

  it('captures a fresh DOM source for each CSS-animated source frame', async () => {
    const cssTimes: number[] = [];
    const capturePngs = [
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 1]),
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 2]),
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 3]),
    ];
    let screenshots = 0;
    const evaluate = jest.fn().mockImplementation(async (fn: unknown, arg?: unknown) => {
      const source = String(fn);
      if (source.includes('fonts.check')) return true;
      if (source.includes('__badgeInit')) return 'done';
      if (source.includes('getBoundingClientRect')) return RECT;
      if (source.includes('window.innerWidth')) return { width: 1280, height: 720 };
      if (source.includes('typeof')) return true;
      if (source.includes('__badgeApplyCssFrame')) {
        return (fn as (value: unknown) => unknown)(arg);
      }
      return undefined;
    });
    const screenshot = jest.fn().mockImplementation(async () => {
      const png = screenshots < capturePngs.length ? capturePngs[screenshots] : PNG;
      screenshots += 1;
      return png;
    });
    const close = jest.fn().mockResolvedValue(undefined);
    const page = {
      goto: jest.fn().mockResolvedValue(undefined),
      evaluate,
      screenshot,
      close,
    } as unknown as PageLike;
    const injected = {
      newPage: jest.fn().mockResolvedValue(page),
      close: jest.fn().mockResolvedValue(undefined),
    } as unknown as BrowserLike;
    const templates = { prepare: jest.fn().mockReturnValue(TEMP_HTML) } as unknown as TemplateService;
    (globalThis as unknown as { window: unknown }).window = {
      __badgeApplyCssFrame: (t: number) => cssTimes.push(t),
    };

    await new BrowserRenderer(templates, injected).renderFrames({
      template: sourceDefinition,
      values,
      frames: [
        { time: 0, slug: 'source-effect' },
        { time: 500, slug: 'source-effect' },
        { time: 1000, slug: 'source-effect' },
      ],
    });

    delete (globalThis as unknown as { window?: unknown }).window;
    expect(cssTimes).toEqual([0, 500, 1000]);
    expect(screenshot).toHaveBeenCalledTimes(6);
    const calls = hookCalls(evaluate);
    expect(calls).toHaveLength(3);
    expect(calls.map(([, arg]) => (arg as { t: number }).t)).toEqual([0, 500, 1000]);
    expect(calls.map(([, arg]) => (arg as { source?: string }).source)).toEqual(
      capturePngs.map((png) => `data:image/png;base64,${png.toString('base64')}`),
    );
  });

  it('does not capture a DOM source for an unflagged animation', async () => {
    const { page, evaluate, screenshot } = fakeFramePage(true);
    const injected = {
      newPage: jest.fn().mockResolvedValue(page),
      close: jest.fn().mockResolvedValue(undefined),
    } as unknown as BrowserLike;
    const templates = {
      prepare: jest.fn().mockReturnValue(TEMP_HTML),
    } as unknown as TemplateService;
    const renderer = new BrowserRenderer(templates, injected);

    await renderer.renderFrames({
      template: sourceDefinition,
      values,
      frames: [{ time: 0, slug: 'hue' }],
    });

    const calls = hookCalls(evaluate);
    expect(calls).toHaveLength(1);
    expect(calls[0][1]).toEqual({ t: 0, slug: 'hue', source: undefined });
    expect(screenshot).toHaveBeenCalledTimes(1);
  });

  it('never calls setBadgeTime for a frame without a slug', async () => {
    const { page, evaluate, screenshot } = fakeFramePage(true);
    const injected = {
      newPage: jest.fn().mockResolvedValue(page),
      close: jest.fn().mockResolvedValue(undefined),
    } as unknown as BrowserLike;
    const templates = {
      prepare: jest.fn().mockReturnValue(TEMP_HTML),
    } as unknown as TemplateService;
    const renderer = new BrowserRenderer(templates, injected);

    const result = await renderer.renderFrames({
      template: definition,
      values,
      frames: [{ time: 0 }],
    });

    expect(
      evaluate.mock.calls.filter(([fn]) => String(fn).includes('setBadgeTime')),
    ).toHaveLength(0);
    expect(screenshot).toHaveBeenCalledTimes(1);
    expect(result).toEqual([PNG]);
  });
});

describe('BrowserRenderer with real Chromium', () => {
  it('applies the initial hueShift filter on a static page load', async () => {
    const browser = await chromium.launch({
      executablePath: chromium.executablePath(),
      args: ['--allow-file-access-from-files'],
      headless: true,
    });
    const page = await browser.newPage();
    const templates = new TemplateService();
    const params = new TemplateParamsService();
    const hueProfile = definition.animations?.find((item) => item.slug === 'hue');
    const shiftedDefinition: TemplateDefinition = {
      ...definition,
      variables: [...definition.variables, ...(hueProfile?.variables ?? [])],
    };
    try {
      for (const [hueShift, expectedFilter] of [
        ['90', 'hue-rotate(90deg)'],
        ['0', ''],
      ] as const) {
        const tempPath = templates.prepare(
          shiftedDefinition,
          params.resolve(shiftedDefinition, { ...values, hueShift }),
        );
        try {
          await page.goto(pathToFileURL(tempPath).href);
          // The badge applies its hue in the client script after load; wait for
          // the class to be present instead of racing the module evaluation.
          await page
            .waitForFunction(() => document.querySelector('.github-badge') !== null, {
              timeout: 10000,
            })
            .catch(() => undefined);
          const filter = await page.evaluate(
            () =>
              (document.querySelector('.github-badge') as HTMLElement | null)?.style
                .filter ?? '',
          );
          expect(filter).toBe(expectedFilter);
        } finally {
          fs.unlinkSync(tempPath);
        }
      }
    } finally {
      await browser.close();
    }
  }, 30000);

  it('loads the committed template with the Lipstick Rage font and returns a PNG', async () => {
    const browser = await chromium.launch({
      executablePath: chromium.executablePath(),
      args: ['--allow-file-access-from-files'],
      headless: true,
    });
    const page = await browser.newPage();
    const fontChecks: boolean[] = [];
    const originalEvaluate = page.evaluate.bind(page) as (
      fn: unknown,
      arg?: unknown,
    ) => Promise<unknown>;
    jest
      .spyOn(page, 'evaluate')
      .mockImplementation(((fn: unknown, arg?: unknown) => {
        const result = originalEvaluate(fn, arg);
        if (String(fn).includes('fonts.check')) {
          return result.then((value) => {
            fontChecks.push(value as boolean);
            return value;
          });
        }
        return result;
      }) as never);

    const recordingBrowser = {
      newPage: jest.fn().mockResolvedValue(page),
      close: jest.fn().mockImplementation(() => browser.close()),
    } as unknown as BrowserLike;

    try {
      const templates = new TemplateService();
      const renderer = new BrowserRenderer(templates, recordingBrowser);
      const png = await renderer.render({ template: definition, values });

      expect(fontChecks).toEqual([true]);
      expect(png.subarray(0, 8)).toEqual(
        Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
      );
      expect(png.readUInt32BE(16)).toBeGreaterThan(0);
    } finally {
      await recordingBrowser.close();
      jest.restoreAllMocks();
    }
  }, 30000);
});
