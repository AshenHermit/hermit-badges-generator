import { TemplateDefinition } from './template-definition';
import { TemplateParamsService } from './template-params.service';

const definition = (defaultValue?: string): TemplateDefinition => ({
  id: 'demo',
  version: '1.0.0',
  assetDir: '',
  render: () => '',
  variables: [
    {
      name: 'theme',
      type: 'select',
      required: defaultValue === undefined,
      ...(defaultValue === undefined ? {} : { default: defaultValue }),
      options: [
        { value: 'dark', label: 'Тёмная' },
        { value: 'light', label: 'Светлая' },
      ],
    },
  ],
});

it('accepts a declared option value', () => {
  expect(new TemplateParamsService().resolve(definition(), { theme: 'light' })).toEqual({
    theme: 'light',
  });
});

it('rejects a value outside options', () => {
  expect(() =>
    new TemplateParamsService().resolve(definition(), { theme: 'neon' }),
  ).toThrow('theme: must be one of the allowed options');
});

it('validates defaults too', () => {
  expect(() =>
    new TemplateParamsService().resolve(definition('neon'), {}),
  ).toThrow('theme: must be one of the allowed options');
});

it('rejects a non-string value', () => {
  expect(() =>
    new TemplateParamsService().resolve(definition(), { theme: 1 }),
  ).toThrow('theme: must be a string');
});

const floatDefinition = (defaultValue?: string): TemplateDefinition => ({
  id: 'demo',
  version: '1.0.0',
  assetDir: '',
  render: () => '',
  variables: [
    {
      name: 'opacity',
      type: 'float',
      required: defaultValue === undefined,
      ...(defaultValue === undefined ? {} : { default: defaultValue }),
      min: 0,
      max: 1,
      step: 0.1,
    },
  ],
});

const booleanDefinition = (defaultValue?: string): TemplateDefinition => ({
  id: 'demo',
  version: '1.0.0',
  assetDir: '',
  render: () => '',
  variables: [
    {
      name: 'enabled',
      type: 'boolean',
      required: defaultValue === undefined,
      ...(defaultValue === undefined ? {} : { default: defaultValue }),
    },
  ],
});

it('accepts a fractional float value even when off the step grid', () => {
  expect(
    new TemplateParamsService().resolve(floatDefinition(), { opacity: '0.37' }),
  ).toEqual({ opacity: '0.37' });
});

it.each(['not-a-number', 'NaN', 'Infinity', '-0.1', '1.1'])(
  'rejects an invalid float value %j',
  (value) => {
    expect(() =>
      new TemplateParamsService().resolve(floatDefinition(), { opacity: value }),
    ).toThrow('opacity:');
  },
);

it.each([
  ['true', 'true'],
  ['TRUE', 'true'],
  ['false', 'false'],
] as const)('accepts boolean value %j', (value, expected) => {
  expect(
    new TemplateParamsService().resolve(booleanDefinition(), { enabled: value }),
  ).toEqual({ enabled: expected });
});

it.each(['1', '0', 'yes', ''])(
  'rejects an invalid boolean value %j',
  (value) => {
    expect(() =>
      new TemplateParamsService().resolve(booleanDefinition(), { enabled: value }),
    ).toThrow('enabled:');
  },
);

it('validates float defaults through the same path', () => {
  expect(() =>
    new TemplateParamsService().resolve(floatDefinition('2'), {}),
  ).toThrow('opacity:');
});

it('validates boolean defaults through the same path', () => {
  expect(() =>
    new TemplateParamsService().resolve(booleanDefinition('yes'), {}),
  ).toThrow('enabled:');
});
