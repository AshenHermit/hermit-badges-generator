import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build as esbuildBuild } from 'esbuild';
import { Jimp } from 'jimp';

const scriptsDir = dirname(fileURLToPath(import.meta.url));
export const packageRoot = resolve(scriptsDir, '..');

export interface AuthoredSequence {
  dir: string;
  filePattern: string;
  startIndex?: number;
  pad?: number;
}

export interface SpriteSheetOptions {
  /** Absolute directory containing the authored frame PNGs. */
  frameDir: string;
  /** File pattern with `{index}` placeholder. */
  filePattern: string;
  /** First frame number; defaults to 1. */
  startIndex?: number;
  /** Zero-padding width; defaults to 4. */
  pad?: number;
  /** Absolute output PNG path. */
  outputPath: string;
  /** Also write `<prefix>_left.png` / `<prefix>_right.png` crops of frame 0. */
  halves?: boolean;
}

export interface ProfileSpriteSheetOptions {
  /** Badge profile directory name under `src/badges/`, e.g. `dna-badge`. */
  profile: string;
  /** Only build sequences whose pattern starts with this prefix. */
  prefix?: string;
  /** Override output path (relative to package root or absolute). */
  output?: string;
  /** Absolute root containing `src/badges/<profile>/assets`. */
  root?: string;
  /** Also write `<prefix>_left.png` / `<prefix>_right.png` crops of frame 0 (default: true for single-sequence profiles). */
  halves?: boolean;
}

type JimpImage = Awaited<ReturnType<typeof Jimp.read>>;

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function patternPrefix(filePattern: string): string {
  const index = filePattern.indexOf('{index}');
  const before = index === -1 ? filePattern : filePattern.slice(0, index);
  return before.replace(/[\\/]+$/, '') || 'sprite';
}

function frameRegex(filePattern: string): RegExp {
  const [before, ...rest] = filePattern.split('{index}');
  const after = rest.join('{index}');
  return new RegExp(
    `^${escapeRegExp(before)}(\\d+)${escapeRegExp(after)}$`,
  );
}

function resolveFramePaths(options: SpriteSheetOptions): string[] {
  const start = options.startIndex ?? 1;
  const pad = options.pad ?? 4;
  const match = frameRegex(options.filePattern);
  const paths: string[] = [];
  for (let index = start; ; index += 1) {
    const name = options.filePattern.replace(
      '{index}',
      String(index).padStart(pad, '0'),
    );
    const framePath = resolve(options.frameDir, name);
    if (!existsSync(framePath)) break;
    if (!match.test(name)) {
      throw new Error(`Frame ${name} does not match pattern ${options.filePattern}`);
    }
    paths.push(framePath);
  }
  if (paths.length === 0) {
    throw new Error(
      `No authored frames matching "${options.filePattern}" in ${options.frameDir}`,
    );
  }
  return paths;
}

async function readFrames(paths: string[]): Promise<{
  frames: JimpImage[];
  width: number;
  height: number;
}> {
  const frames: JimpImage[] = [];
  let width = 0;
  let height = 0;
  for (const framePath of paths) {
    let frame: JimpImage;
    try {
      frame = await Jimp.read(readFileSync(framePath));
    } catch (error) {
      throw new Error(`Cannot read authored frame: ${framePath}`, { cause: error });
    }
    if (frames.length === 0) {
      width = frame.width;
      height = frame.height;
    } else if (frame.width !== width || frame.height !== height) {
      throw new Error(
        `Authored frame ${framePath} must be ${width}x${height}, got ${frame.width}x${frame.height}`,
      );
    }
    frames.push(frame);
  }
  return { frames, width, height };
}

function writeAtomic(target: string, buffer: Buffer): void {
  mkdirSync(dirname(target), { recursive: true });
  const tmpPath = `${target}.tmp`;
  writeFileSync(tmpPath, buffer);
  renameSync(tmpPath, target);
}

/** Build a vertical sprite sheet from authored PNG frames. */
export async function buildSpriteSheet(
  options: SpriteSheetOptions,
): Promise<string> {
  const paths = resolveFramePaths(options);
  const { frames, width, height } = await readFrames(paths);

  const sheet = new Jimp({
    width,
    height: height * frames.length,
    color: 0x00000000,
  });
  frames.forEach((frame, index) => {
    sheet.composite(frame, 0, index * height);
  });
  writeAtomic(options.outputPath, await sheet.getBuffer('image/png'));

  if (options.halves) {
    const firstFrame = frames[0];
    if (!firstFrame) throw new Error('No authored frames were loaded');
    const halfWidth = width / 2;
    const base = patternPrefix(options.filePattern);
    writeAtomic(
      resolve(dirname(options.outputPath), `${base}_left.png`),
      await firstFrame
        .clone()
        .crop({ x: 0, y: 0, w: halfWidth, h: height })
        .getBuffer('image/png'),
    );
    writeAtomic(
      resolve(dirname(options.outputPath), `${base}_right.png`),
      await firstFrame
        .clone()
        .crop({ x: halfWidth, y: 0, w: halfWidth, h: height })
        .getBuffer('image/png'),
    );
  }
  return options.outputPath;
}

async function loadManifest(
  manifestPath: string,
): Promise<Record<string, unknown>> {
  const result = await esbuildBuild({
    entryPoints: [manifestPath],
    bundle: true,
    write: false,
    platform: 'node',
    format: 'esm',
  });
  const code = result.outputFiles[0]?.text;
  if (!code) throw new Error(`Failed to bundle ${manifestPath}`);
  const module = (await import(
    `data:text/javascript;base64,${Buffer.from(code).toString('base64')}`
  )) as { manifest?: Record<string, unknown> };
  if (!module.manifest) throw new Error(`No manifest export in ${manifestPath}`);
  return module.manifest;
}

function authoredSequences(manifest: Record<string, unknown>): AuthoredSequence[] {
  const animations = Array.isArray(manifest.animations)
    ? (manifest.animations as Array<Record<string, unknown>>)
    : [];
  const sequences: AuthoredSequence[] = [];
  for (const animation of animations) {
    const declared = animation.authoredFrames;
    if (!declared) continue;
    const list = Array.isArray(declared) ? declared : [declared];
    for (const entry of list) {
      if (entry && typeof entry === 'object') {
        sequences.push(entry as AuthoredSequence);
      }
    }
  }
  return sequences;
}

/** Build sprite sheets for every authored sequence declared by a profile. */
export async function buildProfileSpriteSheets(
  options: ProfileSpriteSheetOptions,
): Promise<string[]> {
  const root = options.root ?? packageRoot;
  const profileRoot = resolve(root, 'src', 'badges', options.profile);
  const assetsRoot = resolve(profileRoot, 'assets');
  const manifestPath = resolve(profileRoot, 'manifest.ts');
  if (!existsSync(manifestPath)) {
    throw new Error(`Profile manifest not found: ${manifestPath}`);
  }
  const manifest = await loadManifest(manifestPath);
  let sequences = authoredSequences(manifest);
  if (options.prefix) {
    sequences = sequences.filter(
      (sequence) => patternPrefix(sequence.filePattern) === options.prefix,
    );
  }
  if (sequences.length === 0) {
    throw new Error(`Profile "${options.profile}" declares no authored frames`);
  }
  if (options.output && sequences.length > 1) {
    throw new Error(
      `Cannot use a single --output for ${sequences.length} authored sequences in "${options.profile}"`,
    );
  }

  const outputs: string[] = [];
  for (const sequence of sequences) {
    const frameDir = resolve(assetsRoot, sequence.dir);
    const prefix = patternPrefix(sequence.filePattern);
    const outputPath = options.output
      ? resolve(options.output)
      : sequences.length === 1
        ? resolve(dirname(frameDir), 'sprite.png')
        : resolve(frameDir, `${prefix}-sprite.png`);
    outputs.push(
      await buildSpriteSheet({
        frameDir,
        filePattern: sequence.filePattern,
        startIndex: sequence.startIndex,
        pad: sequence.pad,
        outputPath,
        halves: options.halves ?? sequences.length === 1,
      }),
    );
  }
  return outputs;
}

/** Discover every badge profile under `src/badges/` that declares authored frames. */
export async function discoverProfiles(root: string = packageRoot): Promise<string[]> {
  const { readdirSync } = await import('node:fs');
  const badgesDir = resolve(root, 'src', 'badges');
  if (!existsSync(badgesDir)) return [];
  const profiles: string[] = [];
  for (const entry of readdirSync(badgesDir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const manifestPath = resolve(badgesDir, entry.name, 'manifest.ts');
    if (!existsSync(manifestPath)) continue;
    try {
      const manifest = await loadManifest(manifestPath);
      if (authoredSequences(manifest).length > 0) profiles.push(entry.name);
    } catch {
      // A profile that cannot be bundled is not a sprite-sheet candidate.
    }
  }
  return profiles;
}

const invokedPath = process.argv[1] ? resolve(process.argv[1]) : '';
if (invokedPath === resolve(fileURLToPath(import.meta.url))) {
  const args = process.argv.slice(2);
  let output: string | undefined;
  let halves = false;
  const positional: string[] = [];
  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i];
    if (arg === '--halves') halves = true;
    else if (arg === '--output') output = args[++i];
    else if (arg?.startsWith('--output=')) output = arg.slice('--output='.length);
    else if (arg) positional.push(arg);
  }
  const [profile, prefix] = positional;
  const profiles = profile ? [profile] : await discoverProfiles();
  for (const name of profiles) {
    const outputs = await buildProfileSpriteSheets({
      profile: name,
      prefix,
      output,
      halves,
    });
    for (const path of outputs) console.log(path);
  }
}
