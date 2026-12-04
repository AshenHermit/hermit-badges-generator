# Godot-style jitter via HTML-in-Canvas Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a `jitter` GIF animation to garrison-cat-badge that applies the supplied Godot-style pixel jitter shader to a texture rasterized from the badge's own DOM.

**Architecture:** The existing HTML/CSS badge is serialized into an SVG `foreignObject` with all external resources inlined as `data:` URLs, loaded into an `<img>`, drawn to a canvas, and used as a PixiJS texture. A Pixi `Filter` ports the Godot shader; time is driven by `window.setBadgeTime`, so the static path leaves the DOM untouched.

**Tech Stack:** NestJS backend, Playwright `chromium` via `playwright-core`, sharp, PixiJS 8.23.0 vendored at `backend/assets/lib/pixi.min.js`, Jimp loaded from `https://esm.sh/jimp@1.6.0` (already used by the template).

**Spec:** `docs/superpowers/specs/2026-11-30-godot-jitter-htmlcanvas-design.md`

## Global Constraints

- Remove **only** the 11 shader-parameter variables from the `jitter` profile; keep `left`, `right`, `color`, `textColor`, `earsPosition`, and profile `fps: 24`, `durationMs: 2000`.
- Hardcode shader values in template code: `amplitude = 1.0`, `noise_scale = 20.0`, `noise_speed = 20.0`.
- No new runtime dependencies; use the vendored Pixi IIFE bundle via a classic `<script src="../../lib/pixi.min.js">`.
- Renderer launches Playwright with `args:['--allow-file-access-from-files']`, navigates to `file://…`, and screenshots the `.github-badge` locator.
- Renderer hardcodes `document.fonts.check('50px "Lipstick Rage"')`; the template must alias that family to `../../fonts/Qilka-Bold.otf`.
- Only `data:` URLs are safe for the serialized SVG under `file://`; Blob URLs taint the canvas.
- Static (`animation=none`) output must stay byte-for-byte identical to the pre-change render.
- Preserve unrelated uncommitted user changes elsewhere in the repo.

## Review Focus

- Static path: no hook call → original DOM children remain visible, no canvas added; pinned by the garrison golden PNG test in Task 1.
- Font check: the `"Lipstick Rage"` alias must load under `file://` without altering pixels; pinned by the golden test and by every e2e render.
- First animated frame: async canvas/Pixi init must finish before the first screenshot; pinned by the renderer promise change in Task 2 and the distinct-frames assertion in Task 3.
- Alpha handling: `orig.a <= 0` must discard so transparent badge margins do not become opaque noise; pinned by the GIF frame-hash test in Task 3.
- Resource inlining: frame parts, ears, and font must be `data:` URLs inside the serialized SVG; pinned by the GIF e2e render succeeding with no console errors and by visual inspection of two frames.

---

### Task 1: Static PNG baseline for garrison-cat-badge

**Files:**
- Create: `backend/test/golden/garrison-cat-badge.png`
- Modify: `backend/src/generation/golden.spec.ts:9-40`

**Interfaces:**
- Consumes: `GenerationService.generate({template:'garrison-cat-badge',left:'LEFT',right:'RIGHT'})` returning `{image: Buffer}`.
- Produces: committed golden PNG used by Task 3's static regression check.

- [ ] **Step 1: Write the failing golden test**

In `backend/src/generation/golden.spec.ts`, add a second constant `GARRISON_PATH = path.resolve(process.cwd(), 'test/golden/garrison-cat-badge.png')` and a test `it('matches the committed garrison-cat-badge PNG byte for byte', ...)` that generates with `{template:'garrison-cat-badge',left:'LEFT',right:'RIGHT'}`, reads `GARRISON_PATH`, supports `REGENERATE_GOLDEN === '1'`, and asserts `image.equals(expected)`. Use a 30000 ms timeout like the existing test.

- [ ] **Step 2: Run test to verify it fails**

Run: `cd backend && pnpm run test -- --runInBand src/generation/golden.spec.ts`
Expected: FAIL with `ENOENT` for `test/golden/garrison-cat-badge.png`.

- [ ] **Step 3: Capture the baseline PNG**

Run with `REGENERATE_GOLDEN=1` (PowerShell: `$env:REGENERATE_GOLDEN='1'; cd backend; pnpm run test -- --runInBand src/generation/golden.spec.ts; Remove-Item Env:REGENERATE_GOLDEN`). If the render throws `Lipstick Rage font failed to load`, first add only the `@font-face` alias to `backend/assets/templates/garrison-cat-badge/template.html` (same `src`, family `"Lipstick Rage"`); it must not change pixels. Expected SHA-256 for the captured file: `5a2068fcdfab35be9410d5cad476c6de8fd857522094066f86cdc45c39c06898`.

- [ ] **Step 4: Run test to verify it passes**

Run: `cd backend && pnpm run test -- --runInBand src/generation/golden.spec.ts`
Expected: PASS (both golden tests).

- [ ] **Step 5: Commit**

```bash
git add backend/test/golden/garrison-cat-badge.png backend/src/generation/golden.spec.ts backend/assets/templates/garrison-cat-badge/template.html
git commit -m "test(golden): pin garrison-cat-badge static render"
```

### Task 2: Drop shader variables and await the animation hook

**Files:**
- Modify: `backend/assets/templates/garrison-cat-badge/manifest.json:63-169`
- Modify: `backend/src/templates/template-manifest.service.spec.ts:366-382`
- Modify: `backend/src/rendering/browser-renderer.ts:118-127`

**Interfaces:**
- Consumes: committed `jitter` profile from `c1d621c`.
- Produces: a `jitter` profile with no `variables`, and a `setBadgeTime` hook whose promise is awaited by `renderFrames`. Task 3's template hook returns a promise on first call.

- [ ] **Step 1: Write the failing tests**

Replace the test at `template-manifest.service.spec.ts:366` with `it('exposes the jitter profile without shader variables', ...)` asserting `definition.animations` equals `[{slug:'none'}, {slug:'jitter', fps:24, durationMs:2000}]` and `defaultAnimationSlug(definition.animations) === 'none'`. In `browser-renderer.spec.ts`, add a test in the `renderFrames` describe block named `awaits the setBadgeTime hook result before each screenshot`, mocking `setBadgeTime` to return a promise resolved only after a flag is set, then asserting the frame screenshot happens after resolution.

- [ ] **Step 2: Run tests to verify they fail**

Run: `cd backend && pnpm run test -- --runInBand src/templates/template-manifest.service.spec.ts src/rendering/browser-renderer.spec.ts`
Expected: FAIL — manifest test reports extra `variables`; renderer test times out or sees the screenshot happen before the flag.

- [ ] **Step 3: Implement the minimal changes**

In `manifest.json`, delete only the `variables` key/array inside the `jitter` profile. In `browser-renderer.ts`, change the hook type to `setBadgeTime(t: number, slug: string): void | Promise<void>` and make the `page.evaluate` callback `return` the call result so Playwright awaits it. Do not alter the none profile or other templates.

- [ ] **Step 4: Run tests to verify they pass**

Run: `cd backend && pnpm run test -- --runInBand src/templates/template-manifest.service.spec.ts src/rendering/browser-renderer.spec.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add backend/assets/templates/garrison-cat-badge/manifest.json backend/src/templates/template-manifest.service.spec.ts backend/src/rendering/browser-renderer.ts backend/src/rendering/browser-renderer.spec.ts
git commit -m "refactor(jitter): hardcode shader params and await hook"
```

### Task 3: Godot jitter filter from the badge DOM

**Files:**
- Modify: `backend/assets/templates/garrison-cat-badge/template.html`
- Modify: `backend/test/gif.e2e-spec.ts:60-73`

**Interfaces:**
- Consumes: `window.setBadgeTime(t, slug)` awaited by `renderFrames` (Task 2), and `PIXI` global from `backend/assets/lib/pixi.min.js`.
- Produces: animated GIF frames for `animation=jitter`; static golden PNG unchanged (Task 1).

- [ ] **Step 1: Write the failing e2e test**

In `backend/test/gif.e2e-spec.ts`, replace the two stale garrison assertions: `animation=none` must now return 200 with a single-frame GIF (not 400), and `animation=jitter` must return 200 with `pages === 48`, `height === 80`, and more than one unique raw frame hash (reuse the hashing loop from the mglaroute distinct-frames test). Keep the no-profile case covered by another template if one exists; otherwise drop it.

- [ ] **Step 2: Run test to verify it fails**

Run: `cd backend && pnpm run test:e2e -- --testPathPattern=gif.e2e-spec.ts`
Expected: FAIL — garrison `animation=jitter` yields 1 frame / no hook.

- [ ] **Step 3: Implement the template**

In `template.html`: keep line 1 and all existing template variables untouched. Add the `"Lipstick Rage"` `@font-face` alias if not already present from Task 1. After `<body>`, add a classic script defining `window.__jitterReady = false`, `window.__jitterPending = null`, `window.__jitterWaiters = []`, `window.__jitterArmed = false`, and `window.setBadgeTime(t, slug)`. On the first call with `slug === 'jitter'` the stub sets `__jitterArmed = true`, stores `{t,slug}` in `__jitterPending`, and returns a promise resolved when init completes; later calls call `window.__jitterApply(t)` if ready, otherwise queue a waiter. Add `<script src="../../lib/pixi.min.js"></script>`. Inside the existing module script, after `ears.src = ears_data`, start the init IIFE only when `window.__jitterArmed === true` — this is what keeps static renders untouched — and initialize lazily:

  1. Read the font URL, `getBase64('image/png')` for `window.ears_image`, and the already-set `--left-frame-data`/`--right-frame-data` values from `document.documentElement.style`.
  2. Fetch `../../fonts/Qilka-Bold.otf`, base64-encode it, and build CSS from all `<style>` elements with the Qilka URL replaced by its data URL.
  3. Clone `.github-badge`, wrap it in a fixed-size `.jitter-root` div with inline `font-size`, `line-height`, `color`, `--tex-div: 4`, and the two frame-data custom properties, then serialize via `XMLSerializer` to `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`.
  4. Load into `<img>`, draw to a canvas at 2× logical badge size, and call `canvas.getContext('2d').getImageData(0,0,1,1)` to fail fast if tainted.
  5. `const app = await PIXI.Application.init({width,height,backgroundAlpha:0,antialias:true,preference:'webgl'})`; append `app.canvas` inside `.github-badge`; create `PIXI.Texture.from(canvas)` and a `PIXI.Sprite` sized to the badge.
  6. Define the filter with `PIXI.Filter.from({gl:{vertex,fragment},resources:{jitterUniforms:{uTime:{value:0,type:'f32'},uAmplitude:{value:1.0,type:'f32'},uNoiseScale:{value:20.0,type:'f32'},uNoiseSpeed:{value:20.0,type:'f32'}}}})`. Vertex is the Pixi v8 filter boilerplate from the task link. Fragment: declare `in vec2 vTextureCoord; out vec4 finalColor; uniform sampler2D uTexture; uniform vec4 uInputSize;` plus the four uniforms; implement `hash(vec2)` and value `noise(vec2)` exactly as in the Godot source (bilinear smoothstep mix), sample `orig = texture(uTexture, uv)` and `if (orig.a <= 0.0) discard;`, compute `nx = noise(uv*uNoiseScale + vec2(t*uNoiseSpeed,0))`, `ny = noise(uv*uNoiseScale + vec2(0,t*uNoiseSpeed))`, `rand_dir = normalize(vec2(nx*2-1, ny*2-1))`, `n = noise(uv*uNoiseScale + vec2(t*uNoiseSpeed))`, `off = (n*2-1)*uAmplitude`, `uv2 = uv + rand_dir*off*uInputSize.zw`, and output `texture(uTexture, uv2)`.
  7. Set `window.__jitterApply = (t) => { jitterUniforms.uniforms.uTime = t/1000; app.render(); }`; hide original `.github-badge` children (`visibility:hidden`) and show the canvas only on `slug === 'jitter'`; restore visibility for any other slug.
  8. Set `__jitterReady = true`, apply the pending time, and resolve every waiter from `__jitterWaiters.splice(0)`.

- [ ] **Step 4: Run targeted e2e until green**

Run: `cd backend && pnpm run test:e2e -- --testPathPattern=gif.e2e-spec.ts`
Expected: PASS — garrison jitter produces 48 distinct frames; `animation=none` still produces one.

- [ ] **Step 5: Run unit tests and golden regression**

Run: `cd backend && pnpm run test -- --runInBand`
Expected: PASS, including the Task 1 garrison golden PNG (static bytes unchanged).

- [ ] **Step 6: Commit**

```bash
git add backend/assets/templates/garrison-cat-badge/template.html backend/test/gif.e2e-spec.ts
git commit -m "feat(garrison): animate badge with Godot-style jitter filter"
```

### Task 4: Full verification

**Files:** none (verification only)

**Interfaces:**
- Consumes: all commits above.

- [ ] **Step 1: Unit suite**

Run: `pnpm backend:test`
Expected: PASS.

- [ ] **Step 2: E2E suite**

Run: `pnpm backend:test:e2e`
Expected: PASS.

- [ ] **Step 3: Build**

Run: `pnpm backend:build`
Expected: PASS with no TypeScript errors.

- [ ] **Step 4: Final whole-branch review**

Dispatch a fresh reviewer on the most capable model with the plan, spec, Review Focus list, and the diff from the branch base. Fix any Critical/Important findings with a failing test first; defer minors to the ledger.
