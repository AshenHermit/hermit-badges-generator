import { execFileSync } from 'node:child_process';
import {
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build as esbuildBuild, context } from 'esbuild';

const require = createRequire(import.meta.url);
const scriptsDir = dirname(fileURLToPath(import.meta.url));
const packageRoot = resolve(scriptsDir, '..');
const srcDir = resolve(packageRoot, 'src');
const backendAssetsDir = resolve(packageRoot, '../../backend/assets/templates');
const backendFontsDir = resolve(packageRoot, '../../backend/assets/fonts');
const browserLibsOut = resolve(packageRoot, '../../backend/assets/js/browser-libs.mjs');
const outfile = resolve(packageRoot, 'dist/index.cjs');
const watchOnly = process.argv.includes('--watch-only');
const watch = watchOnly || process.argv.includes('--watch');

/**
 * Copy each profile's `src/<slug>/assets/` tree into the backend asset
 * directory. Only directories that actually declare an `assets` folder are
 * touched, so the empty foundation build is a no-op.
 */
function copyProfileAssets() {
  if (!existsSync(srcDir)) return;
  for (const slug of readdirSync(srcDir)) {
    const assetSource = resolve(srcDir, slug, 'assets');
    if (!existsSync(assetSource)) continue;
    const target = resolve(backendAssetsDir, slug);
    mkdirSync(target, { recursive: true });
    cpSync(assetSource, target, { recursive: true, force: true });
  }
}

function copyFonts() {
  const fontSource = resolve(srcDir, 'fonts');
  if (!existsSync(fontSource)) return;
  mkdirSync(backendFontsDir, { recursive: true });
  cpSync(fontSource, backendFontsDir, { recursive: true, force: true });
}

/**
 * Build the shared browser-libs chunk (jimp, pixi.js, colorjs.io). Client
 * scripts import it as an external .mjs, so it must exist for both one-shot
 * and watch-only starts; deleting it must not leave the preview at 404.
 */
async function buildBrowserLibs() {
  mkdirSync(dirname(browserLibsOut), { recursive: true });
  await esbuildBuild({
    absWorkingDir: packageRoot,
    entryPoints: [resolve(srcDir, 'browser-libs.ts')],
    bundle: true,
    platform: 'browser',
    format: 'esm',
    target: 'es2022',
    write: true,
    outfile: browserLibsOut,
    sourcemap: false,
  });
}

/** Publish one in-memory esbuild output atomically: write `.tmp`, then rename. */
function publishOutput(file) {
  const target = file.path;
  const tmp = `${target}.tmp`;
  writeFileSync(tmp, file.contents);
  renameSync(tmp, target);
}

/**
 * Bundle a profile's browser-only client script (jimp, pixi.js, colorjs.io
 * imported as npm packages) into a single ESM module and expose it as a
 * string constant so the SSR Badge.tsx can inline it into the page without
 * any hand-written JS strings.
 */
const clientScriptPlugin = {
  name: 'profiles-client-script',
  setup(bld) {
    bld.onResolve({ filter: /client-script\.ts$/ }, (args) => {
      const clientPath = resolve(args.resolveDir, args.path.replace('client-script.ts', 'client.ts'));
      return { path: clientPath, namespace: 'client-script' };
    });
    bld.onLoad({ filter: /.*/, namespace: 'client-script' }, async (args) => {
      const bundled = await esbuildBuild({
        absWorkingDir: packageRoot,
        entryPoints: [args.path],
        // The browser never renders React: alias the JSX runtime to a no-op
        // shim, so the client bundle has no bare `react/*` ESM specifiers.
        alias: {
          'react/jsx-runtime': resolve(scriptsDir, 'react-jsx-shim.mjs'),
          'react/jsx-dev-runtime': resolve(scriptsDir, 'react-jsx-shim.mjs'),
        },
        bundle: true,
        platform: 'browser',
        format: 'esm',
        target: 'es2022',
        write: false,
        sourcemap: false,
        external: ['../../js/browser-libs.mjs'],
      });
      if (bundled.errors.length > 0) {
        // Surface bundle errors instead of silently inlining an empty script.
        throw new Error(
          `client-script bundle failed for ${args.path}: ${bundled.errors
            .map((e) => e.text)
            .join('; ')}`,
        );
      }
      const js = bundled.outputFiles[0].text;
      if (!js.trim()) {
        throw new Error(`client-script bundle for ${args.path} is empty`);
      }
      return { contents: `export default ${JSON.stringify(js)};`, loader: 'ts' };
    });
  },
};

const ctx = await context({
  absWorkingDir: packageRoot,
  entryPoints: ['src/index.ts'],
  bundle: true,
  platform: 'node',
  format: 'cjs',
  target: 'node20',
  jsx: 'automatic',
  external: ['react', 'react-dom', 'react-dom/server'],
  loader: { '.css': 'text' },
  outfile,
  sourcemap: true,
  // Keep output in memory so onEnd can do the atomic `.tmp` -> final rename.
  write: false,
  plugins: [
    clientScriptPlugin,
    {
      name: 'profiles-publish',
      setup(bld) {
        bld.onEnd((result) => {
          if (result.errors.length > 0) return;
          copyProfileAssets();
          copyFonts();
          mkdirSync(dirname(outfile), { recursive: true });
          for (const file of result.outputFiles ?? []) publishOutput(file);
        });
      },
    },
  ],
});

// Always publish the shared chunk, including `--watch-only` starts (dev
// servers use them) and after the file has been deleted from the assets dir.
await buildBrowserLibs();

if (watchOnly) {
  // The one-shot `profiles:build` has already produced JS + declarations.
  // `ctx.watch()` performs its own initial build, so deleting `dist` here
  // would race with backend's TypeScript compile in parallel dev mode.
  if (!existsSync(outfile)) {
    throw new Error('Run `pnpm profiles:build` before starting watch-only mode');
  }
} else {
  // Remove the stale, wrong-formatted output left by an older build config (the
  // entry point must live at `dist/index.cjs`, matching `package.json#main`).

  // Clear emitted output first so removed source files cannot leave stale `.d.ts`
  // or bundles behind (`emitDeclarationOnly` never deletes orphans).
  const distDir = resolve(packageRoot, 'dist');
  if (existsSync(distDir)) rmSync(distDir, { recursive: true, force: true });
  mkdirSync(distDir, { recursive: true });

  // One unconditional initial build, plus declarations (runtime only needs JS on
  // subsequent watch rebuilds).
  await ctx.rebuild();

  const tsc = require.resolve('typescript/bin/tsc');
  execFileSync(process.execPath, [tsc, '-p', resolve(packageRoot, 'tsconfig.build.json')], {
    cwd: packageRoot,
    stdio: 'inherit',
  });
}

if (watch) {
  await ctx.watch();
  // esbuild's watcher holds the event loop open; handle a clean shutdown.
  process.once('SIGINT', async () => {
    await ctx.dispose();
    process.exit(0);
  });
} else {
  await ctx.dispose();
}

