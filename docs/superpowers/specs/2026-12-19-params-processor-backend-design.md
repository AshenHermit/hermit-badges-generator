# Params processor backend evaluation — design

## Goal

Make a badge URL self-contained and automatic: when `/api/v1/generate` is requested, the backend fetches configured datasources (e.g. shields.io), evaluates the user's code and expressions, resolves all parameters including `animation`, renders the badge, and caches the result. When the datasource value changes, the cache key changes and a fresh image is rendered.

Frontend-side evaluation and error checking stay as a live editor aid; it is no longer the source of truth for the generated badge.

## Non-goals

- No server-side config storage. Config travels in the URL.
- No persistence of datasource state outside the cache.
- No rewriting of arbitrary template manifests; processor config is per-URL.
- No guaranteed `new Function` sandbox against malicious code in the same process; execution is isolated in a worker with strict limits.

## URL config

Single reserved query parameter:

```text
_processor=<base64url(JSON)>
```

JSON schema (version 1):

```ts
interface ProcessorConfig {
  version: 1;
  datasources: Array<{ name: string; url: string }>;
  code: string;
  expressionMode: Record<string, boolean>;
  expressions: Record<string, string>;
}
```

Limits:

- decoded JSON ≤ 16 KiB;
- ≤ 8 datasources;
- `name` matches `^[A-Za-z_][A-Za-z0-9_]*$`;
- `url` must be absolute `http:` or `https:`;

- `dns.lookup` result must not be private, loopback, link-local, or metadata IP (SSRF guard);
- fetch timeout 5 s per datasource;
- code ≤ 8 KiB, expression ≤ 2 KiB.

`_processor` reserved in both frontend query builder and backend query parser; it never becomes a template variable.

## Backend flow

1. Parse raw query. Read `_processor`; if absent, use current behavior unchanged.
2. Resolve datasource URLs with DNS guard; fetch all in parallel with timeout.
3. Parse each SVG/XML response with a lightweight XML parser. Build plain JS objects exposing `getElementsByTagName(tag)`, `textContent`, and basic child/navigation fields expected by the reference code.
4. Compute `fingerprint = sha256(sorted(name + responseBody))`.
5. Build cache key from the original query plus fingerprint fields:
   `CacheKeyFactory.create(endpoint, { ...query, _ds: fingerprint })`.
   If any datasource fails, use fallback key with 60-second bucket:
   `_ds: "fallback:" + Math.floor(Date.now() / 60000)`.
6. Check cache. On hit return image immediately (datasources were still checked this request).
7. On miss, evaluate processor in isolated worker:
   - inputs: `code`, `expressionMode`, `expressions`, literal parameter values, datasource tree;
   - outputs: resolved values map and array of errors.
8. Merge resolved values over literals. If `expressionMode.animation` is true, the resolved `animation` value becomes the animation slug used for profile selection and renderer options.
9. Run existing parse/render pipeline with merged values.
10. Cache rendered image under computed key and return.

Errors from code/expressions are logged and exposed as fallback behavior: the parameter keeps its literal value. A datasource failure does not turn a badge into 502.

## Worker isolation

`node:worker_threads` worker created per generation request (or small pool later):

- `resourceLimits`: maxOldGenerationSizeMb 64, stackSizeMb 4;
- `vm.createContext` with `codeGeneration: { strings: true, wasm: false }`;
- globals limited to `Object`, `Array`, `String`, `Number`, `Boolean`, `Math`, `JSON`, `Date`, plus injected `datasources`;
- no `require`, `process`, `globalThis`, `fetch`, `Buffer`, `console`;
- worker timeout 1 s; on timeout terminate and fall back to literals;
- structured-clone only serializable inputs/outputs.

This is defense in depth against accidental abuse, not a perfect security boundary for hostile code; URL length/config limits and worker termination bound the blast radius.

## Frontend changes

- Keep current editor-time validation via `params-evaluator.ts` (fetch, code run, expression errors).
- Replace `setResolvedValues` URL baking with config serialization:
  - `generator` exposes `processorConfig` setter or `GeneratorPanel` owns config and passes encoded `_processor` into generator URL builder;
  - `buildSearchParams` adds `_processor` when config is non-empty;
  - preview/link/iframe URLs contain config, not evaluated values.
- `animation` field gets the same expression switch as other parameters; when enabled, its expression result is used at backend render time.
- URL generation must remain deterministic (sorted keys) so cache keys are stable.

## Cache behavior

- Datasource value unchanged → same fingerprint → existing cached image reused.
- Datasource value changed → different fingerprint → new image rendered.
- Datasource unavailable → fallback key with 60-second bucket → at most one retry per minute per config.
- Existing `CacheKeyFactory` remains the single place computing keys; generation service passes fingerprint fields into it.

## Tests

Backend:

- no `_processor` → old behavior unchanged;
- datasource fingerprint changes → different cache key, new render;
- datasource unchanged → cache hit after datasource fetch;
- datasource failure → literal fallback, 60-second bucket key;
- expression resolving `animation` selects profile;
- invalid code/expression → literal fallback;
- private/loopback datasource URL rejected;
- worker timeout → literal fallback.

Frontend:

- `_processor` serialization round-trip;
- expression switch on `animation`;
- editor validation still reports errors but does not change URL values.

Shared:

- config schema validation.

## Risks

- Long URLs: mitigated by base64url + size limits; browser/proxy limits still apply.
- XML parser shape mismatch: use a thin adapter matching `getElementsByTagName` instead of exposing full DOM.
- Worker startup cost per request: acceptable initially; pool can be added later.
- SSRF DNS rebinding: resolve + validate IP then fetch same resolved IP where possible; reject redirects to private IP.
- Cache cardinality from frequently changing datasources: bounded by existing maxEntries/TTL.
