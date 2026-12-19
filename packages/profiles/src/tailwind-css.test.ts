import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { compileProfileCss } from '../scripts/tailwind-css.mjs';

const tempDirs: string[] = [];

function makeFixture() {
  const dir = mkdtempSync(resolve(process.cwd(), '.twtest-'));
  tempDirs.push(dir);
  mkdirSync(resolve(dir, 'assets'), { recursive: true });
  writeFileSync(
    resolve(dir, 'Badge.tsx'),
    'export default () => <div className="bg-red-500 w-full" />;',
  );
  writeFileSync(
    resolve(dir, 'badge.css'),
    '@font-face { font-family: "X"; src: url("./assets/font.otf") format("opentype"); }\nbody { color: red; }\n',
  );
  return dir;
}

afterEach(() => {
  for (const dir of tempDirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

describe('compileProfileCss', () => {
  it('compiles Tailwind utilities from profile TSX and keeps custom CSS', async () => {
    const dir = makeFixture();
    const cssPath = resolve(dir, 'badge.css');
    const { css, watchFiles } = await compileProfileCss(cssPath);

    expect(css).toContain('.bg-red-500');
    expect(css).toContain('.w-full');
    expect(css).toContain('body {');
    expect(css).toContain('color: red');
    expect(css).not.toContain('*, ::before');
    expect(css).toContain('url("./assets/font.otf")');
    expect(watchFiles).toContain(resolve(dir, 'Badge.tsx'));
    expect(watchFiles).toContain(cssPath);
  });

  it('picks up a newly added class on recompile', async () => {
    const dir = makeFixture();
    const cssPath = resolve(dir, 'badge.css');
    const first = await compileProfileCss(cssPath);
    expect(first.css).not.toContain('.bg-blue-600');

    writeFileSync(
      resolve(dir, 'Badge.tsx'),
      'export default () => <div className="bg-red-500 w-full bg-blue-600" />;',
    );
    const second = await compileProfileCss(cssPath);
    expect(second.css).toContain('.bg-blue-600');
  });
});
