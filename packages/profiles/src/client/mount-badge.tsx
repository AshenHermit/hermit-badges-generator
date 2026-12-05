/**
 * Browser-side entry shared by every client-only profile.
 *
 * The generated HTML shell carries props in `#badge-props` and an empty
 * `#badge-root`. Mounting happens entirely in the browser: no SSR, no
 * `react-dom/server`, no document rewriting. Runtime globals are installed
 * synchronously so early host ticks never throw.
 */

import * as React from 'react';
import { createRoot } from 'react-dom/client';
import { installSetBadgeTime } from '../effects/set-badge-time.js';
import { prepareEffectPage } from '../effects/prepare-page.js';
import { readBadgeProps } from './read-badge-props.js';
import './../effects/types.js';

export type MountBadgeOptions<P extends object> = {
  Badge: React.ComponentType<P>;
  rootId?: string;
  propsId?: string;
};

let mounted = false;

/** Mount one profile badge into the shell document. */
export function mountBadge<P extends object>({
  Badge,
  rootId = 'badge-root',
  propsId = 'badge-props',
}: MountBadgeOptions<P>): void {
  if (mounted) return;
  mounted = true;

  const props = readBadgeProps<Record<string, string>>(document, propsId);
  if (!props) {
    console.warn(`badge: failed to parse props from #${propsId}`);
    return;
  }

  prepareEffectPage();
  installSetBadgeTime();

  const root = document.getElementById(rootId);
  if (!root) {
    console.warn(`badge: mount root #${rootId} not found`);
    return;
  }
  createRoot(root).render(React.createElement(Badge, props as P));
}
