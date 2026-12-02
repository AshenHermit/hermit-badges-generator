/**
 * Installs the public `window.setBadgeTime(t, slug, sourceDataUrl)` host hook.
 *
 * Effect-agnostic: the slug is treated as an opaque label and does not change
 * behaviour. The hook forwards the animation time to the active effect, and
 * optionally decodes a caller-supplied PNG data URL into the live source canvas
 * before applying.
 */

import './types.js';

/** Decode a data URL into the live source canvas, scaled to its size. */
async function drawSource(url: string, canvas: HTMLCanvasElement): Promise<void> {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const image = new Image();
  image.src = url;
  await image.decode();
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
}

/** Install the generic badge-time host hook. */
export function installSetBadgeTime(): void {
  window.setBadgeTime = async function setBadgeTime(
    t: number,
    _slug: string,
    sourceDataUrl?: string,
  ): Promise<void> {
    if (window.__badgeEffectFailed) {
      throw new Error('badge effect failed');
    }

    const source = window.__liveBadgeSource;
    if (sourceDataUrl && source) {
      try {
        await drawSource(sourceDataUrl, source);
      } catch (error) {
        window.__badgeEffectFailed = true;
        window.__badgeEffectApply = null;
        throw error instanceof Error ? error : new Error(String(error));
      }
    }

    window.__badgeEffectApply?.(t);
  };
}
