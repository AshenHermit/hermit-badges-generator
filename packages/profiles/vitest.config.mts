import { defineConfig } from 'vitest/config';
import { dirname } from 'node:path';
import { bundleClientScript, resolveClientScriptEntry } from './scripts/client-script-plugin.mjs';

// Cache of bundled client scripts keyed by resolved file path.
const clientBundleCache = new Map<string, string>();

function clientScriptPlugin() {
  return {
    name: 'profiles-client-script',
    enforce: 'pre' as const,
    async load(id: string) {
      if (!id.endsWith('client-script.ts')) return null;
      if (clientBundleCache.has(id)) return clientBundleCache.get(id)!;
      const clientPath = resolveClientScriptEntry(dirname(id), id);
      let js: string;
      try {
        js = await bundleClientScript(clientPath, process.cwd());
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
