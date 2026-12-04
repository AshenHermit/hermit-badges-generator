# TSX profile packages — design

Date: 2026-12-01
Status: proposed (awaiting approval)

## Intent and why

Today a profile is a directory under `backend/assets/templates/<id>/` holding a
`manifest.json` and a `template.html` full of `{{TOKEN}}` placeholders. The
backend parses the JSON by hand, substitutes tokens with a regex, and hands the
resulting HTML string to Playwright (PNG/WebP), the GIF frame renderer, and the
`/api/v1/generate/html` iframe endpoint.

Move profiles into a real compiled workspace package so that:

- a profile is a typed TS module (`manifest.ts` + `Badge.tsx`) instead of two
  loose text files;
- `{{TOKEN}}` substitution disappears entirely — React props carry the values;
- the manifest is TypeScript, with types that flow into the component props;
- in dev with `WATCH=true`, editing a profile file changes what the server
  returns without restarting the backend.

The user chose **React as a server-side renderer only**. Output stays an HTML
page equivalent to today's; no hydration, no client-side React runtime, no
browser HMR.

## Goals

- One pnpm workspace package `@badges/profiles` in `packages/profiles`, built
  with esbuild into a single CJS bundle consumed by the NestJS backend.
- Every existing profile (`mglaroute-badge`, `garrison-cat-badge`) has a
  `manifest.ts` and a `Badge.tsx`; both old files (`manifest.json`,
  `template.html`) are deleted.
- No `{{...}}` token remains anywhere in served templates or in the API schema.
- `GET /api/v1/templates` and `/:id` keep their response shape except that
  `placeholder` is removed from parameter objects.
- With `WATCH=true`, a change to a `.tsx`/`.ts` profile file is picked up by the
  next backend request; no backend restart.
- Rendered PNG output for the committed golden fixtures stays byte-for-byte
  identical (`backend/test/golden/*.png`).

## Non-goals

- Browser-side React, hydration, or true WebSocket HMR in the iframe.
- New query parameters, new animation profiles, new image formats.
- Changes to caching, sharp resizing, ffmpeg/GIF assembly, or `AssetsController`.
- Independent versioning/publishing of one package per profile.
- Byte-identical *HTML strings*. Only the rendered image is the invariant;
  whitespace/attribute order from React SSR will differ from the old files.

## Anti-goals (would make this a failure)

- Regenerating golden PNGs to make tests pass. If pixels move, the TSX is wrong.
- Keeping a `{{TOKEN}}` compatibility shim in the backend "just in case".
- Moving React evaluation into the browser — that breaks the GIF screenshot
  loop and the `WATCH` live-preview bootstrap.

## Constraints

- pnpm workspace with `backend` and `frontend`; Nx 24 orchestrates targets.
- Backend is CommonJS (`tsc -p tsconfig.build.json` → `node dist/main.js`), runs
  with `cwd = backend/`. Any package bundle must be `format: cjs`,
  `platform: node`, React/react-dom external.
- `TemplateService.prepare()` currently writes the temp HTML next to
  `template.html` so that relative `../../fonts/*` and `../../lib/*` URLs resolve
  through `file://`. This directory must survive under a new field; writing the
  temp file to `os.tmpdir()` would break fonts and images.
- `AssetsController` serves only `backend/assets/**`. Profile-specific binaries
  (e.g. `garrison-cat-badge-frame.png`) must still land under
  `backend/assets/templates/<id>/` and be reachable via the `<base href>`
  injected by `TemplateService.withBase()`.
- `WATCH` and `FRESH_TEMPLATE` are startup-read env flags. Flipping `WATCH`
  still needs a backend restart; rebuilding profiles does not.
- `frontend/src/lib/api.ts` uses `parameter.placeholder` only as a sample-value
  fallback (`defaultValues`), not for rendering.

## Approaches considered

1. **One workspace package `@badges/profiles` (chosen).** All profiles live in
   `packages/profiles/src/<slug>/`; one esbuild build, one watcher, one import
   from the backend. Trade-off: profiles are not independently versioned.
2. **A package per profile** plus a shared `@badges/profile-core`. Independent
   builds/versions, but N manifests, linking, asset copying and several
   watchers — unnecessary for two profiles that ship together.
3. **Profiles inside `backend/src/profiles/`**, compiled by Nest's tsc watch.
   Least infrastructure, but contradicts "buildable packages" and couples
   profile authoring to backend internals.

## Decided design

### Package layout

```
packages/profiles/
  package.json              # name: @badges/profiles; deps: react, react-dom; types: dist/index.d.ts
  tsconfig.json             # jsx: react-jsx, strict
  tsconfig.build.json       # declaration + emitDeclarationOnly into dist
  scripts/build.mjs         # esbuild JS API build + watch, atomic output write; tsc declarations
  src/index.ts              # registry: exports profiles array + helpers
  src/define-profile.ts     # defineProfile(), Values<> utility types, scriptJson()
  src/mglaroute-badge/
    manifest.ts
    Badge.tsx
    assets/                 # profile-specific binaries, copied on build
  src/garrison-cat-badge/
    manifest.ts
    Badge.tsx
    assets/
```

Add `packages/*` to `pnpm-workspace.yaml`; backend declares
`"@badges/profiles": "workspace:*"`. Nx picks up `build` / `dev` targets from
the package's scripts; `build` keeps the repo's `dependsOn: ["^build"]`.

`packages/profiles/dist/index.cjs` is generated, git-ignored, and never
imported from source by the backend. esbuild options: `platform: "node"`,
`format: "cjs"`, `target: "node20"`, `jsx: "automatic"`, external
`react`, `react-dom`, `react-dom/server`, `node:*`. Build writes to
`index.cjs.tmp` then `renameSync` to `index.cjs` so a hot reload never exposes a
half-written module.

### Manifest and typed props

`manifest.ts` calls `defineProfile({ id, variables, animations, resizeKernel })`.
No `template` field, no `placeholder` field. The helper returns its argument
with literal types preserved, and exports `Values<typeof manifest>`:

- base variables become required string props;
- animation-scoped variables are included as optional props when they declare a
  default; otherwise they are required in the animation that declares them;
- `Badge.tsx` takes `BadgeProps = Values<typeof manifest>` plus the selected
  `animation` slug when the component needs it.

`defineProfile` keeps runtime assertions that run once when the package module is
loaded (build/import time), never per request. Port the existing safety checks
into it: reserved parameter names, unique variable names, optional⇄default rule,
select default membership, animation slug format and uniqueness, fps/duration
bounds, the 600-frame cap, and animation/base variable collisions. Placeholder
checks disappear with `placeholder` itself. A bad manifest fails the build (or
backend start) with a clear error. The old hand-written per-request parser
(`parseVariable`, `parseAnimations`, `parseManifest`) is removed from the
backend. Query-parameter validation in `TemplateParamsService` stays unchanged,
including color normalization, patterns, min/max and select options.

### Rendering path

`TemplateDefinition` (shared backend type) becomes:

```ts
interface TemplateDefinition {
  id: string;
  assetDir: string;                 // backend/assets/templates/<id>
  variables: TemplateVariable[];    // `placeholder` removed
  resizeKernel?: ResizeKernel;
  animations?: AnimationProfile[];
  render(values: Record<string, string>): string; // SSR helper from the package
}
```

- Shared metadata types (`TemplateVariable`, `AnimationProfile`, `ResizeKernel`,
  constants) move into `@badges/profiles` as the single source of truth.
  `backend/src/templates/template-definition.ts` becomes a re-export shim plus
  backend-only helpers (`normalizeColor`, `defaultAnimationSlug`, etc.), so no
  React types cross into backend TS. The package emits `dist/index.d.ts`; backend
  resolves the package through the pnpm workspace link.
- `TemplateManifestService.get/list` source definitions from `@badges/profiles`
  instead of reading `manifest.json`; `assetDir` is computed from `id`.
- `TemplateService.prepare()` keeps writing a temp HTML file into `assetDir`.
- `TemplateService.renderHtml()` becomes `definition.render(values)`. The helper
  `renderProfile(id, values)` in the package does
  `renderToStaticMarkup(createElement(Component, values))`. The placeholder regex
  and `escapeHtml()` are deleted. React escapes text nodes; string values in CSS
  declarations are limited to already-normalized types.
- Inline `<script>` bodies use `dangerouslySetInnerHTML` with `scriptJson(value)`
  — `JSON.stringify` plus escaping `<`, U+2028 and U+2029 — so a value containing
  `</script>` cannot break out. This replaces the old `Number("{{HUE_SHIFT}}")` /
  `change_color(..., "{{COLOR}}")` interpolations. `<style>` content is a plain
  interpolated string (values are normalized colors/integers/selects) — never
  pass CSS through `scriptJson`, which would produce invalid declarations.
- The large existing jitter/Pixi script in `garrison-cat-badge` is carried over
  as a string constant in `Badge.tsx` with only those interpolation points
  changed. No shader/animation logic is rewritten during this migration.
- `GenerationService.generateHtml()` keeps `withBase()`, the animation `tick()`
  injection, and the WATCH-only `__badgeLivePreview` bootstrap exactly as-is.
  It calls the new `renderHtml()`.

### Dev hot reload

- Root `dev` script runs backend dev and profile watch together (Nx
  `run-many -t dev --parallel` or `concurrently`; builder's call).
- `packages/profiles/scripts/build.mjs` uses esbuild's JS API `context()` +
  `watch()`, and also copies `src/<slug>/assets/*` into
  `backend/assets/templates/<slug>/` on each successful build.
- A small backend adapter (`ProfilesRegistry`) resolves the bundle path, and in
  WATCH mode deletes its `require.cache` entry before every `get()`/`list()`.
  Node's cache for React itself stays intact, so reload is cheap.
- Outside WATCH the module is loaded once and definitions are cached as today.
- If a rebuild is in flight the atomic rename ensures `require()` sees either
  the old or the new complete bundle, never a partial file.
- Nx `test` and `serve` targets for the backend depend on `profiles:build`, so
  the bundle exists before those targets run; `backend:build` already picks up
  the dependency through `dependsOn: ["^build"]`.

### Production packaging (in scope)

- `Dockerfile` copies `packages/profiles/package.json` before
  `pnpm install --frozen-lockfile` and copies `packages/profiles` in the builder,
  so the backend workspace link resolves during build and tests.
- The runtime backend image additionally copies `packages/profiles/package.json`
  and `packages/profiles/dist` to the same relative path; the existing
  `backend/node_modules/@badges/profiles` link then resolves in production.
  No changes to the frontend or Caddy stages.
- `DEPLOY.md` gets one line noting the new workspace package.

### API and frontend

`TemplatesController.toParameter()` stops emitting `placeholder`. In the
frontend, `TemplateParameter` drops `placeholder` and `defaultValues()` uses
`parameter.name` as the sample fallback. Everything else in the API response
and UI stays identical.

### Tests

- `golden.spec.ts` stays byte-for-byte and is the release gate for both
  profiles.
- `html-template.spec.ts` / `template.service.spec.ts` replace token assertions
  with SSR assertions: values appear in output, `<`-containing strings are
  escaped, and no `{{` token survives.
- `template-manifest.service.spec.ts` is rewritten to assert `list()`/`get()`
  against the registry and the absence of `manifest.json` reads. The old
  invalid-manifest parser tests move to the package as `defineProfile()` assertion
  tests (same limits and error cases); they are not simply deleted.
- `backend/test/live-canvas.e2e-spec.ts` and `jitter-failure.e2e-spec.ts` are in
  scope. Their `prepareTemplate()` helpers stop reading `template.html` and stop
  doing `{{TOKEN}}` replacement; they call `TemplateService.renderHtml()` with
  default values (and the WATCH bootstrap via `generateHtml()` where needed) and
  write the result to the same temp file under `assetDir`. When porting the
  jitter script into `Badge.tsx`, preserve mutation anchors such as
  `<script type="module">` and `async function initJitter() {` verbatim so the
  failure-injection tests still bite. If an anchor cannot be preserved, add an
  explicit test hook instead of dropping the test.
- Add a registry reload test that swaps the built bundle on disk in WATCH mode
  and asserts a new definition is returned; restore the original file.
- A dev-only manual check documents "edit `Badge.tsx` → next `/generate/html`
  response changes while backend keeps running".

## What is left to the builder

- Exact naming of Nx targets/scripts and whether to use `concurrently` or Nx
  parallel targets for the combined dev command.
- Which strings stay as literal script blocks vs. become small React components
  inside `Badge.tsx`, as long as the rendered pixels, the `setBadgeTime` hook,
  and the e2e mutation anchors are unchanged.

## Approval gate

Nothing is implemented until this document is approved. After approval the
next step is the implementation plan.
