# Profile Host Capabilities Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Remove effect-specific decisions (`jitter`) from backend code by declaring host requirements on animation profiles.

**Architecture:** `AnimationProfile` gains optional booleans `livePreview` and `sourceFromDom`. The garrison profile enables both on its effect. `GenerationService` gates the WATCH bootstrap on `livePreview`; `BrowserRenderer` gates the one-off DOM screenshot on `sourceFromDom` from `input.template.animations`. No client hook or renderer selector/font contract changes.

**Tech Stack:** TypeScript, NestJS, Vitest, Jest, pnpm workspace.

**Spec:** `docs/superpowers/specs/2026-12-05-profile-host-capabilities-design.md`

## Global Constraints

- No `jitter` literal in `backend/src` implementation files. Unit-test fixtures should use synthetic slugs where practical; existing e2e fixtures stay as-is.
- Do not change `window.setBadgeTime(t, slug, source?)` signature or the `.github-badge` / `Lipstick Rage` renderer contract.
- Run `pnpm --filter @badges/profiles build` before backend tests: backend imports `packages/profiles/dist`.
- Working tree already contains unrelated user edits. Stage only files named in a task; never `git add -A`.
- Pre-existing stale assertions: `garrison-cat-badge.test.ts:56` and `template-manifest.service.spec.ts:46` expect `fps: 24, durationMs: 2000`, but `garrison-cat-badge/manifest.ts` declares `8 / 1000`. Do not change these values as part of this work; record failures instead.

## Review Focus

- WATCH on but profile lacks `livePreview` → no bootstrap script (test in Task 2).
- WATCH off with `livePreview` set → no bootstrap script (test in Task 2).
- `sourceFromDom` profile: only the first frame of that slug receives `sourceDataUrl`; later frames get none (test in Task 3).
- Unflagged animated slug with a set badge hook → no extra DOM screenshot and no `source` argument (test in Task 3).
- Non-boolean capability in manifest → rejected by `defineProfile` (test in Task 1).
- Unknown/static slug in a frame list → no DOM source lookup and no hook call (existing test in Task 3).

---

### Task 1: Declare capabilities in the profile manifest

**Files:**
- Modify: `packages/profiles/src/types.ts`
- Modify: `packages/profiles/src/define-profile.ts`
- Modify: `packages/profiles/src/garrison-cat-badge/manifest.ts`
- Modify: `packages/profiles/src/define-profile.test.ts`
- Modify: `packages/profiles/src/garrison-cat-badge.test.ts`

**Interfaces:**
- Consumes: `AnimationProfile`, `ProfileConfig` from `types.ts`; `defineProfile` from `define-profile.ts`.
- Produces: `AnimationProfile.livePreview?: boolean`, `AnimationProfile.sourceFromDom?: boolean`; validated and preserved by `defineProfile`; garrison's animated profile sets both to `true`.

- [ ] **Step 1: Write failing tests**

In `define-profile.test.ts` add two cases with `INVALID` expectation: an animation with `livePreview: 'yes' as never`, and one with `sourceFromDom: 1 as never`. Also assert a valid profile with both flags `true` is returned unchanged (`toEqual`). In `garrison-cat-badge.test.ts`, extend the timing assertion with `livePreview: true, sourceFromDom: true` inside the existing `toMatchObject`.

- [ ] **Step 2: Run tests to verify they fail**

Run: `pnpm --filter @badges/profiles exec vitest run src/define-profile.test.ts src/garrison-cat-badge.test.ts`
Expected: FAIL — invalid flags accepted / flags missing from manifest.

- [ ] **Step 3: Implement flags**

In `types.ts` add the two optional booleans to `AnimationProfile` with doc comments describing host behaviour. In `define-profile.ts`, add a boolean validator used by both branches of `parseAnimations` (static `none` and animated) and copy accepted flags into the returned objects. In `garrison-cat-badge/manifest.ts` set both flags on the animated profile, preserving its existing `fps`/`durationMs`.

- [ ] **Step 4: Run tests to verify they pass**

Run: `pnpm --filter @badges/profiles exec vitest run src/define-profile.test.ts src/garrison-cat-badge.test.ts`
Expected: capability assertions PASS; the pre-existing `fps/durationMs` mismatch may still fail — leave it unchanged.

- [ ] **Step 5: Commit**

```bash
git add packages/profiles/src/types.ts packages/profiles/src/define-profile.ts packages/profiles/src/garrison-cat-badge/manifest.ts packages/profiles/src/define-profile.test.ts packages/profiles/src/garrison-cat-badge.test.ts
git commit -m "feat(profiles): declare host capabilities on animation profiles"
```

### Task 2: Gate the live-preview bootstrap on the capability

**Files:**
- Modify: `backend/src/generation/generation.service.ts:96-99`
- Modify: `backend/src/generation/html-generation.spec.ts:112-149`

**Interfaces:**
- Consumes: `AnimationProfile.livePreview` from Task 1; `isWatchMode()` from `config/env`.
- Produces: unchanged `generateHtml(rawQuery): string`; injected script uses `data-badge-live-preview="${profile.slug}"` and still sets `window.__badgeLivePreview = true`.

- [ ] **Step 1: Write failing test**

Add to `html-generation.spec.ts`: with `process.env.WATCH = 'true'`, generating garrison HTML with an animated profile asserts `data-badge-live-preview="jitter"` and `window.__badgeLivePreview = true`. Convert the existing WATCH test name to say "flagged animation" and keep the unflagged-profile WATCH test (mglaroute + `hue`) asserting no `data-badge-live-preview`.

- [ ] **Step 2: Run test to verify current behaviour**

Run: `pnpm --filter badge-generator-backend exec jest --runInBand src/generation/html-generation.spec.ts`
Expected: PASS before implementation — this task removes the name, it must preserve behaviour.

- [ ] **Step 3: Replace the name check with the flag**

In `generation.service.ts`, replace `profile?.slug === 'jitter'` with `profile?.livePreview === true`; interpolate `profile.slug` into the data attribute. Keep the `isWatchMode()` guard and prefix placement.

- [ ] **Step 4: Run tests to verify they pass**

Run: `pnpm --filter badge-generator-backend exec jest --runInBand src/generation/html-generation.spec.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add backend/src/generation/generation.service.ts backend/src/generation/html-generation.spec.ts
git commit -m "refactor(generation): drive live bootstrap from profile capability"
```

### Task 3: Gate the DOM raster source on the capability

**Files:**
- Modify: `backend/src/rendering/browser-renderer.ts:142-181`
- Modify: `backend/src/rendering/browser-renderer.spec.ts:315-341`

**Interfaces:**
- Consumes: `AnimationProfile.sourceFromDom` from Task 1; `RenderFramesInput.template.animations` (already typed as `TemplateDefinition`).
- Produces: same `setBadgeTime(t, slug, source?)` call shape; `source` is the data URL of one DOM screenshot, supplied only to the first frame whose slug declares `sourceFromDom`.

- [ ] **Step 1: Write failing tests**

In `browser-renderer.spec.ts`, build `sourceDefinition` from the existing `definition` with `animations: [{ slug: 'source-effect', fps: 8, durationMs: 1000, sourceFromDom: true }]`. Replace the jitter-specific test with: (a) frames `[{time:0,slug:'source-effect'}, {time:500,slug:'source-effect'}]` → screenshot called twice total (one source capture + two frame screenshots is three; assert the source hook call exists and only the first carries `source`), and (b) frames with an unflagged slug `'hue'` → no `source` argument and no extra screenshot. Keep the existing hook-without-signature test unchanged.

- [ ] **Step 2: Run tests to verify they fail**

Run: `pnpm --filter badge-generator-backend exec jest --runInBand src/rendering/browser-renderer.spec.ts`
Expected: FAIL — unflagged slug currently receives no source (ok) but source-effect slug is unknown to current hard-coded check; assertion on `source` fails.

- [ ] **Step 3: Implement generic source capture**

In `browser-renderer.ts`, derive the set of frame slugs requiring a DOM source from `input.template.animations` via `sourceFromDom === true`; screenshot `.github-badge` once when such a frame exists and store the data URL in a generic `domSource`. In the frame loop, pass `source: domSource` only for such a slug and clear `domSource` after that first use. Leave the `setBadgeTime` presence check and rAF/screenshot sequence unchanged.

- [ ] **Step 4: Run tests to verify they pass**

Run: `pnpm --filter badge-generator-backend exec jest --runInBand src/rendering/browser-renderer.spec.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add backend/src/rendering/browser-renderer.ts backend/src/rendering/browser-renderer.spec.ts
git commit -m "refactor(rendering): derive DOM frame source from profile capability"
```

### Task 4: Full verification

**Files:** none (read-only checks)

- [ ] **Step 1: Rebuild profiles**

Run: `pnpm --filter @badges/profiles build`
Expected: build succeeds.

- [ ] **Step 2: Run all profile tests**

Run: `pnpm --filter @badges/profiles test`
Expected: PASS (or only pre-existing failures unrelated to capabilities — record them).

- [ ] **Step 3: Run all backend unit tests**

Run: `pnpm --filter badge-generator-backend test -- --runInBand`
Expected: capability-related specs PASS; golden PNG unchanged. Pre-existing stale timing fixtures may fail — report, do not fix here.

- [ ] **Step 4: Check the boundary**

Run: `rg -n "jitter" backend/src --glob '!*.spec.ts'`
Expected: no matches.

- [ ] **Step 5: Report**

Summarize changed files, test results, and any pre-existing failures left untouched.
