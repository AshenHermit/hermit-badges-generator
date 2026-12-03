# Shared Perlin noise GLSL snippet — short design

## Intent

Replace the value-noise function (`hash` + manual smoothstep) used by the
garrison-cat-badge jitter shader with 2D gradient (Perlin) noise. The noise must
live in the shared, effect-agnostic effects layer so other profiles can reuse
it; the jitter effect itself, its uniforms and its animation config stay as-is.

Decision from the conversation: chosen approach **B — shared GLSL snippet**, not
an inline copy in `garrison-cat-badge/shaders.ts`.

## Approaches

1. **Export a GLSL string from `effects/shader-primitives.ts` and interpolate it
   into `jitterFragment` (chosen).** One implementation in the generic library;
   profile shaders opt in by interpolation. Cost: shader text is assembled from
   a template literal, and `shaders.ts` gains a one-line import from the
   effects layer.
2. Inline Perlin functions in `garrison-cat-badge/shaders.ts`. Smaller diff, no
   new import, but the next profile needing noise would copy the GLSL.
   Rejected: user explicitly wants the shared snippet.
3. Precompute a Perlin texture with Jimp and sample a second sampler in the
   controller. Rejected: changes texture plumbing for a function replacement.

## How it works

- Add `perlinNoiseGlsl` to `packages/profiles/src/effects/shader-primitives.ts`:
  a GLSL ES 3.0 source string with `perlinFade`, `perlinGrad` and `perlinNoise`.
  Classic gradient noise: integer lattice corners, gradient vectors from an
  angle hash, dot products with corner-relative offsets, quintic fade, nested
  `mix`. Return the signed result mapped into `[0, 1]` with `0.5 + 0.5 * value`
  so existing callers keep their `[0, 1]` contract.
- Keep names prefixed (`perlin*`) instead of redefining `noise`/`hash`, to avoid
  collisions with GLSL built-ins and with profile-local helpers.
- In `packages/profiles/src/garrison-cat-badge/shaders.ts`: import
  `perlinNoiseGlsl`, interpolate it into `jitterFragment` beside the existing
  uniform declarations, delete `hash()` and the old `noise()`, and change the
  three call sites (`nx`, `ny`, `n`) to `perlinNoise(...)`.
- No changes to `jitterVertex`, `defaultUniforms`, `jitterUniformGroupName`,
  `manifest.ts`, `client.ts`, `Badge.tsx`, `effect-controller.ts`, or the public
  `effects/index.ts` surface.

## Goals / non-goals

- Goal: jitter uses true gradient noise from a reusable generic snippet.
- Non-goal: new uniforms, new manifest variables, animation slugs, or visible
  tuning knobs.
- Anti-goal: retuning `uNoiseScale`, `uAmplitude` or `uNoiseSpeed` defaults.
  Perlin has a different character from value noise, so the motion will look
  different; if it looks unusable, report back instead of silently tuning.
- Non-goal: changing static (`animation=none`) badge bytes.

## Constraints

- PIXI v8 filters here use GLSL ES 3.0 (`in`/`out`, `texture()`), so the snippet
  must not use GLSL ES 1.00-only syntax (`attribute`, `varying`, `texture2D`).
- `effects/effect-agnostic.test.ts` forbids the word `jitter` in
  `shader-primitives.ts`. The snippet must stay generic.
- Existing `shaders.test.ts` checks uniforms and GLSL ES 3.0 syntax, not the
  noise implementation, so it should keep passing unchanged.
- No new npm dependencies.

## Left to the builder

- Add a focused test: `jitterFragment` contains `perlinNoise` and no longer
  contains `float hash(`; optionally check the shared snippet exports the three
  `perlin*` helpers.
- Run `pnpm --filter @badges/profiles test`, type-check, and the package build.
