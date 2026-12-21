import * as React from 'react';
import { BadgeFrame, BadgePart } from '../client/BadgeFrame.js';
import { markBadgeDone, useBadgeRuntime } from '../client/use-badge-runtime.js';
import { useCssEffect } from '../client/use-css-effect.js';
import type { Values } from '../define-profile.js';
import {
  FRAME_COUNT,
  applyFrameData,
  loadSpriteFrames,
  spriteFrameIndex,
  type FrameData,
} from './frame-data.js';
import { manifest } from './manifest.js';
import { getRecolorFilter } from '../client/recolor-image.ts';
import { DEFAULT_COLOR } from './data.ts';

export type BadgeProps = Values<typeof manifest>;

const FPS = manifest.animations?.find((animation) => animation.slug === 'idle')?.fps ?? 24;

export default function Badge(props: BadgeProps) {
  useBadgeRuntime();
  const rootRef = React.useRef<HTMLDivElement>(null);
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
    <BadgeFrame ref={rootRef}>
      <div className='texture-rect back' style={{ ...({ '--frame-data': `var(--frame-data-back)` }), filter: recolorFilter} as React.CSSProperties}>

      </div>
      <div className='texture-rect front' style={{ ...({ '--frame-data': `var(--frame-data-front)` }), filter: recolorFilter} as React.CSSProperties}>

      </div>
      <div className='text'>
        {props.text}
      </div>
    </BadgeFrame>
  );
}
