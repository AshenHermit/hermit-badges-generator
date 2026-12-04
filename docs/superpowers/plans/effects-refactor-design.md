# Effects Library Refactor — Design

## Goals (from user requirements)

1. CSS lives in real `.css` files, never inline strings in TSX.
2. Browser logic fully typed (`.ts`), never JS-in-string. Profile bundles are built at build time.
3. `jimp`, `pixi.js`, `colorjs.io` are real pnpm deps imported as npm packages (already true).
4. The page-prep + post-processing machinery (`window.setBadgeTime`, shader readiness,
   live-preview source, PIXI app, rAF loop) becomes a **shared library** of React
   components + browser helpers.
5. The shared library is **jitter-free**: it knows nothing about jitter or the
   `jitter` slug. It only provides tools to make shader post-processing easy.
6. The **jitter effect lives only in `garrison-cat-badge`**, which uses the shared
   library and only supplies GLSL text + shader parameter values to animate.

## Current problems found

- `effects/page-prep.ts` hard-codes `slug !== 'jitter'`, owns `__shader*` state and
  `setBadgeTime`. Jitter leaks into the library.
- `effects/shader.ts` has `startLivePreview`, `startLiveShader`, `createShaderApp`
  etc., but the PIXI wiring / loop / readiness is split awkwardly and the profile
  (`garrison-cat-badge/client.ts`) still contains ~200 lines of PIXI boilerplate
  (app creation, texture, sprite, filter, rAF loop, ready/failed flags).
- `garrison-cat-badge/Badge.tsx` still builds its CSS as a template string
  (`const cssText = \`...\``) with `__textColor__` replacement — violates req #1.
- `__jitterReady` / `__jitterFailed` referenced by tests but not implemented.
- `mglaroute-badge` CSS must also be file-based (already `badge.css`; verify no inline).

## Target module layout (under `packages/profiles/src/effects/`)

Generic, jitter-agnostic:

### `types.ts`
Global `Window` surface for the effect contract:
```
interface Window {
  __badgeEffectReady: boolean;
  __badgeEffectFailed: boolean;
  __badgeEffectApply: ((t: number) => void) | null;   // set by controller once live
  __badgeLivePreview: boolean;                         // set by host bootstrap
  __liveBadgeSource: HTMLCanvasElement | null;         // live-preview source canvas
  setBadgeTime: (t: number, slug: string, sourceDataUrl?: string) => Promise<void>;
}
```

### `prepare-page.ts`
`prepareEffectPage()` — idempotent SSR-safe no-op guard; browser: initializes the
generic globals (ready=false, failed=false, apply=null, source=null). No jitter.

### `effect-controller.ts`
The heart. `startShaderEffect(config): ShaderEffectHandle`. API resolves to the
approved **"startShaderEffect(config) + uniform updaters"** shape: the lib applies
`onFrame` (profile updates its own uniforms), then calls `filter.apply`, whereas
`apply(timeMs)` is the direct host-driven path that also runs `onFrame` without the
continuous rAF loop.


```
type ShaderUniformValue = number | [number, number] | [number, number, number, number];

type ShaderEffectConfig = {
  /** Element to mirror. */
  target: HTMLElement;
  vertex: string;
  fragment: string;
  /** Initial uniform values. Values marked fromTime are overwritten each apply. */
  uniforms?: Record<string, ShaderUniformValue>;
  /**
   * Called once per applied frame BEFORE render. Receives normalized time (s)
   * and the uniform bag so the profile can animate its own params.
   */
  onFrame?: (timeSeconds: number) => void;
  /** Live preview echo canvas captured into __liveBadgeSource. */
  livePreview?: boolean;
};

type ShaderEffectHandle = {
  readonly ready: Promise<void>;
  apply(timeMs: number): void;   // PIXI render at given time
  destroy(): void;
};
```

Controller responsibilities (all generic):
- Create PIXI app sized to target CSS box × DPR (reuse `createShaderApp`).
- Render the live-preview source canvas via `startLivePreview` (the
  `drawElementImage` capture) and store it in `__liveBadgeSource`.
- Build texture + sprite + `Filter` from `vertex`/`fragment` + uniforms.
- Install `window.__badgeEffectApply` so `setBadgeTime` can drive frames.
- Toggle `__badgeEffectReady` / `__badgeEffectFailed`, resolve/reject internal
  promise; swallow render errors without crashing (matches jitter-failure spec).
- Provide a `tick()` for continuous rAF mode (continuous preview).

### `set-badge-time.ts`
`installSetBadgeTime()` — sets `window.setBadgeTime(t, slug, sourceDataUrl)`:
- In live-preview mode: force the source canvas ready, paint it, then apply.
- In capture mode: decode `sourceDataUrl` (PNG data URL) into the source canvas
  first; if decode fails mark failed and reject.
- Then call `window.__badgeEffectApply(t)` if present.
- Slug is passed through but **not interpreted** (profile-agnostic).

### `ShaderBadge.tsx` (React)
- `EffectPageSetup({ script })` — injects the bundled client module script
  (built from profile `client.ts`).
- `EffectStyle({ href | css })` — emits stylesheet (see CSS section).

### `index.ts`
Re-export the public surface.

## Garrison-cat-badge (only jitter lives here)

### `shaders.ts`
Export `jitterVertex` and `jitterFragment` as string constants (this is GLSL data,
acceptable as text; it is shader source, not app logic). Fragment declares
`uniform float uTime; uniform float uAmp;` and displaces `uv.x` by
`sin(uv.y * uFreq + uTime) * uAmp`.

### `client.ts`
```
import { startShaderEffect } from '../effects/index.js';
import { installSetBadgeTime } from '../effects/set-badge-time.js';
import { jitterVertex, jitterFragment } from './shaders.js';

const badge = document.querySelector('.github-badge');
const handle = startShaderEffect({
  target: badge,
  vertex: jitterVertex,
  fragment: jitterFragment,
  uniforms: { uAmp: 0.01, uFreq: 10, uTime: 0 },
  onFrame: (t) => { /* set uTime = t if desired */ },
});
installSetBadgeTime();          // generic host hook
handle.ready.then(() => window.__jitterReady = true)
             .catch(() => window.__jitterFailed = true);
```
`__jitterReady` / `__jitterFailed` are **profile-owned** back-compat flags set by
this file only — the library does not know them.

Plus `change_color` (Jimp/colorjs recolor) stays here — it is profile-specific.

### `Badge.tsx`
- Import `import css from './badge.css'` (build plugin returns text — see below).
- `badge.css` is **fully static**: no `__textColor__` token. Text color is applied
  via inline style on `<body style={{ color: props.textColor }}>`.
- Render `<EffectStyle css={css} />`.
- No CSS template string in TSX.

## CSS pipeline

Build plugin (extend existing in `scripts/build.mjs`):
- `.css` import → exports the file text (raw string). Already declared in
  `css-module.d.ts`.
- CSS source of truth is `badge.css` (fully static). Per-render values (colors)
  move to inline styles / CSS custom properties set from TSX, never by mutating
  the CSS text.

Both `garrison-cat-badge` and `mglaroute-badge` must render CSS from their
`badge.css` file with no tokens. No inline `<style>` with a hand-written template string.

## Testing

- Rewrite `garrison-cat-badge.test.ts` for the new library API (no `as any`
  internals, honest assertions):
  - SSR renders expected DOM (left/right text, ears, class names).
  - CSS comes from `badge.css` (contains `.badge-left-part` etc., no `__textColor__`).
  - Bundled/inlined script contains the jitter shader calls (`startShaderEffect`,
    `uTime`, `change_color`) — proving logic is in TS, not strings.
- Keep `mglaroute-badge.test.ts` green.
- Add `effects.test.ts` smoke: `prepareEffectPage` sets generic globals; library
  exports contain no `jitter` token (grep-style assertion satisfies req #5).

## Out of scope
- Legacy `backend/test/*.e2e-spec.ts` (depend on a removed Next build; not wired
  into jest roots). Leave untouched; note in summary.
