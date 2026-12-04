# Resize Kernel Template Property Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let a template's `manifest.json` choose the sharp resampling kernel for the final badge resize.

**Architecture:** A root-level optional `resizeKernel` field is validated when the manifest loads and stored on `TemplateDefinition`. `GenerationService` passes it to `ImageTransformer`, which forwards it to `sharp(...).resize`. When the field is absent, no kernel option is passed, so existing output stays byte-identical.

**Tech Stack:** NestJS 11, TypeScript 5, sharp 0.35.5, Jest 29 + ts-jest.

**Spec:** `docs/superpowers/specs/2026-11-27-resize-kernel-design.md`

## Global Constraints

- Kernel values are exactly `nearest`, `cubic`, `mitchell`, `lanczos2`, `lanczos3` (sharp 0.35.5). No other spellings.
- Manifest field name is exactly `resizeKernel`, at manifest root (not inside `variables`), optional.
- Absent field means omit `kernel` from the `sharp.resize` call entirely — never pin `lanczos3`.
- Do not edit `backend/assets/templates/garrison-cat-badge/template.html` or its PNG files: uncommitted user work lives there.
- Jest runs from the repo root as `npx jest --config backend/jest.config.js --rootDir backend --runInBand <pattern>`, with `SKIP_GOLDEN=1`.
- Baseline: 6 suites fail because the `hermit-frame` template assets are missing. This is pre-existing; do not repair it here. Verify this plan with the targeted suites listed in each task.

## Review Focus

- Invalid kernel strings (`bogus`, `Nearest`) and non-string values must fail manifest load with an `/resizeKernel/` error — pinned in Task 1.
- Absent field must call `transform` without a kernel and keep the sharp default — pinned in Task 2 (default behavior) and Task 3 (omits case).
- `nearest` must preserve hard edges while a smooth kernel blends them — pinned in Task 2 with a pixel-level assertion, not a byte diff.
- The kernel must apply to WebP output too, not just PNG — pinned in Task 2.
- Adding the field must not change the cache key (template id already covers it) — pinned in Task 3's wiring spec via the existing key factory call.

---

### Task 1: Manifest `resizeKernel` property

**Files:**
- Modify: `backend/src/templates/template-definition.ts`
- Modify: `backend/src/templates/template-manifest.service.ts`
- Test: `backend/src/templates/template-manifest.service.spec.ts`

**Interfaces:**
- Consumes: existing `invalid(field, reason)` from `template-definition.ts`, `fail(reason)` from `template-manifest.service.ts`.
- Produces: `RESIZE_KERNELS` and `ResizeKernel` in `template-definition.ts`; exported `parseResizeKernel(raw: unknown): ResizeKernel | undefined` in `template-manifest.service.ts`; optional `TemplateDefinition.resizeKernel`.

- [ ] **Step 1: Write the failing test in `backend/src/templates/template-manifest.service.spec.ts`**

Import `parseResizeKernel`. Add:

```ts
import { parseResizeKernel } from './template-manifest.service';

it.each(['nearest', 'cubic', 'mitchell', 'lanczos2', 'lanczos3'])(
  'accepts kernel %s',
  (value) => {
    expect(parseResizeKernel(value)).toBe(value);
  },
);

it.each([undefined, 'bogus', 'Nearest', 7, null])(
  'rejects or ignores kernel %p',
  (value) => {
    if (value === undefined) {
      expect(parseResizeKernel(value)).toBeUndefined();
    } else {
      expect(() => parseResizeKernel(value)).toThrow(/resizeKernel/);
    }
  },
);
```

- [ ] **Step 2: Run the targeted test**

Run (from repo root): `$env:SKIP_GOLDEN='1'; npx jest --config backend/jest.config.js --rootDir backend --runInBand template-manifest.service.spec.ts`
Expected: FAIL — `parseResizeKernel` is not exported.

- [ ] **Step 3: Implement the type and parser**

In `template-definition.ts`, export `RESIZE_KERNELS` as a const tuple of the five kernel strings, `type ResizeKernel = (typeof RESIZE_KERNELS)[number]`, and add `resizeKernel?: ResizeKernel` to `TemplateDefinition`.

In `template-manifest.service.ts`, export `parseResizeKernel(raw: unknown): ResizeKernel | undefined`: return `undefined` for `undefined`, return the value when it is a string contained in `RESIZE_KERNELS`, otherwise throw `fail('resizeKernel: must be one of nearest, cubic, mitchell, lanczos2, lanczos3')`. In `parseManifest`, call it with `manifest.resizeKernel` and include the result in the returned definition only when defined.

- [ ] **Step 4: Run the targeted test**

Run: same command as Step 2.
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add backend/src/templates/template-definition.ts backend/src/templates/template-manifest.service.ts backend/src/templates/template-manifest.service.spec.ts
git commit -m "feat: parse optional resizeKernel from template manifests"
```

### Task 2: Apply the kernel in `ImageTransformer`

**Files:**
- Modify: `backend/src/rendering/image-transformer.ts`
- Test: `backend/src/rendering/image-transformer.spec.ts`

**Interfaces:**
- Consumes: `ResizeKernel` from `../templates/template-definition`.
- Produces: `ImageTransformer.transform(png: Buffer, format: ImageFormat, height: number, kernel?: ResizeKernel): Promise<Buffer>`.

- [ ] **Step 1: Write the failing pixel-level test**

In `backend/src/rendering/image-transformer.spec.ts`, add a helper that creates a 2×2 raw checkerboard (pixels `[0,255 / 255,0]`, 3 channels) as a PNG buffer, then add:

```ts
it('nearest keeps hard edges while cubic blends them', async () => {
  const nearest = await sharp(
    await transformer.transform(checkerboard, 'png', 4, 'nearest'),
  ).raw().toBuffer();
  const smooth = await sharp(
    await transformer.transform(checkerboard, 'png', 4, 'cubic'),
  ).raw().toBuffer();

  expect([...new Set(nearest)].sort()).toEqual([0, 255]);
  expect([...smooth].some((value) => value !== 0 && value !== 255)).toBe(true);
});

it('applies the kernel to webp output as well', async () => {
  const output = await transformer.transform(checkerboard, 'webp', 4, 'nearest');
  const metadata = await sharp(output).metadata();
  expect(metadata.format).toBe('webp');
  expect(metadata.height).toBe(4);
});
```

Existing three-argument tests stay unchanged and pin the default (no kernel) behavior.

- [ ] **Step 2: Run the targeted test**

Run: `$env:SKIP_GOLDEN='1'; npx jest --config backend/jest.config.js --rootDir backend --runInBand image-transformer.spec.ts`
Expected: FAIL — TypeScript reports too many arguments to `transform`.

- [ ] **Step 3: Implement the signature and resize call**

Change the signature to `transform(png: Buffer, format: ImageFormat, height: number, kernel?: ResizeKernel): Promise<Buffer>`. Build the pipeline as `sharp(png).resize({ height, ...(kernel ? { kernel } : {}) })`. Keep the existing WebP/PNG encoding branches.

- [ ] **Step 4: Run the targeted test**

Run: same command as Step 2.
Expected: PASS, including the pre-existing tests.

- [ ] **Step 5: Commit**

```bash
git add backend/src/rendering/image-transformer.ts backend/src/rendering/image-transformer.spec.ts
git commit -m "feat: forward resize kernel to sharp"
```

### Task 3: Wire the property through generation, configure the pixel-art template, document it

**Files:**
- Modify: `backend/src/generation/generation.service.ts`
- Modify: `backend/src/generation/generation.service.spec.ts`
- Create: `backend/src/generation/generation-kernel.spec.ts`
- Modify: `backend/assets/templates/garrison-cat-badge/manifest.json`
- Modify: `backend/README.md`

**Interfaces:**
- Consumes: `TemplateDefinition.resizeKernel` (Task 1), `ImageTransformer.transform(..., kernel?)` (Task 2).
- Produces: no new exported API; `garrison-cat-badge` now resolves with `resizeKernel: 'nearest'`.

- [ ] **Step 1: Write the failing wiring test `backend/src/generation/generation-kernel.spec.ts`**

Construct `GenerationService` directly with stub `BadgeCache`, `RendererRegistry`, `ImageTransformer`, `TemplateService`, real `TemplateManifestService`, and real `TemplateParamsService`. Spy on `CacheKeyFactory.create` so the key assertion can be made. Assert:

```ts
it('passes the manifest kernel to the transformer', async () => {
  await service.generate({ template: 'garrison-cat-badge', left: 'Hi', right: 'Yo' });
  expect(transformer.transform).toHaveBeenCalledWith(
    expect.any(Buffer), 'png', 60, 'nearest',
  );
  expect(CacheKeyFactory.create).toHaveBeenCalledWith(
    '/api/v1/generate',
    expect.objectContaining({ template: 'garrison-cat-badge' }),
  );
});

it('omits the kernel for templates without the field', async () => {
  await service.generate({ template: 'mglaroute-badge', left: 'Hi', right: 'Yo' });
  expect(transformer.transform).toHaveBeenCalledWith(
    expect.any(Buffer), 'png', 60, undefined,
  );
});
```

- [ ] **Step 2: Run the targeted test**

Run: `$env:SKIP_GOLDEN='1'; npx jest --config backend/jest.config.js --rootDir backend --runInBand generation-kernel.spec.ts`
Expected: FAIL — `transform` called without `'nearest'`.

- [ ] **Step 3: Wire, configure and document**

In `GenerationService.generate`, pass `definition.resizeKernel` as the fourth argument of `imageTransformer.transform`. In `garrison-cat-badge/manifest.json`, add `"resizeKernel": "nearest"` at the root next to `"template"`. In `backend/README.md`, document the optional root field in the manifest section with the five allowed values and the note that absence keeps sharp's default. In the already-broken `generation.service.spec.ts`, update its three `toHaveBeenCalledWith(PNG, ...)` expectations to include a fourth `undefined` argument so they match the new call arity.

- [ ] **Step 4: Run the targeted tests**

Run: `$env:SKIP_GOLDEN='1'; npx jest --config backend/jest.config.js --rootDir backend --runInBand generation-kernel.spec.ts image-transformer.spec.ts template-manifest.service.spec.ts`
Expected: PASS. Then run `$env:SKIP_GOLDEN='1'; npx jest --config backend/jest.config.js --rootDir backend --runInBand` and confirm the same 6 pre-existing `hermit-frame` suites fail and no new suite fails.

- [ ] **Step 5: Commit**

```bash
git add backend/src/generation/generation.service.ts backend/src/generation/generation.service.spec.ts backend/src/generation/generation-kernel.spec.ts backend/assets/templates/garrison-cat-badge/manifest.json backend/README.md
git commit -m "feat: use nearest resize kernel for garrison-cat-badge"
```
