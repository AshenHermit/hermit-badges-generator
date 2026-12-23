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
      pattern: '^[^\\p{Cc}\\p{Cf}]+$',
      description: 'Text for the left half',
    },
    {
      name: 'right',
      type: 'string',
      required: true,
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
  presets: [
    {
      name: "Badge with icon example",
      slug: "badge-with-icon-example",
      description: "",
      params: "_processor=eyJ2ZXJzaW9uIjoxLCJkYXRhc291cmNlcyI6W3sibmFtZSI6InNoaWVsZHMiLCJ1cmwiOiJodHRwczovL2ltZy5zaGllbGRzLmlvL2JhZGdlL05lc3RKUy0xMS1FMDIzNEU_c3R5bGU9ZmxhdC1zcXVhcmUmbG9nbz1uZXN0anMifV0sImNvZGUiOiJsZXQgaW1nc3JjID0gZGF0YXNvdXJjZXNbXCJzaGllbGRzXCJdLnJvb3QuZ2V0RWxlbWVudHNCeVRhZ05hbWUoXCJpbWFnZVwiKVswXS5ocmVmLmJhc2VWYWw7XG5sZXQgaW1nID0gYDxpbWcgaGVpZ2h0PVwiMThcIiB3aWR0aD1cIjE4XCIgc3JjPVwiYCtpbWdzcmMrYCBcIi8-YDtcbmxldCB0ZXh0MSA9IGRhdGFzb3VyY2VzW1wic2hpZWxkc1wiXS5yb290LmdldEVsZW1lbnRzQnlUYWdOYW1lKFwidGV4dFwiKVswXS50ZXh0Q29udGVudDtcbmxldCB0ZXh0MiA9IGRhdGFzb3VyY2VzW1wic2hpZWxkc1wiXS5yb290LmdldEVsZW1lbnRzQnlUYWdOYW1lKFwidGV4dFwiKVsxXS50ZXh0Q29udGVudDsiLCJleHByZXNzaW9uTW9kZSI6eyJsZWZ0Ijp0cnVlLCJyaWdodCI6ZmFsc2V9LCJleHByZXNzaW9ucyI6eyJsZWZ0IjoiaW1nICsgdGV4dDEiLCJyaWdodCI6InRleHQyIn19&animation=jitter&color=%237EC17E&earsPosition=left&format=webp&height=61&left=Hawooawda&right=11&template=garrison-cat-badge&textColor=%23e8e6df"
    }
  ]
});
