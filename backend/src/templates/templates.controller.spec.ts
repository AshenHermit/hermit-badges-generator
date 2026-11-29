import { TemplatesController } from './templates.controller';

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
