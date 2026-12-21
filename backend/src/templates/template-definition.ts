import { BadRequestException } from '@nestjs/common';
import { NO_ANIMATION } from '@badges/profiles';
import type {
  AnimationProfile,
  Profile,
  TemplateVariable,
} from '@badges/profiles';

export type {
  AnimationProfile,
  AuthoredFrames,
  Profile,
  ProfileConfig,
  ProfilePreset,
  RenderOptions,
  ResizeKernel,
  SelectOption,
  TemplateVariable,
  TemplateVariableType,
  Values,
} from '@badges/profiles';
export {
  ANIMATION_SLUG_PATTERN,
  NO_ANIMATION,
  RESERVED_PARAMS,
  RESIZE_KERNELS,
} from '@badges/profiles';

export type TemplateDefinition = Profile & { assetDir: string };

export const TEMPLATE_ID_PATTERN = /^[a-z0-9-]+$/;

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

export function normalizeFloat(
  raw: string,
  variable: TemplateVariable,
): string {
  if (raw.trim() === '') {
    throw invalid(variable.name, 'must be a number');
  }
  const value = Number(raw);
  if (!Number.isFinite(value)) {
    throw invalid(variable.name, 'must be a finite number');
  }
  if (variable.min !== undefined && value < variable.min) {
    throw invalid(variable.name, `must be at least ${variable.min}`);
  }
  if (variable.max !== undefined && value > variable.max) {
    throw invalid(variable.name, `must be at most ${variable.max}`);
  }
  return String(value);
}

export function normalizeBoolean(
  raw: string,
  variable: TemplateVariable,
): string {
  const value = raw.trim().toLowerCase();
  if (value !== 'true' && value !== 'false') {
    throw invalid(variable.name, 'must be true or false');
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
