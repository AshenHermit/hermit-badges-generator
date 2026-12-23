import { defineProfile } from '../../define-profile.js';
import { DEFAULT_COLOR } from './data.ts';

export const manifest = defineProfile({
  id: 'crab-badge',
  version: '1.0.0',
  resizeKernel: 'nearest',
  variables: [
    {
      name: 'left',
      type: 'string',
      required: true,
      maxLength: 32,
      pattern: '^[^\\p{Cc}\\p{Cf}]+$',
      description: 'Text for the left half',
    },
    {
      name: 'right',
      type: 'string',
      required: true,
      maxLength: 32,
      pattern: '^[^\\p{Cc}\\p{Cf}]+$',
      description: 'Text for the right half',
    },
    {
      name: 'color',
      type: 'color',
      required: false,
      default: DEFAULT_COLOR,
      description: 'Frame outline color',
    },
    {
      name: 'textColor',
      type: 'color',
      required: false,
      default: '#a64604',
      description: 'Badge text color',
    },
  ],
  animations: [
    { slug: 'none' },
    {
      slug: 'idle',
      fps: 24,
      durationMs: Math.round((1 / 24) * 1000 * 50),
      livePreview: true,
      sourceFromDom: true,
      authoredFrames: {
        dir: 'frame_1/frames',
        filePattern: 'frame{index}.png',
      },
    },
  ],
});
