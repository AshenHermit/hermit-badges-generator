export type TemplateVariableType = 'string' | 'color' | 'integer' | 'select';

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
  /** Host should install the live-preview bootstrap when this animation is selected. */
  livePreview?: boolean;
  /** Host should capture the first frame from the rendered DOM for this animation. */
  sourceFromDom?: boolean;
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
  variables: TemplateVariable[];
  resizeKernel?: ResizeKernel;
  animations?: AnimationProfile[];
}

/** A registered profile: validated metadata plus its HTML render helper. */
export interface Profile extends ProfileConfig {
  render(values: Record<string, string>): string;
}
