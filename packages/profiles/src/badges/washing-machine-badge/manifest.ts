import { defineProfile } from '../../define-profile.js';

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
  presets: [
    {
      slug: "github-workflow-status",
      name: "github workflow status",
      description: "фывфцвафца",
      params: "_processor=eyJ2ZXJzaW9uIjoxLCJkYXRhc291cmNlcyI6W3sibmFtZSI6InNoaWVsZHMiLCJ1cmwiOiJodHRwczovL2ltZy5zaGllbGRzLmlvL2dpdGh1Yi9hY3Rpb25zL3dvcmtmbG93L3N0YXR1cy9Bc2hlbkhlcm1pdC9oZXJtaXQtYmFkZ2VzLWdlbmVyYXRvci9kZXBsb3kueW1sP3N0eWxlPWZsYXQtc3F1YXJlJmxhYmVsPWRlcGxveSJ9XSwiY29kZSI6ImxldCBkZXBsb3lTdGF0ZSA9IGRhdGFzb3VyY2VzW1wic2hpZWxkc1wiXS5yb290LmdldEVsZW1lbnRzQnlUYWdOYW1lKFwidGV4dFwiKVsxXS50ZXh0Q29udGVudDtcbmxldCBhbmltYXRpb24gPSBcIndoZWVsLXNwaW5cIjtcbmxldCBpbmRpY2F0b3JDb2xvciA9IFwiI0E2RkY3RFwiO1xuaWYgKGRlcGxveVN0YXRlID09IFwiZmFpbGluZ1wiKXtcblx0YW5pbWF0aW9uID0gXCJ3aGVlbC1zcGluLWdsaXRjaFwiO1xuXHRpbmRpY2F0b3JDb2xvciA9IFwiI0ZGNEM3MlwiO1xufVxuZWxzZSBpZiAoZGVwbG95U3RhdGUgPT0gXCJydW5uaW5nXCIgfHwgZGVwbG95U3RhdGUgPT0gXCJwZW5kaW5nXCIpe1xuXHRhbmltYXRpb24gPSBcIndoZWVsLXNwaW4tZmFzdFwiO1xuXHRpbmRpY2F0b3JDb2xvciA9IFwiI0ZGQkQ0RVwiO1xufVxuZWxzZSBpZiAoZGVwbG95U3RhdGUgPT0gXCJjYW5jZWxsZWRcIiB8fCBkZXBsb3lTdGF0ZSA9PSBcInNraXBwZWRcIiB8fCBkZXBsb3lTdGF0ZSA9PSBcInVua25vd25cIil7XG5cdGFuaW1hdGlvbiA9IFwid2hlZWwtc3RpbGxcIjtcblx0aW5kaWNhdG9yQ29sb3IgPSBcIiM1NTVcIjtcbn0iLCJleHByZXNzaW9uTW9kZSI6eyJ0ZXh0Ijp0cnVlLCJhbmltYXRpb24iOnRydWUsImluZGljYXRvckNvbG9yIjp0cnVlfSwiZXhwcmVzc2lvbnMiOnsidGV4dCI6ImBidWlsZDogJHtkZXBsb3lTdGF0ZX1gIiwiYW5pbWF0aW9uIjoiYW5pbWF0aW9uIiwiaW5kaWNhdG9yQ29sb3IiOiJpbmRpY2F0b3JDb2xvciJ9fQ&animation=none&format=gif&frameColor=%23AAA&height=60&indicatorColor=%23A6FF7D&jitter=no&template=washing-machine-badge&text=text&textColor=%23e8e6df&_=1",
    }
  ]
});
