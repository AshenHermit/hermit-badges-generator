<!-- prettier-ignore -->
<div align="center">

<img src="docs/assets/garisson_the_badge_cat.gif" style="image-rendering: pixelated;" alt="garisson_the_badge_cat" height="200" />

# Hermit Badges Generator

**HTTP service that renders frame-based badges to PNG, animated WebP or animated GIF.**

[![Version](https://api.badges.ashen-hermit.space/api/v1/generate?_processor=eyJ2ZXJzaW9uIjoxLCJkYXRhc291cmNlcyI6W3sibmFtZSI6InNoaWVsZHMiLCJ1cmwiOiJodHRwczovL2ltZy5zaGllbGRzLmlvL2dpdGh1Yi92L3RhZy9Bc2hlbkhlcm1pdC9oZXJtaXQtYmFkZ2VzLWdlbmVyYXRvciJ9XSwiY29kZSI6ImxldCB0YWdOYW1lID0gQXJyYXkuZnJvbShkYXRhc291cmNlc1tcInNoaWVsZHNcIl0ucm9vdC5nZXRFbGVtZW50c0J5VGFnTmFtZShcInRleHRcIikpLnBvcCgpLnRleHRDb250ZW50OyIsImV4cHJlc3Npb25Nb2RlIjp7InRleHQiOnRydWV9LCJleHByZXNzaW9ucyI6eyJ0ZXh0IjoiYHZlcnNpb246ICR7dGFnTmFtZX1gIn19&animation=idle&color=%23ffffff&format=webp&gradient=Starburst-Night&height=60&opacity=1&template=dna-badge&text=text&textColor=%23e9e9e9)](https://github.com/AshenHermit/hermit-badges-generator/tags)
[![Deploy](https://api.badges.ashen-hermit.space/api/v1/generate?_processor=eyJ2ZXJzaW9uIjoxLCJkYXRhc291cmNlcyI6W3sibmFtZSI6InNoaWVsZHMiLCJ1cmwiOiJodHRwczovL2ltZy5zaGllbGRzLmlvL2dpdGh1Yi9hY3Rpb25zL3dvcmtmbG93L3N0YXR1cy9Bc2hlbkhlcm1pdC9oZXJtaXQtYmFkZ2VzLWdlbmVyYXRvci9kZXBsb3kueW1sP3N0eWxlPWZsYXQtc3F1YXJlJmxhYmVsPWRlcGxveSJ9XSwiY29kZSI6ImxldCBkZXBsb3lTdGF0ZSA9IGRhdGFzb3VyY2VzW1wic2hpZWxkc1wiXS5yb290LmdldEVsZW1lbnRzQnlUYWdOYW1lKFwidGV4dFwiKVsxXS50ZXh0Q29udGVudDtcbmxldCBhbmltYXRpb24gPSBcIndoZWVsLXNwaW5cIjtcbmxldCBpbmRpY2F0b3JDb2xvciA9IFwiI0E2RkY3RFwiO1xuaWYgKGRlcGxveVN0YXRlID09IFwiZmFpbGluZ1wiKXtcblx0YW5pbWF0aW9uID0gXCJ3aGVlbC1zcGluLWdsaXRjaFwiO1xuXHRpbmRpY2F0b3JDb2xvciA9IFwiI0ZGNEM3MlwiO1xufVxuZWxzZSBpZiAoZGVwbG95U3RhdGUgPT0gXCJydW5uaW5nXCIgfHwgZGVwbG95U3RhdGUgPT0gXCJwZW5kaW5nXCIpe1xuXHRhbmltYXRpb24gPSBcIndoZWVsLXNwaW4tZmFzdFwiO1xuXHRpbmRpY2F0b3JDb2xvciA9IFwiI0ZGQkQ0RVwiO1xufVxuZWxzZSBpZiAoZGVwbG95U3RhdGUgPT0gXCJjYW5jZWxsZWRcIiB8fCBkZXBsb3lTdGF0ZSA9PSBcInNraXBwZWRcIiB8fCBkZXBsb3lTdGF0ZSA9PSBcInVua25vd25cIil7XG5cdGFuaW1hdGlvbiA9IFwid2hlZWwtc3RpbGxcIjtcblx0aW5kaWNhdG9yQ29sb3IgPSBcIiM1NTVcIjtcbn0iLCJleHByZXNzaW9uTW9kZSI6eyJ0ZXh0Ijp0cnVlLCJhbmltYXRpb24iOnRydWUsImluZGljYXRvckNvbG9yIjp0cnVlfSwiZXhwcmVzc2lvbnMiOnsidGV4dCI6ImBidWlsZDogJHtkZXBsb3lTdGF0ZX1gIiwiYW5pbWF0aW9uIjoiYW5pbWF0aW9uIiwiaW5kaWNhdG9yQ29sb3IiOiJpbmRpY2F0b3JDb2xvciJ9fQ&animation=none&format=gif&frameColor=%23AAA&height=60&indicatorColor=%23A6FF7D&jitter=no&template=washing-machine-badge&text=text&textColor=%23e8e6df)](https://github.com/AshenHermit/hermit-badges-generator/actions/workflows/deploy.yml)
[![Node.js](https://api.badges.ashen-hermit.space/api/v1/generate?_processor=eyJ2ZXJzaW9uIjoxLCJkYXRhc291cmNlcyI6W3sibmFtZSI6InNoaWVsZHMiLCJ1cmwiOiJodHRwczovL2ltZy5zaGllbGRzLmlvL25wbS92L25wbS5zdmc_bG9nbz1ub2RlZG90anMifV0sImNvZGUiOiJsZXQgaW1nc3JjID0gZGF0YXNvdXJjZXNbXCJzaGllbGRzXCJdLnJvb3QuZ2V0RWxlbWVudHNCeVRhZ05hbWUoXCJpbWFnZVwiKVswXS5ocmVmLmJhc2VWYWw7XG5sZXQgaW1nID0gYDxpbWcgaGVpZ2h0PVwiMThcIiB3aWR0aD1cIjE4XCIgc3JjPVwiYCtpbWdzcmMrYCBcIi8-YDsiLCJleHByZXNzaW9uTW9kZSI6eyJsZWZ0Ijp0cnVlLCJyaWdodCI6ZmFsc2V9LCJleHByZXNzaW9ucyI6eyJsZWZ0IjoiYCR7aW1nfSBOb2RlLmpzYCIsInJpZ2h0IjoidGV4dDIifX0&animation=jitter&color=%237EC17E&earsPosition=left&format=webp&height=61&left=Hawooawda&right=%3E%3D22.22&template=garrison-cat-badge&textColor=%23e8e6df)](https://nodejs.org)
[![NestJS](https://api.badges.ashen-hermit.space/api/v1/generate?_processor=eyJ2ZXJzaW9uIjoxLCJkYXRhc291cmNlcyI6W3sibmFtZSI6InNoaWVsZHMiLCJ1cmwiOiJodHRwczovL2ltZy5zaGllbGRzLmlvL2JhZGdlL05lc3RKUy0xMS1FMDIzNEU_c3R5bGU9ZmxhdC1zcXVhcmUmbG9nbz1uZXN0anMifV0sImNvZGUiOiJsZXQgaW1nc3JjID0gZGF0YXNvdXJjZXNbXCJzaGllbGRzXCJdLnJvb3QuZ2V0RWxlbWVudHNCeVRhZ05hbWUoXCJpbWFnZVwiKVswXS5ocmVmLmJhc2VWYWw7XG5sZXQgaW1nID0gYDxpbWcgaGVpZ2h0PVwiMThcIiB3aWR0aD1cIjE4XCIgc3JjPVwiYCtpbWdzcmMrYCBcIi8-YDtcbmxldCB0ZXh0MSA9IGRhdGFzb3VyY2VzW1wic2hpZWxkc1wiXS5yb290LmdldEVsZW1lbnRzQnlUYWdOYW1lKFwidGV4dFwiKVswXS50ZXh0Q29udGVudDtcbmxldCB0ZXh0MiA9IGRhdGFzb3VyY2VzW1wic2hpZWxkc1wiXS5yb290LmdldEVsZW1lbnRzQnlUYWdOYW1lKFwidGV4dFwiKVsxXS50ZXh0Q29udGVudDsiLCJleHByZXNzaW9uTW9kZSI6eyJsZWZ0Ijp0cnVlLCJyaWdodCI6ZmFsc2V9LCJleHByZXNzaW9ucyI6eyJsZWZ0IjoiaW1nICsgdGV4dDEiLCJyaWdodCI6InRleHQyIn19&animation=jitter&color=%23da6565&earsPosition=left&format=webp&height=60&left=Hawooawda&right=11&template=garrison-cat-badge&textColor=%23e8e6df)](https://nestjs.com)
[![pnpm](https://api.badges.ashen-hermit.space/api/v1/generate?_processor=eyJ2ZXJzaW9uIjoxLCJkYXRhc291cmNlcyI6W3sibmFtZSI6InNoaWVsZHMiLCJ1cmwiOiJodHRwczovL2ltZy5zaGllbGRzLmlvL2JhZGdlL3BucG0tMTAuMTIuMS1GOUFEMDA_c3R5bGU9ZmxhdC1zcXVhcmUmbG9nbz1wbnBtIn1dLCJjb2RlIjoibGV0IGltZ3NyYyA9IGRhdGFzb3VyY2VzW1wic2hpZWxkc1wiXS5yb290LmdldEVsZW1lbnRzQnlUYWdOYW1lKFwiaW1hZ2VcIilbMF0uaHJlZi5iYXNlVmFsO1xubGV0IGltZyA9IGA8aW1nIGhlaWdodD1cIjE4XCIgd2lkdGg9XCIxOFwiIHNyYz1cImAraW1nc3JjK2AgXCIvPmA7XG5sZXQgdGV4dDEgPSBkYXRhc291cmNlc1tcInNoaWVsZHNcIl0ucm9vdC5nZXRFbGVtZW50c0J5VGFnTmFtZShcInRleHRcIilbMF0udGV4dENvbnRlbnQ7XG5sZXQgdGV4dDIgPSBkYXRhc291cmNlc1tcInNoaWVsZHNcIl0ucm9vdC5nZXRFbGVtZW50c0J5VGFnTmFtZShcInRleHRcIilbMV0udGV4dENvbnRlbnQ7IiwiZXhwcmVzc2lvbk1vZGUiOnsibGVmdCI6dHJ1ZSwicmlnaHQiOnRydWV9LCJleHByZXNzaW9ucyI6eyJsZWZ0IjoiaW1nICsgdGV4dDEiLCJyaWdodCI6InRleHQyIn19&animation=jitter&color=%23df8c4d&earsPosition=right&format=webp&height=61&left=Hawooawda&right=%3E%3D22.22&template=garrison-cat-badge&textColor=%23e8e6df)](https://pnpm.io)

[Overview](#overview) • [Features](#features) • [Quick start](#quick-start) • [API](#api) • [Configuration](#configuration) • [Tests](#tests) • [Deployment](#deployment)

⭐ Star the repo if you find it useful.

</div>

## Overview

Monorepo for the Hermit badges generator. The [`backend/`](backend/README.md) package is a NestJS service that turns parameterized text and colors into a framed badge image. Each template lives in `backend/assets/templates/<id>/` with a `template.html` (HTML/CSS/JS, inline SVG frame) and a `manifest.json` describing its replaceable variables, types, required flags, and defaults. Headless Chromium (`playwright-core`) loads the template locally over `file://` and screenshots the badge element; `sharp` resizes the screenshot to the requested height and encodes PNG or WebP. Animated GIFs are assembled from a sequence of captured frames by `ffmpeg`. No network fetch is performed — the font is a local asset.

> [!NOTE]
> Add or edit variables in the template's `manifest.json`. The query parameters accepted by `/api/v1/generate` are defined by that manifest, and clients can discover them through `GET /api/v1/templates/:id`.

## Features

- **Frame badge rendering** — inline SVG frame with separately styled left and right halves; frame and text colors are query parameters.
- **Manifest-driven templates** — declare variables with type (`string`, `color`, `integer`, `select`), required flag, default value, and constraints; unknown query parameters are rejected. `select` parameters expose `options` with `value` and `label`; the value is submitted, the label is displayed.
- **Template metadata API** — list template ids and fetch their parameter definitions.
- **PNG, WebP and GIF output** — resized to any height from 1 to 1000 pixels, preserving aspect ratio; GIF and WebP support declared animation profiles.
- **Animation profiles** — templates declare profiles in `manifest.json`; clients select one with `animation`, which affects `format=gif` and `format=webp`.
- **Strict input handling** — 1–32 printable characters per half, HTML-escaped before insertion into the template.
- **Deterministic, cached responses** — identical requests are byte-identical, keyed by SHA-256 over the endpoint and sorted query parameters.
- **Two cache drivers** — bounded in-memory cache for development, shared Redis cache for production.
- **Self-describing API** — Swagger UI and OpenAPI JSON, plus a liveness endpoint.
- **Containerized deployment** — prebuilt GHCR images, an immutable `sha-<short>` tag per release, and a documented rollback path.

## Quick start

Prerequisites:

- Node.js 22.22.2 or newer (frontend test tooling: `jsdom@31` / `undici@8`; backend's pinned `sharp@0.35.5` only needs 20.9.0)
- pnpm 10.12.1 (enable with `corepack enable`)
- Playwright Chromium: `pnpm --dir backend exec playwright-core install chromium` (the executable path is resolved at runtime, not hardcoded)
- ffmpeg on `PATH` for GIF and animated WebP output (or set `FFMPEG_PATH` to the binary); not needed for PNG or static WebP only

```bash
git clone https://github.com/AshenHermit/hermit-badges-generator.git
cd hermit-badges-generator
corepack enable
pnpm install --frozen-lockfile
pnpm backend:dev
```

The service listens on port `3000` by default. Generate a badge:

```bash
curl -o badge.png 'http://localhost:3000/api/v1/generate?template=mglaroute-badge&left=Hello&right=World'
```

Interactive API docs: [http://localhost:3000/api/docs](http://localhost:3000/api/docs).

> [!TIP]
> To run compiled output instead of dev mode: `pnpm backend:build && pnpm backend:serve`. All root scripts are Nx targets; see [`backend/project.json`](backend/project.json).

### Frontend

The single-page frontend lives in [`frontend/`](frontend/) and runs on port `3001`:

```bash
pnpm frontend:dev
```

It discovers templates and their parameters through the backend API. Browser metadata requests use relative `/api/v1/...` paths; Next.js rewrites proxy them to `NEXT_PUBLIC_API_BASE_URL` (default `http://localhost:3000`, see [`frontend/.env.local.example`](frontend/.env.local.example)). Set that variable to target another backend, e.g. the production API. The backend has no CORS headers, so keep using the proxy for metadata.

## API

### `GET /api/v1/generate`

Only `template`, `format`, `height`, and `animation` are fixed parameters. All other query parameters come from the chosen template's manifest (see below).

| Parameter   | Required | Default         | Notes                                                     |
| ----------- | -------- | --------------- | --------------------------------------------------------- |
| `template`  | yes      | —               | Template id; must have a `manifest.json`                  |
| `format`    | no       | `png`           | `png`, `webp` or `gif`                                    |
| `height`    | no       | `60`            | Integer 1–1000, output height in pixels                   |
| `animation` | no       | default profile | Validated for every format; animates `format=gif` and `format=webp` |

For `mglaroute-badge`, the manifest declares these variables:

| Name           | Required | Default              | Type   | Notes                                      |
| -------------- | -------- | -------------------- | ------ | ------------------------------------------ |
| `left`         | yes      | —                    | string | Left-half text, 1–32 printable characters  |
| `right`        | yes      | —                    | string | Right-half text, 1–32 printable characters |
| `borderColor`  | no       | `rgb(41, 39, 45)`    | color  | Frame border                               |
| `leftBgColor`  | no       | `rgb(53, 52, 62)`    | color  | Left frame fill                            |
| `rightBgColor` | no       | `rgb(140, 48, 101)`  | color  | Right frame fill                           |
| `textColor`    | no       | `rgb(232, 230, 223)` | color  | Badge text (`#e8e6df`)                     |

Colors accept `#RGB`, `#RRGGBB`, or `rgb(r, g, b)` (channels 0–255); they are normalized to `rgb(r, g, b)`. Named colors such as `white` are not accepted. Unknown query parameters and invalid values return `400`.

```bash
# PNG at the default height
curl -o badge.png 'http://localhost:3000/api/v1/generate?template=mglaroute-badge&left=Hello&right=World'

# Colored badge, WebP at 120 px tall
curl -o badge.webp 'http://localhost:3000/api/v1/generate?template=mglaroute-badge&left=Hello&right=World&borderColor=%23ff0000&textColor=%2300ff00&format=webp&height=120'

# Animated GIF using the "hue" animation profile
curl -o badge.gif 'http://localhost:3000/api/v1/generate?template=mglaroute-badge&left=Hello&right=World&format=gif&animation=hue'
```

Success returns the image bytes with `Content-Type: image/png`, `image/webp` or `image/gif` (per `format`) and `Cache-Control: public, max-age=3600`.

### `GET /api/v1/templates`

Returns the sorted list of available template ids, e.g. `["garrison-cat-badge", "mglaroute-badge"]`.

### `GET /api/v1/templates/:id`

Returns metadata for one template: `{ "id": "mglaroute-badge", "version": "1.0.0", "parameters": [{ "name": "left", "type": "string", "required": true, ... }], "animations": [{ "slug": "none" }, { "slug": "hue", "fps": 24, "durationMs": 2000 }] }`. Use this to discover which query parameters `/api/v1/generate` accepts, and which animation profiles a template declares. Unknown ids return `400`.

### Animation profiles

Templates may declare animation profiles in their `manifest.json`:

```json
"animations": [
  { "slug": "none" },
  { "slug": "hue", "fps": 24, "durationMs": 2000 }
]
```

- Slugs match `/^[a-z0-9-]+$/` and must be unique. Animated profiles declare `fps` (frames per second) and `durationMs` (loop length in milliseconds); the static `none` profile declares neither and produces exactly one frame.
- `animation` is checked against the declared profiles for every format and changes the output for `format=gif` and `format=webp`. An unknown slug returns `400`. The default is `none` when declared, otherwise the first declared profile. For `mglaroute-badge` the default is `none`; pass `animation=hue` to animate. Profiles without `fps`/`durationMs` fall back to a single static frame.
- An animated profile requires the template to expose `window.setBadgeTime(t, slug)`: `t` is the frame time in milliseconds and `slug` is the selected profile. The backend calls it before capturing each frame. Templates with CSS animations must pause their own animations while frames are captured so renders stay deterministic — `mglaroute-badge` does this.
- `ffmpeg` (`process.env.FFMPEG_PATH || 'ffmpeg'`) encodes animated formats: GIF uses a two-pass `palettegen`/`paletteuse` pipeline; animated WebP uses `-c:v libwebp_anim` with alpha and `-loop 0`, so ffmpeg must be installed for GIF and animated WebP output (see [Configuration](#configuration)). Static WebP is encoded by `sharp` with the same `WEBP_*` settings.

> [!IMPORTANT]
> Cached results skip rendering entirely. Every profile manifest declares a semver `version` (`major.minor.patch`); the backend includes it in the generation cache key, so bumping the version invalidates cached images for that badge without changing query parameters or disabling the cache. Set `WATCH=true` for badge-template development: it bypasses all caches and re-reads the template and manifest on every generation, replacing the need to set both `CACHE_DISABLED=true` and `FRESH_TEMPLATE=true`. Those flags still work individually (`FRESH_MANIFEST` is a deprecated alias of `FRESH_TEMPLATE`). All flags are read at startup and accept `1`, `true`, or `yes` (case-insensitive). With `pnpm dev`, profile packages rebuild on file change and the next request serves the new HTML; `WATCH` itself is still read at startup, but profile rebuilds no longer require a backend restart. In the frontend, set `NEXT_PUBLIC_WATCH=true` at build time so the Apply button always refreshes the badge even when no parameters changed.

| Endpoint                | Purpose                               |
| ----------------------- | ------------------------------------- |
| `/api/v1/generate`      | Render a badge image                  |
| `/api/v1/templates`     | List template ids                     |
| `/api/v1/templates/:id` | Get a template's query parameters     |
| `/api/health`           | Liveness probe — `{ "status": "ok" }` |
| `/api/docs`             | Swagger UI                            |
| `/api/docs/json`        | OpenAPI 3.0.3 document                |

## Configuration

Local development defaults live in [`backend/.env.example`](backend/.env.example); copy to `backend/.env` and adjust. Production values live in the root [`.env.example`](.env.example); copy to `.env` on the host.

### Backend

| Variable            | Default     | Purpose                                                 |
| ------------------- | ----------- | ------------------------------------------------------- |
| `PORT`              | `3000`      | HTTP listen port                                        |
| `CACHE_DRIVER`      | `memory`    | `memory` or `redis`                                     |
| `CACHE_TTL_MS`      | `3600000`   | Entry TTL; Redis TTL is `ceil(ms / 1000)` seconds       |
| `CACHE_MAX_ENTRIES` | `1000`      | Memory driver only                                      |
| `WATCH`             | `false`     | Dev switch: implies both bypass flags below             |
| `CACHE_DISABLED`    | `false`     | No cache reads/writes when truthy (`1`, `true`, `yes`)  |
| `FRESH_TEMPLATE`    | `false`     | Re-read template and manifest, bypass cache when truthy |
| `FRESH_MANIFEST`    | —           | Alias of `FRESH_TEMPLATE`                               |
| `REDIS_HOST`        | `127.0.0.1` | Redis host (compose overrides with the service name)    |
| `REDIS_PORT`        | `6379`      | Redis port                                              |
| `REDIS_PASSWORD`    | `change-me` | Redis `requirepass` and client auth                     |
| `REDIS_DB`          | `0`         | Redis database index                                    |
| `FFMPEG_PATH`       | `ffmpeg`    | ffmpeg binary used for GIF and animated WebP (resolved on `PATH`) |
| `WEBP_QUALITY`      | `90`        | WebP quality, 0–100 (`sharp` quality and ffmpeg `-quality`) |
| `WEBP_LOSSLESS`     | `true`      | WebP lossless (`1`/`true`/`yes` or `0`/`false`/`no`) |
| `WEBP_COMPRESSION_LEVEL` | `4`    | WebP compression effort, 0–6 (`sharp` effort and ffmpeg `-compression_level`) |

GIF and animated WebP output require ffmpeg. It is installed in the `backend-prod` image and in CI; locally, install it and put it on `PATH`, or set `FFMPEG_PATH` to the binary. PNG and static WebP output do not need ffmpeg. `WEBP_*` settings are operator-only (not query parameters) and apply to both static and animated WebP; invalid values fail at startup. Changing `WEBP_*` does not invalidate existing cache entries; clear the cache or restart with `CACHE_DISABLED=true` when changing compression settings. Static WebP defaults to lossless `false` to preserve the previous output; animated WebP defaults to `true`.

### Frontend

| Variable             | Default     | Purpose                                                        |
| -------------------- | ----------- | -------------------------------------------------------------- |
| `NEXT_PUBLIC_WATCH`  | `false`     | Make Apply refresh the badge even when no parameter changed    |

`NEXT_PUBLIC_WATCH` is inlined at build time; restart/rebuild the frontend after changing it. Pair it with backend `WATCH=true` for a "edit template → click Apply → see result" loop.

### Production stack

| Variable            | Default                      | Purpose                                            |
| ------------------- | ---------------------------- | -------------------------------------------------- |
| `REDIS_PASSWORD`    | required                     | Redis server password and backend/healthcheck auth |
| `COMMON_DOMAIN`     | required                     | Domain part of the Caddy site address              |
| `SERVICE_SUBDOMAIN` | `badges`                     | Subdomain part of the Caddy site address           |
| `CADDY_PORT`        | `8080`                       | Host port mapped to Caddy port 80                  |
| `BACKEND_IMAGE`     | `ghcr.io/.../backend:latest` | Backend image reference                            |
| `CADDY_IMAGE`       | `ghcr.io/.../caddy:latest`   | Caddy image reference                              |

> [!WARNING]
> `REDIS_PASSWORD` is passed unquoted to `redis-server --requirepass`, so use a single token without whitespace or shell metacharacters (letters, digits, `-`, `_` are safe). Never commit `.env` or credentials. An empty password is rejected by the deploy preflight before the stack is touched.

## Project layout

```text
backend/                     NestJS service
  assets/templates/<id>/     Template HTML/CSS/JS and its manifest
  assets/fonts/              Bundled fonts
  src/templates/             Manifest loading and query-parameter validation
  src/                       Generation, rendering, cache, and health modules
  test/                      Unit, e2e, and golden-image tests
.github/workflows/deploy.yml Verify → build → deploy pipeline
scripts/deploy-remote.sh     Host-side deploy (pull images, recreate stack)
Dockerfile                   backend-prod and caddy-prod image targets
docker-compose.prod.yml      Production stack: Redis, backend, Caddy
Caddyfile.template           Reverse-proxy site address template
caddy-entrypoint.sh          Renders the Caddyfile from env at startup
```

## Tests

```bash
pnpm backend:test
pnpm backend:test:e2e
```

> [!NOTE]
> Run the unit suite serially (`cd backend && npm test -- --runInBand`): `template.service.spec.ts` temporarily rewrites `template.html` and restores the original bytes in `finally`. Run e2e with `WATCH=false`, `CACHE_DISABLED=false`, and `FRESH_MANIFEST=false` so cache-separation assertions are exercised. GIF e2e tests invoke ffmpeg; set `FFMPEG_PATH` if the binary is not on `PATH`.

`src/generation/golden.spec.ts` compares rendered bytes against a checked-in PNG. Regenerate it only with the toolchain recorded in [`backend/test/golden/README.md`](backend/test/golden/README.md); OS, Node, Playwright, or Chromium changes can alter PNG bytes.

## Deployment

The production stack runs three containers: `redis` (internal cache with append-only persistence), `backend` (GHCR image, starts after Redis is healthy), and `caddy` (reverse proxy on `<SERVICE_SUBDOMAIN>.<COMMON_DOMAIN>`, starts after the backend is healthy). TLS is terminated by an external proxy; Caddy serves plain HTTP. The site is published on `${CADDY_PORT:-8080}:80`. See [`DEPLOY.md`](DEPLOY.md) for the full environment contract and host requirements.

`.github/workflows/deploy.yml` runs on a push to `master` or via `workflow_dispatch` (with an optional `ref`, used for rollbacks):

1. **verify** — install Chromium and ffmpeg, run unit and e2e tests, build.
2. **build** — push `backend-prod` and `caddy-prod` images to GHCR with immutable `sha-<short>` tags plus `latest`.
3. **deploy** — validate env locally, write `.env` on the host, copy the compose file, and run `scripts/deploy-remote.sh` over SSH. The host only pulls images and recreates the stack; it never builds.

> [!WARNING]
> The external `shared-net` Docker network must exist on the host. Repository secrets `SSH_PRIVATE_KEY` and `PROD_ENV` are required; the first deploy creates `/home/hermit-badges-generator` with no data migration.

Rollback: rerun the workflow with `ref` set to an older commit, or on the host point `BACKEND_IMAGE` and `CADDY_IMAGE` in `.env` at a previous `sha-<short>` tag and recreate the stack with `docker compose up -d --force-recreate --wait`. Details in [`DEPLOY.md`](DEPLOY.md#rollback).

## Documentation

- [Backend service README](backend/README.md) — template format, local usage, and test notes
- [Production deployment and rollback](DEPLOY.md)
- [Monorepo deploy design](docs/superpowers/specs/2026-11-26-monorepo-deploy-design.md) and [implementation plan](docs/superpowers/plans/2026-11-26-monorepo-deploy.md)
