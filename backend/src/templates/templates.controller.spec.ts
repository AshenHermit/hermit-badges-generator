import { TemplatesController } from './templates.controller';
import { TemplateManifestService } from './template-manifest.service';

const variable = {
  name: 'theme',
  placeholder: 'THEME',
  type: 'select',
  required: false,
  default: 'dark',
  options: [
    { value: 'dark', label: 'Тёмная' },
    { value: 'light', label: 'Светлая' },
  ],
} as const;

it('exposes select options in metadata', () => {
  const controller = new TemplatesController({
    get: () => ({ id: 'demo', file: '', variables: [variable] }),
  } as never);

  expect(
    (controller.getParameters('demo') as { parameters: unknown[] }).parameters[0],
  ).toMatchObject({
    type: 'select',
    default: 'dark',
    options: [
      { value: 'dark', label: 'Тёмная' },
      { value: 'light', label: 'Светлая' },
    ],
  });
});

it('exposes float step and ui in metadata', () => {
  const floatVariable = {
    name: 'opacity',
    type: 'float',
    required: false,
    default: 0.5,
    min: 0,
    max: 1,
    step: 0.1,
    ui: 'slider',
  } as const;
  const controller = new TemplatesController({
    get: () => ({ id: 'demo', file: '', variables: [floatVariable] }),
  } as never);

  expect(
    (controller.getParameters('demo') as { parameters: unknown[] }).parameters[0],
  ).toMatchObject({
    type: 'float',
    min: 0,
    max: 1,
    step: 0.1,
    ui: 'slider',
  });
});

it('exposes the template version in metadata', () => {
  const controller = new TemplatesController(new TemplateManifestService());

  expect(controller.getParameters('mglaroute-badge')).toHaveProperty(
    'version',
    '1.0.0',
  );
});

it('exposes animation profiles in metadata', () => {
  const animations = [
    { slug: 'none' },
    { slug: 'hue', fps: 24, durationMs: 2000 },
  ];
  const controller = new TemplatesController({
    get: () => ({ id: 'demo', file: '', variables: [variable], animations }),
  } as never);

  expect(controller.getParameters('demo')).toHaveProperty('animations', animations);
});

it('exposes parameters without placeholder for a real profile', () => {
  const controller = new TemplatesController(new TemplateManifestService());

  const response = controller.getParameters('mglaroute-badge') as {
    parameters: Record<string, unknown>[];
  };

  for (const parameter of response.parameters) {
    expect(parameter).not.toHaveProperty('placeholder');
    expect(parameter).toMatchObject(
      expect.objectContaining({
        name: expect.any(String),
        type: expect.any(String),
        required: expect.any(Boolean),
      }),
    );
  }
});

it('exposes profile variables as animation parameters in metadata', () => {
  const profileVariable = {
    name: 'hueShift',
    placeholder: 'HUE_SHIFT',
    type: 'integer' as const,
    required: false,
    default: 0,
    min: 0,
    max: 360,
  };
  const controller = new TemplatesController({
    get: () => ({
      id: 'demo',
      file: '',
      variables: [variable],
      animations: [
        { slug: 'none' },
        {
          slug: 'hue',
          fps: 24,
          durationMs: 2000,
          variables: [profileVariable],
        },
      ],
    }),
  } as never);

  const response = controller.getParameters('demo') as {
    animations: Record<string, unknown>[];
  };
  const profile = response.animations[1];

  expect((profile.parameters as { name: string }[])[0].name).toBe('hueShift');
  expect(profile).not.toHaveProperty('variables');
});

it('exposes presets in metadata', () => {
  const preset = {
    name: 'Idle Glow',
    slug: 'idle-glow',
    description: 'Idle animation with neon frame',
    params: 'animation=idle&color=%2399C9CF',
  };
  const controller = new TemplatesController({
    get: () => ({ id: 'demo', file: '', variables: [variable], presets: [preset] }),
  } as never);

  expect(controller.getParameters('demo')).toMatchObject({ presets: [preset] });
});

it('returns an empty presets array when none are declared', () => {
  const controller = new TemplatesController({
    get: () => ({ id: 'demo', file: '', variables: [variable] }),
  } as never);

  expect(controller.getParameters('demo')).toMatchObject({ presets: [] });
});
