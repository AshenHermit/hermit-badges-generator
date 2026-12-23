import * as React from 'react';
import { BadgeContentInsert, BadgeFrame, BadgePart } from '../../client/BadgeFrame.js';
import { markBadgeDone, useBadgeRuntime } from '../../client/use-badge-runtime.js';
import { useCssEffect } from '../../client/use-css-effect.js';
import type { Values } from '../../define-profile.js';
import {
  FRAME_COUNT,
  applyFrameData,
  loadSpriteFrames,
  spriteFrameIndex,
  type FrameData,
} from './frame-data.js';
import { manifest } from './manifest.js';
import { getRecolorFilter } from '../../client/recolor-image.ts';
import { DEFAULT_COLOR } from './data.ts';

export type BadgeProps = Values<typeof manifest>;

const FPS = manifest.animations?.find((animation) => animation.slug === 'idle')?.fps ?? 24;

export default function Badge(props: BadgeProps) {
  useBadgeRuntime();
  const rootRef = React.useRef<HTMLDivElement>(null);
  const textRef = React.useRef<HTMLSpanElement>(null);
  const framesRef = React.useRef<FrameData[] | null>(null);
  const frameIndexRef = React.useRef(0);

  useCssEffect({
    targetRef: rootRef,
    onFrame: (timeSeconds) => {
      const root = rootRef.current;
      if (!root) return;
      const index = spriteFrameIndex(timeSeconds * 1000, FPS, FRAME_COUNT);
      frameIndexRef.current = index;
      const frames = framesRef.current;
      if (!frames || frames.length === 0) return;
      applyFrameData(root, frames[index % frames.length]);
    },
  });

  React.useEffect(() => {
    let cancelled = false;
    loadSpriteFrames()
      .then((frames) => {
        if (cancelled) return;
        framesRef.current = frames;
        const root = rootRef.current;
        if (root && frames.length > 0) {
          applyFrameData(root, frames[frameIndexRef.current % frames.length]);
        }
        markBadgeDone();
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        console.warn('dna badge: sprite frames failed', error);
        markBadgeDone();
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const recolorFilter = React.useMemo(() => getRecolorFilter(DEFAULT_COLOR, props.color), [props.color])

  return (
    <>
      {
        props.gradient != "none" &&
      <svg width="0" height="0" style={{ "position": "absolute" }} aria-hidden="true">
        <filter id="tint" x="0" y="0" width="100%" height="100%"
                color-interpolation-filters="sRGB">
          <feImage result="grad" preserveAspectRatio="none"
            href="data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 1 1' preserveAspectRatio='none'><linearGradient id='g'><stop offset='0' stop-color='%23fcf3c4'/><stop offset='0.5' stop-color='%23f962a0'/><stop offset='1' stop-color='%23aa96f9'/></linearGradient><rect width='1' height='1' fill='url(%23g)'/></svg>"/>

          <feColorMatrix in="SourceGraphic" result="opaque" type="matrix"
            values="1 0 0 0 0
                    0 1 0 0 0
                    0 0 1 0 0
                    0 0 0 0 1"/>

          <feBlend in="grad" in2="opaque" mode="color" result="blended"/>

          <feComposite in="blended" in2="SourceAlpha" operator="in"/>
        </filter>
      </svg>
      }
      <BadgeFrame ref={rootRef} style={{ ...(props.gradient != "none" ? { "filter": "url(#tint)" } : {})}}>
        <div className='full-rect texture-rect back' style={{"opacity": props.opacity, ...({ '--frame-data': `var(--frame-data-back)` }), filter: recolorFilter} as React.CSSProperties}></div>
        <div className='full-rect texture-rect front' style={{"opacity": props.opacity, ...({ '--frame-data': `var(--frame-data-front)` }), filter: recolorFilter} as React.CSSProperties}></div>
        <div className='text relative'>
          <div className='relative'>
            <BadgeContentInsert>{props.text}</BadgeContentInsert>
          </div>
        </div>
      </BadgeFrame>
    </>
  );
}
