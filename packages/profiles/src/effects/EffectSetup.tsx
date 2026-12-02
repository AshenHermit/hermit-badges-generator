/**
 * Shared React components for badge effects (SSR).
 *
 * Effect-agnostic helpers for injecting the bundled client module and a
 * profile's stylesheet. The `script` and `css` strings come from build-time
 * bundling and `.css` imports respectively, never from hand-written JS/CSS
 * literals.
 */

export type EffectPageSetupProps = {
  /** Bundled client module (from the build plugin) injected as an inline script. */
  script: string;
};

/** Inject the bundled effect client as an inline `<script type="module">`. */
export function EffectPageSetup({ script }: EffectPageSetupProps) {
  return <script type="module" dangerouslySetInnerHTML={{ __html: script }} />;
}

export type EffectStyleProps = {
  /** CSS text imported from a `.css` file. */
  css: string;
};

/** Emit a profile's stylesheet (sourced from a `.css` import). */
export function EffectStyle({ css }: EffectStyleProps) {
  return <style>{css}</style>;
}
