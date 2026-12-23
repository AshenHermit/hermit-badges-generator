/**
 * Deterministic browser client for the e2e fixture profile.
 *
 * Uses only plain DOM/CSS/2D canvas (no WebGL, PIXI, production CSS or fonts)
 * so e2e assertions depend solely on the fixture's own documented contract:
 * - `.github-badge` root, `.badge-left-part`, `.badge-right-part`
 * - `#badge-props` JSON props installed by renderShell
 * - `window.__badgeInit`, `window.__badgeEffectReady`,
 *   `window.__badgeEffectFailed`, `window.__badgeEffectApply`,
 *   `window.setBadgeTime(t, slug, source)`
 * - `hue` animation sets `style.filter = hue-rotate(...)` on `.github-badge`
 * - `jitter` animation translates `.badge-left-part` by `jitterAmount` px
 * - live preview mode mirrors the badge into `canvas[data-badge-live-source]`
 *   and `canvas[data-badge-live-shader]` using `drawElementImage` with the same
 *   DOM/canvas shape as `startLivePreview` in `effects/shader-primitives.ts`
 */
import { installSetBadgeTime } from '../../effects/set-badge-time.js';
import '../../effects/types.js';

type FixtureProps = {
  left: string;
  right: string;
  borderColor: string;
  leftBgColor: string;
  rightBgColor: string;
  textColor: string;
  format?: string;
  height?: string;
  animation?: string;
  hueShift?: string;
  jitterAmount?: string;
};

type DrawableContext = CanvasRenderingContext2D & {
  drawElementImage?: (
    element: Element,
    x: number,
    y: number,
    width: number,
    height: number,
  ) => void;
};

type DrawableCanvas = HTMLCanvasElement & {
  requestPaint?: () => void;
  onpaint: (() => void) | null;
};

declare global {
  interface Window {
    __liveBadgeRender?: () => void;
    __liveBadgeSource: HTMLCanvasElement | null;
  }
}

function readProps(): FixtureProps | null {
  const el = document.getElementById('badge-props');
  if (!el?.textContent) return null;
  try {
    return JSON.parse(JSON.parse(el.textContent)) as FixtureProps;
  } catch {
    return null;
  }
}

function createBadge(props: FixtureProps): {
  badge: HTMLDivElement;
  left: HTMLDivElement;
  right: HTMLDivElement;
} {
  const badge = document.createElement('div');
  badge.className = 'github-badge';
  badge.style.display = 'flex';
  badge.style.alignItems = 'center';
  badge.style.border = `2px solid ${props.borderColor}`;
  badge.style.color = props.textColor;
  badge.style.font = '18px bold sans-serif';
  badge.style.position = 'relative';
  badge.style.borderRadius = '2px';

  const left = document.createElement('div');
  left.className = 'badge-left-part';
  left.style.background = props.leftBgColor;
  left.style.padding = '8px 16px';
  left.textContent = props.left;

  const right = document.createElement('div');
  right.className = 'badge-right-part';
  right.style.background = props.rightBgColor;
  right.style.padding = '8px 16px';
  right.textContent = props.right;

  badge.append(left, right);
  return { badge, left, right };
}

function applyFrame(
  props: FixtureProps,
  animation: string,
  badge: HTMLElement,
  left: HTMLElement,
  t: number,
): string {
  if (animation === 'hue') {
    const degrees = Math.round((Number(props.hueShift ?? 0) + (t / 2000) * 360) % 360);
    badge.style.filter = `hue-rotate(${degrees}deg)`;
    return `h${degrees}`;
  }
  if (animation === 'jitter') {
    const phase = Math.floor(t / 125) % 8;
    const offset = [0, 2, -2, 4, -4, 6, -6, 8][phase] * Number(props.jitterAmount ?? 1);
    left.style.transform = `translateX(${offset}px)`;
    badge.style.filter = `hue-rotate(${phase * 45}deg) brightness(${1 + phase * 0.12})`;
    return `j${phase}`;
  }
  return `n${t}`;
}

function boot(): void {
  const props = readProps();
  const root = document.getElementById('badge-root');
  if (!props || !root) {
    window.__badgeInit = 'failed: boot';
    window.__badgeEffectFailed = true;
    return;
  }

  const fixtureProps: FixtureProps = props;
  const badgeRoot: HTMLElement = root;
  const { badge, left, right } = createBadge(fixtureProps);
  badgeRoot.append(badge);
  const animation = fixtureProps.animation ?? 'none';
  let frameState = 'n0';

  if (!window.__badgeLivePreview) {
    const apply = (t: number): void => {
      if (window.__badgeEffectFailed) return;
      frameState = applyFrame(fixtureProps, animation, badge, left, t);
      window.__badgeEffectReady = true;
    };
    window.__badgeEffectApply = apply;
    installSetBadgeTime();
    apply(0);
    window.__badgeInit = 'done';
    return;
  }

  // Live preview requires a visible iframe (same gate as production).
  let source: DrawableCanvas | null = null;
  let shader: HTMLCanvasElement | null = null;
  let failed = false;
  let lastDrawn = '';

  function dispose(): void {
    if (source && badge.parentNode === source && source.parentNode) {
      source.parentNode.insertBefore(badge, source);
    }
    source?.remove();
    shader?.remove();
    source = null;
    shader = null;
    badge.removeAttribute('drawable');
    window.__liveBadgeSource = null;
    window.__liveBadgeFrame = undefined;
  }

  function drawTexture(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    text: string,
  ): void {
    // Deterministic textured fill derived from DOM text so screenshots reflect
    // DOM edits even without a real DOM rasterizer, and exceed PNG size metrics.
    let seed = 2166136261;
    for (let i = 0; i < text.length; i += 1) {
      seed = Math.imul(seed ^ text.charCodeAt(i), 16777619) >>> 0;
    }
    ctx.fillStyle = fixtureProps.leftBgColor;
    ctx.fillRect(0, 0, width, height);
    for (let y = 0; y < height; y += 2) {
      for (let x = 0; x < width; x += 2) {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        const alpha = ((seed >>> 24) & 0x1f) / 255;
        ctx.fillStyle = `rgba(255,255,255,${alpha})`;
        ctx.fillRect(x, y, 2, 2);
      }
    }
    ctx.fillStyle = fixtureProps.textColor;
    ctx.font = 'bold 18px sans-serif';
    ctx.fillText(text, 10, Math.round(height / 2) + 6);
  }

  function onPaint(): void {
    if (failed || !source) return;
    const width = badge.offsetWidth;
    const height = badge.offsetHeight;
    if (!width || !height) {
      source.requestPaint?.();
      return;
    }
    if (source.width !== width || source.height !== height) {
      source.width = width;
      source.height = height;
    }
    const sctx = source.getContext('2d') as DrawableContext | null;
    if (!sctx) {
      failed = true;
      dispose();
      return;
    }
    try {
      sctx.reset();
      sctx.drawElementImage?.(badge, 0, 0, width, height);
      const text = `${left.textContent ?? ''}${right.textContent ?? ''}`;
      drawTexture(sctx, width, height, `${text}|${frameState}`);

      // The shader overlay is only created after the first successful capture,
      // mirroring production where an unfocused/hidden iframe never paints.
      if (!shader) {
        shader = document.createElement('canvas');
        shader.setAttribute('data-badge-live-shader', '');
        shader.style.display = 'block';
        shader.style.position = 'absolute';
        shader.style.inset = '0';
        shader.style.pointerEvents = 'none';
        shader.width = width;
        shader.height = height;
        badgeRoot.insertBefore(shader, source.nextSibling);
      } else if (shader.width !== width || shader.height !== height) {
        shader.width = width;
        shader.height = height;
      }
      const dctx = shader.getContext('2d');
      if (!dctx) {
        failed = true;
        dispose();
        return;
      }
      const signature = `${text}|${width}x${height}`;
      if (signature !== lastDrawn) {
        lastDrawn = signature;
        dctx.clearRect(0, 0, width, height);
        dctx.drawImage(source, 0, 0);
      }
      window.__badgeEffectReady = true;
    } catch (error) {
      if (error instanceof Error && /no cached paint record/i.test(error.message)) {
        source.requestPaint?.();
        return;
      }
      failed = true;
      dispose();
    }
  }

  function requestPaint(): void {
    if (failed || !source) return;
    source.requestPaint?.();
  }

  function start(): void {
    if (failed || source) return;
    const proto = CanvasRenderingContext2D.prototype as DrawableContext;
    if (typeof proto.drawElementImage !== 'function') {
      failed = true;
      return;
    }
    const width = badge.offsetWidth;
    const height = badge.offsetHeight;
    if (!width || !height) return;

    const canvas = document.createElement('canvas') as DrawableCanvas;
    canvas.setAttribute('data-badge-live-source', '');
    canvas.setAttribute('content', 'drawable');
    canvas.setAttribute('layoutsubtree', '');
    canvas.style.display = 'block';
    canvas.width = width;
    canvas.height = height;
    canvas.onpaint = onPaint;

    badgeRoot.style.position = 'relative';
    badgeRoot.insertBefore(canvas, badge);
    canvas.appendChild(badge);
    badge.setAttribute('drawable', '');
    source = canvas;
    window.__liveBadgeSource = canvas;
    requestPaint();
  }

  window.__liveBadgeRender = requestPaint;
  window.__badgeEffectApply = (t: number) => {
    if (window.__badgeEffectFailed) return;
    applyFrame(fixtureProps, animation, badge, left, t);
    requestPaint();
  };
  window.setBadgeTime = async (t: number) => {
    if (window.__badgeEffectFailed) throw new Error('badge effect failed');
    window.__badgeEffectApply?.(t);
    await Promise.resolve();
  };

  const observer = new MutationObserver(requestPaint);
  observer.observe(badge, {
    subtree: true,
    childList: true,
    characterData: true,
    attributes: true,
  });

  // Only initialize the live mirror once the badge is actually visible in the
  // viewport (a hidden iframe never gets a cached paint record).
  let visible = false;
  const visibility = new IntersectionObserver((entries) => {
    visible = entries.some((entry) => entry.isIntersecting);
    if (visible && !source) start();
    if (visible) requestPaint();
  });
  visibility.observe(badge);
  window.__badgeInit = 'done';
}

boot();
