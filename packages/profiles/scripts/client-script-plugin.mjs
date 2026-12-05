import { resolve, posix } from 'node:path';
import { build as esbuildBuild } from 'esbuild';

/**
 * Map a profile's `client-script.ts` import to its sibling client entry.
 * The browser entry is `client.tsx` (React is bundled into the inline script).
 * POSIX-style inputs resolve to POSIX-style outputs (matching the cross-platform
 * contract); native absolute inputs keep the host platform's separator.
 */
export function resolveClientScriptEntry(resolveDir, importPath) {
  const resolver = resolveDir.startsWith('/') ? posix.resolve : resolve;
  return resolver(resolveDir, importPath.replace(/client-script\.ts$/, 'client.tsx'));
}

/**
 * Bundle a profile's client entry into a self-contained browser ESM string.
 * React is bundled (no alias/shim); `browser-libs.mjs` stays an external chunk.
 */
export async function bundleClientScript(entryPath, absWorkingDir) {
  const bundled = await esbuildBuild({
    absWorkingDir,
    entryPoints: [entryPath],
    bundle: true,
    platform: 'browser',
    format: 'esm',
    target: 'es2022',
    write: false,
    sourcemap: false,
    external: ['../../js/browser-libs.mjs'],
    define: { 'process.env.NODE_ENV': '"production"' },
  });
  if (bundled.errors.length > 0) {
    throw new Error(
      `client-script bundle failed for ${entryPath}: ${bundled.errors
        .map((e) => e.text)
        .join('; ')}`,
    );
  }
  const js = bundled.outputFiles[0].text;
  if (!js.trim()) {
    throw new Error(`client-script bundle for ${entryPath} is empty`);
  }
  return js;
}
