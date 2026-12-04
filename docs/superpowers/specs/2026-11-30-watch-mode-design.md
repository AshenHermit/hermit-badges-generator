# Watch mode design (2026-11-30)

## Intent / why
Developer ergonomics for badge-template work. Today a dev must set three
env flags (`CACHE_DISABLED`, `FRESH_TEMPLATE`/`FRESH_MANIFEST`) and restart
the backend to get "edit file -> refresh -> see change", plus the frontend
Apply button is a no-op when params are unchanged (`dirty === false`), so
there is no way to force a re-render after editing a template without
changing a param. Goal: one `WATCH` flag for backend + one
`NEXT_PUBLIC_WATCH` flag for frontend, and Apply always refreshes in watch
mode.

## Goals
1. `WATCH=true` (truthy values `1/true/yes`, same as existing flags) makes
   backend:
   - image response cache bypass on both get and set (equivalent to
     `CACHE_DISABLED=true`),
   - template.html and manifest.json re-read from disk every request
     (equivalent to `FRESH_TEMPLATE=true`, including the deprecated
     `FRESH_MANIFEST` alias path).
2. Existing flags keep working; `WATCH` is additive and is read the same
   way (startup-read). If `WATCH` is truthy it wins; otherwise existing
   env logic applies unchanged.
3. With `NEXT_PUBLIC_WATCH=true` at build time, clicking Apply forces a
   badge refresh even when `dirty === false`, by adding a cache-busting
   query parameter (e.g. `_=<timestamp>`) to the applied URL so img/iframe
   re-request and the backend regenerates from fresh files.
4. Without watch flags, behavior is byte-for-byte unchanged (including
   Apply no-op when not dirty, and cache/fresh semantics).
5. Docs updated: root README, backend README, `.env.example` files.

## Non-goals / anti-goals
- No real file watcher (no chokidar/fs.watch/server push). This remains
  request-driven "watch": edits appear on next refresh/Apply.
- No change to prod cache behavior unless someone explicitly sets WATCH.
- No new runtime dependencies.
- No removal of deprecated `FRESH_MANIFEST` alias.

## Constraints
- Backend env flags are startup-read; `WATCH` will follow suit. Changing
  env still requires a restart (acceptable; documented).
- Frontend `NEXT_PUBLIC_WATCH` is a Next.js build-time inlined value;
  changing it requires frontend rebuild/restart. Acceptable; documented.
- Must not break golden/e2e tests. E2E cache tests rely on both bypass
  flags being *false*; they set/restore env per-test and must keep passing.
- `isFreshTemplate()` currently lives in `backend/src/rendering/template.service.ts`
  and is imported by three consumers. `CACHE_DISABLED` is parsed ad hoc
  in `memory-cache.service.ts` and `redis-cache.service.ts`. Consolidate
  into a shared env helper for truthiness, but keep the public function
  names and behavior stable.

## Approaches considered
1. (**Chosen**) Shared `env.ts` helper with `isTruthy(name)` and
   `isWatchMode()`, `isCacheDisabled()`, `isFreshTemplate()`. `WATCH`
   short-circuits both `isCacheDisabled()` and `isFreshTemplate()`.
   Frontend reads `process.env.NEXT_PUBLIC_WATCH` directly in the hook.
   Pros: single source of truth, minimal call-site churn, additive.
   Cons: one small new module.
2. Set `CACHE_DISABLED`/`FRESH_TEMPLATE` programmatically at startup when
   `WATCH=true`. Pros: no consumer changes. Cons: global mutation, order
   dependent, fragile in tests, hidden behavior. Rejected.
3. Frontend calls a backend `/api/config` to learn watch state. Pros: no
   rebuild needed. Cons: new endpoint, async complexity, more moving
   parts. Rejected in favor of build-time `NEXT_PUBLIC_WATCH` per user.

## Decided how
- Backend: new `backend/src/config/env.ts` exporting `isTruthyEnv`,
  `isWatchMode`, `isCacheDisabled`, `isFreshTemplate`. `isCacheDisabled`
  returns true if `isWatchMode()` or `CACHE_DISABLED` truthy.
  `isFreshTemplate` returns true if `isWatchMode()` or `FRESH_TEMPLATE`
  truthy or `FRESH_MANIFEST` truthy (alias, keeps precedence comment).
- Replace ad hoc parsing in `memory-cache.service.ts`,
  `redis-cache.service.ts`, `template.service.ts`,
  `template-manifest.service.ts`, `generation.service.ts` with imports
  from the helper. Keep `isFreshTemplate()` re-exported from
  `template.service.ts` for compatibility if any imports rely on it.
- Frontend: `use-generator.ts` reads a `watch` boolean from
  `process.env.NEXT_PUBLIC_WATCH` using the same truthy matcher; `apply()`
  increments a `refreshNonce` when `watch && !dirty`; include nonce in
  `appliedSearch` as a `_` param so URLs change and img/iframe refetch.
  When not watch, behavior unchanged (`if (dirty)` only).
- Docs: mention `WATCH` in root README, backend README, `.env.example`
  files; mention `NEXT_PUBLIC_WATCH` for frontend builds.

## Left to builder
- Exact cache-buster param name (`_` vs `t` vs `watch`) — pick one that
  doesn't collide with template params; prefer `_`.
- Whether to update `GeneratorApi` type with `watch` flag — expose it if
  useful for the button label/title, otherwise keep internal.
- Test strategy: unit-test the env helper and `apply()` in watch mode;
  keep existing cache/fresh specs green; run direct jest commands
  (`pnpm --dir backend run test --runInBand`, `pnpm --dir frontend test`)
  because Nx targets inject `CACHE_DISABLED=true`.
