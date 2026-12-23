import * as fs from 'node:fs';
import * as path from 'node:path';
import '../e2e-globals';

/** Template id of the self-contained e2e fixture profile. */
export const FIXTURE_ID = 'e2e-fixture';

/** Template directory for the fixture profile. */
export const FIXTURE_DIR = path.resolve(
  __dirname,
  '../../assets/templates',
  FIXTURE_ID,
);

/**
 * Create an isolated HTML file in the fixture's asset directory, so relative
 * asset URLs work the same way as in generated HTML. Returns the path and a
 * cleanup function.
 */
export function writeFixtureHtml(
  prefix: string,
  html: string,
): { path: string; cleanup: () => void } {
  fs.mkdirSync(FIXTURE_DIR, { recursive: true });
  const filePath = path.join(FIXTURE_DIR, `${prefix}-${process.pid}-${Math.random().toString(36).slice(2)}.html`);
  fs.writeFileSync(filePath, html, 'utf8');
  return {
    path: filePath,
    cleanup: () => {
      try {
        fs.unlinkSync(filePath);
      } catch {
        // Best effort cleanup.
      }
    },
  };
}

/** Fetch the fixture definition from the backend's own profile registry. */
export function getFixtureDefinition() {
  const { TemplateManifestService } = require('../src/templates/template-manifest.service');
  return new TemplateManifestService().get(FIXTURE_ID);
}
