# Live DOM canvas badge preview — design

Date: 2026-12-01
Status: proposed (awaiting approval)

## Goal

When `WATCH=1`, the iframe preview for `garrison-cat-badge` must show the jitter shader live and must react to DOM/CSS edits made in devtools. Refresh cadence ~500 ms is acceptable; shader animation itself stays smooth via rAF.

## Evidence from spike

- Bundled Chromium 159 exposes `CanvasRenderingContext2D.drawElementImage`.
- Working API shape:
  - canvas: `content="drawable"` (legacy `layoutsubtree` also set)
  - drawn element: `drawable`, must be a descendant of that canvas
  - draw inside `canvas.onpaint`, call `canvas.requestPaint()`
  - pass explicit `offsetWidth`/`offsetHeight`
- Real `.github-badge` drawn into such canvas matches the static Playwright screenshot: grayscale MAE `5.2` (previous SVG-rasterization path was `48.97`). No text wrap, no crop.
- Changing badge text in-page caused a second paint and a different canvas image.

## Scope

- Only `garrison-cat-badge`, only `animation=jitter`, only when backend `WATCH=1`.
- Static `animation=none` path and GIF rendering path stay byte-for-byte unchanged.
- No new public query parameter. WATCH is server-side env, already used to bypass caches.

## Design

### Backend

- `GenerationService.generateHtml()` already appends the animation `tick()` script for animated profiles.
- When `isWatchMode()` is true and the selected profile is `jitter`, inject an additional small bootstrap before that script:
  - sets `window.__badgeLivePreview = true`.
- No query-parser change. The reserved `_` cache-buster stays the only extra query key.

### Template (`backend/assets/templates/garrison-cat-badge/template.html`)

Add a live-preview initializer alongside existing `initJitter()`:

1. Gate: run only if `window.__badgeLivePreview === true` and `drawElementImage` exists.
2. Wait for `document.fonts.ready` and for the ears image to be assigned by the existing module code.
3. Wrap `.github-badge` in a `<canvas content="drawable" layoutsubtree drawable-source>`:
   - preserve original position in DOM;
   - size backing store from `devicePixelContentBoxSize`/DPR;
   - add `drawable` to `.github-badge`.
4. Set `canvas.onpaint`:
   - `ctx.reset()`;
   - scale by DPR;
   - `ctx.drawElementImage(badge, 0, 0, badge.offsetWidth, badge.offsetHeight)`;
   - on error, retry via `requestAnimationFrame(() => canvas.requestPaint())`.
5. Refresh source from live DOM every ~500 ms with `setInterval(() => canvas.requestPaint(), 500)`.
6. Reuse existing Pixi setup and fragment shader:
   - create Pixi app on a separate visible canvas overlaying the source canvas;
   - use `PIXI.Texture.from(sourceCanvas)` and the existing jitter filter;
   - rAF loop writes `uTime` and renders.
7. `setBadgeTime(t, 'jitter')` routes to the live initializer instead of requiring `sourceDataUrl`. GIF calls keep passing `sourceDataUrl` and keep the existing `initJitter()` path.
8. Fallback: if the API or Pixi fails, leave the plain DOM visible and log one warning in watch mode.

### Why separate canvases

`drawElementImage` can only draw into the nearest ancestor canvas and needs a 2D context. Pixi needs WebGL on its own canvas. One canvas cannot provide both cleanly, so source canvas holds live DOM pixels and Pixi canvas displays the filtered result.

### Accessibility/interaction

This is dev-preview only. The source canvas children remain in the accessibility tree but are not painted directly. Pixi canvas is decorative overlay. Production/GIF path untouched.

## Risks

- Experimental Chromium API; fallback required.
- Devtools style edits that change box size need ResizeObserver to resize both canvases.
- Cross-origin iframes inside the badge would be blank; current template has none.
- WATCH env is read at backend start; restart needed after changing it.

## Tests

- Unit: `GenerationService.generateHtml` injects live bootstrap only with `WATCH=1` + jitter; no injection for `animation=none` or WATCH off.
- E2E: with WATCH on, load html endpoint in Playwright, assert source canvas + visible Pixi canvas, no init errors, DOM text edit reflected in next source repaint.
- Existing golden PNG tests, GIF frame tests and unit suite must remain green.
