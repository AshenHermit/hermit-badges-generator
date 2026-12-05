// Shared client runtime: generic helpers consumed by every profile's
// `client.ts`. Kept dependency-free so it adds almost nothing to a bundle.

export interface BadgeConfigElement<T> {
  textContent: string | null;
  readonly __config?: T;
}

/**
 * Read and parse the `#badge-config` payload written by `scriptJson`.
 *
 * The SSR side stores the config as a JSON-encoded **string** inside the
 * `<script type="application/json">` body, so the browser sees two layers of
 * JSON. This unwraps the optional outer layer and returns the decoded object.
 *
 * Returns `null` when the element is absent or the payload is malformed, so
 * callers stay a single `if (!config) return` instead of a try/catch.
 */
export function readBadgeConfig<T extends object = Record<string, unknown>>(
  doc: Pick<Document, 'getElementById'>,
  elementId = 'badge-config',
): T | null {
  const element = doc.getElementById(elementId);
  if (!element) return null;

  try {
    const raw = (element as BadgeConfigElement<T>).textContent ?? '{}';
    const unwrapped: unknown = JSON.parse(raw);
    const parsed = typeof unwrapped === 'string' ? JSON.parse(unwrapped) : unwrapped;
    // Anything that is not a plain object is treated as "no config".
    if (parsed === null || typeof parsed !== 'object') return null;
    return parsed as T;
  } catch {
    return null;
  }
}
