# Crab Badge Sprite Sheet Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace crab-badge GIF decoding with an authored-frame sprite sheet for live preview and direct authored PNG frame input for GIF generation, back at 24 fps.

**Architecture:** A TypeScript build script packs the 50 authored PNGs into one vertical sprite sheet. `frame-data.ts` computes the frame index from time; `Badge.tsx` sets a CSS variable used by `badge.css` to crop left/right halves. For generation, `GifRenderer` feeds authored frame PNGs through a new `BrowserRenderer.renderFrames` callback.

**Tech Stack:** TypeScript/Node 24 `--experimental-strip-types`, Jimp, React, esbuild, NestJS, Playwright, ffmpeg.

**Spec:** `docs/superpowers/specs/2026-12-06-crab-sprite-sheet-design.md`

## Global Constraints

- Authored frames are `packages/profiles/src/crab-badge/assets/frame_1/frames/frame0001.png` through `frame0050.png`, each 480 × 198 RGBA.
- Node 24.11; run TypeScript scripts with `--experimental-strip-types`.
- Do not break other profiles. Run `pnpm --dir packages/profiles test`, `pnpm --dir packages/profiles check-types`, `pnpm --dir backend test`, `pnpm --dir backend build`, `pnpm --dir backend test:e2e`.
- `crab-badge` idle animation uses `fps: 24` and `durationMs: Math.round((1 / 24) * 1000 * 50)`.
- Delete `frame_left.gif`, `frame_right.gif`, and `client/gif-frame.ts` with its test.
- Vitest includes only `src/**/*.test.ts(x)` from `packages/profiles`; script verification is a Node command or a test under `src/`.

## Review Focus

- Live preview: no host source → sprite animates; text remains centered and visible.
- Capture mode: host source present → animated frame layers hidden; screenshot contains text only.
- Build: missing/mismatched authored frame → build fails loudly.
- GIF generation: each authored frame PNG is used exactly once; final GIF has 50 frames and 24 fps display timing.
- Generic CSS effects: `sourceDataUrl` reaches `onFrame` without breaking shader profiles.

---

### Task 1: Build sprite sheet from authored frames

**Files:**
- Create: `packages/profiles/scripts/build-sprite-sheet.ts`
- Modify: `packages/profiles/scripts/build.mjs`

**Interfaces:**
- Produces: `buildSpriteSheet(root = packageRoot)` callable from `build.mjs`; writes `packages/profiles/src/crab-badge/assets/frame_1/sprite.png`.

- [ ] **Step 1: Define expected script behavior via a failing check**
  Run Node strip-types import of `packages/profiles/scripts/build-sprite-sheet.ts`; expected failure because module does not exist.

- [ ] **Step 2: Verify failure**
  Command: `node --experimental-strip-types -e "import('./packages/profiles/scripts/build-sprite-sheet.ts')"`
  Expected: ERR_MODULE_NOT_FOUND.

- [ ] **Step 3: Implement the script**
  Implement `buildSpriteSheet(root = packageRoot)` reading `1..50`, validating dimensions and count, compositing with Jimp, writing `sprite.png` atomically. Wire into `build.mjs` before `copyProfileAssets()` and on watch startup using `execFileSync(process.execPath, ['--experimental-strip-types', scriptPath], { cwd: packageRoot, stdio: 'inherit' })`.

- [ ] **Step 4: Run verification**
  Run: `pnpm profiles:build`
  Expected: build succeeds; `backend/assets/templates/crab-badge/frame_1/sprite.png` exists with dimensions 480 × 9900.

- [ ] **Step 5: Commit**
  Commit only this task's files.

### Task 2: Animate crab badge from sprite

**Files:**
- Modify: `packages/profiles/src/crab-badge/frame-data.ts`, `frame-data.test.ts`, `Badge.tsx`, `badge.css`, `manifest.ts`
- Delete: `packages/profiles/src/client/gif-frame.ts`, `gif-frame.test.ts`, `packages/profiles/src/crab-badge/assets/frame_1/frame_left.gif`, `frame_right.gif`
- Test: `packages/profiles/src/crab-badge/Badge.test.tsx` (new)

**Interfaces:**
- Consumes: `sprite.png` from Task 1; `sourceDataUrl` from `useCssEffect` callback.
- Produces: `spriteFrameIndex(timeMs, fps, frameCount): number`; `applyFrameData(root, { index, source? })` setting `--frame-index` and optional `--badge-source`.

- [ ] **Step 1: Write failing tests**
  Update `frame-data.test.ts` for `spriteFrameIndex` and new `applyFrameData`. Add `Badge.test.tsx` asserting live mode sets `--frame-index` and capture mode sets source/hides animated frames.

- [ ] **Step 2: Run to verify failure**
  Run: `pnpm --dir packages/profiles test -- src/crab-badge/frame-data.test.ts src/crab-badge/Badge.test.tsx`
  Expected: FAIL because helpers/components do not yet expose the new API.

- [ ] **Step 3: Implement**
  Replace GIF decoding in `Badge.tsx` with `spriteFrameIndex` driven by manifest `fps`. Update `badge.css` to use background sprite with `background-position-y` driven by `--frame-index` and clip halves. Set `manifest.ts` idle fps back to 24. Delete unused GIF assets/modules.

- [ ] **Step 4: Run tests and type check**
  Run: `pnpm --dir packages/profiles test && pnpm --dir packages/profiles check-types`
  Expected: all pass; no references to `gif-frame` or GIF halves remain.

- [ ] **Step 5: Commit**
  Commit only this task's files.

### Task 3: Pass capture source to CSS effects and feed authored GIF frames

**Files:**
- Modify: `packages/profiles/src/effects/css-controller.ts`, `registry.ts`, `types.ts`, `set-badge-time.ts`, tests
- Modify: `backend/src/rendering/browser-renderer.ts`, `browser-renderer.spec.ts`
- Modify: `backend/src/rendering/gif-renderer.ts`, `gif-renderer.spec.ts`
- Test: `backend/test/gif.e2e-spec.ts`

**Interfaces:**
- Consumes: authored PNG assets copied to `backend/assets/templates/crab-badge/frame_1/frames/`; `--badge-source` capture mode from Task 2.
- Produces: `BrowserRenderer.renderFrames({ authoredFrame?: (time:number) => Promise<Buffer|undefined> })`; `CssEffectHandle.apply(timeMs, sourceDataUrl?)`.

- [ ] **Step 1: Write failing tests**
  Update CSS controller/registry/set-badge-time tests so `sourceDataUrl` reaches CSS `onFrame`; update browser-renderer spec for `authoredFrame`; update gif-renderer spec to expect crab frames, `-framerate 24`, and authored-frame callback.

- [ ] **Step 2: Run to verify failure**
  Run: `pnpm --dir packages/profiles test -- src/effects && pnpm --dir backend test -- gif-renderer.spec.ts browser-renderer.spec.ts`
  Expected: FAIL because APIs are not implemented.

- [ ] **Step 3: Implement**
  Pass `sourceDataUrl` through CSS effect handle/apply and registry. Add `authoredFrame` callback to `renderFrames`; when present, use its PNG as source data URL and skip DOM-source capture. Remove `__badgeFrameSource` from `set-badge-time.ts` and `types.ts`. In `GifRenderer`, remove `GIF_FRAMERATE = 25` override and restore `-framerate 24`; for the crab template supply an `authoredFrame` callback reading authored frame PNGs indexed by `round(time/(1000/fps)) + 1`.

- [ ] **Step 4: Run full verification**
  Run: `pnpm --dir packages/profiles test && pnpm --dir packages/profiles check-types && pnpm --dir backend test && pnpm --dir backend build && pnpm --dir backend test:e2e -- gif.e2e-spec.ts`
  Expected: all pass; generated crab GIF has 50 frames and 24 fps display timing.

- [ ] **Step 5: Commit**
  Commit only this task's files.
