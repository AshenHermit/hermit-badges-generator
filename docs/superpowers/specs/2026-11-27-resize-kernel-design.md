# Resize kernel as a template property

## Intent

Let each template choose sharp's resampling kernel for the final resize to `height`: crisp `nearest` for pixel art vs a smooth filter. Decided with the human: this is a property of the template, not a per-request URL parameter.

## Goals

- Optional `resizeKernel` field in a template's `manifest.json`.
- sharp receives that kernel when resizing the screenshot.
- Absent field = current behavior (sharp default `lanczos3`).
- `garrison-cat-badge` opts into `nearest`; other templates unchanged.

## Non-goals / anti-goals

- No query parameter, no per-request kernel choice.
- No `{{PLACEHOLDER}}` substitution for it.
- No frontend control or metadata-endpoint change (it is backend template config, not a client parameter).

## Constraints

- `sharp@0.35.5` kernels: `nearest`, `cubic`, `mitchell`, `lanczos2`, `lanczos3`.
- Resize happens after the Chromium screenshot, in `backend/src/rendering/image-transformer.ts`, outside template HTML — the template cannot influence it today.
- Working tree has uncommitted user edits in `garrison-cat-badge/template.html` and its PNGs; leave those files alone.
- Cache key already includes template id, so no cache-key change is needed. Changing a manifest kernel needs the usual restart or `FRESH_TEMPLATE=true` to drop stale cached images.

## Approaches

- **A (chosen):** root-level manifest field parsed into `TemplateDefinition`, threaded through `GenerationService` into `ImageTransformer`. One manifest edit flips a template; no reserved parameter, UI, or cache churn.
- **B (rejected):** declare it as a normal manifest variable with a `{{RESIZE_KERNEL}}` placeholder. Variables only substitute into HTML before the screenshot, so sharp would never see the value; it would also add an unrequested URL parameter.
- **C (rejected):** hardcode an id→kernel map in code. Not a template property; changing it requires a code deploy.

## Implementation

- Add `ResizeKernel` union type and optional `TemplateDefinition.resizeKernel`.
- `parseManifest` validates an optional root `resizeKernel` against the union; unknown values fail manifest load with the existing `Invalid template manifest` error style.
- `ImageTransformer.transform(png, format, height, kernel?)` passes the kernel to `sharp(png).resize({ height, ...(kernel ? { kernel } : {}) })`. Omitting it preserves byte-identical golden output.
- `GenerationService.generate` passes `definition.resizeKernel`.
- `garrison-cat-badge/manifest.json`: `"resizeKernel": "nearest"`.
- Tests: manifest parse accepts valid kernels and rejects invalid ones; on a checkerboard fixture, `nearest` keeps only pure black/white pixels while `cubic` produces intermediate values (pixel-level assertion, not a byte diff).
- `backend/README.md`: document the manifest field and allowed values.

## Builder calls already made

- Absent field omits `kernel` entirely rather than pinning `lanczos3`, so existing golden output stays unchanged.
- `mglaroute-badge` stays on the default smooth kernel.
