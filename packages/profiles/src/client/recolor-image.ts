/**
 * Jimp image helpers shared by profiles that rasterize badge frames.
 *
 * The Jimp/Color constructors are injected by the caller (loaded lazily from
 * the shared browser-libs chunk) so these functions stay pure and testable.
 */

import type { Color, Jimp } from '../browser-libs.js';

export type FrameRect = { x: number; y: number; width: number; height: number };

type JimpImage = Awaited<ReturnType<typeof Jimp.read>>;
type ColorConstructor = typeof Color;

/** Recolour a Jimp image from one HSL color to another, in place. */
export function recolorJimp(
  image: JimpImage,
  from: string,
  to: string,
  Color: ColorConstructor,
): JimpImage {
  const current = new Color(from).to('hsl').coords as number[];
  const target = new Color(to).to('hsl').coords as number[];

  let hue = target[0] - current[0];
  if (hue > 180) hue -= 360;
  if (hue < -180) hue += 360;

  const saturation = target[1] - current[1];
  const lightness = target[2] - current[2];

  type ColorOp = Parameters<JimpImage['color']>[0][number];
  const operations: ColorOp[] = [
    { apply: 'hue', params: [hue] },
  ];
  if (saturation > 0) operations.push({ apply: 'saturate', params: [saturation] });
  else if (saturation < 0) operations.push({ apply: 'desaturate', params: [-saturation] });
  if (lightness > 0) operations.push({ apply: 'lighten', params: [lightness] });
  else if (lightness < 0) operations.push({ apply: 'darken', params: [-lightness] });

  image.color(operations);
  return image;
}

/** Crop a Jimp image to a rect and return it as a PNG data URL. */
export async function cropToPngDataUrl(image: JimpImage, rect: FrameRect): Promise<string> {
  const part = image.clone().crop({ x: rect.x, y: rect.y, w: rect.width, h: rect.height });
  const base64 = await part.getBase64('image/png');
  return base64.startsWith('data:') ? base64 : `data:image/png;base64,${base64}`;
}
