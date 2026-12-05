/**
 * Run an async, browser-only asset loader once on mount and expose its result
 * to the React tree. Any rejection is reported through the generic badge
 * failure globals so the host can stop waiting for initialization.
 */

import * as React from 'react';
import { markBadgeFailed } from './use-badge-runtime.js';

export type BadgeAssetsState<T> = {
  status: 'loading' | 'ready' | 'error';
  data: T | null;
  error: Error | null;
};

/** Load browser assets once, tracking loading / ready / error state. */
export function useBadgeAssets<T>(loader: () => Promise<T>): BadgeAssetsState<T> {
  const [state, setState] = React.useState<BadgeAssetsState<T>>({
    status: 'loading',
    data: null,
    error: null,
  });

  React.useEffect(() => {
    let cancelled = false;
    void loader().then(
      (data) => {
        if (cancelled) return;
        setState({ status: 'ready', data, error: null });
      },
      (cause: unknown) => {
        if (cancelled) return;
        const error = cause instanceof Error ? cause : new Error(String(cause));
        setState({ status: 'error', data: null, error });
        markBadgeFailed(error);
      },
    );
    return () => {
      cancelled = true;
    };
  }, []); // The loader is captured on mount; callers pass a stable closure.

  return state;
}
