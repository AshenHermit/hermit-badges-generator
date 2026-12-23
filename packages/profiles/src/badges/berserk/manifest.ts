import { defineProfile } from '../../define-profile.js';

export const manifest = defineProfile({
  id: 'berserk',
  version: '1.0.0',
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
      name: 'textColor',
      type: 'color',
      required: false,
      default: '#151515',
      description: 'Badge text color',
    },
  ],
});
