# Params processor backend evaluation — implementation plan

Spec: `docs/superpowers/specs/2026-12-19-params-processor-backend-design.md`

Goal: move expression evaluation to `/api/v1/generate` time. Datasources are fetched on each generation request; their content fingerprints change the cache key; resolved values include `animation`. Frontend validation stays, but no longer bakes evaluated values into URLs.

## Files

Backend:

- `backend/src/generation/processor-config.ts` — decode/validate `_processor` query config.
- `backend/src/generation/processor-config.spec.ts` — codec tests.
- `backend/src/generation/datasource-fetcher.ts` — DNS guard, fetch, XML parse, adapter, fingerprint.
- `backend/src/generation/datasource-fetcher.spec.ts`
- `backend/src/generation/processor-worker.ts` — worker entry: `node:vm` execution.
- `backend/src/generation/processor-evaluator.ts` — worker lifecycle, timeout, fallback.
- `backend/src/generation/processor-evaluator.spec.ts`
- `backend/src/generation/query-parser.ts` — accept overrides for resolved values/animation.
- `backend/src/generation/generation.service.ts` — orchestrate fetch → fingerprint → evaluate → parse → render → cache.
- `backend/src/generation/generation.service.spec.ts` — integration tests.
- `backend/src/generation/generation.controller.ts` — await async `generateHtml`.
- `backend/package.json` — add `fast-xml-parser`.

Frontend:

- `frontend/src/lib/processor-config.ts` — encode config to base64url JSON.
- `frontend/src/lib/processor-config.test.ts`
- `frontend/src/lib/api.ts` — reserve `_processor` in `buildGenerateSearch`.
- `frontend/src/hooks/use-generator.ts` — replace `setResolvedValues` with `setProcessorConfig`.
- `frontend/src/hooks/use-generator.test.tsx`
- `frontend/src/components/generator-panel.tsx` — pass config to hook, add animation expression switch.
- `frontend/src/components/generator-panel.test.tsx`
- `frontend/src/lib/params-evaluator.ts` — editor-only validation remains.
- `docs/reference/params-processor.md` — update to backend-time semantics.

## Task 1 — Backend config codec

Files: `backend/src/generation/processor-config.ts`, `.spec.ts`.

Implement:

```ts
interface ProcessorConfig {
  version: 1;
  datasources: Array<{ name: string; url: string }>;
  code: string;
  expressionMode: Record<string, boolean>;
  expressions: Record<string, string>;
}
function decodeProcessorConfig(raw: unknown): ProcessorConfig | null;
function encodeProcessorConfig(config: ProcessorConfig): string; // for tests
```

Decode base64url JSON. Reject invalid JSON, wrong version, >16 KiB decoded, >8 datasources, invalid names, non-http(s) URLs, code >8 KiB, expression >2 KiB. Missing or empty `_processor` returns `null` → old behavior.

Tests: round-trip, missing config, invalid base64, bad JSON, wrong version, oversize, bad name, bad URL, too many datasources.

Run: `pnpm --filter badge-generator-backend test -- src/generation/processor-config.spec.ts`

## Task 2 — Datasource fetcher and XML adapter

Files: `backend/src/generation/datasource-fetcher.ts`, `.spec.ts`, `backend/package.json`.

Add `fast-xml-parser`. Implement:

```ts
interface FetchedDatasource {
  name: string;
  root: XmlNode;
  body: string;
}
interface DatasourceFetchResult {
  sources: Record<string, XmlNode>;
  fingerprint: string;
  failed: boolean;
}
async function fetchDatasources(config: ProcessorConfig | null): Promise<DatasourceFetchResult>;
```

Rules:

- resolve hostname with `dns.promises.lookup`; reject loopback/private/link-local/metadata IPs;
- `fetch` with 5 s `AbortSignal.timeout`;
- manual redirects: validate each new URL before following;
- parse SVG/XML with `XMLParser`; build `XmlNode` with `textContent` and `getElementsByTagName(tag): XmlNode[]`;
- fingerprint = sha256 of sorted `name + "\0" + body`;
- on any failure keep other sources, mark `failed`, use literal fallback.

Tests: valid SVG `getElementsByTagName("text")[1].textContent`, private URL rejected, timeout/failure → `failed`, fingerprint changes with body.

Run: `pnpm --filter badge-generator-backend test -- src/generation/datasource-fetcher.spec.ts`

## Task 3 — Worker evaluator

Files: `backend/src/generation/processor-worker.ts`, `processor-evaluator.ts`, `.spec.ts`.

Worker entry:

- receives `{ code, expressionMode, expressions, values, sources }` via `workerData`;
- `vm.createContext` with `codeGeneration: { strings: true, wasm: false }`;
- globals limited to `Object`, `Array`, `String`, `Number`, `Boolean`, `Math`, `JSON`, `Date` and injected `datasources`;
- no `require`, `process`, `fetch`, `Buffer`, `console`;
- declares variables via the same declaration rule as frontend regex;
- evaluates each enabled expression; empty expression → literal; error → literal + error string;
- returns `{ values, errors }`.

`processor-evaluator.ts`:

```ts
async function evaluateProcessor(
  config: ProcessorConfig | null,
  values: Record<string, string>,
  sources: Record<string, XmlNode>,
): Promise<{ values: Record<string, string>; errors: string[] }>;
```

No config → return values unchanged. Worker path via `join(__dirname, 'processor-worker.js')`. Timeout 1000 ms; terminate worker on timeout and return literals.

Tests: code variables, expression resolves value, empty expression keeps literal, invalid expression fallback, `animation` expression resolved, worker timeout fallback, no globals like `process`.

Run: `pnpm --filter badge-generator-backend test -- src/generation/processor-evaluator.spec.ts`

## Task 4 — Generation integration and cache key

Files: `backend/src/generation/query-parser.ts`, `generation.service.ts`, `generation.controller.ts`, `generation.service.spec.ts`.

Changes:

- `parseGenerateParams(rawQuery, manifests, params, overrides?: { animation?: string; variables?: Record<string,string> })` applies overrides after normal parsing; reserved keys remain inert.
- `GenerateParams` gains `fingerprint?: string`.
- `GenerationService.generate(rawQuery)`:
  1. decode `_processor`;
  2. fetch datasources;
  3. extract literal user values from `rawQuery` (exclude `template`, `format`, `height`, `animation`, `_`, `_processor`);
  4. evaluate processor;
  5. parse with overrides: resolved variables; if `expressionMode.animation`, use resolved `animation` as animation slug;
  6. build cache key with `...query.variables` plus `_ds: fingerprint` or `fallback:<minute-bucket>`;
  7. render/cached as before.
- `generateHtml(rawQuery)` becomes `async` and performs the same evaluation before rendering HTML.
- Controller awaits `generateHtml`.

Tests: no config unchanged; fingerprint changes key; cache hit after datasource fetch; datasource failure uses minute bucket; animation expression selects profile; invalid code fallback; private URL rejected.

Run: `pnpm --filter badge-generator-backend test -- src/generation/generation.service.spec.ts`

## Task 5 — Frontend URL config

Files: `frontend/src/lib/processor-config.ts`, `.test.ts`, `frontend/src/lib/api.ts`, `frontend/src/hooks/use-generator.ts`, `.test.tsx`.

Implement frontend `encodeProcessorConfig(config)` mirroring backend schema. Add optional `processor?: string` to `buildGenerateSearch`; append `_processor` only when non-empty. In `useGenerator`:

- remove `setResolvedValues` and `resolvedOverride`;
- add `processorConfig`/`setProcessorConfig` state;
- include encoded config in `draftSearch`, `previewUrl`, `linkUrl`, `iframeUrl`;
- keep dirty/apply/watch behavior unchanged.

Tests: encode round-trip; `_processor` appears in URLs; no baking of expression results; config edits mark dirty.

Run: `pnpm --filter frontend test -- --run src/lib/processor-config.test.ts src/hooks/use-generator.test.tsx`

## Task 6 — Frontend UI: animation expression + docs

Files: `frontend/src/components/generator-panel.tsx`, `.test.tsx`, `docs/reference/params-processor.md`.

Changes:

- `GeneratorPanel` owns `ProcessorConfig` state and passes it to `generator.setProcessorConfig`;
- keep editor-time validation via `evaluateParameters`, but its values no longer affect URLs;
- add expression switch + textarea for `animation` next to the animation select; include it in `expressionMode`/`expressions`;
- update docs: evaluation happens on backend at request time; datasource changes revalidate cache; `_processor` in URL; errors/fallback; frontend validation is advisory only.

Tests: animation switch pushes expression into config; config edit changes generated URL; editor error does not alter values.

Run: `pnpm --filter frontend test -- --run src/components/generator-panel.test.tsx`

## Task 7 — Full verification

Run:

```bash
pnpm --filter badge-generator-backend test
pnpm --filter badge-generator-backend build
pnpm --filter frontend test
pnpm --filter frontend check-types
pnpm --filter frontend build
```

Review diff, then report. No commit unless asked.
