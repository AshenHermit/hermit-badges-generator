# badge-generator

NestJS service that renders frame-based badges to PNG, WebP or animated GIF. Each template lives in `assets/templates/<id>/` with a `template.html` (HTML/CSS/JS, inline SVG frame) and a `manifest.json` that declares the query variables the template accepts. Rendering uses headless Chromium through `playwright-core`, which loads the template locally via `file://` and screenshots the badge element. `sharp` then resizes that screenshot to the requested height and encodes PNG or WebP; animated GIFs are assembled from captured frames with `ffmpeg`. No network fetch is performed; the font is a local asset.

## Requirements

- Node.js 20.9.0+ (required by the pinned `sharp@0.35.5`)
- npm
- Playwright Chromium installed locally (`playwright-core@1.65.1` resolves it at runtime via `chromium.executablePath()`; the path is not hardcoded)
- ffmpeg on `PATH` for GIF and animated WebP output (or set `FFMPEG_PATH` to the binary); not needed for PNG or static WebP only

## Install

```bash
npm install
```

## Templates and manifest

`assets/templates/<id>/` holds the compiled profile module (`manifest.ts` + `Badge.tsx` + assets) published by the `@badges/profiles` workspace package. Variables are declared in `manifest.ts` via `defineProfile`; there are no `{{PLACEHOLDER}}` tokens — text values are escaped by React SSR, script values are serialized through `scriptJson()`. A manifest module looks like this:

```ts
import { defineProfile } from '@badges/profiles';

export const manifest = defineProfile({
  id: 'mglaroute-badge',
  variables: [
    {
      name: 'left',
      type: 'string',
      required: true,
      maxLength: 32,
      pattern: '^[^\\p{Cc}\\p{Cf}]+$',
    },
    {
      name: 'borderColor',
      type: 'color',
      required: false,
      default: 'rgb(41, 39, 45)',
    },
  ],
  animations: [
    { slug: 'none' },
    { slug: 'hue', fps: 24, durationMs: 2000 },
  ],
});
```

Rules:

- `name` is the query parameter name (`/^[a-z][A-Za-z0-9]*$/`); `template`, `format`, `height`, and `animation` are reserved.
- Type is `string`, `color`, `integer`, or `select`. String values are HTML-escaped by the SSR renderer; color and integer values are inserted into style/script text after validation.
- `type` is `string`, `color`, `integer`, or `select`. Colors accept `#RGB`, `#RRGGBB`, or `rgb(r, g, b)` and are normalized to `rgb(r, g, b)`; integers are validated against `min`/`max`.
- `select` requires `options`: a non-empty array of `{ "value": "...", "label": "..." }`. The query value must equal a `value`; `label` is shown in clients. `default` is a `value`.
- `required: true` has no `default`; `required: false` must have one. Malformed manifests fail at load time.
- `resizeKernel` is an optional root-level field (outside `variables`) that selects the `sharp` resampling kernel for the final resize. Allowed values: `nearest`, `cubic`, `mitchell`, `lanczos2`, `lanczos3`. When absent, `sharp`'s default kernel is used. It is not a query parameter; use `nearest` for pixel-art templates such as `garrison-cat-badge`. Changing it does not invalidate already-cached images — restart the app or set `FRESH_TEMPLATE` to regenerate them.
- `animations` is an optional root-level array (outside `variables`) of `{ "slug": "...", "fps"?: number, "durationMs"?: number }` profiles. Slugs match `/^[a-z0-9-]+$/` and must be unique. Animated profiles need `fps` (frames per second) and `durationMs` (loop length in milliseconds); the static `none` profile declares neither and yields exactly one frame. See [Animation profiles](#animation-profiles).
- Unknown query parameters are rejected with `400`.

The `mglaroute-badge` manifest declares `left`, `right` (required strings), plus `borderColor`, `leftBgColor`, `rightBgColor`, and `textColor` (optional colors), and the `none` and `hue` animation profiles. The template's inline script recolors the embedded SVG using the `colors` map whose values are the `{{BORDER_COLOR}}`, `{{LEFT_BG_COLOR}}`, and `{{RIGHT_BG_COLOR}}` placeholders; `{{TEXT_COLOR}}` sets the text color.

Clients can discover the parameters at runtime:

```bash
curl 'http://localhost:3000/api/v1/templates'
curl 'http://localhost:3000/api/v1/templates/mglaroute-badge'
```

## Start

```bash
npm run build
npm run start
```

The server listens on port `3000` by default. Override it with the `PORT` environment variable.

Set `WATCH=true` for badge-template development: it disables the image cache entirely (no reads, no writes) and re-reads the template and its manifest on every generation, so edits take effect on the next request without clearing the cache or changing any parameter. It replaces setting both `CACHE_DISABLED=true` and `FRESH_TEMPLATE=true`. Accepted values are `1`, `true`, and `yes` (case-insensitive). The variable is read at startup, so restart the app after changing it. With `pnpm dev`, profile packages rebuild on file change and the next request serves the new HTML; `WATCH` itself is still read at startup, but profile rebuilds no longer require a restart.

The two flags still work individually: `CACHE_DISABLED=true` disables caching (no result is stored and every request is rendered again), while `FRESH_TEMPLATE=true` re-reads the template and its manifest and bypasses cached images. `FRESH_MANIFEST` remains accepted as a deprecated alias of `FRESH_TEMPLATE`. Both accept `1`, `true`, and `yes` (case-insensitive) and are read at startup.

On the frontend, set `NEXT_PUBLIC_WATCH=true` at build time so the Apply button always re-requests the badge even when parameters have not changed.

## Generate a badge

```bash
curl -o badge.png 'http://localhost:3000/api/v1/generate?template=mglaroute-badge&left=Hello&right=World'

# Custom frame and text colors
curl -o badge.png 'http://localhost:3000/api/v1/generate?template=mglaroute-badge&left=Hello&right=World&borderColor=%23ff0000&textColor=%2300ff00'

# Animated GIF using the "hue" animation profile
curl -o badge.gif 'http://localhost:3000/api/v1/generate?template=mglaroute-badge&left=Hello&right=World&format=gif&animation=hue'
```

`GET /api/v1/generate` fixed query parameters:

| Parameter   | Required | Default         | Notes                                                   |
| ----------- | -------- | --------------- | ------------------------------------------------------- |
| `template`  | yes      | —               | Template id; must have a `manifest.json`                |
| `format`    | no       | `png`           | `png`, `webp` or `gif`                                  |
| `height`    | no       | `60`            | Integer 1–1000, output pixels                           |
| `animation` | no       | default profile | Validated for every format; animates `format=gif` and `format=webp` |

All other parameters come from the template manifest. For `mglaroute-badge`:

| Name           | Required | Default              | Notes                                  |
| -------------- | -------- | -------------------- | -------------------------------------- |
| `left`         | yes      | —                    | 1–32 printable characters              |
| `right`        | yes      | —                    | 1–32 printable characters              |
| `borderColor`  | no       | `rgb(41, 39, 45)`    | Frame border color                     |
| `leftBgColor`  | no       | `rgb(53, 52, 62)`    | Left frame fill                        |
| `rightBgColor` | no       | `rgb(140, 48, 101)`  | Right frame fill                       |
| `textColor`    | no       | `rgb(232, 230, 223)` | Text color (`#e8e6df`)                 |

All formats are resized by `height` from the native-size render, preserving aspect ratio. Response: `200` with `Content-Type: image/png`, `image/webp` or `image/gif` (per `format`) and `Cache-Control: public, max-age=3600`. Invalid parameters return `400`. Identical requests are byte-identical and served from an in-memory SHA-256 keyed cache (1 hour TTL, 1000 entries), unless `CACHE_DISABLED=true` or `FRESH_TEMPLATE=true` (or its alias `FRESH_MANIFEST=true`) is set.

### Animation profiles

Templates declare profiles in the `animations` array of `manifest.ts` (via `defineProfile`). Slugs match `/^[a-z0-9-]+$/` and must be unique. Animated profiles set `fps` and `durationMs`; the static `none` profile sets neither and yields exactly one frame. The default profile is `none` when declared, otherwise the first declared profile. `GET /api/v1/templates/:id` returns the profiles for each template.

`animation` is validated against the declared profiles for every format and changes the output for `format=gif` and `format=webp`; an unknown slug returns `400`. Profiles without `fps`/`durationMs` fall back to a single static frame. An animated profile requires the template to expose `window.setBadgeTime(t, slug)`: `t` is the frame time in milliseconds and `slug` is the selected profile. The backend calls it before capturing each frame. Templates with CSS animations must pause their own animations while frames are captured so renders stay deterministic — `mglaroute-badge` does this.

`ffmpeg` (`process.env.FFMPEG_PATH || 'ffmpeg'`) encodes GIF with a two-pass `palettegen`/`paletteuse` pipeline and animated WebP with `-c:v libwebp_anim` (alpha, `-loop 0`). Install ffmpeg and put it on `PATH`, or set `FFMPEG_PATH` to the binary; PNG/static WebP output does not need it. Static WebP uses `sharp` with `WEBP_QUALITY` (0–100, default 90), `WEBP_LOSSLESS` (default `false` to preserve previous output) and `WEBP_COMPRESSION_LEVEL` (0–6, default 4); the same env names apply to animated WebP via ffmpeg, which defaults `WEBP_LOSSLESS` to `true`, and are validated at startup. Changing `WEBP_*` does not invalidate existing cache entries; clear the cache or restart with `CACHE_DISABLED=true` when changing compression settings.

## Swagger

Interactive API docs: [http://localhost:3000/api/docs](http://localhost:3000/api/docs)

OpenAPI JSON: `http://localhost:3000/api/docs/json`

## Tests

```bash
npm test -- --runInBand
npm run test:e2e
```

Run e2e with `WATCH=false`, `CACHE_DISABLED=false`, and `FRESH_MANIFEST=false` in the environment so the cache-separation assertions are exercised. GIF e2e tests invoke ffmpeg; set `FFMPEG_PATH` if the binary is not on `PATH`.

Use `--runInBand` for the full unit suite: `template.service.spec.ts` temporarily rewrites a temp template file and restores the original bytes in `finally`.

Golden PNG regeneration is env-gated (no HTTP download needed). Provenance is recorded in `test/golden/README.md`.

```powershell
npm run build
$env:REGENERATE_GOLDEN = '1'
npx jest --runInBand -t 'matches the committed mglaroute-badge'
Remove-Item Env:REGENERATE_GOLDEN
npm test -- --runInBand
```
