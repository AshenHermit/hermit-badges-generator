import { readFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { compile } from '@tailwindcss/node';
import { Scanner } from '@tailwindcss/oxide';

const DEFAULT_SOURCE_GLOBS = [
  './**/*.{ts,tsx}',
  '../../client/**/*.{ts,tsx}',
  '../../effects/**/*.{ts,tsx}',
];

/**
 * Compile a profile's static `badge.css` through Tailwind v4.
 *
 * Only theme + utilities are imported (no preflight reset), and `sourceGlobs`
 * are explicit so every rebuild rescans current profile/shared TSX files for
 * utility classes. Relative URLs in the profile CSS are left untouched because
 * the result is inlined into the badge HTML shell.
 */
export async function compileProfileCss(cssPath, { sourceGlobs } = {}) {
  const base = dirname(cssPath);
  const globs = sourceGlobs ?? DEFAULT_SOURCE_GLOBS;
  const rawCss = readFileSync(cssPath, 'utf8');
  const dependencies = new Set([cssPath]);

  const input = [
    '@import "tailwindcss/theme.css" layer(theme);',
    '@import "tailwindcss/utilities.css" layer(utilities);',
    ...globs.map((glob) => `@source "${glob}";`),
    rawCss,
  ].join('\n');

  const compiler = await compile(input, {
    base,
    onDependency: (dependencyPath) => dependencies.add(dependencyPath),
    shouldRewriteUrls: false,
  });

  const scanner = new Scanner({
    sources: globs.map((pattern) => ({ base, pattern, negated: false })),
  });
  const css = compiler.build(scanner.scan());
  for (const file of scanner.files) dependencies.add(file);

  return { css, watchFiles: [...dependencies] };
}
