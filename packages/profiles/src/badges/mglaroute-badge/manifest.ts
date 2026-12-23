import { defineProfile } from '../../define-profile.js';

export const manifest = defineProfile({
  id: 'mglaroute-badge',
  version: '1.0.0',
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
      name: 'borderColor',
      type: 'color',
      required: false,
      default: 'rgb(41, 39, 45)',
      description: 'Frame outline color',
    },
    {
      name: 'leftBgColor',
      type: 'color',
      required: false,
      default: 'rgb(53, 52, 62)',
      description: 'Left half background color',
    },
    {
      name: 'rightBgColor',
      type: 'color',
      required: false,
      default: 'rgb(140, 48, 101)',
      description: 'Right half background color',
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
      slug: 'hue',
      fps: 24,
      durationMs: 2000,
      variables: [
        {
          name: 'hueShift',
          type: 'integer',
          required: false,
          default: 0,
          min: 0,
          max: 360,
        },
      ],
    },
  ],
});
