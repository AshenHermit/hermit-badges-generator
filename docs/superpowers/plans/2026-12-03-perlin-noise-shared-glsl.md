# Shared Perlin Noise GLSL Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the garrison-cat-badge jitter value-noise function with a reusable, shared Perlin (gradient) noise GLSL snippet.

**Architecture:** Add a pure GLSL string export to the effect-agnostic primitives module, then interpolate it into the existing profile fragment shader and swap the three call sites. Uniforms, manifest, controller and rendering pipeline are untouched.

**Tech Stack:** TypeScript, PIXI v8 filters (GLSL ES 3.0), Vitest, esbuild/pnpm workspace.

**Spec:** `docs/superpowers/specs/2026-12-03-perlin-noise-shared-glsl-design.md`

## Global Constraints

- GLSL ES 3.0 only: no `attribute`, `varying`, or `texture2D(` in the snippet.
- Helper names are prefixed: `perlinFade`, `perlinGrad`, `perlinNoise`; do not define bare `noise` or `hash`.
- `perlinNoise` maps its signed result to `[0, 1]` via `0.5 + 0.5 * ...`.
- `shader-primitives.ts` must not contain the word `jitter` (effect-agnostic boundary test).
- No new npm dependencies.
- Do not change `defaultUniforms` values: `uTime: 0`, `uAmplitude: 5.0`, `uNoiseScale: 1.0`, `uNoiseSpeed: 10.0`.
- Do not change `manifest.ts`, `client.ts`, `Badge.tsx`, `effect-controller.ts`, or `effects/index.ts`.
- **No commits:** `shader-primitives.ts` and `shaders.ts` already carry pre-existing uncommitted user edits. Leave all changes unstaged for the user to review; do not stage or commit unrelated dirty files.

## Review Focus

- **GLSL ES 3.0 syntax:** the shared string must not contain GLSL ES 1.00-only tokens — Task 1 test asserts no `attribute`/`varying`/`texture2D(`.
- **Effect-agnostic boundary:** a generic helper must not mention the consuming effect — Task 1 test asserts no `jitter`, and Task 1 verification runs `effect-agnostic.test.ts`.
- **Uniform contract:** the fragment must still declare `uTime`, `uAmplitude`, `uNoiseScale`, `uNoiseSpeed`, `uInputSize.zw` — Task 2 verification runs the existing `shaders.test.ts`.
- **Old noise fully removed:** no leftover `float hash(` or `3.0 - 2.0 * f` smoothstep — Task 2 test asserts both absent.
- **Call sites preserved:** exactly three noise samples (`nx`, `ny`, `n`) at the same coordinates — Task 2 test asserts three `perlinNoise(uvS` occurrences.

---

### Task 1: Shared Perlin GLSL snippet

**Files:**
- Create: `packages/profiles/src/effects/shader-primitives.test.ts`
- Modify: `packages/profiles/src/effects/shader-primitives.ts` (append near `hueRotationMatrix`)

**Interfaces:**
- Consumes: nothing new; the module already exports generic shader helpers.
- Produces: `export const perlinNoiseGlsl: string` containing GLSL functions `vec2 perlinFade(vec2 t)`, `vec2 perlinGrad(vec2 p)`, `float perlinNoise(vec2 p)` (returns `[0,1]`).

- [ ] **Step 1: Write the failing test**

Create `packages/profiles/src/effects/shader-primitives.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { perlinNoiseGlsl } from './shader-primitives.js';

describe('perlinNoiseGlsl', () => {
  it('provides gradient-noise helpers in GLSL ES 3.0', () => {
    expect(perlinNoiseGlsl).toContain('vec2 perlinFade(vec2 t)');
    expect(perlinNoiseGlsl).toContain('vec2 perlinGrad(vec2 p)');
    expect(perlinNoiseGlsl).toContain('float perlinNoise(vec2 p)');
    expect(perlinNoiseGlsl).toContain('t * (t * 6.0 - 15.0) + 10.0');
    expect(perlinNoiseGlsl).toContain('0.5 + 0.5 * mix');
    expect(perlinNoiseGlsl).not.toMatch(/\battribute\b|\bvarying\b|texture2D\s*\(/);
  });

  it('stays effect-agnostic', () => {
    expect(perlinNoiseGlsl).not.toMatch(/jitter/i);
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `pnpm --filter @badges/profiles exec vitest run src/effects/shader-primitives.test.ts`

Expected: FAIL — `perlinNoiseGlsl` is not exported.

- [ ] **Step 3: Implement the export**

In `packages/profiles/src/effects/shader-primitives.ts`, export a `perlinNoiseGlsl` string containing:
- `perlinFade(vec2 t)`: quintic fade `t*t*t*(t*(t*6.0-15.0)+10.0)`.
- `perlinGrad(vec2 p)`: angle from a sine-based hash of `dot(p, vec2(127.1, 311.7))`, returned as `vec2(cos(a), sin(a))`.
- `perlinNoise(vec2 p)`: lattice corners from `floor(p)`, offsets from `fract(p)`, four gradient dot products at `i`, `i+(1,0)`, `i+(0,1)`, `i+(1,1)`, nested `mix` through `perlinFade(f)`, returned as `0.5 + 0.5 * mixed`.

Keep the string generic and free of the word `jitter`.

- [ ] **Step 4: Run the tests to verify they pass**

Run: `pnpm --filter @badges/profiles exec vitest run src/effects/shader-primitives.test.ts src/effects/effect-agnostic.test.ts`

Expected: both files PASS.

- [ ] **Step 5: Stop before committing**

Run `git status --short`. Do not stage or commit: the two target files already had pre-existing edits before this task. Leave the new test and the modified primitive unstaged.

---

### Task 2: Wire the snippet into the jitter shader

**Files:**
- Modify: `packages/profiles/src/garrison-cat-badge/shaders.ts:1-107` (import, string interpolation, function deletion, call sites, doc comment)
- Modify: `packages/profiles/src/garrison-cat-badge/shaders.test.ts` (add assertions)

**Interfaces:**
- Consumes: `perlinNoiseGlsl` from Task 1, imported from `../effects/shader-primitives.js`.
- Produces: the same `jitterFragment` export, now built from the shared snippet; no signature changes.

- [ ] **Step 1: Write the failing test**

Append this test to `describe('garrison jitter shaders')` in `packages/profiles/src/garrison-cat-badge/shaders.test.ts`:

```ts
it('uses the shared Perlin snippet instead of value noise', () => {
  expect(jitterFragment).toContain('vec2 perlinFade(vec2 t)');
  expect(jitterFragment).toContain('vec2 perlinGrad(vec2 p)');
  expect(jitterFragment).toContain('0.5 + 0.5 * mix');
  expect(jitterFragment.match(/perlinNoise\(uvS/g) ?? []).toHaveLength(3);
  expect(jitterFragment).not.toContain('float hash(');
  expect(jitterFragment).not.toContain('3.0 - 2.0 * f');
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `pnpm --filter @badges/profiles exec vitest run src/garrison-cat-badge/shaders.test.ts`

Expected: FAIL — `jitterFragment` does not contain the `perlin*` helpers.

- [ ] **Step 3: Replace the noise function**

In `packages/profiles/src/garrison-cat-badge/shaders.ts`:
- Import `perlinNoiseGlsl` from `../effects/shader-primitives.js`.
- Interpolate `${perlinNoiseGlsl}` inside the `jitterFragment` template literal, after the uniform declarations and before `void main`.
- Delete `float hash(vec2 p)` and `float noise(vec2 p)` entirely.
- Change the three `noise(uvS * uNoiseScale + ...)` calls (for `nx`, `ny`, `n`) to `perlinNoise(...)`, leaving their coordinate expressions untouched.
- Update the file and `jitterFragment` doc comments from value noise to Perlin gradient noise from the shared snippet.
- Leave `jitterVertex`, `defaultUniforms`, `jitterUniformGroupName` and all `uniform` declarations unchanged.

- [ ] **Step 4: Run the focused tests to verify they pass**

Run: `pnpm --filter @badges/profiles exec vitest run src/garrison-cat-badge/shaders.test.ts src/effects/shader-primitives.test.ts src/effects/effect-agnostic.test.ts`

Expected: all files PASS.

- [ ] **Step 5: Verify the whole package**

Run from the repo root:
- `pnpm --filter @badges/profiles test`
- `pnpm --filter @badges/profiles exec tsc --noEmit -p tsconfig.json`
- `pnpm profiles:build`

Expected: full suite PASS, type-check clean, build succeeds. After the build, run `git status --short` and confirm no unexpected tracked output changed; leave everything unstaged.

- [ ] **Step 6: Stop before committing**

Do not commit. All changes stay in the working tree for user review, because the target files already contained pre-existing edits.
