/**
 * Lazy loader for the shared browser-libs chunk.
 *
 * The chunk is emitted by the profiles build into `backend/assets/js/` and is
 * deliberately kept external to the inlined client script, so both profiles
 * reuse one copy of Jimp / PIXI / colorjs.io. The specifier is fixed: the build
 * declares it as an external and the generated page serves that exact path.
 */

type BrowserLibs = typeof import('../../js/browser-libs.mjs');

/** Resolve the bundled Jimp/Color pair from the shared browser-libs chunk. */
export async function loadBrowserLibs(): Promise<{
  Jimp: BrowserLibs['Jimp'];
  Color: BrowserLibs['Color'];
}> {
  const mod = await import('../../js/browser-libs.mjs');
  return { Jimp: mod.Jimp, Color: mod.Color };
}
