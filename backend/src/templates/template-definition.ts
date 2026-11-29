import { BadRequestException } from '@nestjs/common';

export type TemplateVariableType = 'string' | 'color' | 'integer' | 'select';

export interface SelectOption {
  value: string;
  label: string;
}

export interface TemplateVariable {
  name: string;
  placeholder: string;
  type: TemplateVariableType;
  required: boolean;
  default?: string | number;
  description?: string;
  maxLength?: number;
  pattern?: string;
  min?: number;
  max?: number;
  options?: SelectOption[];
}

export interface AnimationProfile {
  slug: string;
  /** Frames per second; absent only for the static `none` profile. */
  fps?: number;
  /** Loop duration in milliseconds; absent only for the static `none` profile. */
  durationMs?: number;
  /** Variables activated while this profile is selected, in addition to the base variables. */
  variables?: TemplateVariable[];
}

export interface TemplateDefinition {
  id: string;
  /** Absolute path to the HTML template file. */
  file: string;
  variables: TemplateVariable[];
  /** Sharp resampling kernel used for the final resize; undefined keeps sharp's default. */
  resizeKernel?: ResizeKernel;
  /** Animation profiles declared by the manifest; absent when the manifest omits the field. */
  animations?: AnimationProfile[];
}

export const TEMPLATE_ID_PATTERN = /^[a-z0-9-]+$/;
export const NO_ANIMATION = 'none';
export const ANIMATION_SLUG_PATTERN = /^[a-z0-9-]+$/;
export const RESERVED_PARAMS = ['template', 'format', 'height', 'animation'] as const;
export const RESIZE_KERNELS = [
  'nearest',
  'cubic',
  'mitchell',
  'lanczos2',
  'lanczos3',
] as const;
export type ResizeKernel = (typeof RESIZE_KERNELS)[number];

const RGB_PATTERN =
  /^rgb\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*\)$/;

/** Accepts #RGB, #RRGGBB and rgb(r, g, b); returns a canonical rgb(r, g, b) string. */
export function normalizeColor(raw: string, field: string): string {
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
      throw invalid(field, 'expected #RGB, #RRGGBB or rgb(r, g, b)');
    }
  } else {
    const match = RGB_PATTERN.exec(raw);
    if (!match) {
      throw invalid(field, 'expected #RGB, #RRGGBB or rgb(r, g, b)');
    }
    [r, g, b] = [Number(match[1]), Number(match[2]), Number(match[3])];
  }

  if ([r, g, b].some((channel) => channel > 255)) {
    throw invalid(field, 'color channels must be 0-255');
  }
  return `rgb(${r}, ${g}, ${b})`;
}

export function normalizeString(
  raw: string,
  variable: TemplateVariable,
): string {
  if (raw.length === 0) {
    throw invalid(variable.name, 'must not be empty');
  }
  if (/[\p{Cc}\p{Cf}]/u.test(raw)) {
    throw invalid(variable.name, 'must not contain control characters');
  }
  if (variable.maxLength !== undefined && raw.length > variable.maxLength) {
    throw invalid(variable.name, `must be at most ${variable.maxLength} characters`);
  }
  if (variable.pattern !== undefined) {
    let regex: RegExp;
    try {
      regex = new RegExp(variable.pattern, 'u');
    } catch {
      throw new Error(`Invalid pattern in template variable "${variable.name}"`);
    }
    if (!regex.test(raw)) {
      throw invalid(variable.name, 'does not match the required pattern');
    }
  }
  return raw;
}

export function normalizeInteger(
  raw: string,
  variable: TemplateVariable,
): number {
  if (!/^-?\d+$/.test(raw)) {
    throw invalid(variable.name, 'must be an integer');
  }
  const value = Number(raw);
  if (variable.min !== undefined && value < variable.min) {
    throw invalid(variable.name, `must be at least ${variable.min}`);
  }
  if (variable.max !== undefined && value > variable.max) {
    throw invalid(variable.name, `must be at most ${variable.max}`);
  }
  return value;
}

export function normalizeSelect(
  raw: string,
  variable: TemplateVariable,
): string {
  if (!variable.options?.some((option) => option.value === raw)) {
    throw invalid(variable.name, 'must be one of the allowed options');
  }
  return raw;
}

export function invalid(field: string, reason: string): BadRequestException {
  return new BadRequestException(`${field}: ${reason}`);
}

/** Prefers the static profile when declared, otherwise the first animation profile. */
export function defaultAnimationSlug(
  animations?: AnimationProfile[],
): string | undefined {
  if (!animations || animations.length === 0) return undefined;
  return (
    animations.find((profile) => profile.slug === NO_ANIMATION)?.slug ??
    animations[0].slug
  );
}
