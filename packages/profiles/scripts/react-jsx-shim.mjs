/**
 * Browser-side replacement for `react/jsx-runtime`.
 *
 * Profiles run their SSR components inside Node; the bundled *client* script
 * never renders React. Any leftover JSX runtime import is dead code, so this
 * shim keeps the client bundle free of bare `react` specifiers (which a plain
 * browser ES module cannot resolve).
 */

export function jsx() {
  throw new Error('JSX is not available in the browser client bundle');
}

export const jsxs = jsx;
export const jsxDEV = jsx;
export const Fragment = Symbol.for('react.fragment');
