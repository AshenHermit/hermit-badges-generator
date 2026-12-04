# Effects Library Refactor Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a jitter-free shared effects library (React components + typed browser helpers) and reduce `garrison-cat-badge` to supplying GLSL text plus shader parameters, while moving both profiles' CSS into static `.css` files.

**Architecture:** A generic `startShaderEffect(config)` controller owns PIXI app creation, DPR sizing, the live-preview source canvas (`window.__liveBadgeSource`), texture/sprite/filter wiring, the render loop, and readiness/failure flags. It knows nothing about jitter. Profiles pass shader text + a `uniforms` record + an `onFrame` callback that mutates their own uniforms. A small `installSetBadgeTime()` sets the generic `window.setBadgeTime(t, slug, sourceDataUrl)` host hook. Profile `client.ts` files are real TypeScript bundled at build time by the existing esbuild plugin; profile `Badge.tsx` render CSS from `badge.css` with per-render colors passed as inline styles.

**Tech Stack:** TypeScript, React 19 (SSR via `renderToStaticMarkup`), Vite (dev), esbuild (build), vitest, PIXI.js 8, Jimp 1, colorjs.io 0.7.

**Spec:** `docs/superpowers/plans/effects-refactor-design.md`

## Global Constraints

- CSS must live in `.css` files imported as text (`import css from './badge.css'`). No CSS template-string literals in `.tsx`.
- No JavaScript logic in strings. Browser behavior lives in `.ts`/`.tsx` bundled at build time.
- `jimp`, `pixi.js`, `colorjs.io` are real pnpm dependencies imported as npm packages.
- The shared library (`packages/profiles/src/effects/`) must contain **zero** occurrences of the token `jitter` (case-insensitive) in non-test source.
- The jitter effect (shaders, recolor, parameter animation) lives only in `packages/profiles/src/garrison-cat-badge/`.
- `badge.css` files are fully static (no `__textColor__` token); colors are applied via inline styles.
- Preserve existing public exports of `packages/profiles/src/index.ts` used by the backend (`profiles`, `getProfile`, `renderProfile`, `defineProfile`, `scriptJson`, `Values`, etc.).
- Keep the existing esbuild client-script plugin + `client-script.ts` stub mechanism.

## Review Focus

- Source-canvas readiness: `setBadgeTime` called before the client module finishes loading must not throw or hang; it resolves once ready.
- Capture-mode input: `sourceDataUrl` is an optional PNG data URL; when present it must be decoded into the source canvas before shading, when absent the live preview is used.
- Render failure: a `filter.apply`/render throw must reject the ready promise and set the failure flag, never emit an uncaught error.
- CSS token leakage: rendered HTML must not contain `__textColor__` or `{{` placeholders.
- Slug transparency: the library must apply the effect for any slug string without special-casing.

---

### Task 1: Generic effects types + page prep

**Files:**
- Create: `packages/profiles/src/effects/types.ts` (replace existing content)
- Create: `packages/profiles/src/effects/prepare-page.ts`
- Delete: `packages/profiles/src/effects/page-prep.ts`

**Interfaces:**
- Consumes: nothing.
- Produces:
  - `interface Window` augmented with `__badgeEffectReady: boolean`, `__badgeEffectFailed: boolean`, `__badgeEffectApply: ((t: number) => void) | null`, `__badgeLivePreview: boolean`, `__liveBadgeSource: HTMLCanvasElement | null`, `setBadgeTime: (t: number, slug: string, sourceDataUrl?: string) => Promise<void>`.
  - `export function prepareEffectPage(): void` — initializes the generic globals (idempotent; in non-browser it is a no-op guard).

- [ ] **Step 1: Write the failing test** — create `packages/profiles/src/effects/prepare-page.test.ts`:

```ts
import { describe, expect, it, vi } from 'vitest';

describe('prepareEffectPage', () => {
  it('initializes generic effect globals on window', async () => {
    vi.stubGlobal('window', {} as Window & typeof globalThis);
    const { prepareEffectPage } = await import('./prepare-page.js');
    prepareEffectPage();
    const w = window as unknown as Record<string, unknown>;
    expect(w.__badgeEffectReady).toBe(false);
    expect(w.__badgeEffectFailed).toBe(false);
    expect(w.__badgeEffectApply).toBeNull();
    expect(w.__liveBadgeSource).toBeNull();
  });
});
```

- [ ] **Step 2: Run test to verify it fails** — `pnpm --filter @badges/profiles test -- run src/effects/prepare-page.test.ts` → FAIL (module not found).

- [ ] **Step 3: Implement** `types.ts` (Window augmentation as in Interfaces) and `prepare-page.ts`:

```ts
import './types.js';

export function prepareEffectPage(): void {
  if (typeof window === 'undefined') return;
  window.__badgeEffectReady = false;
  window.__badgeEffectFailed = false;
  window.__badgeEffectApply = null;
  window.__badgeLivePreview = false;
  window.__liveBadgeSource = null;
}
```

- [ ] **Step 4: Run test to verify it passes** — same command → PASS. Also run `rg -i jitter packages/profiles/src/effects/prepare-page.ts packages/profiles/src/effects/types.ts` → no matches.

- [ ] **Step 5: Commit** — `git add packages/profiles/src/effects/types.ts packages/profiles/src/effects/prepare-page.ts packages/profiles/src/effects/prepare-page.test.ts && git commit -m "feat(effects): generic page-prep contract"` (include deletion of `page-prep.ts` in Task 4's commit where its dependents are removed, or add here; either is fine).

---

### Task 2: Shader primitives (jitter-free)

**Files:**
- Create: `packages/profiles/src/effects/shader-primitives.ts` (replace `shader.ts`)

**Interfaces:**
- Consumes: `../../js/browser-libs.mjs` (exports `PIXI`), `./types.js`.
- Produces:
  - `export const defaultVertex: string`, `export const defaultFragment: string`
  - `export function createShaderApp(width: number, height: number): PIXI.Application`
  - `export function createShaderFilter(vertex: string, fragment: string, uniforms?: Record<string, unknown>): PIXI.Filter`
  - `export function startLivePreview(badge: HTMLElement): HTMLCanvasElement | null` — creates the offscreen capture canvas using the `drawElementImage` API, stores it in `__liveBadgeSource`, mirrors the badge, and returns it.
  - `export type ShaderUniformValue = number | [number, number] | [number, number, number, number]`

- [ ] **Step 1: Write the failing test** — create `packages/profiles/src/effects/shader-primitives.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = dirname(fileURLToPath(import.meta.url));

describe('effects library is jitter-free', () => {
  for (const file of ['prepare-page.ts', 'shader-primitives.ts', 'effect-controller.ts', 'set-badge-time.ts', 'index.ts', 'types.ts']) {
    it(`${file} does not mention jitter`, () => {
      const text = readFileSync(resolve(dir, file), 'utf8');
      expect(/jitter/i.test(text)).toBe(false);
    });
  }
});
```

- [ ] **Step 2: Run test to verify it fails** — `pnpm --filter @badges/profiles test -- run src/effects/shader-primitives.test.ts` → FAIL (ENOENT for `effect-controller.ts` etc.).

- [ ] **Step 3: Implement** `shader-primitives.ts` by moving the PIXI helpers out of the old `shader.ts` (defaults, `createShaderApp`, `createShaderFilter`, `startLivePreview`). `startLivePreview` keeps the current `drawElementImage` logic and sets `window.__liveBadgeSource`. Import `* as PIXI from 'pixi.js'` (real npm import) — do not import from `browser-libs.mjs` here so the lib is reusable; the profile client bundles PIXI once.

- [ ] **Step 4: Run test to verify it passes** — same command → PASS.

- [ ] **Step 5: Commit** — `git commit -m "feat(effects): generic shader primitives"`.

---

### Task 3: Effect controller (`startShaderEffect`)

**Files:**
- Create: `packages/profiles/src/effects/effect-controller.ts`

**Interfaces:**
- Consumes: `createShaderApp`, `createShaderFilter`, `startLivePreview`, `ShaderUniformValue`, `defaultVertex` from Task 2; `./types.js`.
- Produces:

```ts
export type ShaderEffectConfig = {
  target: HTMLElement;
  vertex?: string;
  fragment: string;
  uniforms?: Record<string, ShaderUniformValue>;
  livePreview?: boolean;
  onFrame?: (timeSeconds: number, uniforms: Record<string, ShaderUniformValue>) => void;
};

export type ShaderEffectHandle = {
  readonly ready: Promise<void>;
  apply(timeMs: number): void;
  destroy(): void;
};

export function startShaderEffect(config: ShaderEffectConfig): ShaderEffectHandle;
```

Behavior: create PIXI app sized to `target` box × DPR; if `livePreview`, call `startLivePreview(target)` and use `__liveBadgeSource` as texture source, else use the passed-in source; build filter from `fragment` (+ `vertex ?? defaultVertex`) and `uniforms`; on `apply(timeMs)`: convert to seconds, call `onFrame(seconds, uniforms)`, copy `uniforms` onto the filter, `app.render()` inside try/catch (reject `ready` + set `__badgeEffectFailed` on first throw); assign `window.__badgeEffectApply = (t) => handle.apply(t)`; on success resolve `ready` and set `__badgeEffectReady = true`.

- [ ] **Step 1: Write the failing test** — create `packages/profiles/src/effects/effect-controller.test.ts` with a fake PIXI (vitest `vi.mock('pixi.js', ...)`) and a fake canvas target. Assert: `startShaderEffect` returns a handle with `ready` resolving, `apply(500)` calls `onFrame` with `0.5` seconds, and `window.__badgeEffectApply` is set. Also assert a filter that throws on render causes `ready` to reject and `__badgeEffectFailed === true`.

- [ ] **Step 2: Run test to verify it fails** — `pnpm --filter @badges/profiles test -- run src/effects/effect-controller.test.ts` → FAIL (module not found).

- [ ] **Step 3: Implement** `effect-controller.ts` per Interfaces/Behavior.

- [ ] **Step 4: Run test to verify it passes** — same command → PASS; re-run the jitter-free assertion test from Task 2 → PASS.

- [ ] **Step 5: Commit** — `git commit -m "feat(effects): startShaderEffect controller"`.

---

### Task 4: `installSetBadgeTime` host hook

**Files:**
- Create: `packages/profiles/src/effects/set-badge-time.ts`
- Delete: `packages/profiles/src/effects/page-prep.ts` (if not already), `packages/profiles/src/effects/shader.ts` (if not already).

**Interfaces:**
- Consumes: `./types.js`.
- Produces: `export function installSetBadgeTime(): void`.

Behavior: set `window.setBadgeTime = async (t, _slug, sourceDataUrl)`:
1. If `__badgeEffectFailed` → reject `new Error('badge effect failed')`.
2. If `sourceDataUrl` and `__liveBadgeSource` exists → draw the decoded image onto the source canvas context, scaled to canvas size (async `Image.decode`), on failure set `__badgeEffectFailed` + reject.
3. If `__badgeEffectApply` → call it with `t` (already rejects propagate).
4. `_slug` is ignored (opaque passthrough).

- [ ] **Step 1: Write the failing test** — `packages/profiles/src/effects/set-badge-time.test.ts` (vitest, `vi.stubGlobal('window', ...)`): with `__badgeEffectApply` set, calling `setBadgeTime(250, 'anything')` invokes it with `250`; with `__badgeEffectFailed = true`, the call rejects. Add a slug-transparency case: `'whatever-slug'` still applies.
- [ ] **Step 2: Run test to verify it fails** — module not found.
- [ ] **Step 3: Implement** `set-badge-time.ts`.
- [ ] **Step 4: Run test to verify it passes** — PASS; jitter-free assertion still PASS.
- [ ] **Step 5: Commit** — `git commit -m "feat(effects): generic setBadgeTime hook"`.

---

### Task 5: React effect components + barrel export + CSS text plugin

**Files:**
- Create: `packages/profiles/src/effects/EffectSetup.tsx`
- Create: `packages/profiles/src/effects/index.ts`
- Delete: `packages/profiles/src/effects/ShaderBadge.tsx`
- Modify: `packages/profiles/scripts/build.mjs` (ensure `.css` + `.ts`/`.tsx` loader config already present; no JS-in-string)

**Interfaces:**
- Consumes: nothing from React SSR beyond `react`.
- Produces:
  - `export function EffectPageSetup({ script }: { script: string })` — renders `<script type="module" dangerouslySetInnerHTML={{ __html: script }} />`.
  - `export function EffectStyle({ css }: { css: string })` — renders `<style>{css}</style>` with the css string coming from a `.css` import.
  - `effects/index.ts` re-exports: `prepareEffectPage`, `startShaderEffect`, `ShaderEffectHandle`, `ShaderEffectConfig`, `installSetBadgeTime`, `EffectPageSetup`, `EffectStyle`, `ShaderUniformValue`.

- [ ] **Step 1: Write the failing test** — `packages/profiles/src/effects/components.test.tsx` (ensure vitest include covers `.tsx`; update `vitest.config.mts` `include` to `['src/**/*.test.ts','src/**/*.test.tsx']`): render `EffectPageSetup` with `script="console.log(1)"` via `renderToStaticMarkup` → contains `<script type="module">`; render `EffectStyle` with `css="body{color:red}"` → contains `<style>body{color:red}</style>`. Assert `effects/index.ts` imports resolve.
- [ ] **Step 2: Run test to verify it fails** — module not found.
- [ ] **Step 3: Implement** the components and barrel; confirm `build.mjs` has `loader: { '.css': 'text' }` (already present).
- [ ] **Step 4: Run test to verify it passes** — PASS.
- [ ] **Step 5: Commit** — `git commit -m "feat(effects): react setup components and barrel"`.

---

### Task 6: garrison-cat-badge — shaders module

**Files:**
- Create: `packages/profiles/src/garrison-cat-badge/shaders.ts`

**Interfaces:**
- Produces: `export const jitterVertex: string`, `export const jitterFragment: string`, `export const defaultUniforms: { uAmp: number; uFreq: number; uTime: number }`.

Fragment shader:

```glsl
varying vec2 vTextureCoord;
uniform sampler2D uSampler;
uniform float uTime;
uniform float uAmp;
uniform float uFreq;
void main(void) {
  vec2 uv = vTextureCoord;
  uv.x += sin(uv.y * uFreq + uTime) * uAmp;
  gl_FragColor = texture2D(uSampler, uv);
}
```

- [ ] **Step 1: Test** — `shaders.test.ts`: `expect(jitterFragment).toContain('uAmp')` and `expect(jitterFragment).toContain('uFreq')`.
- [ ] **Step 2: Run → fail.**
- [ ] **Step 3: Implement** `shaders.ts`.
- [ ] **Step 4: Run → pass.**
- [ ] **Step 5: Commit.**

---

### Task 7: garrison-cat-badge — client + Badge + CSS

**Files:**
- Modify: `packages/profiles/src/garrison-cat-badge/client.ts` (full rewrite onto `startShaderEffect` + `installSetBadgeTime`; keep `change_color`, `generateFramePartData`, config bootstrap; set `window.__jitterReady`/`__jitterFailed` from handle.ready)
- Modify: `packages/profiles/src/garrison-cat-badge/Badge.tsx` (import `./badge.css`, render `<EffectStyle css={css} />` and `<EffectPageSetup script={clientScript} />`, `<body style={{ color: props.textColor }}>`, no `cssText`)
- Modify: `packages/profiles/src/garrison-cat-badge/badge.css` (remove `__textColor__` → `color: inherit` or omit; color via body inline style)

**Interfaces:**
- Consumes: `startShaderEffect`, `installSetBadgeTime`, `EffectPageSetup`, `EffectStyle` from `../effects/index.js` (Tasks 3–5); `jitterVertex`, `jitterFragment`, `defaultUniforms` from `./shaders.js` (Task 6); `Jimp`, `Color` from `../../js/browser-libs.mjs`.

- [ ] **Step 1: Update the failing test** `packages/profiles/src/garrison-cat-badge.test.ts`:
  - SSR contains `.badge-left-part` and `.badge-right-part` and does NOT contain `__textColor__`.
  - Inlined script (via `clientScript`) contains `startShaderEffect`, `uAmp`, `uFreq`, `change_color`, and sets `__jitterReady`.
  - `scriptJson` escaping test stays.
  - Manifest timing test stays.
- [ ] **Step 2: Run → fail** (old client still PIXI-boilerplate / Badge inline CSS).
- [ ] **Step 3: Implement** client + Badge + css.
- [ ] **Step 4: Run `pnpm --filter @badges/profiles test` → all pass.**
- [ ] **Step 5: Commit.**

---

### Task 8: mglaroute-badge — CSS file rendering

**Files:**
- Modify: `packages/profiles/src/mglaroute-badge/Badge.tsx` (import `./badge.css`, `<EffectStyle css={css} />`, `EffectPageSetup`, `<body style={{ color: props.textColor }}>`, remove `cssText`)
- Modify: `packages/profiles/src/mglaroute-badge/badge.css` (remove `__textColor__`)
- Modify: `packages/profiles/src/mglaroute-badge.test.ts` (assert no `__textColor__`, still contains `color: rgb(255, 255, 255);` via inline style)

**Interfaces:** consumes `EffectStyle`, `EffectPageSetup` from `../effects/index.js`.

- [ ] **Step 1: Update the failing test** — assert no `__textColor__`, body carries `color: rgb(255, 255, 255)` (React inline style renders `color:rgb(255, 255, 255)` — adjust expectation to match React's serialization, verify by running).
- [ ] **Step 2: Run → fail.**
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run → pass.**
- [ ] **Step 5: Commit.**

---

### Task 9: Remove dead code + full verification

**Files:**
- Delete: `packages/profiles/src/effects/page-prep.ts`, `packages/profiles/src/effects/shader.ts`, `packages/profiles/src/effects/ShaderBadge.tsx` (if still present).
- Verify: `packages/profiles/src/index.ts` exports unchanged.

- [ ] **Step 1: `rg -i jitter packages/profiles/src/effects` → zero matches.**
- [ ] **Step 2: `pnpm --filter @badges/profiles build` → success; emit `backend/assets/js/browser-libs.mjs`.**
- [ ] **Step 3: `pnpm --filter @badges/profiles test` → all pass.**
- [ ] **Step 4: Inspect rendered garrison + mglaroute HTML: no `__textColor__`, no `{{`, contains expected classes and inline `color`.**
- [ ] **Step 5: Commit** — `git commit -m "refactor(effects): drop superseded jitter-coupled modules"`.
