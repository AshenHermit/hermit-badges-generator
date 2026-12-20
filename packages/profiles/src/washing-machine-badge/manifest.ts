import { defineProfile } from '../define-profile.js';

export const manifest = defineProfile({
  id: 'washing-machine-badge',
  version: '1.0.0',
  resizeKernel: 'lanczos3',
  variables: [
    {
      name: 'text',
      type: 'string',
      required: true,
      maxLength: 32,
      description: 'Text for the badge',
    },
    {
      name: 'frameColor',
      type: 'color',
      required: false,
      default: '#AAA',
      description: 'Frame color',
    },
    {
      name: 'indicatorColor',
      type: 'color',
      required: false,
      default: '#A6FF7D',
      description: 'Indicator color',
    },
    {
      name: 'textColor',
      type: 'color',
      required: false,
      default: '#e8e6df',
      description: 'Badge text color',
    },
    {
      name: 'jitter',
      type: 'select',
      required: false,
      default: 'no',
      description: 'Jitter',
      options: [
        { value: 'no', label: 'no' },
        { value: 'yes', label: 'yes' },
      ],
    },
  ],
  animations: [
    { slug: 'none' },
    {
      slug: 'wheel-spin',
      fps: 24,
      durationMs: 1000,
      livePreview: true,
      sourceFromDom: true,
    },
    {
      slug: 'wheel-spin-glitch',
      fps: 24,
      durationMs: 1000,
      livePreview: true,
      sourceFromDom: true,
    },
    {
      slug: 'wheel-spin-fast',
      fps: 24,
      durationMs: 1000,
      livePreview: true,
      sourceFromDom: true,
    },
    {
      slug: 'wheel-still',
      fps: 24,
      durationMs: 1000,
      livePreview: true,
      sourceFromDom: true,
    },
  ],
});
