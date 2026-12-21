/**
 * React lifecycle wrapper for the shared CSS-frame controller.
 *
 * The effect is created once the target ref mounts and is registered with the
 * frame registry so the host's `setBadgeTime` hook drives it. On unmount the
 * controller is destroyed and the registry entry removed.
 */

import * as React from 'react';
import {
  startCssEffect,
  registerFrameSource,
  unregisterFrameSource,
  type CssEffectConfig,
} from '../effects/index.js';

export type CssEffectOptions = {
  targetRef: React.RefObject<HTMLElement | null>;
  applyInitial?: CssEffectConfig['applyInitial'];
  onFrame: CssEffectConfig['onFrame'];
  activeWhile?: () => boolean;
};

/** Start, register and tear down a CSS effect for a mounted badge target. */
export function useCssEffect({ targetRef, applyInitial, onFrame, activeWhile}: CssEffectOptions, deps?: Array<any>): void {
  const callbacksRef = React.useRef({ applyInitial, onFrame });
  callbacksRef.current = { applyInitial, onFrame };

  React.useEffect(() => {
    const target = targetRef.current;
    if (!target) return undefined;
    if (activeWhile) {
      if (!activeWhile()) return;
    }

    const effect = startCssEffect({
      target,
      applyInitial: () => callbacksRef.current.applyInitial?.(),
      onFrame: (timeSeconds, el, sourceDataUrl, sourceDataUrls) =>
        callbacksRef.current.onFrame(timeSeconds, el, sourceDataUrl, sourceDataUrls),
    });
    registerFrameSource(effect);

    return () => {
      unregisterFrameSource(effect);
      effect.destroy();
    };
  }, [targetRef, ...(deps ?? [])]);
}
