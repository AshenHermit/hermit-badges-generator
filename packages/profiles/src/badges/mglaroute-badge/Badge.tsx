import * as React from 'react';
import { BadgeContentInsert, BadgeFrame, BadgePart } from '../../client/BadgeFrame.js';
import { markBadgeDone, useBadgeRuntime } from '../../client/use-badge-runtime.js';
import { useCssEffect } from '../../client/use-css-effect.js';
import type { Values } from '../../define-profile.js';
import { frameCalls } from './data.js';
import { manifest } from './manifest.js';

export type BadgeProps = Values<typeof manifest>;

/** Apply initial hue rotation for static renders. */
export function initialHue(hueShift: number): void {
  const shift = typeof hueShift === 'number' ? hueShift : Number(hueShift);
  if (Number.isFinite(shift) && shift !== 0) {
    const badge = document.querySelector('.github-badge');
    if (badge instanceof HTMLElement) {
      badge.style.filter = `hue-rotate(${shift}deg)`;
    }
  }
}

export default function Badge(props: BadgeProps) {
  useBadgeRuntime();
  const frameRef = React.useRef<HTMLDivElement>(null);
  const shift = Number(props.hueShift ?? 0) || 0;

  useCssEffect({
    targetRef: frameRef,
    applyInitial: () => initialHue(shift),
    onFrame(timeSeconds, target) {
      target.style.filter = `hue-rotate(${(timeSeconds / 2) * 360 + shift}deg)`;
    },
  });

  React.useEffect(() => {
    frameCalls({
      border: props.borderColor,
      leftBg: props.leftBgColor,
      rightBg: props.rightBgColor,
    });
    document.getAnimations().forEach((animation) => animation.pause());
    markBadgeDone();
  }, []); // Colors are fixed for the lifetime of a generated badge.

  return (
    <BadgeFrame ref={frameRef}>
      <BadgePart side="left" frameVar="--left-frame-data">
        <BadgeContentInsert>{props.left}</BadgeContentInsert>
      </BadgePart>
      <BadgePart side="right" frameVar="--right-frame-data">
        <BadgeContentInsert>{props.right}</BadgeContentInsert>
      </BadgePart>
    </BadgeFrame>
  );
}
