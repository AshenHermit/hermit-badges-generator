import {
  ANIMATION_SLUG_PATTERN,
  NO_ANIMATION,
  RESERVED_PARAMS,
  RESIZE_KERNELS,
  type AnimationProfile,
  type AuthoredFrames,
  type ProfileConfig,
  type ProfilePreset,
  type ResizeKernel,
  type SelectOption,
  type TemplateVariable,
  type TemplateVariableType,
} from './types.js';

/** Merge the object types produced for each variable into a single props type. */
type UnionToIntersection<U> = (
  U extends unknown ? (arg: U) => void : never
) extends (arg: infer I) => void
  ? I
  : never;

/** Base variables are always required props, even when they declare a default. */
type BaseValues<V> = V extends { name: infer N extends string }
  ? { [K in N]: string }
  : never;

/** Animation-scoped variables are optional only when they declare a default. */
type AnimationVariableValues<V> = V extends { name: infer N extends string }
  ? 'default' extends keyof V
    ? { [K in N]?: string }
    : { [K in N]: string }
  : never;

type AnimationVariables<C extends ProfileConfig> = C extends {
  animations: readonly (infer A)[];
}
  ? A extends { variables?: infer V }
    ? NonNullable<V> extends readonly (infer Item)[]
      ? Item
      : never
    : never
  : never;

/**
 * String props described by a manifest: base variables are required, and
 * animation-scoped variables are optional only when they declare a default.
 */
export type Values<C extends ProfileConfig> = UnionToIntersection<
  | BaseValues<C['variables'][number]>
  | AnimationVariableValues<AnimationVariables<C>>
> & {
  format?: string;
  height?: string;
  animation?: string;
};

const TYPES: TemplateVariableType[] = [
  'string',
  'color',
  'integer',
  'float',
  'boolean',
  'select',
];
const VARIABLE_NAME_PATTERN = /^[a-z][A-Za-z0-9]*$/;
const RGB_PATTERN = /^rgb\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*\)$/;

const MAX_ANIMATION_FPS = 60;
const MAX_ANIMATION_DURATION_MS = 10_000;
const MAX_ANIMATION_FRAMES = 600;

function fail(reason: string): Error {
  return new Error(`Invalid profile manifest: ${reason}`);
}

/** Color defaults are validated at build/import time, as in the old parser. */
function normalizeColor(raw: string, field: string): string {
  let r: number;
  let g: number;
  let b: number;

  if (raw.startsWith('#')) {
    const hex = raw.slice(1);
    if (/^[\da-fA-F]{3}$/.test(hex)) {
      r = parseInt(hex[0] + hex[0], 16);
      g = parseInt(hex[1] + hex[1], 16);
      b = parseInt(hex[2] + hex[2], 16);
    } else if (/^[\da-fA-F]{6}$/.test(hex)) {
      r = parseInt(hex.slice(0, 2), 16);
      g = parseInt(hex.slice(2, 4), 16);
      b = parseInt(hex.slice(4, 6), 16);
    } else {
      throw fail(`${field}: expected #RGB, #RRGGBB or rgb(r, g, b)`);
    }
  } else {
    const match = RGB_PATTERN.exec(raw);
    if (!match) {
      throw fail(`${field}: expected #RGB, #RRGGBB or rgb(r, g, b)`);
    }
    [r, g, b] = [Number(match[1]), Number(match[2]), Number(match[3])];
  }

  if ([r, g, b].some((channel) => channel > 255)) {
    throw fail(`${field}: color channels must be 0-255`);
  }
  return `rgb(${r}, ${g}, ${b})`;
}

function parseResizeKernel(raw: unknown): ResizeKernel | undefined {
  if (raw === undefined) return undefined;
  if (typeof raw === 'string' && (RESIZE_KERNELS as readonly string[]).includes(raw)) {
    return raw as ResizeKernel;
  }
  throw fail(`resizeKernel: must be one of ${RESIZE_KERNELS.join(', ')}`);
}

function parseAnimationTiming(
  raw: unknown,
  slug: string,
  field: 'fps' | 'durationMs',
  max: number,
): number {
  if (typeof raw !== 'number' || !Number.isInteger(raw) || raw < 1 || raw > max) {
    throw fail(`animation "${slug}" ${field} must be an integer 1-${max}`);
  }
  return raw;
}

function parseCapability(
  raw: unknown,
  slug: string,
  field: 'livePreview' | 'sourceFromDom',
): boolean | undefined {
  if (raw === undefined) return undefined;
  if (typeof raw !== 'boolean') {
    throw fail(`animation "${slug}" ${field} must be a boolean`);
  }
  return raw;
}

function parseAuthoredFrames(
  raw: unknown,
  slug: string,
): AuthoredFrames | AuthoredFrames[] | undefined {
  if (raw === undefined) return undefined;
  if (Array.isArray(raw)) {
    if (raw.length === 0) {
      throw fail(`animation "${slug}" authoredFrames must not be empty`);
    }
    return raw.map((entry) => parseAuthoredFrames(entry, slug) as AuthoredFrames);
  }
  if (typeof raw !== 'object' || raw === null) {
    throw fail(`animation "${slug}" authoredFrames must be an object or an array`);
  }
  const value = raw as Record<string, unknown>;
  const { dir, filePattern, startIndex = 1, pad = 4 } = value;
  if (
    typeof dir !== 'string' ||
    dir.length === 0 ||
    dir.startsWith('/') ||
    dir.startsWith('\\') ||
    /^[A-Za-z]:/.test(dir) ||
    dir.split(/[\\/]/).includes('..')
  ) {
    throw fail(`animation "${slug}" authoredFrames.dir must be a relative path`);
  }
  if (typeof filePattern !== 'string' || !filePattern.includes('{index}')) {
    throw fail(
      `animation "${slug}" authoredFrames.filePattern must contain {index}`,
    );
  }
  if (
    typeof startIndex !== 'number' ||
    !Number.isInteger(startIndex) ||
    startIndex < 0
  ) {
    throw fail(
      `animation "${slug}" authoredFrames.startIndex must be a non-negative integer`,
    );
  }
  if (typeof pad !== 'number' || !Number.isInteger(pad) || pad < 1 || pad > 12) {
    throw fail(
      `animation "${slug}" authoredFrames.pad must be an integer 1-12`,
    );
  }
  return { dir, filePattern, startIndex, pad };
}

function parseVariable(value: unknown): TemplateVariable {
  if (typeof value !== 'object' || value === null) {
    throw fail('variable must be an object');
  }
  const raw = value as Record<string, unknown>;
  const { name, type, required, default: defaultValue } = raw;

  if (typeof name !== 'string' || !VARIABLE_NAME_PATTERN.test(name)) {
    throw fail('variable name must match /^[a-z][A-Za-z0-9]*$/');
  }
  if ((RESERVED_PARAMS as readonly string[]).includes(name)) {
    throw fail(`variable "${name}" is a reserved query parameter`);
  }
  if (typeof type !== 'string' || !TYPES.includes(type as TemplateVariableType)) {
    throw fail(`variable "${name}" has an unknown type`);
  }
  if (typeof required !== 'boolean') {
    throw fail(`variable "${name}" must declare required`);
  }
  if (
    defaultValue !== undefined &&
    typeof defaultValue !== 'string' &&
    typeof defaultValue !== 'number' &&
    typeof defaultValue !== 'boolean'
  ) {
    throw fail(`variable "${name}" has a non-primitive default`);
  }
  if (required && defaultValue !== undefined) {
    throw fail(`required variable "${name}" must not have a default`);
  }
  if (!required && defaultValue === undefined) {
    throw fail(`optional variable "${name}" must have a default`);
  }

  const variable: TemplateVariable = {
    name,
    type: type as TemplateVariableType,
    required,
  };
  if (defaultValue !== undefined) variable.default = defaultValue as string | number;
  if (typeof raw.description === 'string') variable.description = raw.description;

  if (variable.type === 'string') {
    if (raw.maxLength !== undefined) {
      if (typeof raw.maxLength !== 'number' || raw.maxLength < 1) {
        throw fail(`variable "${name}" has an invalid maxLength`);
      }
      variable.maxLength = raw.maxLength;
    }
    if (raw.pattern !== undefined) {
      if (typeof raw.pattern !== 'string') {
        throw fail(`variable "${name}" has an invalid pattern`);
      }
      variable.pattern = raw.pattern;
    }
  }
  if (variable.type === 'integer') {
    for (const key of ['min', 'max'] as const) {
      if (raw[key] !== undefined) {
        if (typeof raw[key] !== 'number' || !Number.isInteger(raw[key])) {
          throw fail(`variable "${name}" has an invalid ${key}`);
        }
        variable[key] = raw[key] as number;
      }
    }
    if (variable.min !== undefined && variable.max !== undefined && variable.min > variable.max) {
      throw fail(`variable "${name}" has min greater than max`);
    }
  }
  if (variable.type === 'float') {
    for (const key of ['min', 'max', 'step'] as const) {
      if (raw[key] !== undefined) {
        if (
          typeof raw[key] !== 'number' ||
          !Number.isFinite(raw[key])
        ) {
          throw fail(`variable "${name}" has an invalid ${key}`);
        }
        variable[key] = raw[key] as number;
      }
    }
    if (variable.step !== undefined && variable.step <= 0) {
      throw fail(`variable "${name}" has a non-positive step`);
    }
    if (variable.min !== undefined && variable.max !== undefined && variable.min > variable.max) {
      throw fail(`variable "${name}" has min greater than max`);
    }
    if (raw.ui !== undefined) {
      if (raw.ui !== 'input' && raw.ui !== 'slider') {
        throw fail(`variable "${name}" has an invalid ui`);
      }
      variable.ui = raw.ui;
    }
    if (defaultValue !== undefined) {
      if (typeof defaultValue !== 'number' || !Number.isFinite(defaultValue)) {
        throw fail(`variable "${name}" has an invalid default`);
      }
      if (variable.min !== undefined && defaultValue < variable.min) {
        throw fail(`variable "${name}" default is below min`);
      }
      if (variable.max !== undefined && defaultValue > variable.max) {
        throw fail(`variable "${name}" default is above max`);
      }
    }
  }
  if (variable.type === 'boolean') {
    for (const key of ['min', 'max', 'step', 'ui'] as const) {
      if (raw[key] !== undefined) {
        throw fail(`variable "${name}" cannot declare ${key}`);
      }
    }
    if (defaultValue !== undefined) {
      if (typeof defaultValue === 'boolean') {
        variable.default = defaultValue ? 'true' : 'false';
      } else if (defaultValue === 'true' || defaultValue === 'false') {
        variable.default = defaultValue;
      } else {
        throw fail(`variable "${name}" has an invalid default`);
      }
    }
  }
  if (variable.type === 'color' && variable.default !== undefined) {
    normalizeColor(String(variable.default), variable.name);
  }
  if (variable.type === 'select') {
    if (!Array.isArray(raw.options) || raw.options.length === 0) {
      throw fail(`variable "${name}" requires a non-empty options array`);
    }
    const values = new Set<string>();
    const options: SelectOption[] = [];
    for (const optionRaw of raw.options) {
      if (typeof optionRaw !== 'object' || optionRaw === null) {
        throw fail(`variable "${name}" has an invalid option`);
      }
      const option = optionRaw as Record<string, unknown>;
      if (typeof option.value !== 'string' || option.value.length === 0) {
        throw fail(`variable "${name}" has an option with an invalid value`);
      }
      if (typeof option.label !== 'string' || option.label.length === 0) {
        throw fail(`variable "${name}" has an option with an invalid label`);
      }
      if (values.has(option.value)) {
        throw fail(`variable "${name}" has duplicate option value "${option.value}"`);
      }
      values.add(option.value);
      options.push({ value: option.value, label: option.label });
    }
    variable.options = options;
    if (defaultValue !== undefined && (typeof defaultValue !== 'string' || !values.has(defaultValue))) {
      throw fail(`variable "${name}" default must be one of the option values`);
    }
  } else if (raw.options !== undefined) {
    throw fail(`variable "${name}" has options but is not a select`);
  }
  if (variable.type !== 'float' && raw.ui !== undefined) {
    throw fail(`variable "${name}" has ui but is not a float`);
  }
  return variable;
}

function parseProfileVariables(raw: unknown, slug: string): TemplateVariable[] | undefined {
  if (raw === undefined) return undefined;
  if (!Array.isArray(raw)) {
    throw fail(`animation "${slug}" variables must be an array`);
  }
  const variables = raw.map((value, index) => {
    try {
      return parseVariable(value);
    } catch (error) {
      throw fail(
        `animation "${slug}" variables[${index}]: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  });
  const names = new Set<string>();
  for (const variable of variables) {
    if (names.has(variable.name)) {
      throw fail(`animation "${slug}" duplicate variable "${variable.name}"`);
    }
    names.add(variable.name);
  }
  return variables;
}

function parseAnimations(raw: unknown): AnimationProfile[] | undefined {
  if (raw === undefined) return undefined;
  if (!Array.isArray(raw)) {
    throw fail('animations: must be an array');
  }
  const slugs = new Set<string>();
  const animations: AnimationProfile[] = [];
  for (const value of raw) {
    if (typeof value !== 'object' || value === null) {
      throw fail('animation: must be an object');
    }
    const rawProfile = value as Record<string, unknown>;
    const { slug } = rawProfile;
    if (typeof slug !== 'string' || !ANIMATION_SLUG_PATTERN.test(slug)) {
      throw fail('animation slug must match /^[a-z0-9-]+$/');
    }
    if (slugs.has(slug)) {
      throw fail(`duplicate animation slug "${slug}"`);
    }
    slugs.add(slug);

    const livePreview = parseCapability(rawProfile.livePreview, slug, 'livePreview');
    const sourceFromDom = parseCapability(rawProfile.sourceFromDom, slug, 'sourceFromDom');
    const authoredFrames = parseAuthoredFrames(
      rawProfile.authoredFrames,
      slug,
    );
    const capabilities = {
      ...(livePreview !== undefined ? { livePreview } : {}),
      ...(sourceFromDom !== undefined ? { sourceFromDom } : {}),
      ...(authoredFrames !== undefined ? { authoredFrames } : {}),
    };

    if (slug === NO_ANIMATION) {
      if (rawProfile.fps !== undefined || rawProfile.durationMs !== undefined) {
        throw fail(`animation "${slug}" must not declare fps or durationMs`);
      }
      if (authoredFrames !== undefined) {
        throw fail(`animation "${slug}" must not declare authoredFrames`);
      }
      const variables = parseProfileVariables(rawProfile.variables, slug);
      animations.push({ slug, ...(variables ? { variables } : {}), ...capabilities });
      continue;
    }

    const variables = parseProfileVariables(rawProfile.variables, slug);
    const fps = parseAnimationTiming(rawProfile.fps, slug, 'fps', MAX_ANIMATION_FPS);
    const durationMs = parseAnimationTiming(
      rawProfile.durationMs,
      slug,
      'durationMs',
      MAX_ANIMATION_DURATION_MS,
    );
    // Matches the old backend check exactly: 600 rounded frames is the cap.
    if (Math.round((fps * durationMs) / 1000) > MAX_ANIMATION_FRAMES) {
      throw fail(`animation "${slug}" must not exceed ${MAX_ANIMATION_FRAMES} frames`);
    }
    animations.push({ slug, fps, durationMs, ...(variables ? { variables } : {}), ...capabilities });
  }
  return animations;
}

const SEMVER_PATTERN = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;

function parseVersion(raw: unknown): string {
  if (typeof raw !== 'string' || !SEMVER_PATTERN.test(raw)) {
    throw fail('version: must be a semver string major.minor.patch');
  }
  return raw;
}

const PRESET_RESERVED_PARAMS = new Set([
  'format',
  'height',
  'animation',
  '_processor',
  '_',
  'template',
]);

function parsePresetParams(raw: unknown, allowedKeys: Set<string>): string {
  if (typeof raw !== 'string' || raw.trim() === '') {
    throw fail('presets[].params must be a non-empty query string');
  }
  if (/^[?/]|^https?:\/\//i.test(raw) || raw.includes('#')) {
    throw fail('presets[].params must be a query string without "?", "/", scheme or "#"');
  }
  const search = new URLSearchParams(raw);
  const seen = new Set<string>();
  for (const [key] of search.entries()) {
    if (seen.has(key)) throw fail(`presets[].params: duplicate key "${key}"`);
    seen.add(key);
    if (!allowedKeys.has(key) && !PRESET_RESERVED_PARAMS.has(key)) {
      throw fail(`presets[].params: unknown key "${key}"`);
    }
  }
  if (seen.size === 0) {
    throw fail('presets[].params must contain at least one parameter');
  }
  return raw;
}

function parsePresets(
  raw: unknown,
  allowedKeys: Set<string>,
): ProfilePreset[] | undefined {
  if (raw === undefined) return undefined;
  if (!Array.isArray(raw)) throw fail('presets must be an array');

  const slugs = new Set<string>();
  return raw.map((entry, index) => {
    const prefix = `presets[${index}]`;
    if (typeof entry !== 'object' || entry === null) {
      throw fail(`${prefix} must be an object`);
    }
    const preset = entry as Record<string, unknown>;
    if (typeof preset.name !== 'string' || preset.name.trim() === '') {
      throw fail(`${prefix}.name must be a non-empty string`);
    }
    if (typeof preset.description !== 'string') {
      throw fail(`${prefix}.description must be a string`);
    }
    if (
      typeof preset.slug !== 'string' ||
      !ANIMATION_SLUG_PATTERN.test(preset.slug)
    ) {
      throw fail(`${prefix}.slug: must match ${ANIMATION_SLUG_PATTERN}`);
    }
    if (slugs.has(preset.slug)) {
      throw fail(`${prefix}.slug: duplicate slug "${preset.slug}"`);
    }
    slugs.add(preset.slug);
    return {
      name: preset.name as string,
      slug: preset.slug,
      description: preset.description as string,
      params: parsePresetParams(preset.params, allowedKeys),
    };
  });
}

function validateConfig(raw: unknown): void {
  if (typeof raw !== 'object' || raw === null) {
    throw fail('root must be an object');
  }
  const config = raw as Record<string, unknown>;
  if (typeof config.id !== 'string' || config.id.length === 0) {
    throw fail('id must be a non-empty string');
  }
  parseVersion(config.version);
  if (!Array.isArray(config.variables) || config.variables.length === 0) {
    throw fail('variables must be a non-empty array');
  }

  const variables = config.variables.map(parseVariable);
  const names = new Set<string>();
  for (const variable of variables) {
    if (names.has(variable.name)) throw fail(`duplicate variable "${variable.name}"`);
    names.add(variable.name);
  }

  parseResizeKernel(config.resizeKernel);
  if (config.captureSelector !== undefined) {
    if (typeof config.captureSelector !== 'string' || config.captureSelector.trim().length === 0) {
      throw fail('captureSelector: must be a non-empty string');
    }
  }
  const animations = parseAnimations(config.animations);
  for (const profile of animations ?? []) {
    for (const variable of profile.variables ?? []) {
      if (names.has(variable.name)) {
        throw fail(
          `animation "${profile.slug}" variable "${variable.name}" collides with a base variable name`,
        );
      }
      names.add(variable.name);
    }
  }

  parsePresets(config.presets, names);
}

/**
 * Validate a profile manifest once at module load and return it unchanged, so
 * literal variable names and defaults survive for the `Values<>` helper.
 */
export function defineProfile<const C extends ProfileConfig>(config: C): C {
  validateConfig(config);
  return config;
}

/** JSON-safe string for inline `<script>` bodies: no raw `<`, U+2028 or U+2029. */
export function scriptJson(value: string): string {
  return JSON.stringify(value)
    .replace(/</g, '\\u003c')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}
