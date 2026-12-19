## Backlog Ready Spec

### Verdict
READY

### Source
Brief: `@1@` params processor checklist (expression-capable params, SVG datasources, JS code panel, expression switch).
Related issues: none. `gh issue list --state all --limit 100 --json number,state,title,url` returned `[]`.
Related code:
- `frontend/src/components/generator-panel.tsx` — renders parameter fields, preview/link/iframe controls.
- `frontend/src/components/parameter-field.tsx` — current typed inputs (string/color/integer/select) with no expression mode.
- `frontend/src/hooks/use-generator.ts` — owns `values`, draft/applied search, preview/link/iframe URLs.
- `frontend/src/lib/api.ts` — `defaultValues`, `buildGenerateSearch`, URL builders.
- `frontend/src/types/template.ts` — `TemplateParameter`, `ParameterValues`, `TemplateMetadata`.
- `frontend/src/app/page.tsx` — loads templates and wires `useGenerator`.
- `backend/src/templates/template-params.service.ts`, `backend/src/generation/query-parser.ts` — backend validation of concrete string values; backend unchanged by this spec.
- `frontend/src/components/ui/textarea.tsx`, `frontend/src/components/ui/switch` (if present; otherwise add a minimal Radix switch similar to existing UI primitives).

### User Outcome
Generator UI lets a user add named datasources that fetch SVG/XML from a URL, write a small JS code block that reads those datasources into named variables, and switch each badge parameter field into expression mode. In expression mode the field holds a whole JavaScript expression evaluated in browser; its result is converted to a string and baked into the generated preview/share URL as that parameter's concrete value. Non-expression fields keep current typed editing.

### Problem
Every parameter today is a literal typed input (`frontend/src/components/parameter-field.tsx`). There is no way to derive a parameter from external state (e.g. shields.io workflow status) or reuse computed variables across parameters. The generated URL must remain usable without the editor, so resolved values must be concrete strings at URL-build time.

### Scope
In:
- New frontend "params processor" state per selected template, persisted in local component/hook state (not manifest, not backend).
- Datasource editor: add datasource with `name` and `url`; named key used in code as `datasources["<name>"]`.
- Datasource loading: fetch URL from browser, parse response as XML/SVG, expose parsed `Document` as `root` (the example uses `.root.getElementsByTagName("text")[1].textContent`). Reuse/fetch on URL change; show loading/error state.
- Code editor: textarea where user writes JS. Executed code may declare `let`/`const` variables; those variables become available to expression-mode fields. Reference example (from the brief) declares `deployState`, `animation`, `indicatorColor`:

  ```js
  let deployState = datasources["named_shields_io_source"].root.getElementsByTagName("text")[1].textContent;
  let animation = "wheel-spin";
  let indicatorColor = "#A6FF7D";
  if (deployState == "failing"){
  	animation = "wheel-spin-glitch";
  	indicatorColor = "#C8A875";
  }
  else if (deployState == "running" || deployState == "pending"){
  	animation = "wheel-spin-fast";
  	indicatorColor = "#FFE457";
  }
  else if (deployState == "cancelled" || deployState == "skipped" || deployState == "unknown"){
  	animation = "wheel-stop";
  	indicatorColor = "#555";
  }
  ```
- Parameter expression switch: a switch rendered above each parameter field toggles expression mode. On: field becomes a textarea (or text input) holding a whole JS expression; the typed control is replaced. Off: existing typed control returns with its previous literal value preserved.
- Evaluation: whole-field expression, evaluated after code block; result coerced to string (`String(value)`; `null`/`undefined` → empty string) and passed as the parameter value to `buildGenerateSearch`.
- URL baking: `previewUrl`, `linkUrl`, `iframeUrl` contain resolved concrete parameter strings. Datasource URLs, code, and expression source are not sent to backend and not embedded in share URL.
- Deterministic evaluation order: datasources loaded → code block executed once → each expression field evaluated → values passed to `buildGenerateSearch`.

Out:
- Backend changes: no new query params, no server-side fetch/eval, no changes to `TemplateParamsService`/`GenerationService`/cache key.
- Persisting datasource/code/expression config across page reloads or sharing it in URLs (initially editor-local only).
- Template manifest schema changes or profile code changes.
- Arbitrary JS in datasource names/URLs executed server-side; sandboxed iframe execution; CSP hardening.
- Automatic polling/refresh of datasources; refresh is manual or on editor change.
- Variable names other than those declared in the code block (no implicit globals beyond `datasources`).

### Proposed Implementation Direction
Likely files/modules:
- `frontend/src/types/template.ts` or a new `frontend/src/types/params-processor.ts`: add `DatasourceDefinition`, `DatasourceRuntime` (`{root: Document}`), expression-field state types.
- `frontend/src/components/params-processor-panel.tsx` (new): datasource list editor + code textarea; owns fetch/parse and code execution state.
- `frontend/src/components/parameter-field.tsx`: add `expressionMode`, `onExpressionModeChange`, and render textarea for expression source when on.
- `frontend/src/components/generator-panel.tsx`: render datasource/code panel above parameters (or in a new tab) and pass expression state to `ParameterField`.
- `frontend/src/hooks/use-generator.ts`: consume resolved values produced by processor before `draftSearch`/`appliedSearch` built; keep `values` for editor literal display and add `resolvedValues` used by URL builders.
- `frontend/src/lib/api.ts`: if needed, add helper to compose `resolvedValues` for `buildGenerateSearch` without changing its signature.
- Tests: `frontend/src/components/parameter-field.test.tsx`, `frontend/src/hooks/use-generator.test.tsx`, new `frontend/src/lib/params-evaluator.test.ts`, `frontend/src/components/params-processor-panel.test.tsx`.
- UI primitive: `frontend/src/components/ui/switch.tsx` only if not already present; verify before creating.

Implementation notes:
- Evaluation mechanism: build a function with named parameters for each declared variable plus `datasources`, e.g. `new Function("datasources", code + "\nreturn {" + names.join(",") + "};")`. Extract declared names from the code (simple regex for `let|const|var <name>` is acceptable for first pass; code is user-authored in their own browser). Use the returned object as the scope for expressions: `new Function(...Object.keys(scope), "datasources", "return (" + expression + ")")(...values, datasources)`.
- Datasource example to support: `https://img.shields.io/github/actions/workflow/status/AshenHermit/hermit-badges-generator/deploy.yml?style=flat-square&label=deploy`; fetch returns SVG; parse with `new DOMParser().parseFromString(text, "image/svg+xml")` (fallback `text/xml`); set `root` to parsed document. Handle non-OK responses and parsererror.
- Color parameters in expression mode: backend `normalizeColor` accepts `#RGB`, `#RRGGBB`, `rgb(r,g,b)`. Expression output should be a string in one of those forms; no special conversion required.
- Keep literal values intact when toggling expression mode off; store per-parameter `{expressionMode: boolean, expression: string, literal: string}` or separate maps.
- Show evaluation/datasource errors inline; on error, fall back to literal value for that parameter and keep the last good preview URL.
- Because fetch is cross-origin, rely on shields.io CORS; if blocked, surface error and let user paste SVG? (Out of scope unless CORS fails in validation — escalate as risk.)
- Use existing UI primitives (`Input`, `Textarea`, `Label`, `Button`) and Tailwind classes consistent with `generator-panel.tsx`.

Reuse existing code:
- `useGenerator` draft/applied URL state machine and `buildGenerateSearch` for URL construction.
- `ParameterField` typed controls for literal mode.
- `frontend/src/lib/api.ts` URL builders unchanged.
- Backend validation unchanged; resolved values are ordinary strings.

### Acceptance Criteria
- [ ] Datasource can be added with a name and URL; adding the shields.io URL from the brief fetches its SVG and exposes `datasources["<name>"].root` as a DOM `Document` with `getElementsByTagName` working.
- [ ] Code textarea accepts the exact reference sample from the brief (see Scope → Code editor) and declares `animation`, `indicatorColor` without syntax errors.
- [ ] Every badge parameter renders a switch above its field. When on, the field accepts a whole JS expression; when off, the original typed control is shown with its previous literal value.
- [ ] Variables declared in the code block (`deployState`, `animation`, `indicatorColor`) are usable directly in expression-mode fields; `datasources` is also available.
- [ ] Expression `indicatorColor` assigned to a color parameter produces a preview URL containing `rgb(...)`/`#...` resolved value, not the expression text.
- [ ] Changing datasource URL, code, or an expression updates the preview/link/iframe URLs after the existing apply flow (or immediately when watch mode is on).
- [ ] Generated URL contains only concrete parameter values; no `datasources[...]`/code text/`let ` appears in query string.
- [ ] Invalid expression or failed datasource shows an inline error and does not crash the page; affected parameter falls back to literal value.
- [ ] `pnpm nx run frontend:test` and `pnpm nx run frontend:check-types` pass.

### Validation
Automated:
- `pnpm nx run frontend:test` (all frontend Vitest suites, including new evaluator/parameter-field/hook tests).
- `pnpm nx run frontend:check-types`.
- `pnpm nx run frontend:build` (optional smoke).
Manual:
- Run `pnpm nx run frontend:dev`, open `http://localhost:3001`, select a template.
- Add datasource named `named_shields_io_source` with the deploy shields.io URL from the brief.
- Paste the exact reference JS code block from the brief (see Scope → Code editor) into the code editor.
- Enable expression mode on a color parameter and enter `indicatorColor`; enable expression mode on an animation-related text parameter and enter `animation`.
- Confirm preview image updates and copied link contains resolved values (e.g. `rgb(166, 255, 125)` or `#A6FF7D`, `wheel-spin`) and no expression source.
- Change workflow state scenario by editing code to force `failing`; confirm `wheel-spin-glitch` and `rgb(200, 168, 117)`.

### Risks And Dependencies
- Cross-origin fetch of shields.io SVG must be allowed by CORS; if not, datasource loading fails in browser and feature needs a backend proxy (materially larger scope).
- `new Function` evaluates user-authored code in the page origin. Acceptable because code is entered by the user for their own browser session; do not accept datasource/code from URL or template manifest.
- Parsing `.textContent` from shields.io SVG depends on shields.io markup structure; brittle if upstream changes.
- Expression errors must not leak into generated URLs; fallback logic required.
- UI state is per selected template; switching templates resets processor state (consistent with `SelectedGenerator key={selected?.id}` in `page.tsx`).

### Open Questions
- Should datasource/code/expression config be persisted (localStorage) or serialized into a special URL for collaboration? Current scope: no, editor-local only.
- Should datasources refresh automatically? Current scope: no.
- Is a new "Params" tab preferred over a panel above parameters? Current direction: panel above parameters in the existing Render tab; adjust during implementation if UI crowded.

### GitHub Issue Body
```markdown
## Params processor: expressions + datasources

### What
Add a frontend-only params processor so badge parameters can be derived from external SVG datasources and JS code.

### Why
Parameters are literal today. Need to drive animation/color from shields.io-style status without backend changes, and bake resolved values into generated URLs.

### Scope
- Add named datasources (URL -> fetched SVG/XML parsed to DOM `Document` at `datasources[name].root`).
- Add code textarea; declared variables (`let`/`const`) become available to parameter expressions. Reference code from the brief:

  ```js
  let deployState = datasources["named_shields_io_source"].root.getElementsByTagName("text")[1].textContent;
  let animation = "wheel-spin";
  let indicatorColor = "#A6FF7D";
  if (deployState == "failing"){
  	animation = "wheel-spin-glitch";
  	indicatorColor = "#C8A875";
  }
  else if (deployState == "running" || deployState == "pending"){
  	animation = "wheel-spin-fast";
  	indicatorColor = "#FFE457";
  }
  else if (deployState == "cancelled" || deployState == "skipped" || deployState == "unknown"){
  	animation = "wheel-stop";
  	indicatorColor = "#555";
  }
  ```

- Add switch above each parameter field: off = current typed input, on = whole-JS-expression textarea.
- Evaluate datasources -> code -> expressions in browser; pass resolved string values to `buildGenerateSearch` so preview/link/iframe URLs contain concrete values only.
- Backend unchanged; no server-side fetch/eval; no manifest changes.

### Acceptance criteria
- [ ] Shields.io deploy URL from brief loads as SVG datasource and `datasources["named_shields_io_source"].root.getElementsByTagName("text")[1].textContent` works.
- [ ] Exact sample code from brief runs and exposes `animation` + `indicatorColor`.
- [ ] Each parameter has expression switch; literal value preserved when toggled off.
- [ ] Expression fields use code variables and datasources; resolved values appear in URLs, expression source does not.
- [ ] Invalid expression/datasource shows inline error and falls back to literal.
- [ ] `pnpm nx run frontend:test` and `pnpm nx run frontend:check-types` pass.

### Out of scope
Backend eval, URL persistence of config, manifest changes, auto-refresh, sandboxing beyond user-authored local code.
```
