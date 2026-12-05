# Client-Only Profiles Refactor Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Turn each profile into `manifest.ts` + client-side `Badge.tsx` + CSS/data, with SSR removed and React bundled per profile.

**Architecture:** `Profile.render(values)` keeps returning a full HTML document, but via a string shell (`renderShell`) instead of `renderToStaticMarkup`. The shell carries CSS, double-JSON-encoded props, and one self-contained inline ESM bundle per profile; that bundle mounts `Badge` with `createRoot` and installs `setBadgeTime` synchronously. Shared React helpers (shell, mount, frame/recolor utilities, effects hooks) live in `src/client/`; profiles keep only decisive logic and their own data.

**Tech Stack:** TypeScript 5.9, React 19.2 (`createRoot`), esbuild, Vitest 5 (`environment: 'node'`), pnpm workspace, Node 20 CJS host, NestJS/Playwright backend for e2e verification.

**Spec:** `docs/superpowers/specs/2026-12-05-client-only-profiles-design.md`

## Global Constraints

- `Profile.render(values): string` must still return a complete HTML document with `<head>` and `<body>`; backend injects `<base href>` and an animation ticker into it.
- Preserve inline document styles verbatim: `<html style="width: fit-content; height: fit-content">` and `<body style="color: <textColor>">`.
- `__badgeInit = 'done'` means: assets applied + effect created + `setBadgeTime` installed. **Never await `effect.ready`** before setting `done` — offscreen first frame arrives only after `done` (deadlock).
- `window.setBadgeTime` must be installed synchronously by the inline entry, before React mounts; it is a no-op until `__badgeEffectApply` exists.
- Keep `window.__jitterReady` / `__jitterFailed` for garrison legacy e2e, and `window.__badgeEffectReady` / `__badgeEffectFailed` for the generic runtime.
- Props encoding: `scriptJson(JSON.stringify(props))`; reader performs two `JSON.parse` calls (`readBadgeConfig` semantics).
- `browser-libs.mjs` stays an external chunk; `esbuild` must define `process.env.NODE_ENV` to `"production"` when bundling React into the inline script.
- No new DOM test dependency: Vitest stays `environment: 'node'`; DOM-level behavior is verified by backend e2e.
- `rust-badge` stays unregistered and out of scope. No other backend API, selector, or capability flag changes.
- Uncommitted user edits are freely editable; preserve working behavior, not their exact text.

## Review Focus

- **`</script>` inside a variable value** must not terminate the props script: pinned in Task 1 shell escaping test.
- **Host calls `setBadgeTime` before React mount**: hook installed synchronously in `mountBadge`; pinned by bundle-string assertion in Task 4 and backend `live-canvas` e2e in Task 5.
- **`__badgeInit` set too early or too late** (deadlock/screenshot race): `done` after assets + effect creation, never after `effect.ready`; pinned by Task 4 bundle assertion and backend `jitter-failure` e2e in Task 5.
- **Font probe missing / document inline styles lost** → font check or golden PNG fails: probe stays in garrison `Badge.tsx`, styles in shell; pinned by Task 1 style assertions and Task 5 e2e.
- **Legacy `__jitterReady` / `__jitterFailed` dropped** by garrison migration: pinned by Task 4 bundle assertion and Task 5 `jitter-failure` e2e.
- **React bundle left with bare `react` import or `process.env.NODE_ENV`** → browser ReferenceError: pinned by Task 3 plugin test.

---

## File Structure

- `packages/profiles/src/client/render-shell.ts` — string-only document shell, no React SSR.
- `packages/profiles/src/client/read-badge-props.ts` — typed reader for `#badge-props`.
- `packages/profiles/src/client/mount-badge.tsx` — installs host hook, `createRoot` mount, mount guard.
- `packages/profiles/src/client/BadgeFrame.tsx` — `BadgeFrame` / `BadgePart` markup helpers.
- `packages/profiles/src/client/use-badge-runtime.ts` — `useBadgeRuntime`, `markBadgeDone`, `markBadgeFailed`.
- `packages/profiles/src/client/use-badge-assets.ts` — `useBadgeAssets` async loader hook.
- `packages/profiles/src/client/use-css-effect.ts` — `startCssEffect` + frame-source lifecycle in React.
- `packages/profiles/src/client/svg-frame.ts`, `recolor-image.ts`, `browser-libs.ts` — DOM/image helpers shared by profiles.
- `packages/profiles/src/<slug>/client.tsx` — 3-line inline-bundle entry per profile.
- `packages/profiles/src/<slug>/data.ts` — profile-only pure data/functions.
- `packages/profiles/scripts/client-script-plugin.mjs` — shared path resolver + esbuild bundler for build and Vitest.
- Removed: both `client.ts`, `scripts/react-jsx-shim.mjs`, `effects/EffectSetup.tsx`, `effects/components.test.tsx`.

---

### Task 1: HTML shell and props reader

**Files:**
- Create: `packages/profiles/src/client/render-shell.ts`
- Create: `packages/profiles/src/client/read-badge-props.ts`
- Test: `packages/profiles/src/client/render-shell.test.ts`

**Interfaces:**
- Consumes: `scriptJson(value: string): string` from `../define-profile.js`; `readBadgeConfig<T>(root, elementId)` from `../badge-client-runtime.js`.
- Produces: `ShellOptions` with fields `title, css, script, props: Record<string,string>, bodyColor?, documentStyle?, rootId?`; `renderShell(options: ShellOptions): string`; `readBadgeProps<T extends Record<string,string> = Record<string,string>>(root: Pick<Document,'getElementById'>, elementId?: string): T | null`. Defaults: `rootId = 'badge-root'`, `documentStyle = 'width: fit-content; height: fit-content'`, `elementId = 'badge-props'`.

- [ ] **Step 1: Write the failing test**

`packages/profiles/src/client/render-shell.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { renderShell } from './render-shell.js';
import { readBadgeProps } from './read-badge-props.js';

const base = { title: 'T', css: 'body{}', script: 'console.log(1)', props: { left: 'Hello' } };

describe('renderShell', () => {
  it('emits a full document with the preserved inline styles', () => {
    const html = renderShell({ ...base, bodyColor: 'red' });
    expect(html.startsWith('<!doctype html><html style="width: fit-content; height: fit-content">')).toBe(true);
    expect(html).toContain('<body style="color: red">');
    expect(html).toContain('<div id="badge-root"></div>');
    expect(html).toContain('<script id="badge-props" type="application/json">');
    expect(html).toContain('<script type="module">console.log(1)</script>');
    expect(html).toContain('<title>T</title>');
  });

  it('escapes </script> in props', () => {
    const html = renderShell({ ...base, props: { left: '</script>' } });
    expect(html).toContain('\\u003c/script>');
    expect(html).not.toContain('"</script>"');
  });
});

describe('readBadgeProps', () => {
  it('reads double-encoded props and returns null for bad data', () => {
    const root = (text: string) => ({ getElementById: () => ({ textContent: text }) });
    const encoded = JSON.stringify(JSON.stringify({ left: 'Hello' }));
    expect(readBadgeProps(root(encoded) as never)).toEqual({ left: 'Hello' });
    expect(readBadgeProps(root('{oops') as never)).toBeNull();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm --filter @badges/profiles exec vitest run src/client/render-shell.test.ts`
Expected: FAIL — cannot resolve `./render-shell.js`.

- [ ] **Step 3: Implement `renderShell` and `readBadgeProps`**

Implement `renderShell` as a template literal: doctype, `<html style={documentStyle}>`, head with `<title>` and `<style>{css}</style>`, body with inline color, `badge-root` div, `#badge-props` script containing `scriptJson(JSON.stringify(props))`, then the module script containing `script` verbatim. `readBadgeProps` delegates to `readBadgeConfig<T>(root, elementId)`.

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm --filter @badges/profiles exec vitest run src/client/render-shell.test.ts`
Expected: PASS (4 tests).

- [ ] **Step 5: Commit**

```bash
git add packages/profiles/src/client/render-shell.ts packages/profiles/src/client/read-badge-props.ts packages/profiles/src/client/render-shell.test.ts
git commit -m "feat(profiles): add string shell for client-only badges"
```

---

### Task 2: Shared client helpers

**Files:**
- Create: `packages/profiles/src/client/BadgeFrame.tsx`
- Create: `packages/profiles/src/client/use-badge-runtime.ts`
- Create: `packages/profiles/src/client/use-badge-assets.ts`
- Create: `packages/profiles/src/client/use-css-effect.ts`
- Create: `packages/profiles/src/client/svg-frame.ts`
- Create: `packages/profiles/src/client/browser-libs.ts`
- Create: `packages/profiles/src/client/recolor-image.ts`
- Test: `packages/profiles/src/client/client-helpers.test.ts`

**Interfaces:**
- Consumes: `startCssEffect`, `registerFrameSource`, `unregisterFrameSource` from `../effects/index.js`; globals from `../effects/types.js`; types `Jimp`, `Color` re-exported by `../../js/browser-libs.mjs` via `../browser-libs.js`.
- Produces:
  - `BadgeFrame({ children, ref?, className? }): React.ReactElement` → `<div className="github-badge …">`; `BadgePart({ side: 'left' | 'right', frameVar, children }): React.ReactElement` → `<div className="badge-{side}-part" style={{ '--frame-data': \`var(${frameVar})\` }}>`.
  - `useBadgeRuntime(): { livePreview: boolean }`; `markBadgeDone(): void`; `markBadgeFailed(error: unknown): void`.
  - `useBadgeAssets<T>(loader: () => Promise<T>): { status: 'loading' | 'ready' | 'error'; data: T | null; error: Error | null }`.
  - `useCssEffect({ targetRef, applyInitial?, onFrame }: CssEffectOptions): void`.
  - `svgDataUrl(svgText: string): string`; `setCssFrameVar(varId: string, dataUrl: string): void`.
  - `loadBrowserLibs(): Promise<{ Jimp: typeof import('../../js/browser-libs.mjs').Jimp; Color: typeof import('../../js/browser-libs.mjs').Color }>`.
  - `FrameRect { x, y, width, height }`; `recolorJimp(image, from, to, Color)`: same image instance, recolored via HSL like current garrison code; `cropToPngDataUrl(image, rect): Promise<string>` → PNG data URL.

- [ ] **Step 1: Write the failing pure-function test**

`packages/profiles/src/client/client-helpers.test.ts`:

```ts
import { describe, expect, it, vi } from 'vitest';
import { svgDataUrl, setCssFrameVar } from './svg-frame.js';
import { cropToPngDataUrl } from './recolor-image.js';
import { markBadgeDone, markBadgeFailed } from './use-badge-runtime.js';

describe('svgDataUrl', () => {
  it('percent-encodes svg markup', () => {
    expect(svgDataUrl('<svg/>')).toBe('data:image/svg+xml;charset=utf-8,%3Csvg%2F%3E');
  });
});

describe('setCssFrameVar', () => {
  it('writes the frame data url onto documentElement', () => {
    const setProperty = vi.fn();
    Object.defineProperty(globalThis, 'document', { configurable: true, value: { documentElement: { style: { setProperty } } } });
    setCssFrameVar('--left-frame-data', 'data:image/png;base64,AA');
    expect(setProperty).toHaveBeenCalledWith('--left-frame-data', 'data:image/png;base64,AA');
  });
});

describe('cropToPngDataUrl', () => {
  it('clones, crops and returns a PNG data url', async () => {
    const cropped = { getBase64: () => 'AA' };
    const image = {
      clone: vi.fn(() => image),
      crop: vi.fn(() => cropped),
      getBase64: vi.fn(() => 'BB'),
    };
    const result = await cropToPngDataUrl(image as never, { x: 1, y: 2, width: 3, height: 4 });
    expect(image.crop).toHaveBeenCalledWith({ x: 1, y: 2, w: 3, h: 4 });
    expect(result).toBe('data:image/png;base64,AA');
  });
});

describe('badge init flags', () => {
  it('sets done and failed states on window', () => {
    const w: Record<string, unknown> = {};
    Object.defineProperty(globalThis, 'window', { configurable: true, value: w });
    markBadgeDone();
    expect(w.__badgeInit).toBe('done');
    markBadgeFailed(new Error('boom'));
    expect(w.__badgeInit).toBe('failed: boom');
    expect(w.__badgeEffectFailed).toBe(true);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm --filter @badges/profiles exec vitest run src/client/client-helpers.test.ts`
Expected: FAIL — modules not found.

- [ ] **Step 3: Implement `svg-frame.ts`, `svgDataUrl` and `setCssFrameVar`**

Use `encodeURIComponent` for SVG; `document.documentElement.style.setProperty(varId, dataUrl)` for the CSS variable.

- [ ] **Step 4: Implement `browser-libs.ts` and `recolor-image.ts`**

`loadBrowserLibs` does `await import('../../js/browser-libs.mjs')`. `recolorJimp` reproduces the current garrison HSL substitution using the injected `Color`; `cropToPngDataUrl` copies `image.clone().crop({ x, y, w, h }).getBase64('image/png')`.

- [ ] **Step 5: Implement `use-badge-runtime.ts` and `use-badge-assets.ts`**

`useBadgeRuntime` sets `__badgeInit = 'loading'` once in an effect, captures `window.__badgeLivePreview === true`, and returns `{ livePreview }`. `markBadgeFailed` writes `failed: ${message}` and sets `__badgeEffectFailed = true`. `useBadgeAssets` runs its loader once on mount, tracks status/data/error, and calls `markBadgeFailed` on rejection.

- [ ] **Step 6: Implement `BadgeFrame.tsx` and `use-css-effect.ts`**

`BadgeFrame`/`BadgePart` per the Interfaces block. `useCssEffect` creates `startCssEffect({ target, applyInitial, onFrame })` in an effect, registers the frame source, and destroys/unregisters on cleanup.

- [ ] **Step 7: Run test to verify it passes**

Run: `pnpm --filter @badges/profiles exec vitest run src/client/client-helpers.test.ts`
Expected: PASS (4 tests).

- [ ] **Step 8: Check types and commit**

Run: `pnpm --filter @badges/profiles check-types`
Expected: PASS.

```bash
git add packages/profiles/src/client
git commit -m "feat(profiles): add shared client badge primitives"
```

---

### Task 3: Shared inline-bundle plugin with React

**Files:**
- Create: `packages/profiles/scripts/client-script-plugin.mjs`
- Create: `packages/profiles/src/client/__fixtures__/client-entry.tsx`
- Test: `packages/profiles/src/client-script-plugin.test.ts`
- Modify: `packages/profiles/scripts/build.mjs`
- Modify: `packages/profiles/vitest.config.mts`
- Delete: `packages/profiles/scripts/react-jsx-shim.mjs`

**Interfaces:**
- Consumes: esbuild `build`.
- Produces: `resolveClientScriptEntry(resolveDir: string, importPath: string): string` (replaces trailing `client-script.ts` with `client.tsx`, resolves against `resolveDir`); `bundleClientScript(entryPath: string, absWorkingDir: string): Promise<string>` → bundled ESM JS text. Bundle options: `bundle: true, platform: 'browser', format: 'esm', target: 'es2022', write: false, external: ['../../js/browser-libs.mjs'], define: { 'process.env.NODE_ENV': '"production"' }`.

- [ ] **Step 1: Write the failing plugin test**

`packages/profiles/src/client-script-plugin.test.ts`:

```ts
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { bundleClientScript, resolveClientScriptEntry } from '../scripts/client-script-plugin.mjs';

describe('client-script plugin', () => {
  it('resolves client-script.ts to the sibling client.tsx entry', () => {
    expect(resolveClientScriptEntry('/proj/src/mglaroute-badge', './client-script.ts'))
      .toBe('/proj/src/mglaroute-badge/client.tsx');
  });

  it('bundles React into a browser-safe ESM string', async () => {
    const entry = resolve(process.cwd(), 'src/client/__fixtures__/client-entry.tsx');
    const js = await bundleClientScript(entry, process.cwd());
    expect(js.length).toBeGreaterThan(1000);
    expect(js).not.toContain('from "react"');
    expect(js).not.toContain('process.env.NODE_ENV');
  });
});
```

Fixture `src/client/__fixtures__/client-entry.tsx`:

```tsx
import { createElement } from 'react';
export default createElement('div');
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm --filter @badges/profiles exec vitest run src/client-script-plugin.test.ts`
Expected: FAIL — module not found.

- [ ] **Step 3: Implement the shared plugin module**

Implement both exports in `scripts/client-script-plugin.mjs`; throw on esbuild failure so callers see a clear error.

- [ ] **Step 4: Wire build.mjs and vitest.config.mts to the shared plugin**

In `build.mjs`: `onResolve` uses `resolveClientScriptEntry(args.resolveDir, args.path)` for `/client-script\.ts$/`; `onLoad` uses `bundleClientScript(args.path, packageRoot)` and returns `export default ${JSON.stringify(js)};`. Remove `alias` for `react/jsx-runtime` and remove `'react-dom/server'` from the CJS build externals. In `vitest.config.mts`: replace its inline esbuild plugin with the same two helpers (keep `environment: 'node'`). Delete `scripts/react-jsx-shim.mjs`.

- [ ] **Step 5: Run test and full package tests to verify they pass**

Run: `pnpm --filter @badges/profiles exec vitest run src/client-script-plugin.test.ts`
Expected: PASS (2 tests).

Run: `pnpm --filter @badges/profiles test`
Expected: PASS or only the known old SSR assertions in the two profile tests fail — those are rewritten in Task 4.

- [ ] **Step 6: Commit**

```bash
git add packages/profiles/scripts packages/profiles/vitest.config.mts packages/profiles/src/client-script-plugin.test.ts packages/profiles/src/client/__fixtures__
git commit -m "refactor(profiles): share React-aware client bundle plugin"
```

---

### Task 4: Atomic cutover to client-only profiles

**Files:**
- Create: `packages/profiles/src/client/mount-badge.tsx`
- Create: `packages/profiles/src/mglaroute-badge/client.tsx`
- Create: `packages/profiles/src/garrison-cat-badge/client.tsx`
- Create: `packages/profiles/src/mglaroute-badge/data.ts`
- Create: `packages/profiles/src/garrison-cat-badge/data.ts`
- Modify: `packages/profiles/src/mglaroute-badge/Badge.tsx`
- Modify: `packages/profiles/src/garrison-cat-badge/Badge.tsx`
- Modify: `packages/profiles/src/effects/PostProcessContainer.tsx`
- Modify: `packages/profiles/src/index.ts`
- Delete: `packages/profiles/src/mglaroute-badge/client.ts`, `packages/profiles/src/garrison-cat-badge/client.ts`
- Test: `packages/profiles/src/mglaroute-badge.test.ts`, `packages/profiles/src/garrison-cat-badge.test.ts`, `packages/profiles/src/index.test.ts`

**Interfaces:**
- Consumes: `renderShell`, `readBadgeProps`, `BadgeFrame`, `BadgePart`, `useBadgeRuntime`, `markBadgeDone`, `markBadgeFailed`, `useBadgeAssets`, `useCssEffect`, `svgDataUrl`, `setCssFrameVar`, `loadBrowserLibs`, `recolorJimp`, `cropToPngDataUrl`; `bundleClientScript` output from Task 3.
- Produces: `mountBadge({ Badge, rootId?, propsId? }): void`; `PostProcessContainer` props extended with `onStarted?: () => void`, `onReady?: () => void`, `onError?: (error: Error) => void`; profile `data.ts` module exports as listed below.
- Why one task: `index.ts`, the bundle plugin, and both profile entries share one contract; a partial cutover leaves generated HTML invalid.

- [ ] **Step 1: Write the new profile tests (failing)**

In both `mglaroute-badge.test.ts` and `garrison-cat-badge.test.ts`, replace SSR assertions with:

```ts
expect(html.startsWith('<!doctype html><html style="width: fit-content; height: fit-content">')).toBe(true);
expect(html).toContain('<div id="badge-root"></div>');
expect(html).toContain('<script id="badge-props" type="application/json">');
expect(html).toMatch(/<body[^>]*color:\s*rgb\(255, 255, 255\)/); // use each profile's own textColor value
expect(html).toContain('\\u003c/script>'); // render once with textColor: '</script>'
```

Extra bundle assertions:

```ts
// both profiles
expect(clientScript).toContain('createRoot');
expect(clientScript).toContain('setBadgeTime');
expect(clientScript).toContain('__badgeInit');
// garrison only, in addition to the existing uAmplitude/uNoiseScale/uNoiseSpeed/jitterUniforms assertions
expect(clientScript).toContain('__jitterReady');
expect(clientScript).toContain('__jitterFailed');
expect(clientScript).toContain('font-probe');
expect(clientScript).toContain('garrison-cat-badge-frame.png');
expect(clientScript).toContain('../../js/browser-libs.mjs');
```

Keep the existing animation-manifest assertions (`['none','hue']` / `['none','jitter']`), but correct garrison's stale `fps: 24, durationMs: 2000` expectation to the manifest's actual `fps: 8, durationMs: 1000` so the rewritten suite passes; do not change the manifest. Update `index.test.ts` so registry checks no longer assume SSR-shaped markup; it must still assert both profiles exist and `renderProfile('missing')` throws.

- [ ] **Step 2: Run tests to verify they fail**

Run: `pnpm --filter @badges/profiles exec vitest run src/mglaroute-badge.test.ts src/garrison-cat-badge.test.ts src/index.test.ts`
Expected: FAIL — shell markup/bundle assertions not met.

- [ ] **Step 3: Implement `mount-badge.tsx` and the two `client.tsx` entries**

`mountBadge` reads props with `readBadgeProps`, installs `installSetBadgeTime()` and `prepareEffectPage()` synchronously, guards against a second mount, then `createRoot(document.getElementById(rootId ?? 'badge-root')!).render(createElement(Badge, props))`. Each entry is three lines: import `mountBadge`, import its `Badge`, call `mountBadge({ Badge })`.

- [ ] **Step 4: Implement `mglaroute-badge/data.ts` and rewrite its `Badge.tsx`**

`data.ts` exports `FrameColors { border, leftBg, rightBg }` and `frameCalls(colors: FrameColors): void` built from the existing `frame-data.ts` paths and `svgDataUrl`/`setCssFrameVar`. `Badge.tsx` default-exports a component taking `Values<typeof manifest>`: call `useBadgeRuntime()`, generate frames and call `markBadgeDone()` in `useEffect`, call `useCssEffect` with the `.github-badge` ref, `applyInitial` from the existing `initialHue(props.hueShift)`, and the existing hue-rotate `onFrame`. Render only `BadgeFrame` with two `BadgePart`s; no `<html>`, `<head>`, `EffectStyle`, or `EffectPageSetup`.

- [ ] **Step 5: Implement `garrison-cat-badge/data.ts` and rewrite its `Badge.tsx`**

`data.ts` exports `DEFAULT_COLOR = '#7EC17E'`, `TEXTURES_DIVISION = 4`, and `FRAME_RECTS` (left/right crop rectangles copied from current `client.ts`). `Badge.tsx` default-exports a component taking `Values<typeof manifest>`: call `useBadgeRuntime()`; use `useBadgeAssets` with a loader that `loadBrowserLibs()`, reads the frame and ears PNGs, recolors via `recolorJimp`, sets `--tex-div`, writes `--left-frame-data`/`--right-frame-data` via `cropToPngDataUrl` + `setCssFrameVar`, and returns the recolored ears data URL. Render the `<span className="font-probe">x</span>` and, when assets are ready, `PostProcessContainer` with the existing jitter shaders/uniforms and `onStarted: markBadgeDone`, `onReady: () => { window.__jitterReady = true; }`, `onError` setting `__jitterFailed` and calling `markBadgeFailed`. Inside: `.ears` with `ears-pos-${props.earsPosition}`, and two `BadgePart`s. Delete both old `client.ts` files.

- [ ] **Step 6: Extend `PostProcessContainer` with lifecycle callbacks**

Add the three optional props from Interfaces. Call `onStarted` once after `startShaderEffect` returns and `onFrame`/effect wiring is installed; attach `onReady`/`onError` to `effect.ready`. Do not await `ready` before `onStarted`. Keep existing defaults and live-preview behavior.

- [ ] **Step 7: Switch `src/index.ts` to `renderShell`**

Remove `createElement`, `renderToStaticMarkup`, and `renderDocument`; import both CSS texts and both `client-script.ts` strings. Register each profile as `{ ...manifest, render: (values) => renderShell({ title, css, script, props: values, bodyColor: values.textColor }) }`. Keep `getProfile`, `renderProfile`, and all existing re-exports.

- [ ] **Step 8: Run tests and build to verify**

Run: `pnpm --filter @badges/profiles exec vitest run src/mglaroute-badge.test.ts src/garrison-cat-badge.test.ts src/index.test.ts`
Expected: PASS.

Run: `pnpm --filter @badges/profiles build`
Expected: PASS; `dist/index.cjs` contains no `renderToStaticMarkup`.

- [ ] **Step 9: Commit**

```bash
git add packages/profiles/src
git commit -m "refactor(profiles): mount badges in browser and drop SSR"
```

---

### Task 5: Remove SSR leftovers and verify the host contract

**Files:**
- Delete: `packages/profiles/src/effects/EffectSetup.tsx`, `packages/profiles/src/effects/components.test.tsx`
- Modify: `packages/profiles/src/effects/index.ts`
- Modify: `packages/profiles/src/types.ts` (comment only if it still says SSR render helper)
- Test: `backend/test/*.e2e-spec.ts` (existing, run only)

**Interfaces:**
- Consumes: built `dist/index.cjs` and `backend/assets/js/browser-libs.mjs` from Task 4.
- Produces: package with no `react-dom/server` references in `src/`.

- [ ] **Step 1: Write the failing guard test**

Add to `src/index.test.ts`:

```ts
it('does not export SSR-only effect setup components', async () => {
  const mod = await import('./effects/index.js');
  expect(mod).not.toHaveProperty('EffectPageSetup');
  expect(mod).not.toHaveProperty('EffectStyle');
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm --filter @badges/profiles exec vitest run src/index.test.ts`
Expected: FAIL — `EffectPageSetup` and `EffectStyle` are still exported.

- [ ] **Step 3: Delete SSR-only effect components and exports**

Delete `EffectSetup.tsx` and `components.test.tsx`; remove `EffectPageSetup`, `EffectStyle`, and their prop types from `effects/index.ts`. Keep `prepareEffectPage`, `set-badge-time`, effect controllers, `PostProcessContainer`, and shader exports.

- [ ] **Step 4: Run package verification**

Run: `pnpm --filter @badges/profiles check-types && pnpm --filter @badges/profiles test && pnpm --filter @badges/profiles build`
Expected: all PASS.

- [ ] **Step 5: Run backend verification**

Run: `pnpm --filter badge-generator-backend test -- --runInBand`
Expected: PASS.

Run: `pnpm backend:test:e2e`
Expected: PASS, including `html`, `gif`, `live-canvas`, `jitter-failure`, and golden PNG comparisons. If pixel drift appears, first check inline document styles, CSS order, `.github-badge` wrapper, and `__badgeInit` timing — do not change backend assertions.

- [ ] **Step 6: Commit**

```bash
git add -A packages/profiles/src/effects packages/profiles/src/index.test.ts
git commit -m "refactor(profiles): remove SSR-only effect setup components"
```

---

## Final Verification (after all tasks)

```bash
pnpm --filter @badges/profiles check-types
pnpm --filter @badges/profiles test
pnpm --filter @badges/profiles build
pnpm --filter badge-generator-backend test -- --runInBand
pnpm backend:test:e2e
```

Expected: all pass; generated HTML contains one inline module bundle with React for the selected profile; `window.setBadgeTime` and `__badgeInit = 'done'` semantics unchanged.
