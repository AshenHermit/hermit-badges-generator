import { defineProfile } from '../define-profile.js';

export const manifest = defineProfile({
  id: 'dna-badge',
  version: '1.0.0',
  resizeKernel: 'nearest',
  variables: [
    {
      name: 'text',
      type: 'string',
      required: true,
      maxLength: 32,
      description: 'Text for the badge',
    },
    {
      name: 'color',
      type: 'color',
      required: false,
      default: '#99C9CF',
      description: 'Frame color',
    },
    {
      name: 'opacity',
      type: 'float',
      required: false,
      default: 1.0,
      ui: "slider",
      min: 0.0,
      max: 1.0,
      step: 0.01,
      description: 'Frame opacity',
    },
    {
      name: 'textColor',
      type: 'color',
      required: false,
      default: '#fff',
      description: 'Badge text color',
    },
  ],
  animations: [
    { slug: 'none' },
    {
      slug: 'idle',
      fps: 24,
      durationMs: Math.round((1 / 24) * 1000 * 48),
      livePreview: true,
      sourceFromDom: true,
      authoredFrames: [
        {
          dir: 'frames',
          filePattern: 'back{index}.png',
          startIndex: 0,
          pad: 4,
        },
        {
          dir: 'frames',
          filePattern: 'front{index}.png',
          startIndex: 0,
          pad: 4,
        },
      ],
    },
  ],
  presets: [
    {
      name: 'Idle Glow',
      slug: 'idle-glow',
      description: 'Idle animation with neon frame',
      params: 'animation=idle&color=%2399C9CF&template=mglaroute-badge',
    },
  ],
});
