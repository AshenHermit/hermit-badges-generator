import { defineConfig } from 'vitest/config';
import { resolve, dirname } from 'node:path';
import { build as esbuildBuild } from 'esbuild';

// Cache of bundled client scripts keyed by resolved file path.
const clientBundleCache = new Map<string, string>();

function clientScriptPlugin() {
  return {
    name: 'profiles-client-script',
    enforce: 'pre' as const,
    async load(id: string) {
      if (!id.endsWith('client-script.ts')) return null;
      if (clientBundleCache.has(id)) return clientBundleCache.get(id)!;
      // Resolve client.ts in the same directory as client-script.ts.
      const clientPath = resolve(dirname(id), 'client.ts');
      let js: string;
      try {
        const bundled = await esbuildBuild({
          absWorkingDir: process.cwd(),
          entryPoints: [clientPath],
          bundle: true,
          platform: 'browser',
          format: 'esm',
          target: 'es2022',
          write: false,
          sourcemap: false,
          external: ['../../js/browser-libs.mjs'],
        });
        js = bundled.outputFiles[0].text;
      } catch (err) {
        console.error('esbuild bundle failed for', clientPath, err);
        return null;
      }
      const result = `export default ${JSON.stringify(js)};`;
      clientBundleCache.set(id, result);
      return result;
    },
  } as const;
}

export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts', 'src/**/*.test.tsx'],
  },
  plugins: [clientScriptPlugin()],
});
