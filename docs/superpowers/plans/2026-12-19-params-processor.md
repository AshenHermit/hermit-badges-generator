# Params Processor Implementation Plan

## Context

Spec: `docs/superpowers/specs/2026-12-19-params-processor-design.md`. Frontend-only feature. Branch `feature/params-processor` from `0.3.0`. No backend changes.

Current flow: `useGenerator(template)` owns literal `values`, builds `draftSearch` via `buildGenerateSearch`, sets `appliedDraft` on Apply, and exposes `previewUrl`/`linkUrl`/`iframeUrl`. `GeneratorPanel` renders `ParameterField` controls (string/color/integer/select) for base and animation parameters.

Target flow: a processor panel holds named datasources, a code block, and per-parameter expression state. Datasources are fetched and parsed to `Document`; the code block runs against `datasources` and exposes declared variables; each expression-mode field is evaluated to a string; `useGenerator` receives `resolvedValues` for URL building while keeping literal `values` for editor display.

Decisions locked from the brief/user:
- Expression mode = whole field is a JS expression (no `{{ }}` interpolation).
- Frontend only; generated URLs contain concrete values, not config/source.
- Reference code block from brief must work verbatim.

## Files To Create

- `frontend/src/types/params-processor.ts` — processor state types.
- `frontend/src/lib/params-evaluator.ts` — datasource fetch/parse, code execution, expression evaluation, declared-name extraction.
- `frontend/src/lib/params-evaluator.test.ts` — unit tests for evaluator and parsing.
- `frontend/src/components/ui/switch.tsx` — minimal native switch primitive (no Radix switch dependency installed).
- `frontend/src/components/params-processor-panel.tsx` — datasource list + code textarea UI.
- `frontend/src/components/params-processor-panel.test.tsx` — UI tests for datasource/code editing.

## Files To Modify

- `frontend/src/components/parameter-field.tsx` — add expression mode props and textarea rendering.
- `frontend/src/components/parameter-field.test.tsx` — add switch/expression tests.
- `frontend/src/hooks/use-generator.ts` — accept optional `resolvedValues`, use them in `draftSearch`.
- `frontend/src/hooks/use-generator.test.tsx` — test resolved values in URL and fallback behavior.
- `frontend/src/components/generator-panel.tsx` — own processor state, evaluate before passing values to `useGenerator`, render processor panel.
- `frontend/src/components/generator-panel.test.tsx` — integration test for panel wiring if feasible; otherwise cover via hook + component tests.

## Task 1: Types And Evaluator Core

**Files:** `frontend/src/types/params-processor.ts`, `frontend/src/lib/params-evaluator.ts`, `frontend/src/lib/params-evaluator.test.ts`

- [ ] 1.1 Define types:

  ```ts
  export interface DatasourceDefinition { id: string; name: string; url: string }
  export interface DatasourceRuntime { root: Document }
  export type DatasourceMap = Record<string, DatasourceRuntime | undefined>
  export interface CodeResult { variables: Record<string, unknown>; error: string | null }
  export interface ProcessorConfig {
    datasources: DatasourceDefinition[]
    code: string
    expressionMode: Record<string, boolean>
    expressions: Record<string, string>
  }
  export interface ParameterEvaluation {
    values: Record<string, string>
    errors: Record<string, string>
  }
  ```

- [ ] 1.2 Implement `declare const` / `let` / `var` name extraction from code: regex `/\b(?:let|const|var)\s+([A-Za-z_$][\w$]*)/g`, dedupe, preserve declaration order. Must capture `deployState`, `animation`, `indicatorColor` from the reference block.

- [ ] 1.3 Implement `runCode(code: string, datasources: DatasourceMap): CodeResult`:
  - Build `new Function("datasources", code + "\nreturn {" + names.join(",") + "};")`.
  - Call with `datasources`.
  - On throw, return `{variables: {}, error: String(error)}`.
  - On success, return declared variables object and `error: null`.
  - Do not catch during expression evaluation here.

- [ ] 1.4 Implement `evaluateExpression(expression: string, variables: Record<string, unknown>, datasources: DatasourceMap): string`:
  - Build `new Function(...variableNames, "datasources", "return (" + expression + ");")`.
  - Call with variable values and `datasources`.
  - Coerce result with `String(value)`; return `""` for `null`/`undefined`.
  - Throw on invalid expression; caller catches.

- [ ] 1.5 Implement `fetchDatasource(definition: DatasourceDefinition, signal?: AbortSignal): Promise<{root: Document} | {error: string}>`:
  - `fetch(definition.url, {signal})`, check `response.ok`.
  - Parse with `new DOMParser().parseFromString(await response.text(), "image/svg+xml")`.
  - If `root.getElementsByTagName("parsererror").length > 0`, return error.
  - Return `{root: document}`.

- [ ] 1.6 Implement `evaluateParameters(config, literalValues, datasources): ParameterEvaluation`:
  - Run code once; store code error as a special error key `__code__` in `errors` but do not throw.
  - For each `[name, value]` in `literalValues`: if `config.expressionMode[name]` is true, evaluate `config.expressions[name] ?? ""` against code variables + datasources; on success set resolved value; on error set `errors[name]`, keep literal value.
  - Non-expression params pass through literal value.
  - Return `{values, errors}`.

- [ ] 1.7 Tests in `params-evaluator.test.ts`:
  - declare-name extraction from reference block.
  - `runCode` with mocked datasource containing `root.getElementsByTagName("text")[1].textContent === "failing"` produces `animation === "wheel-spin-glitch"`, `indicatorColor === "#C8A875"`.
  - `evaluateExpression("animation", variables, {}) === "wheel-spin-glitch"`.
  - `evaluateExpression("indicatorColor", ...)` returns exact string.
  - `evaluateParameters` with expression mode on one field passes others through and falls back on invalid expression.
  - `fetchDatasource` with mocked `fetch` returning SVG sets `root`; parsererror returns error.

## Task 2: Switch UI Primitive

**Files:** `frontend/src/components/ui/switch.tsx`

- [ ] 2.1 Implement minimal accessible switch using native `<button type="button" role="switch" aria-checked>` with `cn` from `cn` package and classes consistent with `input.tsx`/`textarea.tsx`. Props: `{checked: boolean; onCheckedChange: (checked: boolean) => void; id?: string; "aria-label"?: string; disabled?: boolean}`.
- [ ] 2.2 Use `data-[state=checked]` style or conditional class for visual state (no extra dependency).
- [ ] 2.3 Verify `frontend/src/components/ui` import pattern; export named `Switch`.

## Task 3: ParameterField Expression Mode

**Files:** `frontend/src/components/parameter-field.tsx`, `frontend/src/components/parameter-field.test.tsx`

- [ ] 3.1 Extend `ParameterFieldProps` with optional `expressionMode?: boolean`, `onExpressionModeChange?: (enabled: boolean) => void`, `onExpressionChange?: (expression: string) => void`, `expression?: string`, `error?: string`.
- [ ] 3.2 Render switch above field when `onExpressionModeChange` provided. Label text: `expression` (or `Expression`); wire `id` to switch and `aria-label` to parameter name.
- [ ] 3.3 When `expressionMode` true, render `Textarea` with `value={expression ?? ""}`, `onChange` → `onExpressionChange`, placeholder `e.g. indicatorColor`, and show error text if `error`.
- [ ] 3.4 When false, render existing typed controls exactly as before (select/color/input).
- [ ] 3.5 Tests: switching on shows textarea; switching off restores typed control; expression change callback receives text; error text renders.

## Task 4: Processor Panel Component

**Files:** `frontend/src/components/params-processor-panel.tsx`, `frontend/src/components/params-processor-panel.test.tsx`

- [ ] 4.1 Props:

  ```ts
  interface ParamsProcessorPanelProps {
    config: ProcessorConfig
    onConfigChange: (next: ProcessorConfig) => void
  }
  ```

- [ ] 4.2 Render:
  - Datasource list: name `Input`, URL `Input`, Remove `Button`, Add datasource `Button`.
  - Code section: `Label` + `Textarea` with `value={config.code}`, `onChange` updating config.
  - Error display: pass aggregated datasource/code errors via optional `errors?: Record<string, string>` prop or local state; keep simple — panel can accept `errors` prop from parent.
- [ ] 4.3 Use stable `id` generation for new datasources (`crypto.randomUUID()` if available, fallback counter).
- [ ] 4.4 Tests: add datasource updates config with name/url; editing code updates config; remove datasource works.

## Task 5: Hook Integration

**Files:** `frontend/src/hooks/use-generator.ts`, `frontend/src/hooks/use-generator.test.tsx`

- [ ] 5.1 Add optional third parameter `resolvedValues?: ParameterValues` to `useGenerator(template, resolvedValues)`.
- [ ] 5.2 In `draftSearch` `useMemo`, use `valuesOverride = resolvedValues ?? values` as the `values` argument to `buildGenerateSearch`. Add `resolvedValues` to dependency array.
- [ ] 5.3 Keep `values` exposed for editor fields; keep `setParam` editing literal values.
- [ ] 5.4 Tests: with `resolvedValues` containing `indicatorColor: "rgb(166, 255, 125)"`, `previewUrl` contains that value after Apply; with no `resolvedValues`, existing behavior unchanged. Verify expression source string never appears in URL.

## Task 6: GeneratorPanel Wiring

**Files:** `frontend/src/components/generator-panel.tsx`, `frontend/src/components/generator-panel.test.tsx` (if needed)

- [ ] 6.1 Add state in `GeneratorPanel`: `ProcessorConfig` initialized with empty datasources, empty code, empty expression maps. Reset when `template?.id` changes (component already keyed by selected id in `page.tsx`, so local state resets naturally).
- [ ] 6.2 Fetch datasources: `useEffect` on `config.datasources`, call `fetchDatasource` for each with `AbortController`; build `DatasourceMap` keyed by datasource `name`; store in state with errors. Use `name` as key because code uses `datasources["named_shields_io_source"]`.
- [ ] 6.3 Evaluate: `const evaluation = useMemo(() => evaluateParameters(config, values, datasources), [config, values, datasources])` where `values` is generator’s literal values (base + current animation). Need access to literal values before hook returns — restructure: `GeneratorPanel` cannot call `useGenerator` before it has `resolvedValues` because `resolvedValues` depends on `values` from `useGenerator`. Solve by lifting: move processor state into `SelectedGenerator`/`page.tsx`? Simpler: keep `useGenerator` called first with no resolved values, use returned `values` to evaluate, then build final URLs locally in `GeneratorPanel` via `buildAbsoluteGenerateUrl(buildGenerateSearch(...))` using `evaluation.values`. But that duplicates hook logic. Preferred: change `useGenerator` to accept a *provider* or expose `setResolvedValues` state internally.

  **Preferred implementation:** add to `useGenerator` an internal `resolvedOverride` state and `setResolvedValues(next)` method on `GeneratorApi`. `GeneratorPanel` calls `useGenerator(template)` first, then computes evaluation from `generator.values`, then calls `generator.setResolvedValues(evaluation.values)` in an effect. `draftSearch` uses `resolvedOverride ?? values`. This avoids circular dependency and preserves hook state machine.

- [ ] 6.4 Render `ParamsProcessorPanel` above parameter sections (or in a collapsible section) inside `GeneratorPanel`. Pass config and errors.
- [ ] 6.5 Pass expression props to each `ParameterField` for both base and animation parameter maps:
  - `expressionMode={!!config.expressionMode[parameter.name]}`
  - `onExpressionModeChange={(enabled) => update config.expressionMode[parameter.name]}`
  - `expression={config.expressions[parameter.name] ?? ""}`
  - `onExpressionChange={(expression) => update config.expressions[parameter.name]}`
  - `error={evaluation.errors[parameter.name]}`
- [ ] 6.6 Code error surfaced in processor panel (`evaluation.errors.__code__`).
- [ ] 6.7 Ensure Apply/watch flow still works: resolved values change → `draftSearch` changes → `dirty` true → Apply updates preview. In watch mode, draft applied immediately if `dirty`? Existing watch logic applies only on Apply; keep consistent — user clicks Apply after edits.
- [ ] 6.8 Test: enable expression mode on a param, type `indicatorColor`, assert `ParameterField` textarea value; assert `generator.setResolvedValues` effect called (or integration test URL contains resolved value after Apply).

## Task 7: Full Verification

**Files:** none

- [ ] 7.1 `pnpm nx run frontend:test` — all tests pass.
- [ ] 7.2 `pnpm nx run frontend:check-types` — no TS errors.
- [ ] 7.3 `pnpm nx run frontend:build` — production build succeeds.
- [ ] 7.4 Manual: run `pnpm nx run frontend:dev`, open `http://localhost:3001`, add datasource with brief URL, paste reference code, enable expression on color and animation params, verify preview and link contain resolved values only.

## Notes For Implementer

- Do not add backend query params or manifest fields.
- `new Function` is intentional: code is user-authored in their own browser; never source code/config from URL or manifest.
- Keep literal values intact when toggling expression mode off (stored separately in `values`).
- Coerce expression results to string; backend `normalizeColor` accepts `#RGB`, `#RRGGBB`, `rgb(r,g,b)`.
- If shields.io CORS blocks fetch, show inline error; do not add proxy in this scope.
- Prefer small commits after each task: `feat(frontend): params evaluator`, `feat(frontend): expression switch`, etc.
