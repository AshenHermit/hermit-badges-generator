import { createElement, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { defineProfile, scriptJson } from './define-profile.js';
import Badge, { type BadgeProps } from './mglaroute-badge/Badge.js';
import { manifest as mglarouteBadgeManifest } from './mglaroute-badge/manifest.js';
import GarrisonCatBadge, { type BadgeProps as GarrisonCatBadgeProps } from './garrison-cat-badge/Badge.js';
import { manifest as garrisonCatBadgeManifest } from './garrison-cat-badge/manifest.js';
import type { Profile } from './types.js';

// Kept mutable here so profile modules can register themselves in later tasks;
// external consumers see only the readonly view.
const registry: Profile[] = [];
export const profiles: readonly Profile[] = registry;

/** React SSR omits the doctype; full documents need it to avoid quirks mode. */
export function renderDocument(element: ReactElement): string {
  return `<!doctype html>${renderToStaticMarkup(element)}`;
}

registry.push({
  ...mglarouteBadgeManifest,
  render: (values) => renderDocument(createElement(Badge, values as BadgeProps)),
});

registry.push({
  ...garrisonCatBadgeManifest,
  render: (values) =>
    renderDocument(createElement(GarrisonCatBadge, values as GarrisonCatBadgeProps)),
});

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
