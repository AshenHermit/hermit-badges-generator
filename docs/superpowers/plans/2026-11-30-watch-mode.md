# Watch Mode Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add `WATCH` env mode that bypasses backend caches completely and makes frontend Apply force-refresh via `NEXT_PUBLIC_WATCH`.

**Architecture:** Centralize env truthiness in a new backend `config/env.ts` helper. `isWatchMode()` short-circuits `isCacheDisabled()` and `isFreshTemplate()`. Replace ad hoc env parsing in cache services and template services. Frontend hook reads build-time `NEXT_PUBLIC_WATCH`; when true, Apply adds a `_=<timestamp>` cache-buster so img/iframe refetch.

**Tech Stack:** NestJS (backend), Next.js (frontend), Jest, pnpm, Nx.

**Spec:** `docs/superpowers/specs/2026-11-30-watch-mode-design.md`

## Global Constraints
- Truthy env values: `['1', 'true', 'yes']` (trimmed, lowercased).
- `WATCH` is startup-read on backend (like existing flags). `NEXT_PUBLIC_WATCH` is build-time on frontend.
- No new runtime dependencies.
- Non-watch behavior unchanged; existing `CACHE_DISABLED`, `FRESH_TEMPLATE`, `FRESH_MANIFEST` keep working.
- Verification uses direct jest commands, not Nx wrappers (Nx injects `CACHE_DISABLED=true`): `pnpm --dir backend run test --runInBand`, `pnpm --dir backend run test:e2e`, `pnpm --dir frontend test`.
- Frontend AGENTS.md: before writing frontend code, read relevant guide under `frontend/node_modules/next/dist/docs/` if present; if absent, follow existing `process.env.NEXT_PUBLIC_*` usage in `frontend/src/lib/api.ts`.

## Review Focus
- `WATCH=1` but `CACHE_DISABLED=false`, `FRESH_TEMPLATE=false` → both bypasses active. Test: env helper spec.
- `WATCH` unset, legacy flags set → behavior unchanged. Test: env helper spec + existing cache/fresh specs.
- Redis cache with `WATCH=1` must skip Redis I/O entirely. Test: redis-cache spec with WATCH.
- Memory cache with `WATCH=1` must skip get/set. Test: memory-cache spec with WATCH.
- `NEXT_PUBLIC_WATCH=true` + `dirty === false` + Apply click → URL gains `_` cache-buster, previewUrl/linkUrl/iframeUrl change. Test: `use-generator` Apply watch spec.
- `NEXT_PUBLIC_WATCH` unset/false + `dirty === false` + Apply → no URL change (current behavior). Test: `use-generator` existing spec.

---

### Task 1: Backend env helper + cache bypass

**Files:**
- Create: `backend/src/config/env.ts`
- Create: `backend/src/config/env.spec.ts`
- Modify: `backend/src/cache/memory-cache.service.ts`
- Modify: `backend/src/cache/redis-cache.service.ts`
- Test: `backend/src/cache/cache.spec.ts`, `backend/src/cache/redis-cache.service.spec.ts`

**Interfaces:**
- Produces:
  - `isTruthyEnv(name: string): boolean` — trimmed/lower `'1'|'true'|'yes'`.
  - `isWatchMode(): boolean` — `isTruthyEnv('WATCH')`.
  - `isCacheDisabled(): boolean` — `isWatchMode() || isTruthyEnv('CACHE_DISABLED')`.
  - `isFreshTemplate(): boolean` — `isWatchMode() || isTruthyEnv('FRESH_TEMPLATE') || isTruthyEnv('FRESH_MANIFEST')`.
- Consumes: none.

- [ ] **Step 1: Write the failing test**

In `backend/src/config/env.spec.ts`, save/restore `process.env.WATCH`, `CACHE_DISABLED`, `FRESH_TEMPLATE`, `FRESH_MANIFEST` in `beforeEach`/`afterEach`. Write tests:
```ts
describe('env helpers', () => {
  it('WATCH=1 makes cache disabled and fresh template true even when legacy flags are false', () => {
    process.env.WATCH = '1';
    process.env.CACHE_DISABLED = 'false';
    process.env.FRESH_TEMPLATE = 'false';
    process.env.FRESH_MANIFEST = 'false';
    expect(isCacheDisabled()).toBe(true);
    expect(isFreshTemplate()).toBe(true);
  });
  it('legacy flags still work without WATCH', () => {
    delete process.env.WATCH;
    process.env.CACHE_DISABLED = 'YeS';
    process.env.FRESH_MANIFEST = 'true';
    expect(isCacheDisabled()).toBe(true);
    expect(isFreshTemplate()).toBe(true);
  });
  it('all flags unset means neither bypass', () => {
    for (const k of ['WATCH','CACHE_DISABLED','FRESH_TEMPLATE','FRESH_MANIFEST']) delete process.env[k];
    expect(isCacheDisabled()).toBe(false);
    expect(isFreshTemplate()).toBe(false);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm --dir backend run test --runInBand --testPathPattern=config/env.spec.ts`
Expected: FAIL — module not found.

- [ ] **Step 3: Implement `backend/src/config/env.ts`**

Export the four functions exactly as listed in Interfaces. Reuse one `TRUTHY_VALUES` constant. Keep `FRESH_TEMPLATE` precedence over `FRESH_MANIFEST` in code comment.

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm --dir backend run test --runInBand --testPathPattern=config/env.spec.ts`
Expected: PASS.

- [ ] **Step 5: Replace ad hoc parsing in cache services**

In `memory-cache.service.ts`, remove local `['1','true','yes']` parsing in constructor; set `this.disabled = isCacheDisabled()` imported from `../config/env`. In `redis-cache.service.ts`, replace `isDisabled()` body with `return isCacheDisabled()` (keep the method name to avoid call-site churn).

- [ ] **Step 6: Add WATCH cases to cache specs**

In `backend/src/cache/cache.spec.ts` and `redis-cache.service.spec.ts`, add tests setting `process.env.WATCH='1'` with `CACHE_DISABLED='false'` and asserting no cache get/set effect. Mirror existing disabled-cache test structure.

- [ ] **Step 7: Run cache tests**

Run: `pnpm --dir backend run test --runInBand --testPathPattern=cache`
Expected: PASS.

- [ ] **Step 8: Commit**

```bash
git add backend/src/config/env.ts backend/src/config/env.spec.ts backend/src/cache/memory-cache.service.ts backend/src/cache/redis-cache.service.ts backend/src/cache/cache.spec.ts backend/src/cache/redis-cache.service.spec.ts
git commit -m "feat(config): add WATCH env mode bypassing caches"
```

### Task 2: Wire WATCH into fresh template reads

**Files:**
- Modify: `backend/src/rendering/template.service.ts`
- Modify: `backend/src/templates/template-manifest.service.ts`
- Modify: `backend/src/generation/generation.service.ts`
- Test: `backend/src/rendering/template.service.spec.ts`, `backend/src/generation/generation.service.spec.ts`

**Interfaces:**
- Consumes: `isFreshTemplate()` from `../config/env` (Task 1).
- Produces: `isFreshTemplate` re-exported from `template.service.ts` for compatibility.

- [ ] **Step 1: Write failing test**

In `backend/src/rendering/template.service.spec.ts`, add a test that writes a temp template file, sets `process.env.WATCH='1'` with `FRESH_TEMPLATE='false'`, constructs `TemplateService`, reads once, modifies file on disk, reads again, and asserts the second read sees new content (fresh re-read). Mirror existing fresh test at line ~95.

In `generation.service.spec.ts`, add a WATCH case mirroring the existing fresh-cache-bypass test (`:196`): set `WATCH='1'`, `FRESH_TEMPLATE='false'`, assert cache.get not called.

- [ ] **Step 2: Run tests to verify they fail**

Run: `pnpm --dir backend run test --runInBand --testPathPattern='template.service.spec.ts|generation.service.spec.ts'`
Expected: FAIL — WATCH not honored.

- [ ] **Step 3: Wire helper into services**

In `template.service.ts`: delete local `FRESH_VALUES` and `isFreshTemplate` body; `export { isFreshTemplate } from '../config/env';` and import it for internal `private readonly fresh = isFreshTemplate()`. In `template-manifest.service.ts` and `generation.service.ts`, change import of `isFreshTemplate` from `../rendering/template.service` to `../config/env`.

- [ ] **Step 4: Run tests to verify they pass**

Run: `pnpm --dir backend run test --runInBand --testPathPattern='template.service.spec.ts|generation.service.spec.ts'`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add backend/src/rendering/template.service.ts backend/src/templates/template-manifest.service.ts backend/src/generation/generation.service.ts backend/src/rendering/template.service.spec.ts backend/src/generation/generation.service.spec.ts
git commit -m "feat(watch): honor WATCH for template and manifest freshness"
```

### Task 3: Frontend Apply force-refresh in watch mode

**Files:**
- Modify: `frontend/src/hooks/use-generator.ts`
- Modify: `frontend/src/hooks/use-generator.test.tsx`
- Modify: `frontend/src/components/generator-panel.tsx` (only if needed for `watch` prop/title)
- Test: `frontend/src/hooks/use-generator.test.tsx`

**Interfaces:**
- Consumes: `buildGenerateSearch`, `buildAbsoluteGenerateUrl`, `buildAbsoluteHtmlUrl` from `@/lib/api`.
- Produces: `GeneratorApi` unchanged (no new required fields); `watch` read internally from `process.env.NEXT_PUBLIC_WATCH`.

- [ ] **Step 1: Check Next.js agent guidance**

Run: `Get-ChildItem frontend/node_modules/next/dist/docs -ErrorAction SilentlyContinue`
If docs exist, read the one covering environment variables / client components before editing. Follow any deprecation notice. If none, rely on existing `NEXT_PUBLIC_API_BASE_URL` usage.

- [ ] **Step 2: Write failing test**

In `use-generator.test.tsx`, add test: render hook with a template, set `process.env.NEXT_PUBLIC_WATCH = 'true'`, capture `previewUrl`, call `act(() => result.current.apply())` while `dirty === false`, assert `previewUrl` changed and contains `_=`. Restore env afterward. Mirror existing hook test setup.

- [ ] **Step 3: Run test to verify it fails**

Run: `pnpm --dir frontend exec jest src/hooks/use-generator.test.tsx --runInBand`
Expected: FAIL — URL unchanged.

- [ ] **Step 4: Implement watch-aware Apply**

In `use-generator.ts`: add module-level `const WATCH = ['1','true','yes'].includes((process.env.NEXT_PUBLIC_WATCH ?? '').trim().toLowerCase());` and `const [refreshNonce, setRefreshNonce] = useState(0);`. Change `appliedSearch` from raw state to derived:
```ts
const [appliedDraft, setAppliedDraft] = useState(() => /* existing buildGenerateSearch init */);
const appliedSearch = useMemo(
  () => (WATCH && refreshNonce ? `${appliedDraft}${appliedDraft ? '&' : '?'}_=${refreshNonce}` : appliedDraft),
  [appliedDraft, refreshNonce],
);
```
`apply()`: `if (WATCH && !dirty) setRefreshNonce(n => n + 1); else if (dirty) { setAppliedDraft(draftSearch); setRefreshNonce(0); }`.
All other API fields unchanged.

- [ ] **Step 5: Run test to verify it passes**

Run: `pnpm --dir frontend exec jest src/hooks/use-generator.test.tsx --runInBand`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add frontend/src/hooks/use-generator.ts frontend/src/hooks/use-generator.test.tsx
git commit -m "feat(watch): force badge refresh on Apply when WATCH enabled"
```

### Task 4: Docs and full verification

**Files:**
- Modify: `backend/.env.example`, `.env.example`, `README.md`, `backend/README.md`
- Test: none new.

**Interfaces:** none.

- [ ] **Step 1: Update env examples and READMEs**

Add `WATCH=false` (backend, root .env.example) with comment "when true, bypasses all caches and re-reads templates/manifests each request; equivalent to CACHE_DISABLED + FRESH_TEMPLATE". Add `NEXT_PUBLIC_WATCH=false` for frontend builds with comment "when true, Apply always refreshes the badge". Update README dev sections to describe the combined flag and Apply behavior. Keep deprecated `FRESH_MANIFEST` note.

- [ ] **Step 2: Run full direct verification**

Run:
```bash
pnpm --dir backend run test --runInBand
pnpm --dir backend run test:e2e
pnpm --dir frontend test -- --runInBand
pnpm backend:build
```
Expected: all PASS. Note: Nx `backend:test` / `backend:test:e2e` wrappers inject `CACHE_DISABLED=true` and will fail cache specs; use direct commands above as authoritative.

- [ ] **Step 3: Commit**

```bash
git add README.md backend/README.md backend/.env.example .env.example
git commit -m "docs: document WATCH and NEXT_PUBLIC_WATCH dev flags"
```
