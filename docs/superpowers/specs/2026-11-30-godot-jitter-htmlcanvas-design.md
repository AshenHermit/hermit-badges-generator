# Godot-style jitter on garrison-cat-badge via HTML-in-Canvas — short design

## Intent

Add a `jitter` animation to the garrison badge that looks like the Godot
`canvas_item` shader the user supplied: two noise-driven random direction
samples plus a signed noise amplitude nudge the UV by a few texture pixels.
The badge texture must come from the existing HTML/CSS DOM, not from a Pixi
reimplementation of that layout.

Decisions taken from the conversation:

- Shader parameters are **hardcoded in template code** for now. Remove the 11
  Blender-derived shader variables from the manifest; keep all normal template
  variables (`left`, `right`, `color`, `textColor`, `earsPosition`) and the
  `jitter` profile (`fps: 24`, `durationMs: 2000`) untouched.
- Use the vendored `backend/assets/lib/pixi.min.js` (PixiJS 8.23.0, already
  committed as `b500331`). No new runtime dependencies.

## Approaches

1. **SVG `foreignObject` → `data:` URL → `<img>` → canvas → Pixi texture**
   (chosen). Serializes the real `.github-badge` DOM after the existing Jimp
   module has installed all image data URLs. A previous spike proved this works
   under the renderer's `file://` Playwright setup; Blob URLs taint the canvas
   there, so only `data:` URLs are usable. Cost: every external resource in the
   serialized subtree (font, frame parts, ears) must be a data URL.
2. Pixi `HTMLText`/DOMElement. Rejected: re-creates the badge out of Pixi
   objects; the user explicitly wants the existing DOM rasterized.
3. html2canvas-style dependency. Rejected: new dependency, unnecessary given
   approach 1 works.

## How it works

- `backend/assets/templates/garrison-cat-badge/manifest.json`: drop only the
  `variables` array inside the `jitter` profile. Update the manifest test that
  asserts those variables.
- `template.html`: add an early classic script defining
  `window.setBadgeTime(t, slug)`. On the first call with `slug === 'jitter'` it
  lazily initializes; static renders never call the hook, so their DOM and PNG
  bytes stay untouched. This replaces placeholder-based static detection.
- The initializer waits until the existing top-level-await module has set
  `--left-frame-data`, `--right-frame-data` and `ears.src` (all data URLs), then
  builds the SVG with a cloned `.github-badge` and inlined CSS (including the
  font as a base64 data URL and an alias family named `"Lipstick Rage"` so the
  renderer's `document.fonts.check('50px "Lipstick Rage"')` succeeds).
- `data:image/svg+xml` → `<img>` → `canvas` at 2× logical size for crisp
  sampling → `PIXI.Texture.from(canvas)` → `Filter.from({gl:{vertex,fragment},
  resources:{jitterUniforms}})`.
- GLSL port of the Godot shader: `uv`, discard on `orig.a <= 0`, two value-noise
  samples (`noise(uv*scale + vec2(time*speed,0))` and
  `noise(uv*scale + vec2(0,time*speed))`) forming `normalize(vec2(nx*2-1,ny*2-1))`,
  third sample for signed amplitude `(n*2-1)*amplitude`, offset
  `rand_dir * off * uInputSize.zw`, sample source texture at `uv+offset`.
  Hardcoded values: `amplitude=1.0`, `noise_scale=20.0`, `noise_speed=20.0`.
  `time = t/1000` seconds from `setBadgeTime`.
- Subsequent hook calls set `uTime`, call `app.render()`, and hide the original
  DOM children while showing the canvas. Other slugs leave the original DOM.
- No Pixi ticker: GIF renderer drives time explicitly.

## Goals / non-goals

- Goal: GIF animation whose frames differ in a jittery, noise-driven way, plus
  a live preview via the existing generated ticker script.
- Non-goal: pixel-exact Blender node-group reproduction, tunable UI controls,
  changes to other templates.
- Anti-goal: changing static PNG/WebP bytes for `animation=none`.

## Constraints

- Renderer: `chromium.launch({executablePath:chromium.executablePath(),
  args:['--allow-file-access-from-files'],headless:true})`, `page.goto(file://…)`,
  screenshot of `.github-badge`.
- `renderFrames` requires `window.setBadgeTime` and calls it after fonts load.
  Its `page.evaluate` callback must `return` the hook's promise so the first
  animated frame waits for the async canvas/Pixi init; static renders are
  unaffected.
- The template must declare a `@font-face` family named `"Lipstick Rage"`
  pointing at the same Qilka-Bold file, because the renderer hardcodes that
  family in its font check.
- Animation variables in the manifest use only `string|color|integer|select`;
  none are needed now.
- Existing uncommitted user changes elsewhere in the repo must be preserved.

## Left to the builder

- Test plan: manifest test update, GIF e2e (frames differ), static PNG byte
  regression against the pre-change render, full suite.
