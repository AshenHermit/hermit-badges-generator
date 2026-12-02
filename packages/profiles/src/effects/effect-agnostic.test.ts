import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = dirname(fileURLToPath(import.meta.url));

// Requirement: the shared library must be effect-agnostic. Any profile-specific
// effect name (g.jitter) leaking into these modules is a boundary violation.
const LIBRARY_FILES = [
  'prepare-page.ts',
  'shader-primitives.ts',
  'effect-controller.ts',
  'set-badge-time.ts',
  'EffectSetup.tsx',
  'index.ts',
  'types.ts',
];

describe('effects library is effect-agnostic', () => {
  for (const file of LIBRARY_FILES) {
    it(`${file} does not mention jitter`, () => {
      const text = readFileSync(resolve(dir, file), 'utf8');
      expect(/jitter/i.test(text)).toBe(false);
    });
  }
});
