/**
 * PostProcessContainer — React wrapper for shader post-processing of child DOM
 * elements.
 *
 * Usage:
 *
 *   <PostProcessContainer
 *     ref={containerRef}
 *     vertexShaderText={vertexShaderText}
 *     fragmentShaderText={fragmentShaderText}
 *   >
 *     <div className="github-badge"> ... </div>
 *   </PostProcessContainer>
 *
 * The container mounts a PIXI shader overlay over its first child element and
 * drives it via the shared `window.setBadgeTime` host hook. The shader texture
 * is the child element itself (live-preview via drawElementImage) or a
 * host-supplied PNG (generate mode).
 */

import * as React from 'react';
import { startShaderEffect, type ShaderEffectHandle } from './effect-controller.js';
import type { ShaderUniformValue } from './shader-primitives.js';

export type PostProcessContainerProps = {
  /** Optional ref to receive the container element. */
  ref?: React.Ref<HTMLDivElement>;
  /** GLSL vertex shader source for the post-processing filter. */
  vertexShaderText: string;
  /** GLSL fragment shader source for the post-processing filter. */
  fragmentShaderText: string;
  /** Badge children to post-process. */
  children: React.ReactNode;
  /** Optional initial uniforms merged with per-frame updates. */
  uniforms?: Record<string, ShaderUniformValue>;
  /** Name of the PIXI v8 uniform resource group (defaults to `effectUniforms`). */
  uniformGroupName?: string;
};

export function PostProcessContainer({
  ref,
  vertexShaderText,
  fragmentShaderText,
  children,
  uniforms: initialUniforms,
  uniformGroupName,
}: PostProcessContainerProps): React.ReactElement {
  const containerRef = React.useRef<HTMLDivElement | null>(null);
  const effectRef = React.useRef<ShaderEffectHandle | null>(null);
  const uniformsRef = React.useRef<Record<string, ShaderUniformValue>>({});

  React.useImperativeHandle(ref, () => containerRef.current!);

  // Store initial uniforms in a ref so the effect doesn't re-run on object
  // identity changes. Per-frame `uTime` is updated via onFrame.
  uniformsRef.current = { uTime: 0, ...initialUniforms };

  React.useEffect(() => {
    const container = containerRef.current;
    if (!container) return undefined;

    // The target is the first element child of the container (the badge).
    const target = container.firstElementChild as HTMLElement | null;
    if (!target) return undefined;

    const handle = startShaderEffect({
      target,
      vertex: vertexShaderText,
      fragment: fragmentShaderText,
      uniforms: { ...uniformsRef.current },
      uniformGroupName,
      livePreview: typeof window !== 'undefined' && window.__badgeLivePreview === true,
      onFrame: (_timeSeconds, u) => {
        u.uTime = _timeSeconds;
      },
    });

    effectRef.current = handle;

    return () => {
      handle.destroy();
      effectRef.current = null;
    };
  }, [vertexShaderText, fragmentShaderText, uniformGroupName]);

  return (
    <div ref={containerRef} style={{ position: 'relative', display: 'inline-block' }}>
      {children}
    </div>
  );
}
