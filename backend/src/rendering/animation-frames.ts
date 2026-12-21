import * as fs from 'node:fs';
import * as path from 'node:path';
import {
  AnimationProfile,
  NO_ANIMATION,
  TemplateDefinition,
} from '../templates/template-definition';
import { AuthoredFrameResolver, RenderFrame } from './browser-renderer';

export interface FramePlan {
  fps: number;
  frameCount: number;
  frames: RenderFrame[];
  authoredFrame?: AuthoredFrameResolver;
}

/** Build a frame reader from the animation's declared authored frame manifest. */
export function authoredFrameResolver(
  template: TemplateDefinition,
  profile: AnimationProfile,
  fps: number,
  frameCount: number,
): AuthoredFrameResolver | undefined {
  const declared = profile.authoredFrames;
  if (!declared) return undefined;
  const sequences = Array.isArray(declared) ? declared : [declared];
  if (sequences.length === 0) return undefined;

  const readers = sequences.map((sequence) => {
    const start = sequence.startIndex ?? 1;
    const pad = sequence.pad ?? 4;
    const dir = path.join(template.assetDir, sequence.dir);
    return (index: number) => {
      const number = String(start + index).padStart(pad, '0');
      const name = sequence.filePattern.replaceAll('{index}', number);
      return fs.readFileSync(path.join(dir, name));
    };
  });

  if (readers.length === 1) {
    const read = readers[0];
    return (time: number) => {
      const index = Math.round(time / (1000 / fps)) % frameCount;
      return read(index);
    };
  }

  return (time: number) => {
    const index = Math.round(time / (1000 / fps)) % frameCount;
    return readers.map((read) => read(index));
  };
}

function requireTiming(
  profile: AnimationProfile,
  field: 'fps' | 'durationMs',
): number {
  const value = profile[field];
  if (value === undefined) {
    throw new Error(`animation profile "${profile.slug}" is missing ${field}`);
  }
  return value;
}

/** Shared frame plan for GIF and animated WebP renderers. */
export function getFramePlan(
  template: TemplateDefinition,
  profile: AnimationProfile,
): FramePlan {
  const animated = profile.slug !== NO_ANIMATION;
  const fps = animated ? requireTiming(profile, 'fps') : 1;
  const durationMs = animated ? requireTiming(profile, 'durationMs') : 0;
  const frameCount = animated
    ? Math.max(1, Math.round((fps * durationMs) / 1000))
    : 1;

  const frames: RenderFrame[] = Array.from({ length: frameCount }, (_, n) => ({
    time: Math.round((n * durationMs) / frameCount),
    ...(animated ? { slug: profile.slug } : {}),
  }));

  return {
    fps,
    frameCount,
    frames,
    authoredFrame: animated
      ? authoredFrameResolver(template, profile, fps, frameCount)
      : undefined,
  };
}
