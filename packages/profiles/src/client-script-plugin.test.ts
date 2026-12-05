import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { bundleClientScript, resolveClientScriptEntry } from '../scripts/client-script-plugin.mjs';

describe('client-script plugin', () => {
  it('resolves client-script.ts to the sibling client.tsx entry', () => {
    expect(resolveClientScriptEntry('/proj/src/mglaroute-badge', './client-script.ts'))
      .toBe('/proj/src/mglaroute-badge/client.tsx');
  });

  it('bundles React into a browser-safe ESM string', async () => {
    const entry = resolve(process.cwd(), 'src/client/__fixtures__/client-entry.tsx');
    const js = await bundleClientScript(entry, process.cwd());
    expect(js.length).toBeGreaterThan(1000);
    expect(js).not.toContain('from "react"');
    expect(js).not.toContain('process.env.NODE_ENV');
  });
});
