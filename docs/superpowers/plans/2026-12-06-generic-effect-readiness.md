# Generic effect readiness contract

## Context

`__jitterReady` and `__jitterFailed` currently exist only in the
`garrison-cat-badge` profile and in e2e/unit assertions. Backend generation and
the shared effect controller do not read them. They are legacy profile-specific
observables and leak a private profile concept into tests.

The generic runtime already has `__badgeEffectReady`, `__badgeEffectFailed`, and
`__badgeEffectApply` in `packages/profiles/src/effects/types.ts`. Use that
contract instead. No new global surface is needed.

## Files to change

- `packages/profiles/src/garrison-cat-badge/Badge.tsx`
- `packages/profiles/src/garrison-cat-badge.test.ts`
- `backend/test/live-canvas.e2e-spec.ts`
- `backend/test/jitter-failure.e2e-spec.ts`

## Tasks

### 1. Replace profile-specific readiness assertions in profiles test

**RED:** Update `packages/profiles/src/garrison-cat-badge.test.ts` so the
jitter client-script test asserts the bundle contains `__badgeEffectReady` and
`__badgeEffectFailed`, and no longer asserts `__jitterReady` /
`__jitterFailed`. Run `pnpm --filter @badges/profiles test`; the test must fail
because the garrison profile still emits only the legacy flags.

**GREEN:** In `packages/profiles/src/garrison-cat-badge/Badge.tsx`, remove the
`onReady` / `onError` assignments to `__jitterReady` / `__jitterFailed`. Keep
`markBadgeDone()` in `onStarted` and `markBadgeFailed(error)` in `onError`.
The shared controller already sets `__badgeEffectReady` on successful first
frame and `__badgeEffectFailed` in `fail()`.

**VERIFY:** `pnpm --filter @badges/profiles test` and
`pnpm --filter @badges/profiles check-types`.

### 2. Move backend e2e assertions to generic flags

**RED:** In `backend/test/live-canvas.e2e-spec.ts`, replace the
`__jitterReady` read with `__badgeEffectReady`. In
`backend/test/jitter-failure.e2e-spec.ts`, replace `__jitterFailed` with
`__badgeEffectFailed`. Also update the failure-injection hook to force failure
through the generic path used by the controller rather than a legacy profile
flag. Run targeted e2e and confirm the assertions initially fail for the
intended reason.

**GREEN:** The profile change from task 1 should make success assertions pass.
For failure injection, keep the existing forced `window.__badgeEffectApply`
failure path from `jitter-failure.e2e-spec.ts`; the controller's `fail()` sets
`__badgeEffectFailed`. Ensure no `__jitter*` strings remain in source or tests.

**VERIFY:** Targeted e2e:
`npx jest --config test/jest-e2e.json --runInBand --forceExit test/live-canvas.e2e-spec.ts`
and
`npx jest --config test/jest-e2e.json --runInBand --forceExit test/jitter-failure.e2e-spec.ts`.

### 3. Full verification

Run:
- `pnpm --filter @badges/profiles test`
- `pnpm --filter @badges/profiles check-types`
- `pnpm --filter @badges/profiles build`
- `pnpm --filter badge-generator-backend test`
- `pnpm backend:test:e2e --output-style=static`

All must pass. Search the tracked source tree for `__jitterReady` or
`__jitterFailed`; no matches should remain outside generated `dist` artifacts.

## Outcome

Profile-specific jitter flags disappear from source and tests. Readiness and
failure are observed only through the existing generic `__badgeEffect*`
contract.
