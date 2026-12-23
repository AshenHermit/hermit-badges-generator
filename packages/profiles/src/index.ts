import { defineProfile, scriptJson } from './define-profile.js';
import { renderShell } from './client/render-shell.js';

import { manifest as mglarouteBadgeManifest } from './badges/mglaroute-badge/manifest.js';
import mglarouteCss from './badges/mglaroute-badge/badge.css';
import mglarouteScript from './badges/mglaroute-badge/client-script.ts';

import { manifest as garrisonCatBadgeManifest } from './badges/garrison-cat-badge/manifest.js';
import garrisonCss from './badges/garrison-cat-badge/badge.css';
import garrisonScript from './badges/garrison-cat-badge/client-script.ts';

import { manifest as washingMachineBadgeManifest } from './badges/washing-machine-badge/manifest.js';
import washingMachineCss from './badges/washing-machine-badge/badge.css';
import washingMachineScript from './badges/washing-machine-badge/client-script.ts';

import { manifest as crabBadgeManifest } from './badges/crab-badge/manifest.js';
import crabBadgeCss from './badges/crab-badge/badge.css';
import crabBadgeScript from './badges/crab-badge/client-script.ts';

import { manifest as dnaBadgeManifest } from './badges/dna-badge/manifest.js';
import dnaBadgeCss from './badges/dna-badge/badge.css';
import dnaBadgeScript from './badges/dna-badge/client-script.ts';

import { manifest as berserkBadgeManifest } from './badges/berserk/manifest.js';
import berserkBadgeCss from './badges/berserk/badge.css';
import berserkBadgeScript from './badges/berserk/client-script.ts';

import { manifest as e2eFixtureManifest } from './badges/e2e-fixture/manifest.js';
import e2eFixtureCss from './badges/e2e-fixture/badge.css';
import e2eFixtureScript from './badges/e2e-fixture/client-script.ts';

import {
  RESERVED_PARAMS,
  type Profile,
  type RenderOptions,
} from './types.js';

/** Keys from RenderOptions forwarded to the client props payload. */
const PROP_OPTION_KEYS = RESERVED_PARAMS.filter(
  (key): key is 'format' | 'height' | 'animation' => key !== 'template',
);

// Kept mutable here so profile modules can register themselves in later tasks;
// external consumers see only the readonly view.
const registry: Profile[] = [];
export const profiles: readonly Profile[] = registry;

function shellProps(
  values: Record<string, string>,
  options: RenderOptions | undefined,
): Record<string, string> {
  if (!options) return values;
  const props: Record<string, string> = { ...values };
  for (const key of PROP_OPTION_KEYS) {
    const value = options[key];
    if (value !== undefined) props[key] = value;
  }
  return props;
}

registry.push({
  ...mglarouteBadgeManifest,
  render: (values, options) =>
    renderShell({
      title: 'MGLARoute Frame Badge',
      css: mglarouteCss,
      script: mglarouteScript,
      props: shellProps(values, options),
      bodyColor: values.textColor,
    }),
});

registry.push({
  ...garrisonCatBadgeManifest,
  render: (values, options) =>
    renderShell({
      title: 'Hermit Badges Badge',
      css: garrisonCss,
      script: garrisonScript,
      props: shellProps(values, options),
      bodyColor: values.textColor,
    }),
});

registry.push({
  ...washingMachineBadgeManifest,
  render: (values, options) =>
    renderShell({
      title: 'Washing Machine Badge',
      css: washingMachineCss,
      script: washingMachineScript,
      props: shellProps(values, options),
      bodyColor: values.textColor,
    }),
});

registry.push({
  ...crabBadgeManifest,
  render: (values, options) =>
    renderShell({
      title: 'Crab Frame Badge',
      css: crabBadgeCss,
      script: crabBadgeScript,
      props: shellProps(values, options),
      bodyColor: values.textColor,
    }),
});

registry.push({
  ...dnaBadgeManifest,
  render: (values, options) =>
    renderShell({
      title: 'DNA Badge',
      css: dnaBadgeCss,
      script: dnaBadgeScript,
      props: shellProps(values, options),
      bodyColor: values.textColor,
    }),
});

registry.push({
  ...berserkBadgeManifest,
  render: (values, options) =>
    renderShell({
      title: 'Berserk Frame Badge',
      css: berserkBadgeCss,
      script: berserkBadgeScript,
      props: shellProps(values, options),
      bodyColor: values.textColor,
    }),
});

// Test-only profile, registered only when the e2e suite asks for it. Production
// builds and dev servers never expose it. Read via dynamic key so esbuild does
// not inline the value at bundle time.
const e2eFlag = 'BADGES_E2E_FIXTURE';
if (process.env[e2eFlag] === '1') {
  registry.push({
    ...e2eFixtureManifest,
    render: (values, options) =>
      renderShell({
        title: 'E2E Fixture Badge',
        css: e2eFixtureCss,
        script: e2eFixtureScript,
        props: shellProps(values, options),
        bodyColor: values.textColor,
      }),
  });
}

export function getProfile(id: string): Profile | undefined {
  return profiles.find((profile) => profile.id === id);
}

export function renderProfile(
  id: string,
  values: Record<string, string>,
  options?: RenderOptions,
): string {
  const profile = getProfile(id);
  if (!profile) throw new Error(`Unknown profile "${id}"`);
  return profile.render(values, options);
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
  ProfilePreset,
  RenderOptions,
  ResizeKernel,
  SelectOption,
  TemplateVariable,
  TemplateVariableType,
} from './types.js';
