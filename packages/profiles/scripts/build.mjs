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
import { bundleClientScriptWithDeps, resolveClientScriptEntry } from './client-script-plugin.mjs';
import { compileProfileCss } from './tailwind-css.mjs';
import { watchAssetDirs } from './asset-watcher.mjs';

const require = createRequire(import.meta.url);
const scriptsDir = dirname(fileURLToPath(import.meta.url));
const packageRoot = resolve(scriptsDir, '..');
const srcDir = resolve(packageRoot, 'src');
const badgesDir = resolve(srcDir, 'badges');
const fontDir = resolve(srcDir, 'fonts');
const backendAssetsDir = resolve(packageRoot, '../../backend/assets/templates');
const backendFontsDir = resolve(packageRoot, '../../backend/assets/fonts');
const browserLibsOut = resolve(packageRoot, '../../backend/assets/js/browser-libs.mjs');
const outfile = resolve(packageRoot, 'dist/index.cjs');
const watchOnly = process.argv.includes('--watch-only');
const watch = watchOnly || process.argv.includes('--watch');

/**
 * Copy each badge profile's `src/badges/<slug>/assets/` tree into the backend
 * asset directory. Only directories that actually declare an `assets` folder
 * are touched, so the empty foundation build is a no-op.
 */
function copyProfileAssets() {
  if (!existsSync(badgesDir)) return;
  for (const slug of readdirSync(badgesDir)) {
    const assetSource = resolve(badgesDir, slug, 'assets');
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
      return { path: resolveClientScriptEntry(args.resolveDir, args.path), namespace: 'client-script' };
    });
    bld.onLoad({ filter: /.*/, namespace: 'client-script' }, async (args) => {
      const { js, watchFiles } = await bundleClientScriptWithDeps(args.path, packageRoot);
      // Nested esbuild inputs are invisible to the outer watcher; register them
      // explicitly so editing client.tsx/Badge.tsx triggers a rebuild in watch mode.
      return { contents: `export default ${JSON.stringify(js)};`, loader: 'ts', watchFiles };
    });
  },
};

/**
 * Compile each profile's `badge.css` through Tailwind v4 during the bundle so
 * utility classes in TSX actually exist in the inlined badge HTML. The scanner
 * reruns on every rebuild, so new classes are picked up in watch mode too.
 */
const profileCssPlugin = {
  name: 'profiles-tailwind-css',
  setup(bld) {
    bld.onLoad({ filter: /\.css$/ }, async (args) => {
      const { css, watchFiles } = await compileProfileCss(args.path);
      return { contents: css, loader: 'text', watchFiles };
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
  external: ['react', 'react-dom'],
  loader: { '.css': 'text' },
  outfile,
  sourcemap: true,
  // Keep output in memory so onEnd can do the atomic `.tmp` -> final rename.
  write: false,
  plugins: [
    clientScriptPlugin,
    profileCssPlugin,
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

// Always publish generated assets and the shared chunk, including
// `--watch-only` starts (dev servers use them) and after files were deleted.
execFileSync(process.execPath, [resolve(scriptsDir, 'build-sprite-sheet.ts')], {
  cwd: packageRoot,
  stdio: 'inherit',
});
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
  // New asset/font files do not appear in esbuild's module graph, so watch the
  // source tree explicitly and rerun the copy on those changes.
  const assetWatcher = watchAssetDirs(srcDir, () => {
    copyProfileAssets();
    copyFonts();
  });
  const fontsWatcher = watchAssetDirs(fontDir, () => {
    copyFonts();
  });
  // Both watchers hold the event loop open; handle a clean shutdown.
  process.once('SIGINT', async () => {
    assetWatcher.close();
    fontsWatcher.close();
    await ctx.dispose();
    process.exit(0);
  });
} else {
  await ctx.dispose();
}
