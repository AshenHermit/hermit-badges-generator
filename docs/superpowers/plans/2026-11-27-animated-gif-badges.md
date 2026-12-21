# Animated GIF Badges Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.
>
> **2026-12-21 update:** this plan is historical for GIF. Timed profiles now also drive `format=webp` through `AnimatedWebpRenderer`; see `backlog/animated-webp-render.md`. The body below is retained as history; statements that `animation` affects only GIF or that PNG/WebP paths stay byte-identical are obsolete for timed WebP profiles.

**Goal:** Serve deterministic animated GIF badges from `GET /api/v1/generate?format=gif`, with animation profiles declared in template manifests and selected by `?animation=<slug>`.

**Architecture:** The template owns motion via `window.setBadgeTime(t, slug)`. `BrowserRenderer.renderFrames()` captures deterministic PNG frames from one loaded page; `GifRenderer` resizes each frame, writes a temp sequence, and calls ffmpeg two-pass `palettegen`/`paletteuse`. `GenerationService` adds a gif branch and cache-key input; PNG/WebP path stays byte-identical. Frontend exposes gif and a conditional animation selector.

**Tech Stack:** NestJS 11, Playwright-core 1.65.1, sharp 0.35.5, ffmpeg (PATH or `FFMPEG_PATH`), pnpm 10.12.1, Nx 24.0.7, Next.js 16.4.6 / React 19.2.0, Vitest 5.1.2.

**Spec:** `docs/superpowers/specs/2026-11-27-animated-gif-badges-design.md`

## Global Constraints

- Work in worktree `C:\Users\hermit\.local\share\opencode\worktree\c3fcc6\animated-gif-badges` on branch `animated-gif-badges`. Do not touch the dirty `0.3.0` checkout.
- `TEMPLATE_ID_PATTERN = /^[a-z0-9-]+$/`; animation slugs use the same pattern and are unique per manifest.
- `RESERVED_PARAMS` becomes `['template', 'format', 'height', 'animation']` as const.
- `AnimationProfile = { slug: string; fps?: number; durationMs?: number }`. `none` has neither timing field. Other profiles require integer `fps` 1–60 and integer `durationMs` 1–10000; `round(fps * durationMs / 1000) <= 600`.
- Frame times: `N = round(fps * durationMs / 1000)`, `n = 0 … N−1`, `t = round(n * durationMs / N)`. No frame at `t = durationMs`; `none` is exactly one frame, no hook call, ffmpeg `-framerate 1`.
- `format` is exactly `png | webp | gif`. `height` stays integer 1–1000, default 60. `template` is required (400 when absent); no `DEFAULT_TEMPLATE`.
- `animation` is validated for every format but changes output only for `format=gif`; unknown slug and `animation=none` without a declared `none` profile → 400. Template with no `animations` + `format=gif` → single-frame GIF, not an error.
- ffmpeg binary: `process.env.FFMPEG_PATH || 'ffmpeg'`. Runtime image base `mcr.microsoft.com/playwright:v1.65.1-noble` has no ffmpeg; install via apt in `backend-prod` and CI `verify`.
- Before editing frontend code, read the relevant guide under `frontend/node_modules/next/dist/docs/**/*.md` (per `frontend/AGENTS.md`; use shell `Get-ChildItem`, not the glob tool).
- Historical `docs/superpowers/specs|plans/*` and the original dirty `0.3.0` work are out of scope.

## Review Focus

- `animation=hue` with `format=png|webp`: must validate the slug, affect neither bytes nor resize path, yet still enter the cache key. Task 2 unit test + Task 5 `generation.service.spec.ts` key assertion.
- Template with no `animations` + `format=gif`: must produce a 1-page GIF and never call the hook. Task 4 `gif-renderer.spec.ts` (`none` synthesized) + Task 5 e2e `pages === 1`.
- `animation=none` when `none` is not declared, and any unknown slug: 400 even for PNG. Task 2 `query-parser.spec.ts`.
- Animated profile on a template without `window.setBadgeTime`: 400 with an explicit message, no partially written GIF. Task 4 `browser-renderer.spec.ts` hook-missing test.
- ffmpeg missing or exiting non-zero: error propagates and temp directory is removed. Task 4 `gif-renderer.spec.ts` failure test with `rmSync` spy.

---

### Task 1: Animation profile contract and demo template

**Files:**
- Modify: `backend/src/templates/template-definition.ts`
- Modify: `backend/src/templates/template-manifest.service.ts`
- Modify: `backend/src/templates/template-manifest.service.spec.ts`
- Modify: `backend/src/templates/templates.controller.ts`
- Modify: `backend/src/templates/templates.controller.spec.ts`
- Modify: `backend/assets/templates/mglaroute-badge/manifest.json`
- Modify: `backend/assets/templates/mglaroute-badge/template.html`

**Interfaces:**
- Consumes: `invalid`, `TEMPLATE_ID_PATTERN`, `RESIZE_KERNELS`, `normalizeColor`, `fail`, `parseResizeKernel`, `parseVariable`, `parseManifest` as they exist today.
- Produces: `AnimationProfile { slug: string; fps?: number; durationMs?: number }`; `NO_ANIMATION = 'none'`; `ANIMATION_SLUG_PATTERN = /^[a-z0-9-]+$/`; `AnimationProfile[] | undefined` added to `TemplateDefinition.animations?`; exported `parseAnimations(raw: unknown): AnimationProfile[] | undefined` in `template-manifest.service.ts`; exported `defaultAnimationSlug(animations?: AnimationProfile[]): string | undefined` in `template-definition.ts`. Demo slugs: `none`, `hue` (`fps: 24`, `durationMs: 2000`). Hook: `window.setBadgeTime(t: number, slug: string): void` in the demo template.

- [ ] **Step 1: Write failing profile-parser tests**

Add to `template-manifest.service.spec.ts`, importing `parseAnimations` and `defaultAnimationSlug`:
- `parseAnimations(undefined)` → `undefined`; `parseAnimations([])` → `[]`.
- Valid `[{slug:'none'},{slug:'hue',fps:24,durationMs:2000}]` → same shape; unknown keys on a profile are ignored.
- `it.each` rejects with `/Invalid template manifest/`: bad slug (`Hue`, `hue!`), duplicate slug, `none` with `fps` or `durationMs`, animated profile missing either timing, `fps` 0/61/1.5, `durationMs` 0/10001/1.5, frames > 600 (e.g. `fps:60,durationMs:10000`), non-array, non-object entry.
- `defaultAnimationSlug([{slug:'hue',fps:24,durationMs:2000}])` → `'hue'`; with a `none` entry first or later → `'none'`; `undefined`/`[]` → `undefined`.

- [ ] **Step 2: Run tests to verify they fail**

Run: `cd backend && pnpm exec jest --runInBand src/templates/template-manifest.service.spec.ts`
Expected: FAIL — `parseAnimations` / `defaultAnimationSlug` not exported.

- [ ] **Step 3: Implement the contract**

In `template-definition.ts` add the interface/constants and `defaultAnimationSlug` (prefer `none` if present, else first profile, else `undefined`). In `template-manifest.service.ts` add exported `parseAnimations` mirroring `parseResizeKernel`: validate all profiles, reject duplicates and the rules above, ignore unknown profile keys, and call it from `parseManifest`, spreading `...(animations ? { animations } : {})` only when the field was present. Keep unknown top-level manifest fields ignored.

- [ ] **Step 4: Add metadata endpoint test and implementation**

In `templates.controller.spec.ts` pass a definition with `animations: [{slug:'none'},{slug:'hue',fps:24,durationMs:2000}]` and assert `controller.getParameters('demo')` includes `animations` equal to that array. In `templates.controller.ts` add `...(definition.animations ? { animations: definition.animations } : {})` to the response and change `@ApiParam` example to `'mglaroute-badge'`.

- [ ] **Step 5: Add demo profiles and hook**

To `backend/assets/templates/mglaroute-badge/manifest.json` append `"animations": [{"slug":"none"},{"slug":"hue","fps":24,"durationMs":2000}]`. In `template.html`, inside the existing inline script, pause CSS animations with `document.getAnimations().forEach((animation) => animation.pause())` and define `window.setBadgeTime = (t, slug) => { ... }`: for `hue`, set `.github-badge` `filter = hue-rotate(${(t / 2000) * 360}deg)`; for `none`, clear the filter; other slugs are ignored. Do not call the hook at page load — static PNG output must not change.

- [ ] **Step 6: Run tests to verify they pass**

Run: `cd backend && pnpm exec jest --runInBand src/templates/template-manifest.service.spec.ts src/templates/templates.controller.spec.ts`
Expected: PASS.

- [ ] **Step 7: Commit**

```bash
git add backend/src/templates backend/assets/templates/mglaroute-badge
git commit -m "feat(manifests): declare animation profiles and demo hue hook"
```

---

### Task 2: Required template, gif format and animation query validation

**Files:**
- Modify: `backend/src/templates/template-definition.ts` (`RESERVED_PARAMS`)
- Modify: `backend/src/generation/query-parser.ts`
- Create: `backend/src/generation/query-parser.spec.ts`
- Modify: `backend/src/rendering/image-transformer.ts`
- Modify: `backend/src/generation/generation.controller.ts`
- Modify: `backend/src/generation/generation.service.spec.ts`
- Modify: `backend/test/generate.e2e-spec.ts`

**Interfaces:**
- Consumes: `AnimationProfile`, `defaultAnimationSlug` from Task 1; `TemplateManifestService.get/list`, `TemplateParamsService.resolve`, `invalid`, `ImageFormat`.
- Produces: `GenerateParams { templateId: string; format: ImageFormat; height: number; animation: string; variables: ResolvedValues }`. Sentinel `animation === ''` means "template has no profiles". `ImageFormat = 'png' | 'webp' | 'gif'`.

- [ ] **Step 1: Write failing query-parser tests**

Create `backend/src/generation/query-parser.spec.ts` with real `new TemplateManifestService()` and `new TemplateParamsService()`. Assert:
- `parseGenerateParams({}, ...)` throws `BadRequestException` matching `/template/`.
- For `mglaroute-badge` + `left/right`, omitted `animation` → `'none'` (profile declared); `animation:'hue'` + `format:'gif'` → same values; `animation:'none'` → `'none'`.
- Fake manifest definition with `animations: [{slug:'hue',fps:24,durationMs:2000}]` (no `none`) → omitted `animation` `'hue'`; explicit `'none'` throws 400.
- Unknown slug (`'spin'`) throws 400; any `animation` on a no-profile definition (`garrison-cat-badge`) throws 400; omitted `animation` on that definition → `''`.
- `format:'gif'` is accepted; `format:'jpg'` throws `/png, webp or gif/`; `height` bounds 1–1000 unchanged.
- `animation` never appears in `variables` (reserved param).

- [ ] **Step 2: Run tests to verify they fail**

Run: `cd backend && pnpm exec jest --runInBand src/generation/query-parser.spec.ts`
Expected: FAIL — missing export / old default template behavior.

- [ ] **Step 3: Implement parser and format type**

In `template-definition.ts` append `'animation'` to `RESERVED_PARAMS`. In `query-parser.ts` delete `DEFAULT_TEMPLATE`, require `template`, accept `format` `png|webp|gif` with message `format: must be png, webp or gif`, add `animation: string` to `GenerateParams`, exclude `'animation'` from variable collection, call `manifests.get(templateId)` **before** resolving animation, then `const animation = stringParam(query,'animation') ?? defaultAnimationSlug(definition.animations) ?? ''`. Validate an explicitly supplied slug against `definition.animations ?? []`; throw `invalid('animation', 'unknown animation slug "..."')` for unknown values, including `none` when not declared. In `image-transformer.ts` extend `ImageFormat` to include `'gif'` (do not add a gif branch to `transform`).

- [ ] **Step 4: Update controller and existing tests**

In `generation.controller.ts`: both `@ApiQuery` for `template` become `required: true` with no default; `example: 'mglaroute-badge'`; `format` enum includes `gif`; `@ApiProduces` and 200 content include `image/gif`; content type `format === 'webp' ? 'image/webp' : format === 'gif' ? 'image/gif' : 'image/png'`. In `generation.service.spec.ts` change `manifests.get('hermit-frame')` and both cache-key expectations to `'mglaroute-badge'`, and make `queryWith()` always include `template: 'mglaroute-badge'`. In `generate.e2e-spec.ts` add `template=mglaroute-badge` to every `/api/v1/generate?...` URL, change template-id expectations to `mglaroute-badge`, expect `animations` with `none`/`hue` in the metadata test, and replace the old `format=gif` 400 test with `format=jpg` 400 (real gif test lands in Task 5).

- [ ] **Step 5: Verify**

Run: `cd backend && pnpm exec jest --runInBand src/generation/query-parser.spec.ts src/generation/generation.service.spec.ts`
Expected: PASS.

Golden is intentionally still red: it still requests `hermit-frame`. Run the rest of the unit suite with it skipped:

```powershell
cd backend
$env:SKIP_GOLDEN = '1'
pnpm nx run backend:test
Remove-Item Env:SKIP_GOLDEN
```
Expected: PASS. Task 3 makes golden green again.

Run: `cd backend && pnpm nx run backend:test:e2e`
Expected: PASS; no URL lacks `template`.

- [ ] **Step 6: Commit**

```bash
git add backend/src/templates/template-definition.ts backend/src/generation backend/src/rendering/image-transformer.ts backend/test/generate.e2e-spec.ts
git commit -m "feat(api): require template, accept gif and animation param"
```

---

### Task 3: Fix golden baseline for an existing template

**Files:**
- Modify: `backend/src/generation/golden.spec.ts`
- Rename: `backend/test/golden/hermit-frame.png` → `backend/test/golden/mglaroute-badge.png`
- Modify: `backend/test/golden/README.md`
- Modify: `backend/src/rendering/browser-renderer.spec.ts`
- Modify: `backend/src/rendering/template.service.spec.ts`

**Interfaces:**
- Consumes: `GenerationService.generate({template:'mglaroute-badge', left:'Hello', right:'World'})` from Task 2.
- Produces: no new interface; baseline fixture path `backend/test/golden/mglaroute-badge.png`.

- [ ] **Step 1: Update golden spec and renderer spec ids**

In `golden.spec.ts` set `GOLDEN_PATH` to `test/golden/mglaroute-badge.png`, rename the test to `'matches the committed mglaroute-badge PNG byte for byte'`, and pass `template: 'mglaroute-badge'`. In `browser-renderer.spec.ts` and `template.service.spec.ts` replace `'hermit-frame'` with `'mglaroute-badge'`.

- [ ] **Step 2: Verify golden currently fails against old fixture**

Run: `cd backend && pnpm exec jest --runInBand src/generation/golden.spec.ts`
Expected: FAIL — `ENOENT` for `test/golden/mglaroute-badge.png`.

- [ ] **Step 3: Rename and regenerate the fixture**

```powershell
cd backend
Move-Item test/golden/hermit-frame.png test/golden/mglaroute-badge.png
npm run build
$env:REGENERATE_GOLDEN='1'
npx jest --runInBand -t "matches the committed mglaroute-badge"
Remove-Item Env:REGENERATE_GOLDEN
npm test -- --runInBand
```
The regeneration must happen after Task 1's hook was added. Record actual bytes, SHA-256, image size, Node/playwright-core/sharp/Chromium versions in `backend/test/golden/README.md`; replace `hermit-frame` wording with `mglaroute-badge` and the old SHA/size.

- [ ] **Step 4: Verify full backend unit suite**

Run: `cd backend && pnpm nx run backend:test`
Expected: PASS, golden included.

- [ ] **Step 5: Commit**

```bash
git add backend/src/generation/golden.spec.ts backend/src/rendering/browser-renderer.spec.ts backend/src/rendering/template.service.spec.ts backend/test/golden
git commit -m "test(golden): regenerate PNG for mglaroute-badge"
```

---

### Task 4: Deterministic frame capture and GIF encoding

**Files:**
- Create: `backend/src/rendering/ffmpeg-runner.ts`
- Create: `backend/src/rendering/gif-renderer.ts`
- Create: `backend/src/rendering/gif-renderer.spec.ts`
- Modify: `backend/src/rendering/browser-renderer.ts`
- Modify: `backend/src/rendering/browser-renderer.spec.ts`
- Modify: `backend/src/rendering/rendering.module.ts`

**Interfaces:**
- Consumes: `RenderInput`, `BrowserLike`/`PageLike`, `TemplateService`, `ImageTransformer`, `TemplateDefinition`, `ResolvedValues`, `AnimationProfile`, `NO_ANIMATION`, `defaultAnimationSlug`.
- Produces:
  - `FFMPEG_RUNNER = 'FFMPEG_RUNNER'`; `interface FfmpegRunner { run(args: string[]): Promise<Buffer> }`; `@Injectable() class SpawnFfmpegRunner implements FfmpegRunner`.
  - `interface RenderFrame { time: number; slug?: string }`; `interface RenderFramesInput extends RenderInput { frames: RenderFrame[] }`; `BrowserRenderer.renderFrames(input: RenderFramesInput): Promise<Buffer[]>`. `PageLike.evaluate` widens to `evaluate<T>(fn: (arg: T) => unknown, arg?: T): Promise<unknown>`.
  - `interface GifRenderInput { template: TemplateDefinition; values: ResolvedValues; profile: AnimationProfile; height: number }`; `@Injectable() class GifRenderer { constructor(browser: BrowserRenderer, transformer: ImageTransformer, @Inject(FFMPEG_RUNNER) ffmpeg: FfmpegRunner); render(input: GifRenderInput): Promise<Buffer> }`.

- [ ] **Step 1: Write failing renderer tests**

In `browser-renderer.spec.ts` add:
- `renderFrames` with `frames: [{time:0,slug:'hue'},{time:42,slug:'hue'}]` on a fake page whose `evaluate` mock returns `true` for both `fonts.check` and the `typeof ...setBadgeTime` probe: assert `prepare` once, `goto` once, `fonts.check` once, `setBadgeTime` called with `{t:0,slug:'hue'}` and `{t:42,slug:'hue'}`, one `requestAnimationFrame`-waiting evaluate per frame, two screenshots with `SCREENSHOT_OPTIONS`, one `page.close`, and result `[PNG, PNG]`.
- Hook-missing case: fake page reports `typeof window.setBadgeTime === 'function'` as false; expect `BadRequestException` matching `/setBadgeTime/`.
- `none` case: frame with `slug` omitted → no `setBadgeTime` call.

Create `gif-renderer.spec.ts` with fakes: `browser.renderFrames` → `[PNG, PNG, …]`, `transformer.transform` → same buffer, `ffmpeg.run` → `Buffer.from('GIF89a')`. Assert:
- `hue` (`fps:24,durationMs:2000`) → 48 frames; first time `0`, last time `1958`; every `slug:'hue'`; 48 resize calls with `('png', height, kernel)`; 48 written files `frame0001.png … frame0048.png`; ffmpeg args contain `-framerate 24`, `-i` ending `frame%04d.png`, the exact `split/palettegen/paletteuse` filter, `-loop 0`, `-f gif`, `pipe:1`; returns GIF buffer.
- Synthesized `none` → one frame, `slug` absent, `-framerate 1`, no `setBadgeTime`.
- `ffmpeg.run` rejection propagates and `fs.rmSync` is called once with the mkdtemp path (spy on `fs.mkdtempSync`/`fs.rmSync`).

- [ ] **Step 2: Run tests to verify they fail**

Run: `cd backend && pnpm exec jest --runInBand src/rendering/browser-renderer.spec.ts src/rendering/gif-renderer.spec.ts`
Expected: FAIL — `renderFrames` / `GifRenderer` / `FFMPEG_RUNNER` missing.

- [ ] **Step 3: Implement frame capture**

In `browser-renderer.ts`: widen `PageLike.evaluate`, add `RenderFrame`/`RenderFramesInput`, and implement `renderFrames`. Keep `render()` unchanged so the PNG golden stays byte-identical. `renderFrames` uses `templates.prepare → page.goto(pathToFileURL) → document.fonts.ready → fonts.check('50px "Lipstick Rage"')` (same error on failure) in one `try/finally` that closes the page and unlinks the temp HTML. Before the loop, if any frame has `slug`, evaluate `typeof (window as ...).setBadgeTime === 'function'`; throw `BadRequestException('template: does not support animation (window.setBadgeTime is missing)')` when false. Per frame: call `page.evaluate(({t,slug}) => (window as ...).setBadgeTime(t,slug), {t: frame.time, slug: frame.slug})` only when `slug !== undefined`; then `page.evaluate(() => new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))))`; then screenshot `.github-badge` with `SCREENSHOT_OPTIONS`.

- [ ] **Step 4: Implement ffmpeg runner and GifRenderer**

In `ffmpeg-runner.ts`, `SpawnFfmpegRunner.run(args)` uses `spawn(process.env.FFMPEG_PATH || 'ffmpeg', args, {stdio:['ignore','pipe','pipe']})`, buffers stdout, buffers stderr, resolves stdout on exit code 0, otherwise rejects with `Error('ffmpeg failed: <stderr>')`. In `gif-renderer.ts`, compute `N` as in Global Constraints, build frames with `slug` omitted for `none`, call `browser.renderFrames`, `fs.mkdtempSync(path.join(os.tmpdir(),'badge-gif-'))`, write `frame${String(n+1).padStart(4,'0')}.png` from `transformer.transform(frame,'png',height,kernel)`, run ffmpeg with the exact args pinned in the test, and remove the temp dir in `finally` with `fs.rmSync(dir,{recursive:true,force:true})`.

- [ ] **Step 5: Wire the module**

In `rendering.module.ts` add `GifRenderer`, `SpawnFfmpegRunner`, and `{ provide: FFMPEG_RUNNER, useExisting: SpawnFfmpegRunner }` to providers; add `GifRenderer` to exports so `GenerationModule` can inject it without changes.

- [ ] **Step 6: Verify**

Run: `cd backend && pnpm exec jest --runInBand src/rendering/browser-renderer.spec.ts src/rendering/gif-renderer.spec.ts && pnpm nx run backend:test`
Expected: PASS, golden still byte-identical.

- [ ] **Step 7: Commit**

```bash
git add backend/src/rendering
git commit -m "feat(render): capture deterministic frames and encode gif"
```

---

### Task 5: GenerationService gif branch and end-to-end GIF tests

**Files:**
- Modify: `backend/src/generation/generation.service.ts`
- Modify: `backend/src/generation/generation.service.spec.ts`
- Modify: `backend/src/generation/html-generation.spec.ts`
- Create: `backend/test/gif.e2e-spec.ts`

**Interfaces:**
- Consumes: `GifRenderer.render(input: GifRenderInput)` from Task 4; `GenerateParams.animation`; `NO_ANIMATION`.
- Produces: `GenerationService` constructor is now `(badgeCache, rendererRegistry, imageTransformer, manifests, params, templates, gifRenderer)` — `gifRenderer` is the 7th/last argument. `GeneratedImage` unchanged.

- [ ] **Step 1: Write failing service tests**

In `generation.service.spec.ts` add a `gifRenderer = { render: jest.fn() }` stub as the 7th constructor argument. Add tests:
- `format:'gif', animation:'hue'`: cache key contains `animation:'hue'`; `rendererRegistry.get` not called; `transformer.transform` not called; `gifRenderer.render` called with `{template: definition, values: expectedValues(), profile: {slug:'hue',fps:24,durationMs:2000}, height: 60}`; returned buffer/format come from the renderer and are cached.
- `format:'gif'` with omitted `animation` on `mglaroute-badge` → profile `{slug:'none'}`.
- `format:'png', animation:'hue'` → `rendererRegistry.get('png')` and `transformer.transform` still called, key includes `animation:'hue'`.
In `html-generation.spec.ts` pass the same stub as 7th argument and assert it is not called by `generateHtml`.

- [ ] **Step 2: Run tests to verify they fail**

Run: `cd backend && pnpm exec jest --runInBand src/generation/generation.service.spec.ts src/generation/html-generation.spec.ts`
Expected: FAIL — constructor arity / gif branch missing.

- [ ] **Step 3: Implement the gif branch**

In `generation.service.ts` add the 7th constructor parameter. Add `animation: query.animation` to `CacheKeyFactory.create` input. After cache miss and `definition = manifests.get(...)`, branch on `query.format === 'gif'`: pick `definition.animations?.find(p => p.slug === query.animation)`, fall back to `{ slug: NO_ANIMATION }` when `query.animation === ''`, call `gifRenderer.render({template: definition, values: query.variables, profile, height: query.height})`, cache/return it. Leave the PNG/WebP path exactly as it is.

- [ ] **Step 4: Write GIF e2e tests**

Create `backend/test/gif.e2e-spec.ts` using `createApp()` + `supertest` (no separate server). Define `const url = '/api/v1/generate?template=mglaroute-badge&left=Hello&right=World&format=gif'`. Tests:
- `?animation=hue&height=80` → 200, `content-type` contains `image/gif`, `Cache-Control: public, max-age=3600`, magic `GIF89a`, `sharp(body).metadata()` → `format:'gif'`, `height:80`, `pages > 1` (expect 48).
- Determinism: in a dedicated describe set `process.env.CACHE_DISABLED='1'` **before** `createApp()`, restore the original env in `afterAll`; two identical requests with `animation=hue` must be byte-equal. Also assert reversed query-key order is byte-equal.
- `animation=bogus` → 400; `template=garrison-cat-badge&animation=none` → 400; `template=garrison-cat-badge` (no profiles) + `format=gif` → 200, `pages === 1`; `template=mglaroute-badge&animation=none` → 200, `pages === 1`.
- `?animation=hue` with default format `png` → 200, PNG magic (animation validated but ignored).

- [ ] **Step 5: Verify**

Run: `cd backend && pnpm nx run backend:test`
Expected: PASS.
Run: `cd backend && pnpm nx run backend:test:e2e`
Expected: PASS (needs ffmpeg on PATH or `FFMPEG_PATH` set).

- [ ] **Step 6: Commit**

```bash
git add backend/src/generation backend/test/gif.e2e-spec.ts
git commit -m "feat(generate): serve deterministic animated gifs"
```

---

### Task 6: Frontend format and animation selector

**Files:**
- Modify: `frontend/AGENTS.md`-driven reading step (no edit): read relevant `frontend/node_modules/next/dist/docs/**/*.md`
- Modify: `frontend/src/types/template.ts`
- Modify: `frontend/src/lib/api.ts`
- Modify: `frontend/src/hooks/use-generator.ts`
- Modify: `frontend/src/components/generator-panel.tsx`
- Modify: `frontend/src/lib/api.test.ts`
- Modify: `frontend/src/hooks/use-generator.test.tsx`
- Modify: `frontend/src/components/generator-panel.test.tsx`

**Interfaces:**
- Consumes: `TemplateMetadata` from backend; `GeneratorApi` from `use-generator.ts`.
- Produces: `BadgeFormat = 'png' | 'webp' | 'gif'`; `AnimationProfile { slug: string; fps?: number; durationMs?: number }`; `TemplateMetadata.animations?: AnimationProfile[]`; `buildGenerateSearch({template, format, height, values, animation?})`; `defaultAnimation(meta: TemplateMetadata): string`; `GeneratorApi` adds `animation: string` and `setAnimation(slug: string): void`.

- [ ] **Step 1: Read the Next.js guide**

Run: `Get-ChildItem -Recurse frontend/node_modules/next/dist/docs -Filter *.md | Select-Object -ExpandProperty FullName`, then read the guide(s) relevant to client hooks, `useMemo`/state, and `<img>`/`<iframe>` rendering before editing any frontend file.

- [ ] **Step 2: Write failing frontend tests**

- `lib/api.test.ts`: `buildGenerateSearch` with `animation:'hue'` includes `animation=hue` and keeps sorted keys; without `animation` the key is absent; `defaultAnimation` prefers `none`, else first profile, else `''`.
- `hooks/use-generator.test.tsx`: with a metadata fixture containing `none`/`hue`, default `animation === 'none'`; `setAnimation('hue')` makes `dirty` true and `apply()` puts `animation=hue` in `search`/`previewUrl`; with a fixture without profiles, `animation === ''` and no `animation` key in search; changing format to `gif` keeps `animation`.
- `components/generator-panel.test.tsx`: update `stubGenerator` partial `GeneratorApi` with `animation`/`setAnimation`; assert format dropdown offers `gif`; animation select is absent when `template.animations` is undefined/empty and present with `none`/`hue` items; selecting `hue` calls `setAnimation('hue')`.

- [ ] **Step 3: Run tests to verify they fail**

Run: `cd frontend && pnpm exec vitest run`
Expected: FAIL — missing `animation` fields/items.

- [ ] **Step 4: Implement types, api and hook**

In `types/template.ts` add the interface/type changes above. In `lib/api.ts` add `defaultAnimation` and an optional `animation?: string` to `buildGenerateSearch`, adding `all.animation = animation` only when non-empty. In `use-generator.ts` add state `animation` initialized via `defaultAnimation(template)`, include it in `appliedSearch` and `draftSearch` and their dependency arrays, return `animation`/`setAnimation`. `app/page.tsx` already keys `<SelectedGenerator>` by template id, so changing template remounts the hook and resets the slug; no page edit needed.

- [ ] **Step 5: Implement panel UI**

In `generator-panel.tsx` add `gif` to `SelectItem`s and cast `onValueChange` to `BadgeFormat`. After the format/height grid, render an `animation` `Select` only when `template?.animations?.length`; value `generator.animation || template.animations[0].slug`; items from `template.animations`; `onValueChange={generator.setAnimation}`; label `htmlFor="animation"`. Keep existing Render/IFrame tabs, copy and Apply behavior unchanged.

- [ ] **Step 6: Verify frontend**

Run: `cd frontend && pnpm exec vitest run && pnpm exec tsc --pretty --noEmit`
Expected: PASS, no type errors.

- [ ] **Step 7: Commit**

```bash
git add frontend/src
git commit -m "feat(ui): expose gif and animation profiles"
```

---

### Task 7: Runtime dependency, CI and documentation

**Files:**
- Modify: `Dockerfile`
- Modify: `.github/workflows/deploy.yml`
- Modify: `.env.example`
- Modify: `backend/.env.example`
- Modify: `README.md`
- Modify: `backend/README.md`

**Interfaces:**
- Consumes: completed GIF e2e suite from Task 5.
- Produces: ffmpeg available in `backend-prod` and CI; documented `FFMPEG_PATH`; documented required `template`, `format=gif`, `animation` and template hook contract.

- [ ] **Step 1: Install ffmpeg in runtime image**

In `Dockerfile`, in the final `backend-prod` stage before `WORKDIR /app/backend`, add:
`RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg && rm -rf /var/lib/apt/lists/*`.

- [ ] **Step 2: Add ffmpeg and e2e to CI verify**

In `.github/workflows/deploy.yml` job `verify`, after the Playwright Chromium install step and before `backend:test`, add `sudo apt-get update && sudo apt-get install -y --no-install-recommends ffmpeg`. After `pnpm nx run backend:test`, add `pnpm nx run backend:test:e2e`.

- [ ] **Step 3: Document configuration and usage**

Add optional `FFMPEG_PATH=` to both `.env.example` files. In root `README.md` and `backend/README.md`: state `template` is required; add `format=gif` example with `animation=hue`; explain that profiles live in `manifest.json` as `animations`, `none` means one frame, default is `none` if declared else first profile; document `window.setBadgeTime(t, slug)` contract (t in ms, hook required for animated profiles, template pauses its own CSS animations); document the ffmpeg prerequisite and `FFMPEG_PATH`; replace remaining active `hermit-frame` examples with `mglaroute-badge`. Do not edit historical specs/plans.

- [ ] **Step 4: Verify final state**

Run:
```bash
git diff --check
cd backend && pnpm nx run backend:test && pnpm nx run backend:test:e2e
cd ../frontend && pnpm nx run frontend:check-types && pnpm nx run frontend:test
```
Expected: all green. Grep active code/docs for `hermit-frame`; only `.gitignore` and historical `docs/superpowers/**` may still contain it.

- [ ] **Step 5: Commit**

```bash
git add Dockerfile .github/workflows/deploy.yml .env.example backend/.env.example README.md backend/README.md
git commit -m "chore: ship ffmpeg runtime, CI e2e and gif docs"
```
