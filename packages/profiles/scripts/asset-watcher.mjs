import { watch } from 'node:fs';

/**
 * Only `src/badges/<slug>/assets/**` and `src/fonts/**` changes affect copied
 * backend assets; source/bundle edits are handled by esbuild's own watcher.
 */
export function isAssetChange(relativePath) {
  const parts = String(relativePath).split(/[\\/]+/).filter(Boolean);
  if (parts[0] === 'fonts') return parts.length >= 2;
  return parts.length >= 3 && parts[0] === 'badges' && parts[2] === 'assets';
}

/**
 * Watch a profiles `src` tree for added/removed/changed asset or font files.
 * Returns `{ close() }` for clean shutdown.
 */
export function watchAssetDirs(srcDir, onChange, { debounceMs = 50 } = {}) {
  let timer = null;
  const watcher = watch(srcDir, { recursive: true }, (_eventType, filename) => {
    if (!filename || !isAssetChange(filename)) return;
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      timer = null;
      onChange();
    }, debounceMs);
  });
  watcher.on('error', () => {});

  return {
    close() {
      if (timer) clearTimeout(timer);
      timer = null;
      watcher.close();
    },
  };
}
