# Badge Presets Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Declare named presets in badge manifests and load them into the badge edit panel via a `Presets` modal.

**Architecture:** `ProfileConfig.presets` is validated once in `defineProfile()` and flows unchanged through `@badges/profiles` → `TemplateDefinition` → `GET /api/v1/templates/:id` → `TemplateMetadata`. The frontend reuses `parseGenerateUrl`/`validateParsedLink` from Parse URL and `generator.loadParsed` to apply a preset.

**Tech Stack:** TypeScript 5.9, NestJS 11, Next.js 16 / React 19, Vitest, Jest, pnpm workspaces + Nx.

**Spec:** `backlog/badge-presets.md`

## Global Constraints

- `params` is a query string without leading `?`, `/`, `http://`, `https://`, or `#`, with at least one parameter and no duplicate keys.
- `template` inside `params` is allowed and ignored; current `template.id` always wins.
- All keys in `params` other than `template` must be known to the manifest (base `variables` + all `animations[].variables` + `format`, `height`, `animation`, `_processor`, `_`).
- `slug` matches `/^[a-z0-9-]+$/` and is unique within a manifest's `presets`.
- `name`, `slug`, `description`, `params` are non-empty strings.
- Existing uncommitted edits in `packages/profiles/src/dna-badge/` must be preserved (do not overwrite `opacity`).

## Review Focus

- `params` containing `template=other-badge` → preset still targets current template and ignores `template`.
- `params` with unknown key or duplicate key → rejected by `defineProfile()` validation.
- `params` with invalid value (e.g. `height=abc`, bad `_processor`) → dialog shows error, panel unchanged.
- Switching template in panel → dialog lists only presets of the currently selected template.
- Empty `presets` → dialog shows empty state, no crash.

---

### Task 1: `ProfilePreset` type and `defineProfile()` validation

**Files:**
- Modify: `packages/profiles/src/types.ts`
- Modify: `packages/profiles/src/define-profile.ts`
- Modify: `packages/profiles/src/index.ts`
- Test: `packages/profiles/src/define-profile.test.ts`

**Interfaces:**
- Produces: `export interface ProfilePreset { name: string; slug: string; description: string; params: string; }` in `types.ts`, re-exported from `index.ts`; `presets?: ProfilePreset[]` in `ProfileConfig`.
- `defineProfile()` throws `Invalid profile manifest: presets...` on invalid presets and returns config unchanged on valid ones.

- [ ] **Step 1: Write failing tests** in `packages/profiles/src/define-profile.test.ts`:
  - valid preset with `template=other-badge` and `animation=idle&color=%2399C9CF` passes;
  - duplicate `slug`, invalid `slug`, empty `name`/`description`/`params`, leading `?`, `#`, duplicate keys, unknown param key each throw `/Invalid profile manifest: presets/`;
  - `format`, `height`, `animation`, `_processor`, `_` accepted as param keys; empty `description` accepted.
- [ ] **Step 2: Run `pnpm --filter @badges/profiles test` and verify new tests fail** with `presets` not recognized / no validation error.
- [ ] **Step 3: Implement `ProfilePreset`, `presets?: ProfilePreset[]` in `ProfileConfig`, `parsePresets()` in `validateConfig()`, and re-export `ProfilePreset` from `index.ts`.**
  Parse `params` with `new URLSearchParams(raw)` after rejecting leading `?`, `/`, `http://`, `https://`, `#`; reject duplicate keys by counting entries; allowed keys = base variable names + all animation variable names + `format`, `height`, `animation`, `_processor`, `template`.
- [ ] **Step 4: Run `pnpm --filter @badges/profiles test` and verify PASS.**
- [ ] **Step 5: Commit** `packages/profiles/src/{types.ts,define-profile.ts,index.ts,define-profile.test.ts}`.

### Task 2: Backend exposes `presets` in template metadata

**Files:**
- Modify: `backend/src/templates/template-definition.ts`
- Modify: `backend/src/templates/templates.controller.ts`
- Test: `backend/src/templates/templates.controller.spec.ts`

**Interfaces:**
- Consumes: `ProfilePreset` from `@badges/profiles`.
- Produces: `GET /api/v1/templates/:id` returns `presets: ProfilePreset[]` (empty array when none declared).

- [ ] **Step 1: Write failing test** in `backend/src/templates/templates.controller.spec.ts` asserting `getParameters('demo')` returns `presets` equal to `[{ name, slug, description, params }]` and `[]` when undefined.
- [ ] **Step 2: Run `pnpm backend:test -- templates.controller.spec.ts` and verify FAIL.**
- [ ] **Step 3: Re-export `ProfilePreset` in `template-definition.ts`; add `toPreset()` and `presets` field in `TemplatesController.getParameters()`.**
- [ ] **Step 4: Run `pnpm backend:test` and verify PASS.**
- [ ] **Step 5: Commit** `backend/src/templates/{template-definition.ts,templates.controller.ts,templates.controller.spec.ts}`.

### Task 3: Demo preset in `dna-badge/manifest.ts`

**Files:**
- Modify: `packages/profiles/src/dna-badge/manifest.ts`

- [ ] **Step 1: Append one `presets` entry** to the existing `defineProfile({...})` object without touching uncommitted `opacity`: `slug: 'idle-glow'`, `name: 'Idle Glow'`, `description: 'Idle animation with neon frame'`, `params: 'animation=idle&color=%2399C9CF&template=mglaroute-badge'` (demonstrates `template` being ignored).
- [ ] **Step 2: Run `pnpm profiles:build` and `pnpm --filter @badges/profiles test` and verify PASS.**
- [ ] **Step 3: Commit** only `packages/profiles/src/dna-badge/manifest.ts` (after confirming diff does not revert `opacity`).

### Task 4: Frontend `Presets` button and dialog

**Files:**
- Modify: `frontend/src/types/template.ts`
- Create: `frontend/src/components/presets-dialog.tsx`
- Create: `frontend/src/components/presets-dialog.test.tsx`
- Modify: `frontend/src/components/generator-panel.tsx`
- Modify: `frontend/src/components/generator-panel.test.tsx`

**Interfaces:**
- Consumes: `TemplateMetadata.presets?: Preset[]`, `ParsedBadgeLink`, `validateParsedLink`, `GeneratorApi.loadParsed`.
- Produces: `PresetsDialog({ open, onClose, template, onLoad })` where `onLoad: (preset: Preset) => string | null` (returns error message or `null` on success); `GeneratorPanel` wires `onLoad` to `parseGenerateUrl` + `validateParsedLink` + `generator.loadParsed`.

- [ ] **Step 1: Write failing tests** in `frontend/src/components/presets-dialog.test.tsx`:
  - renders list of presets with name/slug/description;
  - clicking load calls `onLoad(preset)` and closes on `null`;
  - shows error returned by `onLoad` and stays open;
  - empty state when `presets=[]`;
  - Escape closes dialog.
  And in `frontend/src/components/generator-panel.test.tsx`:
  - `Presets` button opens dialog, selecting a preset calls `generator.loadParsed` with expected state including `template` from `params` ignored.
- [ ] **Step 2: Run `pnpm frontend:test` and verify new tests FAIL.**
- [ ] **Step 3: Implement `Preset` type in `frontend/src/types/template.ts`, `presets-dialog.tsx` (modeled on `parse-url-dialog.tsx`), and `Presets` button + dialog wiring in `generator-panel.tsx`.**
  In `onLoad`: `parseGenerateUrl(\`/api/v1/generate?${preset.params}\`)`, build URL with `URLSearchParams` forcing `template=template.id`, call `validateParsedLink(parsed, template)`, report errors or call `generator.loadParsed({ values, format, height, animation, processorConfig })`.
- [ ] **Step 4: Run `pnpm frontend:test` and `pnpm frontend:check-types` and verify PASS.**
- [ ] **Step 5: Commit** `frontend/src/{types/template.ts,components/presets-dialog.tsx,components/presets-dialog.test.tsx,components/generator-panel.tsx,components/generator-panel.test.tsx}`.

### Task 5: Full validation

- [ ] **Step 1: Run `pnpm profiles:build`, `pnpm --filter @badges/profiles test`, `pnpm backend:test`, `pnpm frontend:test`, `pnpm frontend:check-types` — all PASS.**
- [ ] **Step 2: Manual smoke check** via `curl -s http://localhost:3000/api/v1/templates/dna-badge` if dev server is running; otherwise note skipped.
- [ ] **Step 3: Update `backlog/badge-presets.md` verdict checkboxes** if needed and commit.
