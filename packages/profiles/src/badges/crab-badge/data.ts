/** Shared constants and crop rectangles for the crab badge. */

import type { FrameRect } from '../../client/recolor-image.js';

/** Default frame outline color used by the crab profile. */
export const DEFAULT_COLOR = '#D0835D';

/** Texture division factor for responsive sizing. */
export const TEXTURES_DIVISION = 4;

/** Left/right frame crop rectangles, in source-image pixels. */
export const FRAME_RECTS: { left: FrameRect; right: FrameRect } = {
  left: {
    x: 0,
    y: 0,
    width: 629 / TEXTURES_DIVISION,
    height: 422 / TEXTURES_DIVISION,
  },
  right: {
    x: 629 / TEXTURES_DIVISION,
    y: 0,
    width: 651 / TEXTURES_DIVISION,
    height: 422 / TEXTURES_DIVISION,
  },
};
