import { execFileSync } from 'node:child_process';
import {
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  renameSync,
  writeFileSync,
} from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { context } from 'esbuild';

const require = createRequire(import.meta.url);
const scriptsDir = dirname(fileURLToPath(import.meta.url));
const packageRoot = resolve(scriptsDir, '..');
const srcDir = resolve(packageRoot, 'src');
const backendAssetsDir = resolve(packageRoot, '../../backend/assets/templates');
const outfile = resolve(packageRoot, 'dist/index.cjs');
const watch = process.argv.includes('--watch');

/**
 * Copy each profile's `src/<slug>/assets/` tree into the backend asset
 * directory. Only directories that actually declare an `assets` folder are
 * touched, so the empty foundation build is a no-op.
 */
function copyProfileAssets() {
  if (!existsSync(srcDir)) return;
  for (const entry of readdirSync(srcDir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const assetSource = resolve(srcDir, entry.name, 'assets');
    if (!existsSync(assetSource)) continue;
    const assetTarget = resolve(backendAssetsDir, entry.name);
    mkdirSync(assetTarget, { recursive: true });
    cpSync(assetSource, assetTarget, { recursive: true, force: true });
  }
}

/** Publish one in-memory esbuild output atomically: write `.tmp`, then rename. */
function publishOutput(file) {
  const target = file.path;
  const tmp = `${target}.tmp`;
  writeFileSync(tmp, file.contents);
  renameSync(tmp, target);
}

const ctx = await context({
  absWorkingDir: packageRoot,
  entryPoints: ['src/index.ts'],
  bundle: true,
  platform: 'node',
  format: 'cjs',
  target: 'node20',
  jsx: 'automatic',
  external: ['react', 'react-dom', 'react-dom/server'],
  outfile,
  sourcemap: true,
  // Keep output in memory so onEnd can do the atomic `.tmp` -> final rename.
  write: false,
  plugins: [
    {
      name: 'profiles-publish',
      setup(build) {
        build.onEnd((result) => {
          if (result.errors.length > 0) return;
          copyProfileAssets();
          mkdirSync(dirname(outfile), { recursive: true });
          for (const file of result.outputFiles ?? []) publishOutput(file);
        });
      },
    },
  ],
});

// One unconditional initial build, plus declarations (runtime only needs JS on
// subsequent watch rebuilds).
await ctx.rebuild();
const tsc = require.resolve('typescript/bin/tsc');
execFileSync(process.execPath, [tsc, '-p', resolve(packageRoot, 'tsconfig.build.json')], {
  cwd: packageRoot,
  stdio: 'inherit',
});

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
