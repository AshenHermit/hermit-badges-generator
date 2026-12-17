# Crab badge sprite sheet design

> Status: approved by user in conversation. This short design supersedes the earlier GIF-decoding path.

## Intent and why

`crab-badge` authored 50 full-frame PNGs under `assets/frame_1/frames/`. The old browser path decoded `frame_left.gif`/`frame_right.gif` with `ImageDecoder`, which produced slow/uneven playback in the generated GIF. Switch to the authored PNG sequence as the single source of truth.

## Goals

- Build a vertical sprite sheet `assets/frame_1/sprite.png` (480 × 9900) from the 50 authored frames during `profiles:build`.
- Live preview animates by changing CSS sprite frame position at 24 fps.
- Generated GIF uses each authored frame PNG directly, with 24 fps display timing.
- Delete both GIF halves and the now-unused GIF decoder hook.

## Non-goals / anti-goals

- Do not re-encode the authored frames into GIF.
- Do not change non-crab profiles or generic shader effects beyond passing `sourceDataUrl` through the CSS effect controller.
- Do not hide text in generated GIFs; only hide animated frame layers when a host supplies a source PNG.

## Constraints / decisions

- Node 24.11 with `node --experimental-strip-types`; build script written in TypeScript and run by `build.mjs`.
- `Jimp` is already a dependency of `packages/profiles`.
- Authored frames are 480 × 198 RGBA and numbered `frame0001.png` … `frame0050.png`.
- Manifest idle animation returns to `fps: 24`, `durationMs: Math.round((1 / 24) * 1000 * 50)` (= 2083 ms).
- GIF encoder uses `-framerate 24`; remove the temporary `GIF_FRAMERATE = 25` workaround.
- `frame_left.gif`, `frame_right.gif`, `client/gif-frame.ts`, and its test are removed; `__badgeFrameSource` plumbing is removed if unused.

## Approaches considered

1. Keep decoding GIF halves with `ImageDecoder` — rejected: playback slow/uneven, depends on GIF centisecond quantization.
2. Use authored PNG files as separate `<img>` frames — rejected: 50 network requests and no simple atomic frame swap.
3. Pack authored frames into one vertical sprite sheet — **chosen**: one asset, deterministic frame index, cheap in-browser animation, authored frame PNGs reusable for GIF generation.

## How it works

1. `scripts/build-sprite-sheet.ts` reads `frame%04d.png` for `1..50`, validates `480 × 198` for each, composites into a `480 × (198 * 50)` PNG, and writes `sprite.png`.
2. `build.mjs` runs this TypeScript script via `node --experimental-strip-types` before copying profile assets (also on watch startup), so `backend/assets/templates/crab-badge/frame_1/sprite.png` is published.
3. `crab-badge/frame-data.ts` exports `spriteFrameIndex(timeMs, fps, frameCount)` = `Math.floor(timeMs / (1000 / fps)) % frameCount` for non-negative finite time, else 0.
4. `crab-badge/Badge.tsx` uses `useCssEffect`; in live mode it sets `--frame-index` from `spriteFrameIndex`, and in capture mode (`sourceDataUrl` supplied) it hides animated frame layers so the DOM screenshot contains only text.
5. `crab-badge/badge.css` draws the sprite as the background of the left/right parts with `background-position-y` driven by `--frame-index` (one sheet, cropped per side).
6. `BrowserRenderer.renderFrames` accepts an optional `authoredFrame(time)` callback. `GifRenderer` supplies it for the crab template by reading `backend/assets/templates/crab-badge/frame_1/frames/frame%04d.png`. Frames are inserted as `sourceDataUrl` into `setBadgeTime`.
7. `CssEffectHandle.apply` and the effect registry pass `sourceDataUrl` through to CSS `onFrame`, so the badge can react to capture mode.
8. Generated GIF timeline: 50 authored frames at 24 fps, encoded with `-framerate 24`. Default non-crab animations keep their existing timing.

## Left to builder

- Exact CSS and DOM structure for clipping the sprite into left and right frame halves.
- Exact unit tests for the sprite builder, frame-index helper, controller plumbing, renderer callback, and GIF output.
