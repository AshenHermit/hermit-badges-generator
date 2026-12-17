import { defineConfig } from 'vitest/config';
import { dirname } from 'node:path';
import { bundleClientScript, resolveClientScriptEntry } from './scripts/client-script-plugin.mjs';

function clientScriptPlugin() {
  return {
    name: 'profiles-client-script',
    enforce: 'pre' as const,
    async load(id: string) {
      if (!id.endsWith('client-script.ts')) return null;
      const clientPath = resolveClientScriptEntry(dirname(id), id);
      let js: string;
      try {
        js = await bundleClientScript(clientPath, process.cwd());
      } catch (err) {
        console.error('esbuild bundle failed for', clientPath, err);
        return null;
      }
      return `export default ${JSON.stringify(js)};`;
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
