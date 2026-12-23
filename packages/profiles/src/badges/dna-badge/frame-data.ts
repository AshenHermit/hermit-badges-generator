/** CSS frame helpers for the crab badge's animated border images. */

export const FRAME_COUNT = 48;
export const FRAME_WIDTH = 384;
export const FRAME_HEIGHT = 184;
export const FRONT_SPRITE_URL = './frames/front-sprite.png';
export const BACK_SPRITE_URL = './frames/back-sprite.png';

export type FrameData = { front: string; back: string };

/** Wrap a PNG data URL for use as a CSS `url()`. */
export function frameCssValue(dataUrl: string): string {
  return `url("${dataUrl}")`;
}

/** Write the current left/right GIF frame images onto the badge root. */
export function applyFrameData(root: HTMLElement, frames: FrameData): void {
  root.style.setProperty('--frame-data-front', frameCssValue(frames.front));
  root.style.setProperty('--frame-data-back', frameCssValue(frames.back));
}

/** Select the authored frame for a time in an fps-timed animation. */
export function spriteFrameIndex(
  timeMs: number,
  fps: number,
  frameCount: number,
): number {
  if (!Number.isFinite(timeMs) || timeMs < 0) return 0;
  if (!Number.isFinite(fps) || fps <= 0) return 0;
  if (!Number.isInteger(frameCount) || frameCount <= 0) return 0;
  return Math.floor(timeMs / (1000 / fps)) % frameCount;
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error(`Failed to load ${src}`));
    image.src = src;
  });
}

/** Crop every sprite frame into the two border-image sources used by CSS. */
export async function loadSpriteFrames(): Promise<FrameData[]> {
  const image_front = await loadImage(FRONT_SPRITE_URL);
  const image_back = await loadImage(BACK_SPRITE_URL);
  const canvas = document.createElement('canvas');
  canvas.width = FRAME_WIDTH;
  canvas.height = FRAME_HEIGHT;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('2D canvas context is unavailable');

  const frames: FrameData[] = [];
  for (let index = 0; index < FRAME_COUNT; index += 1) {
    const sourceY = index * FRAME_HEIGHT;
    context.clearRect(0, 0, FRAME_WIDTH, FRAME_HEIGHT);
    context.drawImage(
      image_front,
      0,
      sourceY,
      FRAME_WIDTH,
      FRAME_HEIGHT,
      0,
      0,
      FRAME_WIDTH,
      FRAME_HEIGHT,
    );
    const front = canvas.toDataURL('image/png');
    context.clearRect(0, 0, FRAME_WIDTH, FRAME_HEIGHT);
    context.drawImage(
      image_back,
      0,
      sourceY,
      FRAME_WIDTH,
      FRAME_HEIGHT,
      0,
      0,
      FRAME_WIDTH,
      FRAME_HEIGHT,
    );
    const back = canvas.toDataURL('image/png');
    frames.push({ front, back });
  }
  return frames;
}
