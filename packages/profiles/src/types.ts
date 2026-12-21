export type TemplateVariableType =
  | 'string'
  | 'color'
  | 'integer'
  | 'float'
  | 'boolean'
  | 'select';

export interface SelectOption {
  value: string;
  label: string;
}

export interface TemplateVariable {
  name: string;
  type: TemplateVariableType;
  required: boolean;
  default?: string | number;
  description?: string;
  maxLength?: number;
  pattern?: string;
  min?: number;
  max?: number;
  step?: number;
  ui?: 'input' | 'slider';
  options?: SelectOption[];
}

export interface AuthoredFrames {
  /** Directory with authored frame images, relative to the profile assets. */
  dir: string;
  /** File name pattern; `{index}` is replaced with the zero-padded frame number. */
  filePattern: string;
  /** First frame number; defaults to 1. */
  startIndex?: number;
  /** Minimum number width; defaults to 4. */
  pad?: number;
}

export interface AnimationProfile {
  slug: string;
  /** Frames per second; absent only for the static `none` profile. */
  fps?: number;
  /** Loop duration in milliseconds; absent only for the static `none` profile. */
  durationMs?: number;
  /** Variables activated while this profile is selected, in addition to the base variables. */
  variables?: TemplateVariable[];
  /** Host should install the live-preview bootstrap when this animation is selected. */
  livePreview?: boolean;
  /** Host should capture the first frame from the rendered DOM for this animation. */
  sourceFromDom?: boolean;
  /**
   * One or more authored frame sets used instead of DOM-captured source frames.
   * An array supplies ordered layers to the badge client.
   */
  authoredFrames?: AuthoredFrames | AuthoredFrames[];
}

/** Named badge settings shared as a query string for /api/v1/generate. */
export interface ProfilePreset {
  name: string;
  slug: string;
  description: string;
  /** Query string without the leading `?`; `template` inside is ignored. */
  params: string;
}

export const RESIZE_KERNELS = [
  'nearest',
  'cubic',
  'mitchell',
  'lanczos2',
  'lanczos3',
] as const;
export type ResizeKernel = (typeof RESIZE_KERNELS)[number];

export const RESERVED_PARAMS = ['template', 'format', 'height', 'animation'] as const;
export const NO_ANIMATION = 'none';
export const ANIMATION_SLUG_PATTERN = /^[a-z0-9-]+$/;

/** Manifest shape accepted by `defineProfile` (before `render` is attached). */
export interface ProfileConfig {
  id: string;
  /** Badge version (semver `major.minor.patch`); part of the generation cache key. */
  version: string;
  variables: TemplateVariable[];
  resizeKernel?: ResizeKernel;
  animations?: AnimationProfile[];
  /** Named badge settings exposed in the editor. */
  presets?: ProfilePreset[];
  /** CSS selector whose ClientRect defines the screenshot capture area. */
  captureSelector?: string;
}

/** Reserved query params forwarded to the badge client as inert props. */
export interface RenderOptions {
  format?: string;
  height?: string;
  animation?: string;
}

/** A registered profile: validated metadata plus its HTML render helper. */
export interface Profile extends ProfileConfig {
  render(values: Record<string, string>, options?: RenderOptions): string;
}
