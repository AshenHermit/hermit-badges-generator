import { defineProfile } from '../define-profile.js';

export const manifest = defineProfile({
  id: 'berserk',
  resizeKernel: 'nearest',
  captureSelector: '.character',
  variables: [
    {
      name: 'text',
      type: 'string',
      required: true,
      maxLength: 32,
      pattern: '^[^\\p{Cc}\\p{Cf}]+$',
      description: 'Main text',
    },
    {
      name: 'color',
      type: 'color',
      required: false,
      default: '#7EC17E',
      description: 'Frame outline color',
    },
    {
      name: 'textColor',
      type: 'color',
      required: false,
      default: '#e8e6df',
      description: 'Badge text color',
    },
  ],
  animations: [
    { slug: 'none' },
    {
      slug: 'jitter',
      fps: 8,
      durationMs: 1000,
      livePreview: true,
      sourceFromDom: true,
    },
  ],
});
