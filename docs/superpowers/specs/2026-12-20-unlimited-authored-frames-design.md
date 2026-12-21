# Unlimited authored frames — design (small change)

## Intent

Profiles may declare any number of authored frame sets per animation. The user
builds the badge client; this change only removes the infrastructure limit of
one `authoredFrames` set and one PNG per frame.

## Goals

- Manifest accepts `authoredFrames` as one object or an array of objects.
- Backend reads every declared set for each frame.
- Client receives all PNGs for a frame as an ordered data-URL list, so a badge
  can address authored layers by index.
- Existing single-object manifests and single-buffer resolver callers keep
  working.

## Non-goals

- Building/changing the DNA badge or any badge client.
- Compositing the authored PNGs into one image on the backend.
- Naming/lookup of authored sets by name (user chose ordered list).

## Constraints

- Validation must reject escaping directories, patterns without `{index}`,
  invalid `startIndex`/`pad`, and `authoredFrames` on the `none` profile.
- GIF export already reads PNGs relative to `template.assetDir`; frame count is
  capped at 600.
- Existing client effect contract is `(t, source?) => void`; must stay
  backwards compatible.

## Approaches

1. **Ordered array of data URLs (chosen).** Backend returns `Buffer[]` from the
   resolver, passes `dataUrls[]` as a new 4th `setBadgeTime` argument. Simple,
   no naming, matches user's choice. Legacy single-buffer callers still work.
2. Named map. Rejected: user chose ordered list; adds keys to contract.
3. Backend composite. Rejected: user builds badge; need raw layers.

## Decisions

- `AnimationProfile.authoredFrames?: AuthoredFrames | AuthoredFrames[]`.
- `parseAuthoredFrames` validates object or array (non-empty, every item valid).
- `AuthoredFrameResolver` returns `Buffer | Buffer[] | undefined`.
- `RenderFramesInput.authoredFrame` unchanged type; browser normalizes return
  value into an ordered list of data URLs.
- `window.setBadgeTime(t, slug, sourceDataUrl?, sourceDataUrls?)`; the 3rd arg
  remains the first URL for existing effects, the 4th is the full ordered list.
- Effect handles/controllers gain a trailing `sourceDataUrls?: string[]`
  parameter; shader effects keep using the first URL as before.
- Crab badge manifest unchanged (single object accepted).

## Builder notes

- Tests: profiles validation (array + legacy object), GIF resolver (multiple
  sets and legacy single), browser renderer (ordered URLs forwarded), client
  hook/registry forwarding.
- No badge client work.
