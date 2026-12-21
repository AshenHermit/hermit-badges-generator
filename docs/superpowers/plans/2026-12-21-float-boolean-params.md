# Float and boolean parameter types Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add `float` and `boolean` badge parameter types end-to-end: manifest validation, backend normalization/API metadata, and frontend input/slider/switch controls with expression support.

**Architecture:** Extend the existing type unions and branch in the existing validation/normalization/render paths instead of introducing a schema-driven renderer. Backend sees query strings only; canonical string values are `'true'`/`'false'` and decimal numbers. Animate UI primitives are wrapped in `frontend/src/components/ui/` following the existing `tabs.tsx` pattern.

**Tech Stack:** TypeScript, NestJS (backend), Vitest (profiles/frontend), Jest (backend), React 19, Next 16, `@animate-ui/react ^2.4.6`, `radix-ui`, Tailwind 4.

**Spec:** `docs/superpowers/specs/2026-12-21-float-boolean-params-design.md` and `backlog/float-boolean-parameter-types.md`.

## Global Constraints
- `float` UI default is `'input'`; Slider only when `ui: 'slider'` is explicit.
- `boolean` canonical values: `'true'` / `'false'`, case-insensitive on input; `1`/`0` and other strings rejected.
- Backend validates `float` with `Number.isFinite` and `min`/`max` only — no step-multiple check.
- Replace `frontend/src/components/ui/switch.tsx` with an animate-ui based wrapper; both boolean fields and the expression toggle use it.
- All values in `ParameterValues` / `ResolvedValues` remain strings.
- Do not modify unrelated working-tree changes.

## Review Focus
- `float` value `0.37` with `step=0.1` must pass backend (no step-multiple validation) — covered in Task 2 backend normalize tests.
- `boolean` value `TRUE` accepted, `1` rejected — covered in Task 2.
- Expression returning `null`/`undefined` becomes `""` and must not become `false` for a boolean field — covered in Task 4 expression tests.
- `float` with `ui: 'slider'` and no `step` must still render; Radix default step applies — covered in Task 3.
- Existing expression toggle still works after replacing the shared Switch with animate-ui — covered in Task 3/4 render tests.

---

### Task 1: Profiles manifest types and validation

**Files:**
- Modify: `packages/profiles/src/types.ts:1-19`
- Modify: `packages/profiles/src/define-profile.ts:57,182-280`
- Test: `packages/profiles/src/define-profile.test.ts`

**Interfaces:**
- Consumes: existing `TemplateVariable`, `TYPES`, `parseVariable()`.
- Produces: `TemplateVariableType` includes `'float' | 'boolean'`; `TemplateVariable` gains `step?: number`, `ui?: 'input' | 'slider'`. `defineProfile()` accepts valid `float`/`boolean` manifests and rejects invalid ones.

- [ ] **Step 1: Write failing tests in `define-profile.test.ts`**

Add tests (use the existing `INVALID` prefix and `BASE_VARIABLES` style):
- accepts `float` with `min: 0`, `max: 1`, `step: 0.1`, `default: 0.5`, `ui: 'slider'` and preserves fields on the returned config.
- accepts `boolean` with `default: 'false'` and no `options`.
- rejects `float` with `step: 0`, `step: -1`, non-finite `min`/`max`/`step`, and `min > max`.
- rejects `boolean` with `options`, `min`, `max`, `step`, or a non-boolean/non-`'true'/'false'` default (use a boolean default or canonical string default; decide one canonical representation for `default` — see Step 2).

- [ ] **Step 2: Run the profiles tests**

Run: `pnpm --filter @badges/profiles test`
Expected: FAIL for the new tests.

- [ ] **Step 3: Implement in `types.ts` and `define-profile.ts`**

`types.ts`: extend `TemplateVariableType` and add optional `step?: number`, `ui?: 'input' | 'slider'` to `TemplateVariable`. Keep `default?: string | number` (boolean defaults are stored as strings `'true'`/`'false'` — canonical string form).

`define-profile.ts`: add `'float'`, `'boolean'` to `TYPES`. In `parseVariable()`:
- for `float`: validate `min`/`max`/`step` as finite numbers (`Number.isFinite`), `step > 0`, `min <= max`; copy them onto the variable; validate `ui` if present as `'input' | 'slider'`; validate `default` as a finite number (or numeric string coerced to number at storage time — prefer requiring number default to avoid ambiguity).
- for `boolean`: reject `options`, `min`, `max`, `step`, and `ui`; require `default` to be boolean or `'true'`/`'false'`; store as lowercase string.
- keep the existing `select` `options` check working (it currently throws when `options` present on non-select; boolean must not accidentally bypass it).

- [ ] **Step 4: Run the profiles tests**

Run: `pnpm --filter @badges/profiles test`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add packages/profiles/src/types.ts packages/profiles/src/define-profile.ts packages/profiles/src/define-profile.test.ts
git commit -m "feat(profiles): add float and boolean variable types"
```

---

### Task 2: Backend normalization and API metadata

**Files:**
- Modify: `backend/src/templates/template-definition.ts:1-135`
- Modify: `backend/src/templates/template-params.service.ts:39-51`
- Modify: `backend/src/templates/templates.controller.ts:9-22`
- Test: `backend/src/templates/template-params.service.spec.ts`

**Interfaces:**
- Consumes: `TemplateVariable` from Task 1 with `type: 'float' | 'boolean'`, `step?`, `ui?`, numeric `min`/`max`.
- Produces: `normalizeFloat(raw: string, variable: TemplateVariable): string`, `normalizeBoolean(raw: string, variable: TemplateVariable): string` (both return the canonical string stored in `ResolvedValues`). `TemplateParamsService.resolve()` dispatches on new types. `toParameter()` exposes `step` and `ui`.

- [ ] **Step 1: Write failing backend tests**

In `template-params.service.spec.ts`, add definitions and tests:
- `float` accepts `'0.37'` with `step: 0.1`, `min: 0`, `max: 1` → `{ spam: '0.37' }`.
- `float` rejects `'not-a-number'`, `'NaN'`, `'Infinity'`, values outside `min`/`max`.
- `boolean` accepts `'true'`, `'TRUE'`, `'false'` → `{ enabled: 'true' }` / `'false'`.
- `boolean` rejects `'1'`, `'0'`, `'yes'`, `''`.
- defaults for both types are validated through the same path.

- [ ] **Step 2: Run the backend test**

Run: `pnpm --filter badge-generator-backend test -- template-params.service.spec.ts`
Expected: FAIL for the new tests.

- [ ] **Step 3: Implement normalizers and dispatch**

In `template-definition.ts`, add:
- `normalizeFloat(raw, variable): string` — parse with `Number(raw)`, reject empty/`NaN`/`Infinity`/non-finite, enforce `min`/`max`, return `String(value)`. No step-multiple check.
- `normalizeBoolean(raw, variable): string` — lowercase-trim; accept only `'true'`/`'false'`; return canonical lowercase string.
In `template-params.service.ts`, add `case 'float'` and `case 'boolean'` calling the new normalizers.
In `templates.controller.ts#toParameter()`, spread `step` and `ui` when defined.

- [ ] **Step 4: Run the backend test**

Run: `pnpm --filter badge-generator-backend test -- template-params.service.spec.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add backend/src/templates/template-definition.ts backend/src/templates/template-params.service.ts backend/src/templates/templates.controller.ts backend/src/templates/template-params.service.spec.ts
git commit -m "feat(backend): normalize float and boolean parameters"
```

---

### Task 3: Frontend controls (animate-ui Slider + Switch)

**Files:**
- Create: `frontend/src/components/ui/slider.tsx`
- Modify: `frontend/src/components/ui/switch.tsx`
- Modify: `frontend/src/types/template.ts`
- Modify: `frontend/src/components/parameter-field.tsx`
- Test: `frontend/src/components/parameter-field.test.tsx`

**Interfaces:**
- Consumes: `TemplateMetadata.parameters` with fields from Task 1/2.
- Produces: `Slider` wrapper with `Slider.Root`, `Slider.Track`, `Slider.Range`, `Slider.Thumb` from `@animate-ui/react/primitives/radix-ui`; `Switch` wrapper with `Switch.Root`/`Switch.Thumb` preserving props `checked`, `onCheckedChange`, `id`, `aria-label`. `TemplateParameter` extends `ParameterType` with `'float' | 'boolean'` and `min?`, `max?`, `step?`, `ui?`. `ParameterField` renders the new controls.

- [ ] **Step 1: Write failing frontend field tests**

In `parameter-field.test.tsx`, add tests:
- `float` with `ui: 'input'` renders an `<input type="number">` with `step`, `min`, `max` attributes and reports typed values.
- `float` with `ui: 'slider'` renders a slider (role `slider`) and reports drag/change as a string.
- `boolean` renders a switch (role `switch`) and calls `onChange('true')`/`onChange('false')` on toggles.
- expression mode still renders CodeEditor for a `float` field and the expression toggle is a switch.
- existing `color`/`select` tests keep passing.

- [ ] **Step 2: Run the frontend field test**

Run: `pnpm --filter frontend test -- src/components/parameter-field.test.tsx`
Expected: FAIL for the new tests.

- [ ] **Step 3: Implement wrappers and field branches**

Create `frontend/src/components/ui/slider.tsx` using `import { Slider as SliderPrimitive } from '@animate-ui/react/primitives/radix-ui'` and `cn` from `cn`, exposing `Slider` with Root/Track/Range/Thumb and Tailwind classes consistent with `tabs.tsx`. Controlled usage: `value={[Number(value)]}` / `onValueChange={([v]) => onChange(String(v))}`.

Rewrite `frontend/src/components/ui/switch.tsx` using `SwitchPrimitive.Root`/`SwitchPrimitive.Thumb` from `@animate-ui/react/primitives/radix-ui`, keeping the current `SwitchProps` shape (`checked`, `onCheckedChange`, `id`, `aria-label`) so all callers keep working. Preserve focus/state classes and `data-slot` attributes.

Extend `frontend/src/types/template.ts` (`ParameterType`, `TemplateParameter`). In `parameter-field.tsx`:
- `boolean`: render `Switch` with `checked={value === 'true'}` and `onCheckedChange={(checked) => onChange(checked ? 'true' : 'false')}`.
- `float`: if `parameter.ui === 'slider'`, render the Slider wrapper with `min`/`max`/`step`; otherwise render `<Input type="number" step={parameter.step} min={parameter.min} max={parameter.max} ...>`.
- keep the expression Switch + CodeEditor path unchanged and above the type branches.

- [ ] **Step 4: Run the frontend field test**

Run: `pnpm --filter frontend test -- src/components/parameter-field.test.tsx`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add frontend/src/components/ui/slider.tsx frontend/src/components/ui/switch.tsx frontend/src/types/template.ts frontend/src/components/parameter-field.tsx frontend/src/components/parameter-field.test.tsx
git commit -m "feat(frontend): animate-ui slider and switch for new parameter types"
```

---

### Task 4: Frontend wiring, defaults, expression typing

**Files:**
- Modify: `frontend/src/lib/api.ts:34-53`
- Modify: `frontend/src/lib/params-evaluator.ts:34-101`
- Modify: `frontend/src/components/generator-panel.tsx:100-135`
- Test: `frontend/src/lib/api.test.ts`, `frontend/src/lib/params-evaluator.test.ts`, `frontend/src/lib/url-parser.test.ts`

**Interfaces:**
- Consumes: `ParameterField` from Task 3, `evaluateParameters()` from `params-evaluator.ts`, `defaultValues()` from `api.ts`.
- Produces: `defaultValues()` returns correct starter strings for `float`/`boolean`; expression results for boolean are canonicalized to `'true'`/`'false'` before backend validation; `evaluateParameters()` errors contain a message for failed casts.

- [ ] **Step 1: Write failing frontend lib tests**

- `api.test.ts`: `defaultValues()` returns `parameter.default ?? parameter.min ?? '0'` for `float` (stringified) and `'false'` for `boolean` when no default.
- `params-evaluator.test.ts`: an expression returning `true` for a boolean parameter produces `'true'`, `false` produces `'false'`, `null`/`undefined` produces `''` and an entry in `errors`, `1`/`0` produce an error (not coerced to true/false).

- [ ] **Step 2: Run the frontend lib tests**

Run: `pnpm --filter frontend test -- src/lib/api.test.ts src/lib/params-evaluator.test.ts src/lib/url-parser.test.ts`
Expected: FAIL for the new tests.

- [ ] **Step 3: Implement defaults and expression cast**

In `api.ts#defaultValues()`, handle `float` (prefer `String(default)`, else `String(min ?? 0)`, else `'0'`) and `boolean` (`String(parameter.default ?? 'false')`). In `evaluateParameters()` (params-evaluator.ts), after `evaluateExpression`, if the parameter type is `boolean`, canonicalize `true`/`false` result strings (case-insensitive) and error on other truthy/non-empty values; if `float`, leave numeric strings as-is (backend validates). Keep the existing literal fallback behavior on error.

- [ ] **Step 4: Run the frontend lib tests**

Run: `pnpm --filter frontend test -- src/lib/api.test.ts src/lib/params-evaluator.test.ts src/lib/url-parser.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add frontend/src/lib/api.ts frontend/src/lib/params-evaluator.ts frontend/src/lib/api.test.ts frontend/src/lib/params-evaluator.test.ts frontend/src/lib/url-parser.test.ts
git commit -m "feat(frontend): defaults and expression casting for new types"
```

---

### Task 5: Full verification and manual smoke

**Files:** none (verification only)

**Interfaces:** consumes all previous tasks.

- [ ] **Step 1: Run all automated checks**

Run: `pnpm --filter @badges/profiles test && pnpm --filter @badges/profiles check-types && pnpm --filter badge-generator-backend test && pnpm --filter frontend test && pnpm --filter frontend check-types`
Expected: all PASS.

- [ ] **Step 2: Build packages**

Run: `pnpm --filter @badges/profiles build && pnpm --filter frontend build`
Expected: builds succeed.

- [ ] **Step 3: Manual smoke with a temporary manifest**

Create a temporary profile manifest with one `float` (`ui: 'input'`) and `min`/`max`/`step`, one `float` (`ui: 'slider'`), and one `boolean`. Run the dev stack (`pnpm dev`), open the editor, verify controls render, toggle expression mode, enter `true`/`0.37`, confirm generated URL and that backend does not return 400. Remove the temporary manifest afterwards.

- [ ] **Step 4: Final diff review**

Run: `git diff --stat && git status --short`
Expected: only files from Tasks 1–4 plus the design doc/plan/spec files are changed; no unrelated working-tree files were touched.

- [ ] **Step 5: Commit plan/design docs**

```bash
git add docs/superpowers/specs/2026-12-21-float-boolean-params-design.md docs/superpowers/plans/2026-12-21-float-boolean-params.md backlog/float-boolean-parameter-types.md
git commit -m "docs: float and boolean parameter design and plan"
```
