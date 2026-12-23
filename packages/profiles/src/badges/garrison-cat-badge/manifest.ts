import { defineProfile } from '../../define-profile.js';

export const manifest = defineProfile({
  id: 'garrison-cat-badge',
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
    {
      name: 'earsPosition',
      type: 'select',
      required: false,
      default: 'left',
      description: 'Ears position',
      options: [
        { value: 'left', label: 'left' },
        { value: 'center', label: 'center' },
        { value: 'right', label: 'right' },
      ],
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
