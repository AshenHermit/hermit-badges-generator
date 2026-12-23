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

[Overview](#overview) • [Features](#features) • [Quick start](#quick-start) • [API](#api) • [Configuration](#configuration) • [Tests](#development-and-tests) • [Deployment](#deployment)

<img src="docs/assets/screenshot.webp" style="image-rendering: pixelated;" alt="screenshot" height="400" />

</div>

## Overview

Hermit Badges Generator turns profile parameters into badge images. The repository is a pnpm workspace managed with Nx:

| Package | Role |
| --- | --- |
| [`backend/`](backend/) | NestJS HTTP service: profile registry, query validation, headless rendering, caching, Params processor |
| [`packages/profiles/`](packages/profiles/) | `@badges/profiles` — badge profiles authored as React/TSX, bundled with esbuild |
| [`packages/badge-url/`](packages/badge-url/) | `@badges/badge-url` — shared generate-URL parser and Params processor config codec |
| [`frontend/`](frontend/) | Next.js editor, URL parser dialog, presets and Fumadocs documentation |

A profile lives in `packages/profiles/src/badges/<id>/` and combines a manifest (variables, presets, animation profiles, capture options) with a browser-side React component. The backend loads the compiled profile bundle, opens a generated HTML shell in headless Chromium (`playwright-core`), captures frames, and encodes them: `sharp` resizes and writes PNG or static WebP, `ffmpeg` encodes GIF and animated WebP.

> [!NOTE]
> Query parameters accepted by `/api/v1/generate` are defined by the chosen profile's manifest. Clients discover them through `GET /api/v1/templates/:id`. Malformed manifests fail at load time.

## Features

- **Profile-driven badges** — each profile declares typed variables (`string`, `color`, `integer`, `float`, `boolean`, `select`) with required flags, defaults, constraints, UI hints and presets.
- **Client-side rendering in the browser** — profiles are React components with access to PixiJS, `colorjs.io`, Jimp, Tailwind and a shared shader/effect runtime.
- **PNG, WebP and GIF output** — resized to any height from 1 to 1000 pixels, preserving aspect ratio.
- **Animation profiles** — profiles declare animation profiles with `fps`, `durationMs`, per-profile variables and optional authored frame sets; `animation` selects one, affecting `format=gif` and `format=webp`.
- **Params processor** — datasources, JavaScript and expressions evaluated on the backend during generation; the URL carries only the encoded configuration, never the computed values.
- **Strict input handling** — unknown parameters and invalid values return `400`; values are validated against the manifest before rendering.
- **Deterministic, cached responses** — identical requests are byte-identical, keyed by SHA-256 over the endpoint and sorted query parameters, including the profile `version`.
- **Two cache drivers** — bounded in-memory cache for development, shared Redis cache for production.
- **Web editor and docs** — Next.js app with parameter form, live preview, URL parser, presets, code editor for the Params processor and built-in documentation at `/docs`.
- **Self-describing API** — Swagger UI and OpenAPI 3.0.3 JSON, plus a liveness endpoint.
- **Containerized deployment** — prebuilt GHCR images for backend, frontend and Caddy, an immutable `sha-<short>` tag per release and a documented rollback path.

## Quick start

Prerequisites:

- Node.js 22.22.2 or newer (frontend test tooling requires it; the backend's pinned `sharp@0.35.5` only needs 20.9.0)
- pnpm 10.12.1 (`corepack enable`)
- Playwright Chromium: `pnpm --dir backend exec playwright-core install chromium` (the executable path is resolved at runtime, not hardcoded)
- ffmpeg on `PATH` for GIF and animated WebP output (or set `FFMPEG_PATH`); not needed for PNG or static WebP

```bash
git clone https://github.com/AshenHermit/hermit-badges-generator.git
cd hermit-badges-generator
corepack enable
pnpm install --frozen-lockfile
pnpm backend:dev
```

`pnpm backend:dev` builds the workspace packages (`@badges/badge-url`, `@badges/profiles`) and starts the backend in watch mode with the profiles bundle rebuilding on file changes. The service listens on port `3000` by default.

Generate a badge using a template id from `GET /api/v1/templates` and the parameters listed by `GET /api/v1/templates/:id`:

```bash
curl -o badge.png 'http://localhost:3000/api/v1/generate?template=<id>&<param>=<value>'
```

Interactive API docs: [http://localhost:3000/api/docs](http://localhost:3000/api/docs).

> [!TIP]
> To run compiled output instead of dev mode: `pnpm backend:build && pnpm backend:serve`. All root scripts are Nx targets; see [`backend/project.json`](backend/project.json), [`packages/profiles/project.json`](packages/profiles/project.json) and [`frontend/project.json`](frontend/project.json).

### Frontend

The editor lives in [`frontend/`](frontend/) and runs on port `3001`:

```bash
pnpm frontend:dev
```

It discovers templates and their parameters through the backend API. Browser requests use relative `/api/...` paths; Next.js rewrites proxy them to `API_PROXY_TARGET` (falling back to `NEXT_PUBLIC_API_BASE_URL`, then `http://localhost:3000`). The backend has no CORS headers, so keep using the proxy for metadata. See [`frontend/.env.local.example`](frontend/.env.local.example). Built-in documentation is served at `/docs`.

## API

### `GET /api/v1/generate`

Only `template`, `format`, `height`, `animation` and `_processor` are fixed parameters. All other query parameters come from the chosen profile's manifest.

| Parameter    | Required | Default          | Notes |
| ------------ | -------- | ---------------- | ----- |
| `template`   | yes      | —                | Profile id; must be registered |
| `format`     | no       | `png`            | `png`, `webp` or `gif` |
| `height`     | no       | `60`             | Integer 1–1000, output height in pixels |
| `animation`  | no       | default profile  | Validated for every format; animates `format=gif` and `format=webp` |
| `_processor` | no       | —                | Base64url-encoded Params processor configuration |

Success returns the image bytes with `Content-Type: image/png`, `image/webp` or `image/gif` and `Cache-Control: no-cache`. Unknown query parameters and invalid values return `400`.

```bash
# PNG at the default height
curl -o badge.png 'http://localhost:3000/api/v1/generate?template=<id>&<param>=<value>'

# WebP at 120 px tall
curl -o badge.webp 'http://localhost:3000/api/v1/generate?template=<id>&<param>=<value>&format=webp&height=120'

# Animated GIF using a declared animation profile
curl -o badge.gif 'http://localhost:3000/api/v1/generate?template=<id>&<param>=<value>&format=gif&animation=<slug>'
```

### `GET /api/v1/generate/html`

Returns the prepared badge HTML page (`text/html`) for iframe embedding, using the same query parameters as `/api/v1/generate`.

### `GET /api/v1/templates`

Returns the sorted list of available template ids.

### `GET /api/v1/templates/:id`

Returns metadata for one profile:

```json
{
  "id": "<id>",
  "version": "1.0.0",
  "animations": [{ "slug": "none" }, { "slug": "<slug>", "fps": 24, "durationMs": 2000 }],
  "presets": [{ "name": "...", "slug": "...", "description": "...", "params": "..." }],
  "parameters": [{ "name": "...", "type": "string", "required": true }]
}
```

Use this to discover which query parameters `/api/v1/generate` accepts, which animation profiles and presets a profile declares. Unknown ids return `400`.

### Other endpoints

| Endpoint                | Purpose |
| ----------------------- | ------- |
| `/api/v1/assets/*path`  | Serve profile assets (images, fonts, JS) with byte-range support |
| `/api/health`           | Liveness probe — `{ "status": "ok" }` |
| `/api/docs`             | Swagger UI |
| `/api/docs/json`        | OpenAPI 3.0.3 document |

### Animation profiles

Profiles may declare animation profiles:

```json
"animations": [
  { "slug": "none" },
  { "slug": "<slug>", "fps": 24, "durationMs": 2000 }
]
```

- Slugs match `/^[a-z0-9-]+$/` and must be unique. Animated profiles declare `fps` and `durationMs`; the static `none` profile declares neither and produces a single frame.
- `animation` is checked against the declared profiles for every format and changes the output for `format=gif` and `format=webp`. An unknown slug returns `400`. The default is `none` when declared, otherwise the first declared profile.
- Animated profiles can add their own variables (`variables`), opt into live preview (`livePreview`), capture the first frame from the rendered DOM (`sourceFromDom`) and supply authored frame sets (`authoredFrames`).
- `ffmpeg` (`FFMPEG_PATH`, default `ffmpeg`) encodes animated formats: GIF uses a two-pass `palettegen`/`paletteuse` pipeline; animated WebP uses `-c:v libwebp_anim` with alpha and `-loop 0`. Static WebP is encoded by `sharp` with the same `WEBP_*` settings.

### Params processor

The `_processor` query parameter carries a base64url-encoded JSON configuration (`version: 1`) with named `datasources` (external SVG/XML URLs), JavaScript `code`, `expressionMode` flags and `expressions`. During generation the backend fetches datasources, runs code once per request in an isolated worker thread (`node:vm`) and evaluates expressions to compute parameter values and the animation slug.

Limits: 16 KB processor JSON, 8 datasources, 8 KB code, 2 KB per expression, 5-second datasource timeout with up to 5 redirects, 800 ms per expression. Datasource content hashes are part of the cache key. Editor links are limited to 8192 characters. Full reference: [`frontend/content/docs/user-guide/params-processor.mdx`](frontend/content/docs/user-guide/params-processor.mdx).

> [!IMPORTANT]
> Cached results skip rendering entirely. Every profile manifest declares a semver `version`; the backend includes it in the generation cache key, so bumping the version invalidates cached images for that profile without changing query parameters or disabling the cache. Set `WATCH=true` for profile development: it bypasses caches and re-reads profile bundles on every generation. `WATCH` implies `CACHE_DISABLED=true` and `FRESH_TEMPLATE=true`; those flags still work individually (`FRESH_MANIFEST` is a deprecated alias of `FRESH_TEMPLATE`). All flags are read at startup and accept `1`, `true`, or `yes` (case-insensitive). In the frontend, set `NEXT_PUBLIC_WATCH=true` at build time so Apply refreshes the badge even when no parameter changed.

## Configuration

Local development defaults live in [`backend/.env.example`](backend/.env.example); copy to `backend/.env` and adjust. Production values live in the root [`.env.example`](.env.example); copy to `.env` on the host.

### Backend

| Variable                 | Default     | Purpose |
| ------------------------ | ----------- | ------- |
| `PORT`                   | `3000`      | HTTP listen port |
| `CACHE_DRIVER`           | `memory`    | `memory` or `redis` |
| `CACHE_TTL_MS`           | `3600000`   | Entry TTL; Redis TTL is `ceil(ms / 1000)` seconds |
| `CACHE_MAX_ENTRIES`      | `1000`      | Memory driver only |
| `WATCH`                  | `false`     | Dev switch: implies both bypass flags below |
| `CACHE_DISABLED`         | `false`     | No cache reads/writes when truthy (`1`, `true`, `yes`) |
| `FRESH_TEMPLATE`         | `false`     | Re-read profile bundle and manifest, bypass cache when truthy |
| `FRESH_MANIFEST`         | —           | Deprecated alias of `FRESH_TEMPLATE` |
| `REDIS_HOST`             | `127.0.0.1` | Redis host (compose overrides with the service name) |
| `REDIS_PORT`             | `6379`      | Redis port |
| `REDIS_PASSWORD`         | `change-me` | Redis `requirepass` and client auth |
| `REDIS_DB`               | `0`         | Redis database index |
| `FFMPEG_PATH`            | `ffmpeg`    | ffmpeg binary used for GIF and animated WebP |
| `WEBP_QUALITY`           | `90`        | WebP quality, 0–100 (`sharp` quality and ffmpeg `-quality`) |
| `WEBP_LOSSLESS`          | `true`      | WebP lossless (`1`/`true`/`yes` or `0`/`false`/`no`) |
| `WEBP_COMPRESSION_LEVEL` | `4`         | WebP compression effort, 0–6 (`sharp` effort and ffmpeg `-compression_level`) |

GIF and animated WebP output require ffmpeg. It is installed in the `backend-prod` image and in CI; locally, install it and put it on `PATH`, or set `FFMPEG_PATH`. PNG and static WebP do not need ffmpeg. `WEBP_*` settings are operator-only and apply to both static and animated WebP; invalid values fail at startup. Changing `WEBP_*` does not invalidate existing cache entries; clear the cache or restart with `CACHE_DISABLED=true` when changing compression settings. When `WEBP_LOSSLESS` is unset, animated WebP defaults to `true` and static WebP to `false`.

### Frontend

| Variable                  | Default                 | Purpose |
| ------------------------- | ----------------------- | ------- |
| `NEXT_PUBLIC_API_BASE_URL`| `http://localhost:3000` | API origin for client-side links and previews; also the rewrite fallback |
| `API_PROXY_TARGET`        | —                       | Server-side `/api` rewrite target (compose sets `http://backend:3000`) |
| `NEXT_PUBLIC_WATCH`       | `false`                 | Make Apply refresh the badge even when no parameter changed |

`NEXT_PUBLIC_*` variables are inlined at build time; restart/rebuild the frontend after changing them. Pair `NEXT_PUBLIC_WATCH=true` with backend `WATCH=true` for an "edit profile → click Apply → see result" loop.

### Production stack

| Variable            | Default                      | Purpose |
| ------------------- | ---------------------------- | ------- |
| `REDIS_PASSWORD`    | required                     | Redis server password and backend/healthcheck auth |
| `COMMON_DOMAIN`     | required                     | Domain part of the Caddy site addresses |
| `SERVICE_SUBDOMAIN` | `api.badges`                 | Subdomain part of the backend site address |
| `FRONTEND_SUBDOMAIN`| `badges`                     | Subdomain part of the frontend site address |
| `CADDY_PORT`        | `8080`                       | Host port mapped to Caddy port 80 |
| `BACKEND_IMAGE`     | `ghcr.io/.../backend:latest` | Backend image reference |
| `FRONTEND_IMAGE`    | `ghcr.io/.../frontend:latest`| Frontend image reference |
| `CADDY_IMAGE`       | `ghcr.io/.../caddy:latest`   | Caddy image reference |

> [!WARNING]
> `REDIS_PASSWORD` is passed unquoted to `redis-server --requirepass`, so use a single token without whitespace or shell metacharacters (letters, digits, `-`, `_` are safe). Never commit `.env` or credentials. An empty password is rejected by the deploy preflight before the stack is touched.

## Project layout

```text
backend/                       NestJS service
  src/templates/               Profile registry, manifest loading, query validation, assets controller
  src/generation/              Query parsing, Params processor, generation controller/service
  src/rendering/               Chromium, GIF/WebP renderers, image transforms, ffmpeg runner
  src/cache/                   Memory and Redis cache drivers, cache-key factory
  src/health/                  Liveness endpoint
  assets/                      Fonts and bundled browser libraries
  test/                        Unit, e2e, smoke and golden-image tests
packages/
  profiles/                    @badges/profiles: React/TSX profiles, client runtime, shader effects, build
    src/badges/<id>/           One directory per badge profile (manifest, component, assets)
    src/client/                BadgeFrame, mountBadge, render shell, runtime hooks
    src/effects/               CSS/shader effect controllers and registry
  badge-url/                   @badges/badge-url: generate-URL parser, processor config codec
frontend/                      Next.js editor and Fumadocs docs (content/docs)
docs/superpowers/              Design specs and implementation plans
scripts/                       Deploy scripts, icon generation
Dockerfile                     Targets: builder, backend-prod, frontend-prod, caddy-prod
docker-compose.prod.yml        redis, backend, frontend, caddy
```

## Development and tests

```bash
pnpm nx run backend:test          # backend unit tests (add --runInBand when touching shared fixtures)
pnpm nx run backend:test:e2e      # end-to-end rendering tests (requires Chromium, ffmpeg)
pnpm nx run backend:test:smoke    # smoke tests
pnpm nx run profiles:test         # profile package tests (vitest)
pnpm nx run profiles:check-types  # profile type checks
pnpm nx run frontend:test         # frontend tests (vitest + jsdom)
pnpm nx run frontend:check-types  # next typegen + tsc
```

CI runs these checks on every push (golden-image tests are skipped via `SKIP_GOLDEN=1` on CI). Golden PNG regeneration is env-gated; see [`backend/README.md`](backend/README.md) for details.

## Deployment

Production runs four containers behind Caddy: `redis`, `backend`, `frontend` and `caddy`, built from the `Dockerfile` targets and published to GHCR as `backend`, `frontend` and `caddy` images. Pushing to `master` triggers the deploy workflow: it verifies the code, builds images tagged with the commit SHA (and `latest`), then runs [`scripts/deploy-remote.sh`](scripts/deploy-remote.sh) over SSH to update the stack on the host.

> [!WARNING]
> The external `shared-net` Docker network must exist on the host. Repository secrets `SSH_PRIVATE_KEY` and `PROD_ENV` are required; the first deploy creates `/home/hermit-badges-generator` with no data migration.

Rollback: rerun the workflow with `ref` set to an older commit, or on the host point `BACKEND_IMAGE`, `FRONTEND_IMAGE` and `CADDY_IMAGE` in `.env` at previous `sha-<short>` tags and recreate the stack with `docker compose up -d --force-recreate --wait`. Details in [`DEPLOY.md`](DEPLOY.md#rollback).

## Documentation

- [Backend service README](backend/README.md) — service details, local usage and test notes
- Built-in docs: [`frontend/content/docs/`](frontend/content/docs/) — user guide (editor, Params processor) and profile development (creating a profile, manifest reference, animations, shader effects, authored frames, client reference, build and assets)
- [Production deployment and rollback](DEPLOY.md)
- [Monorepo deploy design](docs/superpowers/specs/2026-11-26-monorepo-deploy-design.md) and [implementation plan](docs/superpowers/plans/2026-11-26-monorepo-deploy.md)
