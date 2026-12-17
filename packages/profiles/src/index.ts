import { defineProfile, scriptJson } from './define-profile.js';
import { renderShell } from './client/render-shell.js';

import { manifest as mglarouteBadgeManifest } from './mglaroute-badge/manifest.js';
import mglarouteCss from './mglaroute-badge/badge.css';
import mglarouteScript from './mglaroute-badge/client-script.ts';

import { manifest as garrisonCatBadgeManifest } from './garrison-cat-badge/manifest.js';
import garrisonCss from './garrison-cat-badge/badge.css';
import garrisonScript from './garrison-cat-badge/client-script.ts';

import { manifest as crabBadgeManifest } from './crab-badge/manifest.js';
import crabBadgeCss from './crab-badge/badge.css';
import crabBadgeScript from './crab-badge/client-script.ts';

import type { Profile } from './types.js';

// Kept mutable here so profile modules can register themselves in later tasks;
// external consumers see only the readonly view.
const registry: Profile[] = [];
export const profiles: readonly Profile[] = registry;

registry.push({
  ...mglarouteBadgeManifest,
  render: (values) =>
    renderShell({
      title: 'MGLARoute frame badge',
      css: mglarouteCss,
      script: mglarouteScript,
      props: values,
      bodyColor: values.textColor,
    }),
});

registry.push({
  ...garrisonCatBadgeManifest,
  render: (values) =>
    renderShell({
      title: 'Hermit frame badge',
      css: garrisonCss,
      script: garrisonScript,
      props: values,
      bodyColor: values.textColor,
    }),
});

registry.push({
  ...crabBadgeManifest,
  render: (values) =>
    renderShell({
      title: 'Crab frame badge',
      css: crabBadgeCss,
      script: crabBadgeScript,
      props: values,
      bodyColor: values.textColor,
    }),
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
  AuthoredFrames,
  Profile,
  ProfileConfig,
  ResizeKernel,
  SelectOption,
  TemplateVariable,
  TemplateVariableType,
} from './types.js';
