# TSX Profile Packages Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace flat `manifest.json` + `template.html` + `{{TOKEN}}` profiles with a compiled `@badges/profiles` workspace package of typed TS manifests and React SSR components, keeping rendered PNG bytes unchanged and adding WATCH-mode hot reload.

**Architecture:** Profiles live in `packages/profiles/src/<slug>/` as `manifest.ts` (via `defineProfile`) and `Badge.tsx` (via `renderToStaticMarkup`). esbuild bundles them into `packages/profiles/dist/index.cjs` (CJS, React external) plus `dist/index.d.ts` from tsc. Backend loads that bundle through a registry adapter; with `WATCH=true` it drops the `require.cache` entry before each read, and an `esbuild --watch` build rewrites the bundle atomically. The HTML that reaches Playwright/GIF is equivalent to today's; only its source changes.

**Tech Stack:** pnpm 10 workspaces, Nx 24, esbuild, TypeScript 5.9, React 19 / `react-dom/server`, NestJS 11, Jest / Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-01-tsx-profile-packages-design.md`

## Global Constraints

- Backend remains CommonJS, runs with `cwd = backend/`; bundle must be `format: cjs`, `platform: node`, `target: node20`, external `react`, `react-dom`, `react-dom/server`.
- `WATCH`, `FRESH_TEMPLATE`, `CACHE_DISABLED` are startup-read; accepted truthy values `1`, `true`, `yes`.
- `TemplateService.prepare()` must keep writing temp HTML into `backend/assets/templates/<id>/` so relative `../../fonts/*` / `../../lib/*` URLs resolve over `file://`.
- Profile binaries must remain reachable at `/api/v1/assets/templates/<id>/<file>` via the existing `<base href>` injected by `TemplateService.withBase()`.
- No `{{TOKEN}}` substitution anywhere; no `placeholder` field in manifests or the templates API.
- Golden PNGs `backend/test/golden/*.png` stay byte-for-byte; never regenerate to pass a test.
- `setBadgeTime(t, slug, sourceDataUrl)` remains the browser hook for every animated profile; the jitter shader and the WATCH-only `__badgeLivePreview` bootstrap are unchanged.
- `<style>` values are plain interpolated strings; only `<script>` values use `scriptJson()` (`JSON.stringify` + escape `<`, U+2028, U+2029).

## Review Focus

- **In-flight rebuild while WATCH reads the bundle:** must see either the old or the new complete module, never a half-written file — pinned by the atomic-write check in Task 1 and the reload test in Task 4.
- **User text containing `<`, `</script>` or quotes:** must be escaped in HTML text and must not break inline scripts — pinned in Task 2.
- **Normalized color/integer values in CSS:** must render as valid declarations (`color: rgb(...)`, not `color: "rgb(...)"`) — pinned in Task 2.
- **React SSR whitespace/attribute differences:** must not shift pixels — pinned by byte-for-byte golden tests in Task 4.
- **Fresh checkout or production image without a built bundle:** backend must fail loudly at start rather than return 500 per request; bundle must exist before backend test/serve — pinned by the require check in Task 1 and the wiring check in Task 7.

---

### Task 1: `@badges/profiles` package foundation and build

**Files:**
- Create: `packages/profiles/package.json`, `packages/profiles/tsconfig.json`, `packages/profiles/tsconfig.build.json`, `packages/profiles/project.json`
- Create: `packages/profiles/scripts/build.mjs`
- Create: `packages/profiles/src/types.ts`, `packages/profiles/src/define-profile.ts`, `packages/profiles/src/index.ts`
- Create: `packages/profiles/src/define-profile.test.ts`, `packages/profiles/src/index.test.ts`
- Modify: `pnpm-workspace.yaml`, `backend/package.json`

**Interfaces:**
- Consumes: nothing.
- Produces:
  - `Profile` interface: `{ id: string; variables: TemplateVariable[]; resizeKernel?: ResizeKernel; animations?: AnimationProfile[]; render(values: Record<string, string>): string }`
  - `defineProfile<C extends ProfileConfig>(config: C): C` — validates at module load and returns the config with literal types preserved.
  - `Values<C extends ProfileConfig>` — maps `C['variables'][number]['name']` to required string props; animation-scoped variables become optional when they declare a default, otherwise required.
  - `scriptJson(value: string): string`.
  - `profiles: readonly Profile[]`, `getProfile(id: string): Profile | undefined`, `renderProfile(id: string, values: Record<string, string>): string`.
  - Package exports: `main` → `dist/index.cjs`, `types` → `dist/index.d.ts`.

- [ ] **Step 1: Create the workspace package and build scripts**

`packages/profiles/package.json`: name `@badges/profiles`, `"private": true`, `"type": "module"`, scripts `build` → `node scripts/build.mjs`, `build:watch`/`dev` → `node scripts/build.mjs --watch`, `test` → `vitest run`, `check-types` → `tsc --noEmit -p tsconfig.json`; deps `react`/`react-dom` (use the versions already in `frontend/package.json`), devDeps `esbuild`, `typescript`, `vitest`, `@types/node`, `@types/react`, `@types/react-dom`. Add `packages/*` to `pnpm-workspace.yaml` and `"@badges/profiles": "workspace:*"` to `backend/package.json` dependencies.

`tsconfig.json`: `strict`, `target: ES2022`, `module: NodeNext`, `moduleResolution: NodeNext`, `jsx: react-jsx`, `noEmit: true`. `tsconfig.build.json` extends it with `declaration: true`, `emitDeclarationOnly: true`, `outDir: dist`, `rootDir: src`, `noEmit: false`.

`packages/profiles/project.json` (needed in this task, not later — Task 4's `dependsOn` references it): Nx project `profiles` with targets `build` (`node scripts/build.mjs`, outputs `{projectRoot}/dist`), `dev` (`node scripts/build.mjs --watch`), `test` (`pnpm run test`).

`scripts/build.mjs`: use esbuild's JS API `context()` with `entryPoints: ['src/index.ts']`, `bundle: true`, `platform: 'node'`, `format: 'cjs'`, `target: 'node20'`, `jsx: 'automatic'`, `external: ['react', 'react-dom', 'react-dom/server']`, `outfile: 'dist/index.cjs'`, `sourcemap: true`. An `onEnd` plugin copies `src/<slug>/assets/*` into `../../backend/assets/templates/<slug>/` (recursive), then writes the bundle to `dist/index.cjs.tmp` and `renameSync`s it to `dist/index.cjs`. Always run one initial build plus `tsc -p tsconfig.build.json` for declarations; with `--watch` additionally call `ctx.watch()` and keep the process alive (declarations are not regenerated on every change — runtime only needs the JS bundle).

- [ ] **Step 2: Write failing tests for validation and exports**

Create `packages/profiles/src/define-profile.test.ts`: assert `defineProfile` throws `/Invalid profile manifest/` for: reserved name `template`, duplicate variable names, required variable with a default, optional variable without a default, select default outside its options, `fps: 0`, `durationMs: 10001`, an animation slug `Bad_Slug`, duplicate animation slugs, and an animation variable colliding with a base variable; assert `fps: 24, durationMs: 25000` (600 frames exactly) is accepted. Create `packages/profiles/src/index.test.ts`: assert `profiles` is an array, `getProfile('missing') === undefined`, `renderProfile('missing', {})` throws `/Unknown profile/`, and `scriptJson('a</script>\u2028')` returns a string with neither a literal `<` nor U+2028.

- [ ] **Step 3: Run tests to verify they fail**

Run: `pnpm install && pnpm --filter @badges/profiles test`
Expected: FAIL — modules do not exist yet.

- [ ] **Step 4: Implement types, validation, and registry**

`src/types.ts`: export `TemplateVariableType`, `SelectOption`, `TemplateVariable`, `AnimationProfile`, `ResizeKernel`, `RESIZE_KERNELS`, `RESERVED_PARAMS`, `NO_ANIMATION`, `ANIMATION_SLUG_PATTERN`. No `placeholder` field on `TemplateVariable`.

`src/define-profile.ts`: implement `defineProfile` with the runtime assertions from Step 2 (ported 1:1 from the old backend checks, including the 600-frame cap and animation/base collisions) and `scriptJson`.

`src/index.ts`: export `profiles` as an empty array for now, `getProfile`, `renderProfile`, `defineProfile`, `scriptJson`, and the types from `src/types.ts`.

- [ ] **Step 5: Run tests and build checks**

Run: `pnpm --filter @badges/profiles test && pnpm --filter @badges/profiles build`
Expected: both pass; `packages/profiles/dist/index.cjs` and `dist/index.d.ts` exist and no `dist/index.cjs.tmp` remains (atomic rename guard).

- [ ] **Step 6: Verify the bundle loads from the backend workspace link**

Run: `cd backend && node -e "const m = require('@badges/profiles'); if (!Array.isArray(m.profiles) || typeof m.renderProfile !== 'function') process.exit(1)"`
Expected: exit code 0. This is the "no bundle in fresh checkout" guard.

- [ ] **Step 7: Commit**

```bash
git add pnpm-workspace.yaml pnpm-lock.yaml backend/package.json packages/profiles
git commit -m "feat(profiles): add compiled TS profile package foundation"
```

---

### Task 2: Port `mglaroute-badge` to TSX

**Files:**
- Create: `packages/profiles/src/mglaroute-badge/manifest.ts`, `packages/profiles/src/mglaroute-badge/Badge.tsx`
- Create: `packages/profiles/src/mglaroute-badge.test.ts`
- Modify: `packages/profiles/src/index.ts`

**Interfaces:**
- Consumes: `defineProfile`, `Values`, `scriptJson` from Task 1.
- Produces: registration in `profiles` of the `mglaroute-badge` `Profile`, whose `render(values)` returns SSR HTML with the same frame SVG, `colors` map, `setBadgeTime` hook, and `hue` behavior as the old template.

- [ ] **Step 1: Write failing SSR tests**

Create `packages/profiles/src/mglaroute-badge.test.ts`:
- `renderProfile('mglaroute-badge', { left: 'Hello', right: 'World', borderColor: 'rgb(255, 0, 0)', leftBgColor: 'rgb(1, 2, 3)', rightBgColor: 'rgb(0, 255, 0)', textColor: 'rgb(255, 255, 255)', hueShift: '90' })` contains the strings `"rgb(255, 0, 0)"`, `Number("90")`, `Hello`, `World`, and `color: rgb(255, 255, 255);`; it does not contain `color: "rgb(` and does not contain `{{`.
- The same call with `left: '</script><script>alert(1)</script>'` does not contain a raw `<script>alert(1)</script>` and does contain `&lt;script&gt;`.
- `getProfile('mglaroute-badge')!.animations` contains slugs `none` and `hue`, and `fps: 24`, `durationMs: 2000`.

- [ ] **Step 2: Run the test to verify it fails**

Run: `pnpm --filter @badges/profiles test`
Expected: FAIL with `Unknown profile "mglaroute-badge"`.

- [ ] **Step 3: Port the manifest and component**

`manifest.ts` calls `defineProfile({ id: 'mglaroute-badge', variables: [...old manifest fields minus placeholder and template...], animations: [{ slug: 'none' }, { slug: 'hue', fps: 24, durationMs: 2000, variables: [hueShift integer, default 0, min 0, max 360] }] })`. Copy all descriptions, patterns (`^[^\\p{Cc}\\p{Cf}]+$`), maxLength 32 and color defaults verbatim from `backend/assets/templates/mglaroute-badge/manifest.json`.

`Badge.tsx` default-exports a component taking `Values<typeof manifest>`. Keep the old `<style>` block verbatim except `color: {{TEXT_COLOR}}` → `color: {props.textColor}`; move the frame SVG/script body into a `dangerouslySetInnerHTML` script constant, replacing `"{{BORDER_COLOR}}"` etc. with `scriptJson(props.borderColor)` and `"{{HUE_SHIFT}}"` with `scriptJson(props.hueShift)`. Render `{{LEFT}}`/`{{RIGHT}}` as JSX text nodes `{props.left}` / `{props.right}` (React escapes them). Register the profile in `src/index.ts` as `{ ...manifest, render: (values) => renderToStaticMarkup(createElement(Badge, values)) }`.

- [ ] **Step 4: Run tests and check types**

Run: `pnpm --filter @badges/profiles test && pnpm --filter @badges/profiles check-types`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add packages/profiles/src/mglaroute-badge packages/profiles/src/index.ts
git commit -m "feat(profiles): port mglaroute-badge to typed React SSR"
```

---

### Task 3: Port `garrison-cat-badge` to TSX

**Files:**
- Create: `packages/profiles/src/garrison-cat-badge/manifest.ts`, `packages/profiles/src/garrison-cat-badge/Badge.tsx`
- Create: `packages/profiles/src/garrison-cat-badge.test.ts`
- Modify: `packages/profiles/src/index.ts`

**Interfaces:**
- Consumes: `defineProfile`, `Values`, `scriptJson` from Task 1.
- Produces: registration of `garrison-cat-badge`; SSR HTML preserves the exact anchors `<script type="module">` and `async function initJitter() {` used by the e2e failure-injection tests.

- [ ] **Step 1: Write failing SSR tests**

Create `packages/profiles/src/garrison-cat-badge.test.ts`:
- `renderProfile('garrison-cat-badge', { left: 'LEFT', right: 'RIGHT', color: '#7EC17E', textColor: '#e8e6df', earsPosition: 'left' })` contains `<script type="module">`, `async function initJitter() {`, `ears-pos-left`, `LEFT`, `RIGHT`, and `change_color(image, DEFAULT_COLOR, "#7EC17E")`; it does not contain `{{`.
- Rendering with `color: '</script>'` contains the escaped literal `\\u003c/script\\u003e` (a TS string literal `expect(html).toContain('\\u003c/script\\u003e')`) and no raw `</script>` injected from the value.
- `getProfile('garrison-cat-badge')!.resizeKernel === 'nearest'` and animations are `none` and `jitter` with `fps: 24`, `durationMs: 2000`.

- [ ] **Step 2: Run the test to verify it fails**

Run: `pnpm --filter @badges/profiles test`
Expected: FAIL with `Unknown profile "garrison-cat-badge"`.

- [ ] **Step 3: Port the manifest and component**

`manifest.ts`: copy all five variables plus `resizeKernel: 'nearest'` and both animation slugs verbatim from `backend/assets/templates/garrison-cat-badge/manifest.json`, minus `placeholder`/`template`.

`Badge.tsx`: keep the entire jitter/Pixi script from the old `template.html` as one string constant passed through `dangerouslySetInnerHTML`. Change only the interpolation points: `"{{COLOR}}"` → `scriptJson(props.color)` (both calls), `{{TEXT_COLOR}}` → `props.textColor` in the style block, `ears-pos-{{EARS_POSITION}}` → `ears-pos-${props.earsPosition}`, `{{LEFT}}`/`{{RIGHT}}` → JSX text nodes. Keep `<script type="module">` and `async function initJitter() {` byte-identical so string mutations in e2e still match. Register the profile in `src/index.ts` the same way as Task 2.

- [ ] **Step 4: Run tests and check types**

Run: `pnpm --filter @badges/profiles test && pnpm --filter @badges/profiles check-types`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add packages/profiles/src/garrison-cat-badge packages/profiles/src/index.ts
git commit -m "feat(profiles): port garrison-cat-badge to typed React SSR"
```

---

### Task 4: Backend consumes the package, WATCH reload, golden gate

**Files:**
- Modify: `backend/src/templates/template-definition.ts`, `backend/src/templates/template-manifest.service.ts`, `backend/src/templates/template-manifest.service.spec.ts`, `backend/src/rendering/template.service.ts`, `backend/src/rendering/template.service.spec.ts`, `backend/src/generation/html-generation.spec.ts`
- Create: `backend/src/templates/profiles-registry.ts`, `backend/src/templates/profiles-registry.spec.ts`
- Modify: `backend/project.json`

**Interfaces:**
- Consumes: `profiles`, `getProfile`, `renderProfile` and the shared types from `@badges/profiles` (Task 1–3); `isWatchMode()` from `backend/src/config/env.ts`.
- Produces:
  - `ProfilesRegistry.get(id: string): TemplateDefinition | undefined`, `ProfilesRegistry.list(): string[]`, `ProfilesRegistry.reload(): void`.
  - `TemplateDefinition = Profile & { assetDir: string }`.
  - `TemplateService.prepare(template, values): string` writes into `template.assetDir`; `TemplateService.renderHtml(template, values): string` returns `template.render(values)`.

- [ ] **Step 1: Write failing registry tests**

Create `backend/src/templates/profiles-registry.spec.ts`:
- `list()` contains both profile ids; `get('mglaroute-badge')!.variables` has no `placeholder` key; `get('missing')` is undefined; `get('bad id!')` returns undefined.
- With `process.env.WATCH = '1'`, read `path.resolve(process.cwd(), '../packages/profiles/dist/index.cjs')`, write a temporary copy whose exported `profiles[0].id` is changed to `watch-marker`, call `reload()`, assert `list()` contains `watch-marker`; restore the original bundle bytes in `finally` and call `reload()` again. Assert that with `WATCH` unset the marker is not observed.

- [ ] **Step 2: Run the test to verify it fails**

Run: `pnpm --filter badge-generator-backend exec jest --runInBand src/templates/profiles-registry.spec.ts`
Expected: FAIL — module `profiles-registry` does not exist.

- [ ] **Step 3: Implement the adapter and shared type shim**

`backend/src/templates/template-definition.ts`: re-export the shared types/constants from `@badges/profiles`, keep `invalid`, `normalizeColor`, `normalizeString`, `normalizeInteger`, `normalizeSelect`, `defaultAnimationSlug` as backend helpers, and define `export type TemplateDefinition = Profile & { assetDir: string }`.

`profiles-registry.ts`: resolve the module with `require.resolve('@badges/profiles')`; in WATCH mode delete `require.cache[resolved]` before every `get`/`list` (and clear its own cached definitions); otherwise cache as today. Add `assetDir = path.resolve(process.cwd(), 'assets/templates', id)` to each definition. `reload()` drops all caches.

`TemplateManifestService`: `get(id)` validates the id and delegates to `ProfilesRegistry.get`, throwing `BadRequestException('template: unknown template "..."')` when absent; `list()` delegates to `ProfilesRegistry.list()`. Delete the JSON parser functions and the `manifest.json` read. Keep `TEMPLATES_DIR` exported for `assetDir` resolution.

`TemplateService`: `prepare()` writes to `path.join(template.assetDir, 'template-<uuid>.html')`; `renderHtml()` returns `template.render(values)`; remove `escapeHtml` and the HTML cache/`read()`.

`backend/project.json`: add `dependsOn: ["profiles:build"]` to `test`, `test:e2e`, `serve`, and `dev`.

- [ ] **Step 4: Rewrite the affected specs**

`template.service.spec.ts`: replace file-mutation/fresh-read tests with: escaping test (`<b>&"` stays escaped), color interpolation test (same assertions as today but no file rewrite), and a test that `renderHtml` returns a string with no `{{`. `html-generation.spec.ts`: keep all current assertions, replace `expect(html).not.toContain('{{HUE_SHIFT}}')` with `expect(html).not.toContain('{{')`. `template-manifest.service.spec.ts`: drop parser unit tests (they moved to Task 1) and assert `list()`/`get()` behavior against the registry.

- [ ] **Step 5: Run unit tests and the golden gate**

Run: `pnpm --filter badge-generator-backend exec jest --runInBand`
Expected: all unit specs pass.
Run: `pnpm --filter badge-generator-backend exec jest --runInBand src/generation/golden.spec.ts`
Expected: both golden PNGs match byte-for-byte. If they differ, fix the TSX — do not regenerate.

- [ ] **Step 6: Commit**

```bash
git add backend/src backend/project.json
git commit -m "feat(backend): render profiles from compiled React package"
```

---

### Task 5: Remove legacy flat templates and the `placeholder` API field

**Files:**
- Delete: `backend/assets/templates/mglaroute-badge/manifest.json`, `backend/assets/templates/mglaroute-badge/template.html`, `backend/assets/templates/garrison-cat-badge/manifest.json`, `backend/assets/templates/garrison-cat-badge/template.html`
- Modify: `backend/src/templates/templates.controller.ts`, `backend/src/templates/templates.controller.spec.ts`, `frontend/src/types/template.ts`, `frontend/src/lib/api.ts`, `frontend/src/lib/api.test.ts`

**Interfaces:**
- Consumes: registry definitions from Task 4.
- Produces: `GET /api/v1/templates/:id` returns `{ id, parameters: TemplateParameter[], animations? }` where `TemplateParameter` has no `placeholder`; frontend `defaultValues()` uses `parameter.name` as the sample fallback.

- [ ] **Step 1: Write failing API/frontend tests**

Add to `backend/src/templates/templates.controller.spec.ts`: `getParameters('mglaroute-badge')` has no `placeholder` key in any parameter and still has all `name`/`type`/`required`/`default`/`description` fields. Update `frontend/src/lib/api.test.ts`: remove `placeholder` from all typed fixtures, and add a case where a required parameter without a default yields `values[name] === name`.

- [ ] **Step 2: Run tests to verify they fail**

Run: `pnpm --filter badge-generator-backend exec jest --runInBand src/templates/templates.controller.spec.ts && pnpm --filter frontend test`
Expected: FAIL — controller still emits `placeholder`; frontend type/test still requires it.

- [ ] **Step 3: Remove the field and legacy files**

`templates.controller.ts` `toParameter()` drops the `placeholder` line. `frontend/src/types/template.ts` removes `placeholder: string`. `frontend/src/lib/api.ts` line currently `SAMPLE_VALUES[parameter.name] ?? parameter.placeholder` becomes `SAMPLE_VALUES[parameter.name] ?? parameter.name`. Delete the four legacy files listed above.

- [ ] **Step 4: Run tests and check types**

Run: `pnpm --filter badge-generator-backend exec jest --runInBand src/templates/templates.controller.spec.ts && pnpm --filter frontend test && pnpm --filter frontend check-types`
Expected: PASS.

- [ ] **Step 5: Verify no `{{` remains in served sources**

Run: `rg -n '\{\{[A-Z][A-Z0-9_]*\}\}' backend/assets packages/profiles backend/src frontend/src && echo FOUND || echo CLEAN`
Expected: `CLEAN`.

- [ ] **Step 6: Commit**

```bash
git add -A && git commit -m "refactor: drop flat templates and placeholder API field"
```

---

### Task 6: Rewrite the jitter e2e harnesses

**Files:**
- Modify: `backend/test/live-canvas.e2e-spec.ts`, `backend/test/jitter-failure.e2e-spec.ts`

**Interfaces:**
- Consumes: `TemplateManifestService.get(id)`, `TemplateService.renderHtml(definition, values)` from Task 4; SSR HTML from Task 3.
- Produces: both e2e suites still test drawElementImage fallback, shader clock, and forced init failure against SSR output.

- [ ] **Step 1: Replace `prepareTemplate()` in both files**

Both helpers currently `fs.readFileSync(SOURCE_TEMPLATE)` and run five `{{TOKEN}}` replacements. Replace with `const definition = new TemplateManifestService().get('garrison-cat-badge'); let html = new TemplateService().renderHtml(definition, { left: 'LEFT', right: 'RIGHT', color: '#7EC17E', textColor: '#e8e6df', earsPosition: 'left' });` (values must be normalized by `TemplateParamsService.resolve`, so call that first). Keep writing the same temp path under `definition.assetDir`. Keep the `window.__badgeLivePreview = true` injection and every `html.replace(...)` mutation anchor unchanged.

- [ ] **Step 2: Run both e2e suites**

Run: `pnpm --filter badge-generator-backend exec jest --config test/jest-e2e.json --runInBand test/live-canvas.e2e-spec.ts test/jitter-failure.e2e-spec.ts`
Expected: PASS. If a mutation anchor no longer matches, preserve the anchor in `Badge.tsx` — do not weaken the assertion.

- [ ] **Step 3: Commit**

```bash
git add backend/test/live-canvas.e2e-spec.ts backend/test/jitter-failure.e2e-spec.ts
git commit -m "test: point jitter e2e harnesses at SSR output"
```

---

### Task 7: Dev watch, production packaging, and docs

**Files:**
- Modify: `package.json`, `Dockerfile`, `DEPLOY.md`, `README.md`, `backend/README.md`, `.env.example`, `backend/.env.example`

**Interfaces:**
- Consumes: `profiles` Nx project from Task 1, backend `dependsOn` from Task 4.
- Produces: `pnpm dev` runs Nest watch + esbuild watch together; `WATCH=true` edits to `Badge.tsx` reach `/api/v1/generate/html` without a backend restart; production image contains the bundle.

- [ ] **Step 1: Wire the root dev script**

Add root scripts `profiles:build`, `profiles:dev`, and `dev` running backend dev and profiles dev in parallel (Nx `run-many -t dev --projects=backend,profiles --parallel`, or `concurrently` if that proves simpler).

- [ ] **Step 2: Update Docker packaging**

In `Dockerfile`: copy `packages/profiles/package.json` alongside the other package manifests before `pnpm install --frozen-lockfile`; copy `packages/profiles` in the builder; in the `backend-prod` stage copy `packages/profiles/package.json` and `packages/profiles/dist` to `/app/packages/profiles/`. Leave frontend/Caddy stages untouched.

- [ ] **Step 3: Document the loop**

Add one line to `DEPLOY.md` naming the new workspace package. In root `README.md`, `backend/README.md`, and both `.env.example` files, extend the existing WATCH paragraph: with `WATCH=true`, `pnpm dev` rebuilds profile packages on file change and the next request serves the new HTML; `WATCH` is still startup-read, but profile rebuilds no longer need a restart.

- [ ] **Step 4: Verify build wiring and the full suite**

Run: `pnpm profiles:build && pnpm backend:build && pnpm backend:test && pnpm frontend:test`
Expected: all pass.
Run: `pnpm backend:test:e2e`
Expected: all e2e pass (GIF tests need ffmpeg on PATH).
Manual: with `WATCH=1`, start `pnpm dev`, edit a literal in `packages/profiles/src/mglaroute-badge/Badge.tsx`, request `/api/v1/generate/html?template=mglaroute-badge&left=a&right=b`, and observe the new literal without restarting the backend; revert the edit.

- [ ] **Step 5: Commit**

```bash
git add -A && git commit -m "chore: wire profile watch builds and production packaging"
```
