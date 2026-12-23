import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { isAssetChange, watchAssetDirs } from '../scripts/asset-watcher.mjs';

const tempDirs: string[] = [];
const delay = (ms: number) => new Promise((resolveDelay) => setTimeout(resolveDelay, ms));

async function waitFor(predicate: () => boolean, timeoutMs = 2000) {
  const started = Date.now();
  while (!predicate()) {
    if (Date.now() - started > timeoutMs) throw new Error('timed out waiting for watcher');
    await delay(20);
  }
}

afterEach(() => {
  for (const dir of tempDirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

describe('asset watcher', () => {
  it('classifies profile assets and fonts only', () => {
    expect(isAssetChange('badges/berserk/assets/new.png')).toBe(true);
    expect(isAssetChange('badges/berserk/assets/nested/deep/a.psd')).toBe(true);
    expect(isAssetChange('badges\\berserk\\assets\\new.png')).toBe(true);
    expect(isAssetChange('fonts/Qilka-Bold.otf')).toBe(true);
    expect(isAssetChange('berserk/assets/new.png')).toBe(false);
    expect(isAssetChange('badges/berserk/Badge.tsx')).toBe(false);
    expect(isAssetChange('berserk/badge.css')).toBe(false);
  });

  it('fires on new asset/font files and ignores non-asset source edits', async () => {
    const dir = mkdtempSync(resolve(process.cwd(), '.watchtest-'));
    tempDirs.push(dir);
    mkdirSync(resolve(dir, 'badges', 'demo', 'assets'), { recursive: true });
    mkdirSync(resolve(dir, 'fonts'), { recursive: true });

    let calls = 0;
    const watcher = watchAssetDirs(dir, () => { calls += 1; }, { debounceMs: 20 });
    try {
      await delay(50);
      writeFileSync(resolve(dir, 'badges', 'demo', 'foo.txt'), 'not an asset');
      await delay(150);
      expect(calls).toBe(0);

      writeFileSync(resolve(dir, 'badges', 'demo', 'assets', 'new.png'), 'png');
      await waitFor(() => calls > 0);
      const afterAsset = calls;
      await delay(150);
      expect(calls).toBe(afterAsset);

      writeFileSync(resolve(dir, 'fonts', 'new.otf'), 'font');
      await waitFor(() => calls > afterAsset);
    } finally {
      watcher.close();
    }
  });
});
