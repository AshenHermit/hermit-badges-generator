# Float and boolean parameter types — design

Date: 2026-12-21
Source: `backlog/float-boolean-parameter-types.md`

## Intent

Badge authors currently model fractional numbers as `string` and flags as
two-option `select`. Add first-class `float` and `boolean` parameter types so
manifests can declare numeric ranges/steps and editors get proper controls
(number input / animate-ui Slider / animate-ui Switch), while keeping the
existing expression workflow intact.

## Goals
- `float` with `min`/`max`/`step` and `input` (default) or `slider` UI.
- `boolean` with a Switch control.
- Both types work in expression mode (Switch + CodeEditor already exist in
  `ParameterField`).
- Manifest validation, backend normalization, API metadata, frontend types,
  URL defaults and tests all updated.

## Non-goals
- Changing existing `string`/`color`/`integer`/`select` behavior.
- Changing the `_processor` URL format (`expressionMode`/`expressions` already
  stored as string maps).
- Migrating existing manifests to the new types (types are opt-in).
- Creating a GitHub issue (gh unavailable; local spec is the source of truth).

## Constraints
- Backend sees only query strings; `ParameterValues` is `Record<string, string>`.
- `evaluateExpression()` returns `String(result)`; `null`/`undefined` become `""`.
- Working tree has unrelated uncommitted changes; avoid touching them.
- Animate UI `^2.4.6` and `motion` already installed; import pattern matches
  `frontend/src/components/ui/tabs.tsx`.

## Approaches
1. **Extend existing type unions + branch in `ParameterField` (chosen).**
   Add `float`/`boolean` to `TemplateVariableType`/`ParameterType`, add
   `normalizeFloat`/`normalizeBoolean` next to `normalizeInteger`, add `ui` and
   `step` to metadata, branch in `ParameterField`. Minimal surface, reuses all
   current validation/default/normalization paths.
2. **Generic schema-driven parameter renderer.** Define a renderer map keyed by
   `type` + `ui`, move all controls behind it. Cleaner long-term, but refactors
   working `string`/`color`/`select` code and is out of scope for this change.
3. **Encode new types as `select`/`integer` with metadata hints.** No new type
   unions, but loses type safety and backend validation semantics; rejected.

## Decisions (confirmed with partner)
- `float` UI default: `'input'`; Slider only when `ui: 'slider'` is explicit.
- `step` is optional; if absent, Slider uses its Radix default (`1`). Backend
  validates `Number.isFinite` and `min`/`max` only — no step-multiple check.
- `boolean` canonical values: `'true'` / `'false'`, case-insensitive on input;
  `1`/`0` and other strings are rejected. Expression results are normalized
  through the same rule before backend validation.
- Replace the existing `frontend/src/components/ui/switch.tsx` with an
  animate-ui based wrapper; both boolean fields and the expression toggle use
  it.

## Implementation outline
- **packages/profiles**: add types, `step?`, `ui?`; extend `TYPES`; validate
  `float` numeric fields (`finite`, `step > 0`, `min <= max`) and boolean
  defaults; forbid `options`/`min`/`max`/`step` on boolean.
- **backend**: add `normalizeFloat`, `normalizeBoolean`; wire into
  `TemplateParamsService.resolve()`; expose `step`/`ui` in
  `templates.controller.ts#toParameter()`.
- **frontend**: extend `TemplateParameter`; create `ui/slider.tsx` from
  `Slider.Root/Track/Range/Thumb`; replace `ui/switch.tsx` with
  `Switch.Root/Thumb`; add branches in `ParameterField`; fix `defaultValues()`
  for new types; add expression-mode tests.
- **tests**: profiles `define-profile.test.ts`, backend
  `template-params.service.spec.ts`, frontend `parameter-field.test.tsx`,
  `params-evaluator.test.ts`, `api.test.ts`, `url-parser.test.ts`.

## Validation
- `pnpm --filter @badges/profiles test`
- `pnpm --filter backend test`
- `pnpm --filter frontend test && pnpm --filter frontend check-types`
- Manual: editor smoke test with a temporary manifest containing both types,
  including expression mode and generated URL/round-trip.

## Left to builder
Exact test command names come from each package's `package.json`; preserve
existing style and avoid unrelated working-tree changes. If a new manifest is
needed for manual testing, create it only as a temporary local fixture and
remove it afterwards.
