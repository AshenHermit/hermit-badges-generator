import { readBadgeConfig } from '../badge-client-runtime.js';

/** Read the double-encoded props payload written into `#badge-props`. */
export function readBadgeProps<
  T extends Record<string, string> = Record<string, string>,
>(root: Pick<Document, 'getElementById'>, elementId = 'badge-props'): T | null {
  return readBadgeConfig<T>(root, elementId);
}
