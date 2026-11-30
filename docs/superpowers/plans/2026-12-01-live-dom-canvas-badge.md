# Live DOM Canvas Badge Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** In WATCH mode, show the garrison-cat-badge jitter shader live in the HTML iframe by drawing the current DOM into a canvas every ~500 ms and feeding that canvas to Pixi as a texture.

**Architecture:** Backend injects a WATCH-only bootstrap flag into the animated HTML preview. The template wraps `.github-badge` in a `content="drawable"` canvas, draws it with experimental `drawElementImage`, and displays a separate Pixi WebGL canvas textured from that source canvas. GIF/static paths keep the existing backend-screenshot flow.

**Tech Stack:** NestJS 11, TypeScript, Playwright `playwright-core` 1.65.1 bundled Chromium 159, PixiJS 8 vendored IIFE, experimental Canvas2D `drawElementImage`.

**Spec:** `docs/superpowers/specs/2026-12-01-live-dom-canvas-badge-design.md`

## Global Constraints

- WATCH truthy values are exactly `1`, `true`, `yes`.
- No new public query parameter. `_` remains the only reserved extra key in `query-parser.ts`.
- Static `animation=none` output and GIF rendering path must stay byte-for-byte unchanged.
- Live source refresh cadence ~500 ms; shader animation via rAF.
- `drawElementImage` requires: canvas `content="drawable"` (legacy `layoutsubtree` also set), drawn element `drawable` and a descendant of that canvas, explicit `offsetWidth`/`offsetHeight`, draw inside `canvas.onpaint` after `canvas.requestPaint()`.
- If `drawElementImage` or Pixi fails, leave plain DOM visible and log one warning; no page errors.

## Review Focus

- WATCH off + `animation=jitter`: no live bootstrap, no source canvas — Task 1 test.
- WATCH on + `animation=none`: no live bootstrap, no source canvas — Task 1 test.
- `drawElementImage` missing: fallback to plain DOM, no source canvas, no page errors — Task 2 test.
- Devtools DOM edit changes source canvas within ~500 ms without manual request — Task 2 test.
- With `uTime` fixed at 0, shader output changes after DOM edit — Task 4 test.

---

### Task 1: WATCH-only backend bootstrap flag

**Files:**
- Modify: `backend/src/generation/generation.service.ts`
- Test: `backend/src/generation/html-generation.spec.ts`

**Interfaces:**
- Consumes: `isWatchMode()` from `backend/src/config/env.ts` (returns boolean).
- Produces: HTML string containing `<script data-badge-live-preview="jitter">window.__badgeLivePreview = true;</script>` only when WATCH is on and profile slug is `jitter`.

- [ ] **Step 1: Write failing tests in `backend/src/generation/html-generation.spec.ts`**

Add `const originalWatch = process.env.WATCH;`; delete `process.env.WATCH` in `beforeEach`; restore in `afterEach`. Add:

```ts
it('injects the live-preview bootstrap for jitter in WATCH mode', () => {
  process.env.WATCH = 'true';
  const html = service.generateHtml({
    template: 'garrison-cat-badge',
    left: 'Hello',
    right: 'World',
    animation: 'jitter',
  });
  expect(html).toContain(
    '<script data-badge-live-preview="jitter">window.__badgeLivePreview = true;</script>',
  );
});

it('does not inject the live-preview bootstrap outside WATCH mode', () => {
  const html = service.generateHtml({
    template: 'garrison-cat-badge',
    left: 'Hello',
    right: 'World',
    animation: 'jitter',
  });
  expect(html).not.toContain('data-badge-live-preview');
});

it('does not inject the live-preview bootstrap for a non-jitter profile', () => {
  process.env.WATCH = 'true';
  const html = service.generateHtml({
    template: 'mglaroute-badge',
    left: 'Hello',
    right: 'World',
    animation: 'none',
  });
  expect(html).not.toContain('data-badge-live-preview');
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `pnpm --dir backend exec jest --runInBand src/generation/html-generation.spec.ts`
Expected: FAIL on the first assertion (`data-badge-live-preview` absent).

- [ ] **Step 3: Implement injection in `GenerationService.generateHtml()`**

Import `isWatchMode` alongside `isFreshTemplate`. After computing `profile`, before the existing `if (!profile || ...) return html;`, build:

```ts
const liveBootstrap =
  isWatchMode() && profile?.slug === 'jitter'
    ? '<script data-badge-live-preview="jitter">window.__badgeLivePreview = true;</script>\n'
    : '';
```

Return `${liveBootstrap}${html}` for the non-animated case; for the animated case include `liveBootstrap` before the existing `<script data-badge-animation=...>` string. Keep the existing tick script unchanged.

- [ ] **Step 4: Run tests to verify they pass**

Run: `pnpm --dir backend exec jest --runInBand src/generation/html-generation.spec.ts`
Expected: PASS, 7 tests.

- [ ] **Step 5: Commit**

```bash
git add backend/src/generation/generation.service.ts backend/src/generation/html-generation.spec.ts
git commit -m "feat(watch): mark live badge preview for jitter"
```

---

### Task 2: Live DOM source canvas

**Files:**
- Modify: `backend/assets/templates/garrison-cat-badge/template.html`
- Create: `backend/test/live-canvas.e2e-spec.ts`

**Interfaces:**
- Consumes: `window.__badgeLivePreview` from Task 1; `document.fonts` and ears `<img>` already in template.
- Produces: `window.__liveBadgeSource: HTMLCanvasElement | undefined`, `async function startLivePreview(): Promise<void>`, canvas attribute `data-badge-live-source`, and `canvas.onpaint` drawing `.github-badge` with `drawElementImage`.

- [ ] **Step 1: Create failing e2e spec**

Create `backend/test/live-canvas.e2e-spec.ts` using the same `prepareTemplate()`/`open()` pattern as `jitter-failure.e2e-spec.ts`. `open(mutate?)` first replaces `<script type="module">` with `<script>window.__badgeLivePreview = true;</script><script type="module">`, then applies optional `mutate`. Add tests:

```ts
it('draws the live badge DOM into a drawable canvas', async () => {
  const page = await open();
  await page.waitForSelector('canvas[data-badge-live-source]', { timeout: 10000 });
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
});

it('reflects a DOM edit in the next periodic repaint', async () => {
  const page = await open();
  await page.waitForSelector('canvas[data-badge-live-source]', { timeout: 10000 });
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
});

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
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `pnpm --dir backend exec jest --config test/jest-e2e.json --runInBand test/live-canvas.e2e-spec.ts`
Expected: FAIL — `canvas[data-badge-live-source]` never appears.

- [ ] **Step 3: Implement source canvas in the template module**

Inside the module script, after ears image assignment, add `async function startLivePreview(): Promise<void>`:

- Return early unless `window.__badgeLivePreview === true`, `.github-badge` exists, and `typeof CanvasRenderingContext2D.prototype.drawElementImage === 'function'`.
- Await `document.fonts.ready`; await ears `decode()` if `naturalWidth === 0`.
- Create canvas with attributes `content="drawable"`, `layoutsubtree`, `data-badge-live-source`; insert before `.github-badge`, append badge into it, add `drawable` to badge.
- Set backing store from `devicePixelContentBoxSize` when available, else from `getBoundingClientRect()` and `devicePixelRatio`; CSS size from the measured rect.
- Assign `canvas.onpaint`: `ctx.reset()`, `ctx.scale(dpr, dpr)`, `ctx.drawElementImage(badge, 0, 0, badge.offsetWidth, badge.offsetHeight)`, catch errors and retry next rAF via `canvas.requestPaint()`.
- Attach `ResizeObserver` to resize backing store only when dimensions change, then call `canvas.requestPaint()`.
- Assign `window.__liveBadgeSource = canvas`.
- Start `setInterval(() => canvas.requestPaint(), 500)`.
- Call `startLivePreview()` near module end without awaiting.

Do not touch `initJitter()` or `window.setBadgeTime()` in this task.

- [ ] **Step 4: Run tests to verify they pass**

Run: `pnpm --dir backend exec jest --config test/jest-e2e.json --runInBand test/live-canvas.e2e-spec.ts`
Expected: PASS, 3 tests.

- [ ] **Step 5: Commit**

```bash
git add backend/assets/templates/garrison-cat-badge/template.html backend/test/live-canvas.e2e-spec.ts
git commit -m "feat(watch): draw live badge DOM into source canvas"
```

---

### Task 3: Pixi shader over live canvas

**Files:**
- Modify: `backend/assets/templates/garrison-cat-badge/template.html`
- Test: `backend/test/live-canvas.e2e-spec.ts`

**Interfaces:**
- Consumes: `window.__liveBadgeSource` from Task 2; existing `PIXI.Filter.from` shader source in `initJitter()`.
- Produces: `async function initLiveJitter(): Promise<void>`, `window.__liveBadgeRender: (t: number) => void`, Pixi canvas attribute `data-badge-live-shader`.

- [ ] **Step 1: Extend failing e2e spec**

Add to `backend/test/live-canvas.e2e-spec.ts`:

```ts
it('initializes the shader from the live canvas without a backend screenshot', async () => {
  const page = await open();
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.waitForSelector('canvas[data-badge-live-shader]', { timeout: 10000 });
  const result = await page.evaluate(() => ({
    ready: window.__jitterReady,
    hasRender: typeof window.__liveBadgeRender === 'function',
    dataLength: (document.querySelector('canvas[data-badge-live-shader]') as HTMLCanvasElement).toDataURL().length,
  }));
  expect(result.ready).toBe(true);
  expect(result.hasRender).toBe(true);
  expect(result.dataLength).toBeGreaterThan(1000);
  expect(errors).toEqual([]);
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `pnpm --dir backend exec jest --config test/jest-e2e.json --runInBand test/live-canvas.e2e-spec.ts`
Expected: FAIL — `canvas[data-badge-live-shader]` never appears.

- [ ] **Step 3: Implement live Pixi path**

In `template.html`:

- Extract the existing Pixi app setup, vertex/fragment shader strings and `PIXI.Filter.from(...)` call from `initJitter()` into shared module-scope helpers `createJitterApp(width: number, height: number): Promise<PIXI.Application>` and `createJitterFilter(): PIXI.Filter`. Keep uniform values `uAmplitude = 1.0`, `uNoiseScale = 20.0`, `uNoiseSpeed = 20.0`.
- Add `async function initLiveJitter(): Promise<void>`:
  - await `startLivePreview()` result (use `window.__liveBadgeSource`);
  - use `PIXI.Texture.from(window.__liveBadgeSource)`;
  - append app.canvas with attribute `data-badge-live-shader`, absolutely positioned over the source canvas, `backgroundAlpha: 0`, `preference: 'webgl'`;
  - apply shared jitter filter; expose `window.__liveBadgeRender = (t) => { uniforms.uTime = t / 1000; app.render(); }`.
  - attach a `ResizeObserver` to the source canvas that resizes the Pixi renderer and sprite.
- Near module end, if `window.__badgeLivePreview === true`, call `initLiveJitter().catch(...)`; on failure remove shader canvas, leave `.github-badge` visible, log one `console.warn`.
- Keep `initJitter()` behavior unchanged for GIF renderer calls.

- [ ] **Step 4: Run tests to verify they pass**

Run: `pnpm --dir backend exec jest --config test/jest-e2e.json --runInBand test/live-canvas.e2e-spec.ts`
Expected: PASS, 4 tests.

- [ ] **Step 5: Commit**

```bash
git add backend/assets/templates/garrison-cat-badge/template.html backend/test/live-canvas.e2e-spec.ts
git commit -m "feat(watch): initialize live badge shader"
```

---

### Task 4: Route preview clock to live shader

**Files:**
- Modify: `backend/assets/templates/garrison-cat-badge/template.html`
- Test: `backend/test/live-canvas.e2e-spec.ts`

**Interfaces:**
- Consumes: `window.__liveBadgeRender(t)` from Task 3.
- Produces: live `setBadgeTime(t, 'jitter')` branch that resolves without `sourceDataUrl`; GIF branch unchanged.

- [ ] **Step 1: Extend failing e2e spec**

Add to `backend/test/live-canvas.e2e-spec.ts`:

```ts
it('resolves setBadgeTime without a source data URL in live mode', async () => {
  const page = await open();
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.waitForSelector('canvas[data-badge-live-shader]', { timeout: 10000 });
  await page.evaluate(() =>
    (window as any).setBadgeTime(0, 'jitter'),
  );
  expect(errors).toEqual([]);
});

it('shades the current DOM when uTime is fixed', async () => {
  const page = await open();
  await page.waitForSelector('canvas[data-badge-live-shader]', { timeout: 10000 });
  const before = await page.evaluate(async () => {
    await (window as any).setBadgeTime(0, 'jitter');
    return (document.querySelector('canvas[data-badge-live-shader]') as HTMLCanvasElement).toDataURL();
  });
  await page.evaluate(() => {
    (document.querySelector('.badge-left-part span') as HTMLElement).textContent = 'NEW TEXT';
  });
  await page.waitForTimeout(700);
  const after = await page.evaluate(async () => {
    await (window as any).setBadgeTime(0, 'jitter');
    return (document.querySelector('canvas[data-badge-live-shader]') as HTMLCanvasElement).toDataURL();
  });
  expect(after).not.toBe(before);
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `pnpm --dir backend exec jest --config test/jest-e2e.json --runInBand test/live-canvas.e2e-spec.ts`
Expected: FAIL — `setBadgeTime(0, 'jitter')` rejects because current stub still calls `initJitter()` which needs `sourceDataUrl`.

- [ ] **Step 3: Route live clock**

Modify `window.setBadgeTime` in `template.html`:

- Add branch at top of the `slug === 'jitter'` path: if `window.__badgeLivePreview === true`, wait for live init (mirror `__jitterArmed`/`__jitterWaiters` pattern using a dedicated promise), call `window.__liveBadgeRender(t)`, resolve, and return that promise.
- Do not assign `window.__jitterSource` in that branch and do not call `initJitter()`.
- Leave the non-live/GIF branch exactly as it is.

- [ ] **Step 4: Run targeted tests**

Run: `pnpm --dir backend exec jest --config test/jest-e2e.json --runInBand test/live-canvas.e2e-spec.ts`
Expected: PASS, 6 tests.

- [ ] **Step 5: Run full regression**

Run these three commands and require exit 0:

```bash
pnpm --dir backend test --runInBand
pnpm --dir backend test:e2e
pnpm --dir backend build
```

Expected: unit 19 suites / 161+ tests PASS; e2e includes existing 49 tests plus 6 new PASS; build exit 0.

- [ ] **Step 6: Commit**

```bash
git add backend/assets/templates/garrison-cat-badge/template.html backend/test/live-canvas.e2e-spec.ts
git commit -m "feat(watch): drive live badge shader from preview clock"
```
