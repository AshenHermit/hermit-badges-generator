/** Shared markup primitives for profile badge frames. */

import * as React from 'react';
import type { CSSProperties } from 'react';

export type BadgeFrameProps = {
  children: React.ReactNode;
  ref?: React.Ref<HTMLDivElement>;
  className?: string;
  style?: Record<string, any>;
};

/** Root element every badge renders; CSS keys off `.github-badge`. */
export function BadgeFrame({
  children,
  ref,
  className,
  style,
}: BadgeFrameProps): React.ReactElement {
  if (!className) className = "";
  return (
    <div ref={ref} className={`github-badge ${className}`} style={style}>
      {children}
    </div>
  );
}

export type BadgePartProps = {
  side: string;
  frameVar?: string;
  children: React.ReactNode;
  style?: Record<string, any>;
  className?: string;
};

/** One text half of a badge, bound to its CSS frame data variable. */
export function BadgePart({ side, children, style, frameVar, className}: BadgePartProps): React.ReactElement {
  if (!className) className = "";
  return (
    <div
      className={`badge-${side}-part ${className}`}
      style={{ ...(frameVar ? { '--frame-data': `var(${frameVar})` } : {}), ...style} as CSSProperties}
    >
      {children}
    </div>
  );
}


export type BadgeContentInsertProps = {
  children: string;
  style?: Record<string, any>;
  className?: string;
};

/** One text half of a badge, bound to its CSS frame data variable. */
export function BadgeContentInsert({ children, style, className}: BadgeContentInsertProps): React.ReactElement {
  if (!className) className = "";
  return (
    <div
      className={`flex items-center gap-2 whitespace-nowrap ${className}`}
      style={{...style} as CSSProperties}
      dangerouslySetInnerHTML={{ __html: children }}>

    </div>
  );
}
