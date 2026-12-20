/** CSS frame helpers for the crab badge's animated border images. */

export const CRAB_FRAME_COUNT = 50;
export const CRAB_FRAME_WIDTH = 480;
export const CRAB_FRAME_HEIGHT = 198;
export const CRAB_FRAME_HALF_WIDTH = CRAB_FRAME_WIDTH / 2;
export const CRAB_SPRITE_URL = './frame_1/sprite.png';

export type FrameData = { left: string; right: string };

/** Wrap a PNG data URL for use as a CSS `url()`. */
export function frameCssValue(dataUrl: string): string {
  return `url("${dataUrl}")`;
}

/** Write the current left/right GIF frame images onto the badge root. */
export function applyFrameData(root: HTMLElement, frames: FrameData): void {
  root.style.setProperty('--frame-data-left', frameCssValue(frames.left));
  root.style.setProperty('--frame-data-right', frameCssValue(frames.right));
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
  const image = await loadImage(CRAB_SPRITE_URL);
  const canvas = document.createElement('canvas');
  canvas.width = CRAB_FRAME_HALF_WIDTH;
  canvas.height = CRAB_FRAME_HEIGHT;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('2D canvas context is unavailable');

  const frames: FrameData[] = [];
  for (let index = 0; index < CRAB_FRAME_COUNT; index += 1) {
    const sourceY = index * CRAB_FRAME_HEIGHT;
    context.clearRect(0, 0, CRAB_FRAME_HALF_WIDTH, CRAB_FRAME_HEIGHT);
    context.drawImage(
      image,
      0,
      sourceY,
      CRAB_FRAME_HALF_WIDTH,
      CRAB_FRAME_HEIGHT,
      0,
      0,
      CRAB_FRAME_HALF_WIDTH,
      CRAB_FRAME_HEIGHT,
    );
    const left = canvas.toDataURL('image/png');
    context.clearRect(0, 0, CRAB_FRAME_HALF_WIDTH, CRAB_FRAME_HEIGHT);
    context.drawImage(
      image,
      CRAB_FRAME_HALF_WIDTH,
      sourceY,
      CRAB_FRAME_HALF_WIDTH,
      CRAB_FRAME_HEIGHT,
      0,
      0,
      CRAB_FRAME_HALF_WIDTH,
      CRAB_FRAME_HEIGHT,
    );
    const right = canvas.toDataURL('image/png');
    frames.push({ left, right });
  }
  return frames;
}
