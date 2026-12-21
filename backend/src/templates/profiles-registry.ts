import * as fs from 'node:fs';
import { statSync } from 'node:fs';
import { createRequire } from 'node:module';
import * as path from 'node:path';
import type { Profile } from '@badges/profiles';
import { isWatchMode } from '../config/env';
import type { TemplateDefinition } from './template-definition';

type ProfilesModule = typeof import('@badges/profiles');

// Use Node's own CJS loader so a cache drop re-executes the rebuilt bundle
// even under a test runner's module registry. Its cache is Module._cache.
const nodeRequire = createRequire(__filename);

export const TEMPLATES_DIR = path.resolve(process.cwd(), 'assets/templates');

/**
 * Adapts the compiled profile registry to the backend's TemplateDefinition.
 * In WATCH mode every read re-evaluates the current bundle bytes, so an
 * esbuild --watch rebuild is visible without restarting the backend.
 */
export class ProfilesRegistry {
  private readonly modulePath: string;
  private definitions: TemplateDefinition[] | undefined;
  private bundleSignature: string | undefined;

  constructor() {
    this.modulePath = nodeRequire.resolve('@badges/profiles');
  }

  get(id: string): TemplateDefinition | undefined {
    return this.all().find((definition) => definition.id === id);
  }

  list(): string[] {
    return this.all().map((definition) => definition.id);
  }

  reload(): void {
    this.definitions = undefined;
    delete nodeRequire.cache[this.modulePath];
  }

  private all(): readonly TemplateDefinition[] {
    const watch = isWatchMode();
    const signature = this.currentSignature();
    if (watch || signature !== this.bundleSignature) {
      this.definitions = undefined;
      delete nodeRequire.cache[this.modulePath];
    }
    if (!this.definitions) {
      const loaded =
        watch || this.bundleSignature !== undefined
          ? this.loadFresh()
          : (nodeRequire(this.modulePath) as ProfilesModule);
      this.bundleSignature = signature;
      this.definitions = loaded.profiles.map((profile) =>
        this.toDefinition(profile),
      );
    }
    return this.definitions;
  }

  private currentSignature(): string {
    const stat = statSync(this.modulePath);
    return `${stat.mtimeMs}:${stat.size}`;
  }

  /**
   * Evaluate the compiled CJS bundle directly from disk, bypassing any module
   * cache. The build writes via a temp file + rename, so these bytes are one
   * complete version of the bundle, never a partially written one.
   */
  private loadFresh(): ProfilesModule {
    const source = fs.readFileSync(this.modulePath, 'utf8');
    const loaded: { exports: ProfilesModule } = {
      exports: {} as ProfilesModule,
    };
    const wrapper = new Function(
      'exports',
      'require',
      'module',
      '__filename',
      '__dirname',
      source,
    ) as (
      exports: ProfilesModule,
      require: NodeRequire,
      module: { exports: ProfilesModule },
      filename: string,
      dirname: string,
    ) => void;
    wrapper(
      loaded.exports,
      createRequire(this.modulePath),
      loaded,
      this.modulePath,
      path.dirname(this.modulePath),
    );
    return loaded.exports;
  }

  private toDefinition(profile: Profile): TemplateDefinition {
    return {
      ...profile,
      assetDir: path.resolve(TEMPLATES_DIR, profile.id),
    };
  }
}

export const profilesRegistry = new ProfilesRegistry();
