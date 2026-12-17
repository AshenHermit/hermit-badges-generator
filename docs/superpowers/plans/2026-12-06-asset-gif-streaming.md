# Asset GIF Streaming Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Stream profile GIF assets from the backend assets endpoint with HTTP Range support, correct GIF MIME type, and safe path resolution.

**Architecture:** Keep asset ownership in `packages/profiles`: build already copies each profile's `assets/` to `backend/assets/templates/<profile>/`. Change only `backend/src/templates/assets.controller.ts` so files are opened with `fs.createReadStream` and served either as `200` or `206 Partial Content` for valid byte ranges. Preserve existing path traversal checks and cache headers.

**Tech Stack:** NestJS, Node `fs`, Express-like response via `FileResponse`, Jest.

**Spec:** User choice: "Стриминг отдача с backend" + "Range + createReadStream".

## Global Constraints

- Keep `packages/profiles` asset copy behavior unchanged.
- Preserve `Cache-Control: public, max-age=3600`.
- Preserve path traversal protection and file-only checks.
- Add `.gif -> image/gif` without changing other MIME mappings.
- Stream via `fs.createReadStream`; no whole-file `fs.readFileSync` for asset responses.

## Review Focus

- Range parsing: `bytes=start-end`, open-ended `bytes=start-`, suffix `bytes=-N`, malformed ranges, unsatisfiable ranges (`416`).
- Invalid paths: `../`, absolute path segments, directories — still `404`, no stream opened.
- Streaming errors: source removed after `stat` must destroy response safely rather than crash.
- Response metadata: `200` has `Content-Length`; `206` has `Content-Range`, `Accept-Ranges: bytes`, correct `Content-Length`.
- GIF content type: `.gif` assets are `image/gif`, so browser `border-image: url(...)` works correctly.

---

### Task 1: Add failing tests for streamed asset responses

**Files:**
- Modify: `backend/src/templates/assets.controller.spec.ts` (add tests; create file if absent)
- Test target: `backend/src/templates/assets.controller.spec.ts`

**Interfaces:**
- Consumes: `AssetsController` exported from `backend/src/templates/assets.controller.ts`; `FileResponse` type from same module.
- Produces: executable Jest tests that fail until Task 2 is implemented.

- [ ] **Step 1: Write failing tests**

Add tests covering:
1. `GET /v1/assets/templates/crab-badge/frame_1/frame_left.gif` sets `Content-Type: image/gif`, `Cache-Control: public, max-age=3600`, `Accept-Ranges: bytes`, `Content-Length`, and streams file bytes via `createReadStream`.
2. `Range: bytes=2-5` returns status `206`, `Content-Range: bytes 2-5/<size>`, `Content-Length: 4`, and streams only bytes `2..5`.
3. `Range: bytes=100000-` returns status `416` and `Content-Range: bytes */<size>`.
4. Path traversal `../package.json` returns `404` and does not create a read stream.

- [ ] **Step 2: Run the tests**

Run: `pnpm --filter backend test -- assets.controller.spec.ts`
Expected: FAIL because controller still uses `res.send(Buffer)` and has no `.gif` mapping.

### Task 2: Implement streamed asset responses with Range support

**Files:**
- Modify: `backend/src/templates/assets.controller.ts`

**Interfaces:**
- Consumes: `FileResponse` from the same file; Node `fs.statSync`, `fs.createReadStream`.
- Produces: `AssetsController.get()` behavior matching Task 1 tests.

- [ ] **Step 1: Extend FileResponse**

Add optional members to `FileResponse`:
- `status(code: number): unknown`
- `setHeader(name: string, value: string | number): unknown`
- Optional `destroy(error?: Error): unknown` for stream error cleanup.

- [ ] **Step 2: Add helpers**

Implement module-local helpers in `assets.controller.ts`:
- `parseByteRange(header: string, size: number): { start: number; end: number } | null | undefined`
  - `null` = malformed/unsatisfiable range, `undefined` = no range header.
  - Support only single `bytes=` range; reject multi-range.
- `sendFile(target: string, res: FileResponse, range?: { start: number; end: number }): void`
  - Set common headers and stream with `fs.createReadStream(target, { start, end })`.

- [ ] **Step 3: Wire controller**

Replace `res.send(fs.readFileSync(target))` with `sendFile`. On `parseByteRange` returning `null`, send `416`, set `Content-Range: bytes */<size>`, and end without streaming.

- [ ] **Step 4: Run tests**

Run: `pnpm --filter backend test -- assets.controller.spec.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add backend/src/templates/assets.controller.ts backend/src/templates/assets.controller.spec.ts
git commit -m "feat: stream backend assets with range support"
```
