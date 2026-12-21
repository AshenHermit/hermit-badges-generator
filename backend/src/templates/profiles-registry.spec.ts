import { createRequire } from 'node:module';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { ProfilesRegistry } from './profiles-registry';

// The registry evaluates the bundle through Node's module cache
// (Module._cache); clear both that and this spec's require.cache so a
// restored bundle is really re-read on the next load.
const nodeRequire = createRequire(__filename);

const bundlePath = path.resolve(
  process.cwd(),
  '../packages/profiles/dist/index.cjs',
);
const originalBundle = fs.readFileSync(bundlePath);
const originalWatch = process.env.WATCH;

function restore(): void {
  fs.writeFileSync(bundlePath, originalBundle);
  delete nodeRequire.cache[bundlePath];
  delete require.cache[bundlePath];
  if (originalWatch === undefined) delete process.env.WATCH;
  else process.env.WATCH = originalWatch;
}

describe('ProfilesRegistry', () => {
  afterEach(restore);

  it('lists the registered profiles and exposes definitions without placeholders', () => {
    const registry = new ProfilesRegistry();

    expect(registry.list().length).toBeGreaterThanOrEqual(4);
    expect(registry.list()).toEqual(
      expect.arrayContaining([
        'garrison-cat-badge',
        'mglaroute-badge',
        'crab-badge',
        'berserk',
      ]),
    );
    const definition = registry.get('mglaroute-badge');
    expect(definition).toBeDefined();
    expect(definition!.id).toBe('mglaroute-badge');
    expect(
      definition!.variables.every((v) => !('placeholder' in v)),
    ).toBe(true);
    expect(definition!.assetDir).toBe(
      path.resolve(process.cwd(), 'assets/templates', 'mglaroute-badge'),
    );
    expect(typeof definition!.render).toBe('function');
  });

  it('returns undefined for unknown and malformed ids', () => {
    const registry = new ProfilesRegistry();

    expect(registry.get('missing')).toBeUndefined();
    expect(registry.get('bad id!')).toBeUndefined();
  });

  it('reloads the compiled bundle when its file changes even without WATCH', () => {
    const source = originalBundle.toString('utf8');
    const needle = 'id: "mglaroute-badge"';
    expect(source).toContain(needle);
    const marked = Buffer.from(source.replace(needle, 'id: "auto-reload-marker"'));
    delete process.env.WATCH;
    const registry = new ProfilesRegistry();
    try {
      expect(registry.list()).toContain('mglaroute-badge');

      fs.writeFileSync(bundlePath, marked);
      expect(registry.list()).toContain('auto-reload-marker');
      expect(registry.list()).not.toContain('mglaroute-badge');

      fs.writeFileSync(bundlePath, originalBundle);
      expect(registry.list()).toContain('mglaroute-badge');
      expect(registry.list()).not.toContain('auto-reload-marker');
    } finally {
      restore();
      registry.reload();
    }
  });

  it('reloads the compiled bundle in WATCH mode', () => {
    const source = originalBundle.toString('utf8');
    const needle = 'id: "mglaroute-badge"';
    expect(source).toContain(needle);
    const marked = Buffer.from(source.replace(needle, 'id: "watch-marker"'));
    const registry = new ProfilesRegistry();
    try {
      process.env.WATCH = '1';
      fs.writeFileSync(bundlePath, marked);
      registry.reload();
      expect(registry.list()).toContain('watch-marker');
      expect(registry.get('watch-marker')).toBeDefined();

      fs.writeFileSync(bundlePath, originalBundle);
      registry.reload();
      expect(registry.list()).not.toContain('watch-marker');
      expect(registry.list()).toContain('mglaroute-badge');

      fs.writeFileSync(bundlePath, marked);
      delete process.env.WATCH;
      expect(registry.list()).toContain('watch-marker');
    } finally {
      restore();
      registry.reload();
    }
  });
});
