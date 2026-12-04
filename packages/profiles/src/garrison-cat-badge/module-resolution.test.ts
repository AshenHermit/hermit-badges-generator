import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { describe, expect, expectTypeOf, it } from 'vitest';

const packageRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const clientPath = resolve(packageRoot, 'src/garrison-cat-badge/client.ts');
const configPath = resolve(packageRoot, 'tsconfig.json');

const config = ts.readConfigFile(configPath, ts.sys.readFile);
if (config.error) throw new Error(ts.flattenDiagnosticMessageText(config.error.messageText, '\n'));
const parsed = ts.parseJsonConfigFileContent(config.config, ts.sys, packageRoot);

function resolveFromClient(specifier: string): string | undefined {
  const result = ts.resolveModuleName(specifier, clientPath, parsed.options, ts.sys);
  return result.resolvedModule?.resolvedFileName;
}

describe('garrison-cat-badge client module resolution', () => {
  it('resolves installSetBadgeTime to its TypeScript source', () => {
    expect(resolveFromClient('../effects/set-badge-time.ts')).toMatch(
      /src[\\/]effects[\\/]set-badge-time\.ts$/,
    );
  });

  it('resolves the shared browser-libs import to typed declarations', () => {
    expect(resolveFromClient('../../js/browser-libs.mjs')).toMatch(/browser-libs\.d\.mts$/);

    type BrowserLibs = typeof import('../../js/browser-libs.mjs');
    expectTypeOf<BrowserLibs['Jimp']>().not.toBeAny();
    expectTypeOf<BrowserLibs['Color']>().not.toBeAny();
    expectTypeOf<BrowserLibs['PIXI']>().not.toBeAny();
  });
});
