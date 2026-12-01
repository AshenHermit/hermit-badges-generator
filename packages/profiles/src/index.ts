import { defineProfile, scriptJson } from './define-profile.js';
import type { Profile } from './types.js';

// Kept mutable here so profile modules can register themselves in later tasks;
// external consumers see only the readonly view.
const registry: Profile[] = [];
export const profiles: readonly Profile[] = registry;

export function getProfile(id: string): Profile | undefined {
  return profiles.find((profile) => profile.id === id);
}

export function renderProfile(id: string, values: Record<string, string>): string {
  const profile = getProfile(id);
  if (!profile) throw new Error(`Unknown profile "${id}"`);
  return profile.render(values);
}

export { defineProfile, scriptJson };
export type { Values } from './define-profile.js';
export {
  ANIMATION_SLUG_PATTERN,
  NO_ANIMATION,
  RESERVED_PARAMS,
  RESIZE_KERNELS,
} from './types.js';
export type {
  AnimationProfile,
  Profile,
  ProfileConfig,
  ResizeKernel,
  SelectOption,
  TemplateVariable,
  TemplateVariableType,
} from './types.js';
