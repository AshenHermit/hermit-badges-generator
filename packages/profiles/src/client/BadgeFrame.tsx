/** Shared markup primitives for profile badge frames. */

import * as React from 'react';
import type { CSSProperties } from 'react';

export type BadgeFrameProps = {
  children: React.ReactNode;
  ref?: React.Ref<HTMLDivElement>;
  className?: string;
};

/** Root element every badge renders; CSS keys off `.github-badge`. */
export function BadgeFrame({
  children,
  ref,
  className,
}: BadgeFrameProps): React.ReactElement {
  return (
    <div ref={ref} className={className ? `github-badge ${className}` : 'github-badge'}>
      {children}
    </div>
  );
}

export type BadgePartProps = {
  side: 'left' | 'right';
  frameVar?: string;
  children: React.ReactNode;
  style?: Record<string, any>;
};

/** One text half of a badge, bound to its CSS frame data variable. */
export function BadgePart({ side, children, style, frameVar}: BadgePartProps): React.ReactElement {
  return (
    <div
      className={`badge-${side}-part`}
      style={{ ...(frameVar ? { '--frame-data': `var(${frameVar})` } : {}), ...style} as CSSProperties}
    >
      {children}
    </div>
  );
}
