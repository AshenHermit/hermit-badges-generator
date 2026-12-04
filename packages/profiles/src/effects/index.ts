/**
 * Public surface of the shared, effect-agnostic shader post-processing library.
 *
 * Profiles use these tools to add their own shader effects: page prep, an
 * effect controller, the host `setBadgeTime` hook, and SSR helpers.
 */

import './types.js';

export { prepareEffectPage } from './prepare-page.js';
export {
  startShaderEffect,
  type ShaderEffectConfig,
  type ShaderEffectHandle,
} from './effect-controller.js';
export {
  startCssEffect,
  type CssEffectConfig,
  type CssEffectHandle,
} from './css-controller.js';
export {
  registerFrameSource,
  unregisterFrameSource,
  type FrameSource,
} from './registry.js';
export { installSetBadgeTime } from './set-badge-time.js';
export {
  EffectPageSetup,
  EffectStyle,
  type EffectPageSetupProps,
  type EffectStyleProps,
} from './EffectSetup.js';
export {
  createShaderApp,
  createShaderFilter,
  startLivePreview,
  defaultVertex,
  defaultFragment,
  hueRotationShader,
  hueRotationMatrix,
} from './shader-primitives.js';
export type { ShaderUniformValue } from './shader-primitives.js';
export { requestOverlayCanvas } from './overlay-canvas.js';
export {
  PostProcessContainer,
  type PostProcessContainerProps,
} from './PostProcessContainer.js';
