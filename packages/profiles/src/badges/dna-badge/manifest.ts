import { defineProfile } from '../../define-profile.js';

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
    {
      name: 'gradient',
      type: 'select',
      required: false,
      default: 'none',
      description: 'Gradient of overlay',
      options: [
        { value: 'none', label: 'none' },
        { value: 'Starburst-Night', label: 'Starburst Night' },
      ],
    }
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
      name: "github tag as version",
      slug: "github-tag-as-version",
      description: "",
      params: "_processor=eyJ2ZXJzaW9uIjoxLCJkYXRhc291cmNlcyI6W3sibmFtZSI6InNoaWVsZHMiLCJ1cmwiOiJodHRwczovL2ltZy5zaGllbGRzLmlvL2dpdGh1Yi92L3RhZy9Bc2hlbkhlcm1pdC9tZ2xhcm91dGUtdnBuLWNsaWVudCJ9XSwiY29kZSI6ImxldCB0YWdOYW1lID0gQXJyYXkuZnJvbShkYXRhc291cmNlc1tcInNoaWVsZHNcIl0ucm9vdC5nZXRFbGVtZW50c0J5VGFnTmFtZShcInRleHRcIikpLnBvcCgpLnRleHRDb250ZW50OyIsImV4cHJlc3Npb25Nb2RlIjp7InRleHQiOnRydWV9LCJleHByZXNzaW9ucyI6eyJ0ZXh0IjoiYHZlcnNpb246ICR7dGFnTmFtZX1gIn19&animation=idle&color=%23ffffff&format=webp&gradient=Starburst-Night&height=60&opacity=1&template=dna-badge&text=text&textColor=%23e9e9e9"
    }
  ],
});
