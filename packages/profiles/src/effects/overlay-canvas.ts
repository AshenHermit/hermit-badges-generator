/**
 * Overlay-canvas plumbing for profiles that own their own painting loop.
 *
 * Some profiles (e.g. garrison-cat-badge) animate with plain 2D canvas code
 * rather than the shared shader controller. They still need the same things the
 * controller gives everyone else: a canvas pinned over the badge and a stable
 * `setBadgeTime` hook that starts working as soon as the module boots. This
 * module provides exactly that, with no PIXI and no shaders.
 */

/** Axis-aligned rectangle used to place the overlay. */
type OverlayRect = { left: number; top: number; width: number; height: number };

/** Handle returned by {@link requestOverlayCanvas}. */
export type OverlayCanvas = {
  /** The canvas pinned over the badge; draw on its 2D context. */
  canvas: HTMLCanvasElement;
  /** Element the canvas is pinned to. */
  target: HTMLElement;
  /** Re-pin the canvas if the badge moved or resized. */
  sync(): void;
  /** Remove the canvas from the DOM. */
  dispose(): void;
};

function rectOf(element: Element): OverlayRect {
  const box = element.getBoundingClientRect();
  return {
    left: box.left + window.scrollX,
    top: box.top + window.scrollY,
    width: box.width,
    height: box.height,
  };
}

/**
 * Pin a transparent, absolutely positioned canvas directly over `target`,
 * sized in CSS pixels (a 2D context scales by devicePixelRatio separately).
 *
 * The canvas is appended inside `target` so that screenshots of `target` (e.g.
 * the host's `.github-badge` raster for GIF export) capture the overlay.
 * `target` must establish a positioning context (`position: relative`).
 */
export function requestOverlayCanvas(target: HTMLElement): OverlayCanvas {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('overlay canvas: 2d context unavailable');
  Object.assign(canvas.style, {
    position: 'absolute',
    pointerEvents: 'none',
  } satisfies Partial<CSSStyleDeclaration>);
  canvas.dataset.badgeOverlay = 'true';

  const sync = (): void => {
    const rect = rectOf(target);
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.max(1, Math.round(rect.width * dpr));
    canvas.height = Math.max(1, Math.round(rect.height * dpr));
    // target is position: relative, so absolutely positioned children are laid
    // out from its padding-box edge. Offset by negative padding so the canvas
    // covers the full border box that screenshot() captures.
    const style = window.getComputedStyle(target);
    const pl = parseFloat(style.paddingLeft) || 0;
    const pt = parseFloat(style.paddingTop) || 0;
    Object.assign(canvas.style, {
      left: `-${pl}px`,
      top: `-${pt}px`,
      width: `${rect.width}px`,
      height: `${rect.height}px`,
    });
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };

  sync();
  target.appendChild(canvas);
  window.addEventListener('resize', sync);

  return {
    canvas,
    target,
    sync,
    dispose() {
      window.removeEventListener('resize', sync);
      canvas.remove();
    },
  };
}
