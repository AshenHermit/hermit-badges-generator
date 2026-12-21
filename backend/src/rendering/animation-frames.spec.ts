import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { AnimationProfile, TemplateDefinition } from '../templates/template-definition';
import { getFramePlan } from './animation-frames';

const HUE: AnimationProfile = { slug: 'hue', fps: 24, durationMs: 2000 };
const NONE: AnimationProfile = { slug: 'none' };
const template = { assetDir: '/tmp/badge' } as TemplateDefinition;

describe('getFramePlan', () => {
  it('builds one frame for the static profile', () => {
    expect(getFramePlan(template, NONE)).toEqual({
      fps: 1,
      frameCount: 1,
      frames: [{ time: 0 }],
      authoredFrame: undefined,
    });
  });

  it('builds evenly spaced frames for an animated profile', () => {
    const plan = getFramePlan(template, HUE);

    expect(plan.fps).toBe(24);
    expect(plan.frameCount).toBe(48);
    expect(plan.frames).toHaveLength(48);
    expect(plan.frames[0]).toEqual({ time: 0, slug: 'hue' });
    expect(plan.frames[47]).toEqual({ time: 1958, slug: 'hue' });
  });

  it('reads authored frames through the shared resolver', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'badge-frames-'));
    try {
      fs.mkdirSync(path.join(dir, 'frames'));
      fs.writeFileSync(path.join(dir, 'frames', 'frame_0025.png'), 'frame');
      const profile: AnimationProfile = {
        ...HUE,
        authoredFrames: { dir: 'frames', filePattern: 'frame_{index}.png' },
      };

      const plan = getFramePlan({ assetDir: dir } as TemplateDefinition, profile);
      expect(plan.authoredFrame?.(1000)?.toString()).toBe('frame');
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('rejects an animated profile without timing', () => {
    expect(() => getFramePlan(template, { slug: 'broken' })).toThrow('fps');
  });
});
