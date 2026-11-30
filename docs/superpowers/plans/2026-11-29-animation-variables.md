# Animation Variables Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let manifest authors declare variables inside animation profiles and expose them as a separated section in the generator panel, resolved and cached like ordinary template variables for every format.

**Architecture:** Add `variables?: TemplateVariable[]` to each `AnimationProfile`, reuse `parseVariable` for validation, and merge the selected profile's variables into an effective `TemplateDefinition` before `TemplateParamsService.resolve`. Metadata exposes profile variables as `parameters`; frontend selects defaults on profile change and renders a divider section for the active profile.

**Tech Stack:** NestJS 11, TypeScript, Vitest 5, Next.js 16.4.6, React 19, pnpm 10.12.1, Nx 24.

**Spec:** `docs/superpowers/specs/2026-11-29-animation-variables-design.md`

## Global Constraints

- `AnimationProfile.variables?: TemplateVariable[]`; absent field or `[]` means no variables.
- `TemplateVariable { name, placeholder, type, required, default?, description?, maxLength?, pattern?, min?, max?, options? }`.
- `TemplateVariableType = 'string' | 'color' | 'integer' | 'select'`.
- `VARIABLE_NAME_PATTERN = /^[a-z][A-Za-z0-9]*$/`, `PLACEHOLDER_PATTERN = /^[A-Z][A-Z0-9_]*$/`.
- `RESERVED_PARAMS = ['template', 'format', 'height', 'animation']`.
- `AnimationProfile.slug /^[a-z0-9-]+$/`, fps 1–60, durationMs 1–10000, frames ≤ 600; `none` has no timings but MAY have variables.
- Profile variable name/placeholder must not collide with base variables; collisions between different profiles are allowed because only the selected profile is active.
- Effective definition: `{ ...definition, variables: [...definition.variables, ...(profile?.variables ?? [])] }`; never mutate cached `definition`.
- Variables apply for `png`, `webp`, and `gif`; `fps`/`durationMs` remain gif-only.
- Cache key already contains `animation` and all `variables`; no cache-key change.
- Metadata field is `animations[*].parameters` (not `variables`).
- Demo variable: `mglaroute-badge` profile `hue` gets `hueShift`, integer 0–360, default 0, placeholder `HUE_SHIFT`; default 0 must keep golden `backend/test/golden/mglaroute-badge.png` byte-identical.
- Frontend state: flat `ParameterValues`; `setAnimation(nextSlug)` deletes previous profile keys and inserts next profile defaults; base values, format, height stay unchanged.
- Before frontend code, read Next.js docs in `frontend/node_modules/next/dist/docs/**/*.md` via shell (`Get-ChildItem -Recurse`), not glob.
- When dispatching agents, use `opencode/hy4-flash-free`.
- Historical `docs/superpowers/specs|plans/*` and the separate dirty `0.3.0` checkout are out of scope.

## Review Focus

- Required profile variable omitted from query → 400, not a silent empty substitution. Test: Task 1 `query-parser.spec.ts`.
- Profile variable colliding with a base name or placeholder → manifest rejected at load, not ambiguous substitution. Test: Task 1 `template-manifest.service.spec.ts`.
- Switching animation leaves stale variable keys in the request → old values sent under the new profile. Test: Task 3 `use-generator.test.tsx`.
- Profile variables silently ignored for `png`/`webp` → backend resolves them only for `gif`. Test: Task 1 `query-parser.spec.ts` + Task 2 `generation.service.spec.ts`.
- Demo `hueShift=0` changes the golden PNG → byte drift in unrelated fixture. Test: Task 2 golden verification.

---

## File Structure

- `backend/src/templates/template-definition.ts` — type-only addition.
- `backend/src/templates/template-manifest.service.ts` — profile variable parsing + collision checks.
- `backend/src/templates/templates.controller.ts` — metadata mapping for profile variables.
- `backend/src/generation/query-parser.ts` — effective definition before resolve.
- `backend/assets/templates/mglaroute-badge/*` — demo profile variable + hook consumption.
- `frontend/src/types/template.ts` — mirror `parameters` on `AnimationProfile`.
- `frontend/src/lib/api.ts` — `defaultAnimationValues`, thumbnail defaults.
- `frontend/src/hooks/use-generator.ts` — profile-aware initial/reset values.
- `frontend/src/components/generator-panel.tsx` — separated animation-variable section.

---

### Task 1: Backend profile-variable contract

**Files:**
- Modify: `backend/src/templates/template-definition.ts`
- Modify: `backend/src/templates/template-manifest.service.ts`
- Modify: `backend/src/templates/templates.controller.ts`
- Modify: `backend/src/generation/query-parser.ts`
- Test: `backend/src/templates/template-manifest.service.spec.ts`
- Test: `backend/src/generation/query-parser.spec.ts`
- Test: `backend/src/templates/templates.controller.spec.ts`

**Interfaces:**
- Consumes: `parseVariable(value: unknown): TemplateVariable`, `parseAnimations(raw: unknown): AnimationProfile[] | undefined`, `TemplateParamsService.resolve(definition, raw): ResolvedValues`.
- Produces: `AnimationProfile.variables?: TemplateVariable[]`; metadata `animations[*].parameters: TemplateParameter[]`-shaped objects; `parseGenerateParams` returns values resolved from base + selected profile variables.

- [ ] **Step 1: Write failing tests in `template-manifest.service.spec.ts`**

Add tests with these assertions:
```ts
expect(
  parseAnimations([
    {
      slug: "hue",
      fps: 24,
      durationMs: 2000,
      variables: [
        { name: "hueShift", placeholder: "HUE_SHIFT", type: "integer", required: false, default: 0, min: 0, max: 360 },
      ],
    },
  ]),
).toEqual([
  {
    slug: "hue",
    fps: 24,
    durationMs: 2000,
    variables: [
      { name: "hueShift", placeholder: "HUE_SHIFT", type: "integer", required: false, default: 0, min: 0, max: 360 },
    ],
  },
]);

expect(() =>
  parseAnimations([
    { slug: "hue", fps: 24, durationMs: 2000, variables: [{ name: "left" }] },
  ]),
).toThrow(/animation "hue" variables\[0\]/);
```
Add a base-collision test that mocks `fs.readFileSync` for id `'mglaroute-badge'` with a manifest whose `hue` profile declares a variable named `left`, then expects `new TemplateManifestService().get('mglaroute-badge')` to throw `/collides with a base variable name/`. Add a placeholder-collision variant expecting `/collides with a base placeholder/`. Add a positive case: two profiles may reuse the same variable name/placeholder (only one is active). Add a positive case: profile `none` with `variables` is accepted and keeps its no-timing rule.

In `templates.controller.spec.ts`, add a test with a mocked definition whose `animations[1]` has one profile variable, asserting `animations[1].parameters[0].name === 'hueShift'` and that the raw `variables` key is absent from the response animation.

In `query-parser.spec.ts`, add with a mocked `manifests.get` definition carrying profile variables:
```ts
const result = parse({ template: "mglaroute-badge", left: "A", right: "B", format: "png", animation: "hue", hueShift: "90" });
expect(result.variables).toHaveProperty("hueShift", "90");
expect(() => parse({ template: "mglaroute-badge", left: "A", right: "B", animation: "hue" })).toThrow(/is required/);
expect(definition.variables.map((v) => v.name)).not.toContain("hueShift");
```
The 400 case needs a required profile variable in the mocked definition; do not change real manifests in this task.

- [ ] **Step 2: Run focused RED**

Run: `cd backend && pnpm exec jest --runInBand src/templates/template-manifest.service.spec.ts src/templates/templates.controller.spec.ts src/generation/query-parser.spec.ts`
Expected: FAIL — `variables` is ignored by `parseAnimations`, metadata has no profile `parameters`, profile values are rejected as unknown query parameters.

- [ ] **Step 3: Add the type**

In `template-definition.ts`, add `variables?: TemplateVariable[]` to `AnimationProfile`.

- [ ] **Step 4: Implement profile variable parsing and collision checks**

In `template-manifest.service.ts`:
- In `parseAnimations`, when `rawProfile.variables !== undefined`, require an array, map each entry through `parseVariable`, wrap any thrown error into `fail(\`animation "${slug}" variables[${i}]: <original reason>\`)`, reject duplicate names/placeholders within the same profile, and attach `variables` to the returned profile. Keep the existing `none` timing rule unchanged.
- In `parseManifest`, after base `variables` and `animations` are parsed, for each profile variable throw `fail(\`animation "${profile.slug}" variable "${v.name}" collides with a base variable name\`)` or `fail(\`animation "${profile.slug}" placeholder "${v.placeholder}" collides with a base placeholder\`)` when it matches a base name/placeholder.

- [ ] **Step 5: Implement metadata mapping**

In `templates.controller.ts`, extract the existing inline variable→parameter object into a local `toParameter(variable: TemplateVariable)` helper. Return:
```ts
animations: definition.animations.map((profile) => ({
  slug: profile.slug,
  ...(profile.fps !== undefined ? { fps: profile.fps } : {}),
  ...(profile.durationMs !== undefined ? { durationMs: profile.durationMs } : {}),
  ...(profile.variables ? { parameters: profile.variables.map(toParameter) } : {}),
}))
```
Keep `parameters: definition.variables.map(toParameter)`.

- [ ] **Step 6: Implement effective resolution**

In `query-parser.ts`, after computing `animation`, find the profile with `definition.animations?.find((p) => p.slug === animation)` and build:
```ts
const effectiveDefinition: TemplateDefinition = {
  ...definition,
  variables: [...definition.variables, ...(profile?.variables ?? [])],
};
```
Pass `effectiveDefinition` to `params.resolve`.

- [ ] **Step 7: Run focused GREEN and full verification**

Run: `cd backend && pnpm exec jest --runInBand src/templates/template-manifest.service.spec.ts src/templates/templates.controller.spec.ts src/generation/query-parser.spec.ts`
Expected: PASS.

Then run: `cd backend && pnpm exec jest --runInBand`
Expected: PASS (existing suites unchanged, golden still byte-identical).

Run: `$env:FFMPEG_PATH="C:\Users\hermit\AppData\Local\Microsoft\WinGet\Packages\Gyan.FFmpeg.Essentials_Microsoft.Winget.Source_8wekyb3d8bbwe\ffmpeg-6.1.1-essentials_build\bin\ffmpeg.exe"; cd backend; pnpm exec jest --config test/jest-e2e.json --runInBand`
Expected: PASS.

- [ ] **Step 8: Commit**

```bash
git add backend/src/templates/template-definition.ts backend/src/templates/template-manifest.service.ts backend/src/templates/templates.controller.ts backend/src/generation/query-parser.ts backend/src/templates/template-manifest.service.spec.ts backend/src/templates/templates.controller.spec.ts backend/src/generation/query-parser.spec.ts
git commit -m "feat(templates): support animation-scoped variables"
```

---

### Task 2: Demo variable and golden preservation

**Files:**
- Modify: `backend/assets/templates/mglaroute-badge/manifest.json`
- Modify: `backend/assets/templates/mglaroute-badge/template.html`
- Modify: `backend/src/templates/template-manifest.service.spec.ts`
- Modify: `backend/src/generation/query-parser.spec.ts`
- Modify: `backend/src/generation/generation.service.spec.ts`
- Modify: `backend/test/generate.e2e-spec.ts`

**Interfaces:**
- Consumes: Task 1 `AnimationProfile.variables` and effective resolution.
- Produces: manifest with `hueShift`; HTML hook consuming `{{HUE_SHIFT}}`; updated test expectations.

- [ ] **Step 1: Write failing tests**

Update `template-manifest.service.spec.ts` expectation for `manifests.get('mglaroute-badge').animations` to include:
```ts
{ slug: "hue", fps: 24, durationMs: 2000, variables: [
  { name: "hueShift", placeholder: "HUE_SHIFT", type: "integer", required: false, default: 0, min: 0, max: 360 },
] }
```
In `query-parser.spec.ts`, replace the old "keeps the variables" assertion with:
```ts
const result = parse({ template: "mglaroute-badge", left: "Hello", right: "World", animation: "hue", hueShift: "90" });
expect(result.variables.hueShift).toBe("90");
expect(parse({ template: "mglaroute-badge", left: "Hello", right: "World" }).variables).not.toHaveProperty("hueShift");
expect(() => parse({ template: "mglaroute-badge", left: "Hello", right: "World", animation: "hue", hueShift: "400" })).toThrow(/at most 360/);
```
In `generation.service.spec.ts`, add two assertions: a `png` generate with `animation=hue&hueShift=90` passes `values.hueShift === '90'` to `rendererRegistry.get('png').render`, and the cache keys for `hueShift=90` and `hueShift=180` differ.

- [ ] **Step 2: Run focused RED**

Run: `cd backend && pnpm exec jest --runInBand src/templates/template-manifest.service.spec.ts src/generation/query-parser.spec.ts src/generation/generation.service.spec.ts`
Expected: FAIL — manifest lacks `hueShift`, so parsed values lack the key.

- [ ] **Step 3: Add the demo variable**

In `backend/assets/templates/mglaroute-badge/manifest.json`, change the `hue` profile to:
```json
{
  "slug": "hue",
  "fps": 24,
  "durationMs": 2000,
  "variables": [
    {
      "name": "hueShift",
      "placeholder": "HUE_SHIFT",
      "type": "integer",
      "required": false,
      "default": 0,
      "min": 0,
      "max": 360
    }
  ]
}
```
Leave `none` without variables.

- [ ] **Step 4: Consume the placeholder in the hook**

In `backend/assets/templates/mglaroute-badge/template.html`, inside `window.setBadgeTime`, compute `const hueShift = Number("{{HUE_SHIFT}}");` once and change the hue branch to:
```js
badge.style.filter = `hue-rotate(${(t / 2000) * 360 + hueShift}deg)`;
```
No other markup changes. With default 0 the expression is identical to the current output.

- [ ] **Step 5: Extend e2e metadata check**

In `backend/test/generate.e2e-spec.ts`, assert that the `mglaroute-badge` metadata response contains `animations[1].parameters[0]` with `name: 'hueShift'` and `default: 0`. Add a generate case `?template=mglaroute-badge&animation=hue&hueShift=90&format=png&left=A&right=B` expecting 200 and PNG magic bytes.

- [ ] **Step 6: Verify golden unchanged and run suites**

Run: `cd backend && pnpm exec jest --runInBand src/generation/golden.spec.ts`
Expected: PASS, and `git diff --exit-code -- backend/test/golden/mglaroute-badge.png` must be clean.

Run: `cd backend && pnpm exec jest --runInBand`
Expected: PASS.

Run the full e2e command from Task 1 Step 7 with `FFMPEG_PATH` set.
Expected: PASS.

- [ ] **Step 7: Commit**

```bash
git add backend/assets/templates/mglaroute-badge/manifest.json backend/assets/templates/mglaroute-badge/template.html backend/src/templates/template-manifest.service.spec.ts backend/src/generation/query-parser.spec.ts backend/src/generation/generation.service.spec.ts backend/test/generate.e2e-spec.ts
git commit -m "feat(templates): demo hueShift animation variable"
```

---

### Task 3: Frontend animation-variable section

**Files:**
- Modify: `frontend/src/types/template.ts`
- Modify: `frontend/src/lib/api.ts`
- Modify: `frontend/src/hooks/use-generator.ts`
- Modify: `frontend/src/components/generator-panel.tsx`
- Test: `frontend/src/lib/api.test.ts`
- Test: `frontend/src/hooks/use-generator.test.tsx`
- Test: `frontend/src/components/generator-panel.test.tsx`

**Interfaces:**
- Consumes: metadata `animations[*].parameters` from Task 1; `defaultAnimation(meta)`, `buildGenerateSearch`.
- Produces: `defaultAnimationValues(meta, slug): ParameterValues`; `GeneratorApi` unchanged in shape; panel renders a separated section for the active profile's parameters.

- [ ] **Step 1: Read Next.js docs**

Run: `Get-ChildItem -Recurse frontend/node_modules/next/dist/docs -Filter *.md | Select-Object -ExpandProperty FullName`
Then read `01-app/01-getting-started/05-server-and-client-components.md` and `01-app/03-api-reference/01-directives/use-client.md`. Expected: confirms `'use client'` at file top and client-side state/event handlers are valid in these files.

- [ ] **Step 2: Write failing tests**

In `lib/api.test.ts`:
```ts
const withProfile: TemplateMetadata = {
  id: "animated",
  parameters: [{ name: "left", placeholder: "LEFT", type: "string", required: true }],
  animations: [
    { slug: "none" },
    { slug: "hue", fps: 24, durationMs: 2000, parameters: [
      { name: "hueShift", placeholder: "HUE_SHIFT", type: "integer", required: false, default: "0" },
    ] },
  ],
};
expect(defaultAnimationValues(withProfile, "hue")).toEqual({ hueShift: "0" });
expect(defaultAnimationValues(withProfile, "none")).toEqual({});
```
Also assert `buildGenerateSearch({ ...values: { hueShift: "90" } })` includes `hueShift=90`.

In `use-generator.test.tsx`, extend `animatedTemplate` with `hue` parameters and assert:
```ts
expect(result.current.values.hueShift).toBeUndefined(); // default animation is none
act(() => result.current.setAnimation("hue"));
expect(result.current.values.hueShift).toBe("0");
act(() => result.current.setParam("hueShift", "90"));
act(() => result.current.setAnimation("none"));
expect(result.current.values).not.toHaveProperty("hueShift");
act(() => result.current.apply());
expect(new URLSearchParams(result.current.search).has("hueShift")).toBe(false);
```

In `generator-panel.test.tsx`, render an animated template whose `hue` profile has one parameter; assert `screen.getByText("Animation: hue")` exists, `screen.getByLabelText("hueShift")` exists, and firing a change calls `setParam('hueShift', '90')`. Assert the section is absent when the selected profile has no `parameters` or `parameters: []`.

- [ ] **Step 3: Run frontend RED**

Run: `cd frontend && pnpm exec vitest run`
Expected: FAIL — `defaultAnimationValues` is not exported and the panel has no profile section.

- [ ] **Step 4: Implement types and helpers**

In `types/template.ts`, add `parameters?: TemplateParameter[]` to `AnimationProfile`.

In `lib/api.ts`, add:
```ts
export function defaultAnimationValues(meta: TemplateMetadata, slug: string): ParameterValues
```
It finds the profile by slug and returns `defaultValues({ id: meta.id, parameters: profile.parameters })` when `profile.parameters?.length`, otherwise `{}`. In `buildThumbnailUrl`, add `animation: defaultAnimation(meta)` and merge `defaultAnimationValues(meta, defaultAnimation(meta))` into `values` so required profile variables do not 400.

- [ ] **Step 5: Implement profile-aware hook state**

In `use-generator.ts`, rename the internal animation setter to `setAnimationState` and expose a wrapper named `setAnimation`. Initial `values` for a template must be:
```ts
{ ...defaultValues(template), ...defaultAnimationValues(template, defaultAnimation(template)) }
```
The wrapper `setAnimation(nextSlug)` must: delete from `values` every key in the current profile's `parameters`, merge `defaultAnimationValues(template, nextSlug)`, then `setAnimationState(nextSlug)`. Base values, format and height untouched. Keep `draftSearch` deps as `[template, format, height, values, animation]`.

- [ ] **Step 6: Implement the UI section**

In `generator-panel.tsx`, after the existing base-parameter grid, compute `const profile = template?.animations?.find((item) => item.slug === generator.animation);` and when `profile?.parameters?.length` render a section with class `mt-6 border-t border-white/10 pt-5`, heading text exactly `Animation: ${profile.slug}`, and a `grid gap-4 sm:grid-cols-2` of `ParameterField` using `generator.values[parameter.name] ?? ""` and `generator.setParam`. Do not change Render/IFrame, link input, Copy, Apply, format, or height.

- [ ] **Step 7: Run frontend GREEN and full checks**

Run: `cd frontend && pnpm exec vitest run`
Expected: PASS.

Run: `cd frontend && pnpm exec tsc --pretty --noEmit`
Expected: PASS with no diagnostics.

Run: `cd backend && pnpm exec jest --runInBand` and the full e2e command from Task 1 Step 7.
Expected: PASS — backend must still accept the new profile values.

- [ ] **Step 8: Commit**

```bash
git add frontend/src/types/template.ts frontend/src/lib/api.ts frontend/src/hooks/use-generator.ts frontend/src/components/generator-panel.tsx frontend/src/lib/api.test.ts frontend/src/hooks/use-generator.test.tsx frontend/src/components/generator-panel.test.tsx
git commit -m "feat(ui): expose animation variables"
```

---

## Self-Review Checklist (controller, after all tasks)

- Spec coverage: every Decision in `2026-11-29-animation-variables-design.md` maps to a task above.
- Type consistency: `variables` on backend `AnimationProfile`; `parameters` on frontend `AnimationProfile`; `defaultAnimationValues` signature identical in Task 3 steps.
- Review Focus: all five lines have a pinned test in their owning task.
- No `TBD`, `handle edge cases`, or speculative helpers.
