import { defineProfile } from '../../define-profile.js';

/**
 * Self-contained fixture profile used only by backend e2e tests.
 * Its manifest is owned by the test suite: changing production badges must
 * never change an e2e assertion.
 */
export const manifest = defineProfile({
  id: 'e2e-fixture',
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
    {
      slug: 'jitter',
      fps: 8,
      durationMs: 1000,
      variables: [
        {
          name: 'jitterAmount',
          type: 'integer',
          required: false,
          default: 1,
          min: 0,
          max: 8,
        },
      ],
    },
  ],
});
