/**
 * Profile-local global flags for the garrison-cat-badge jitter effect.
 *
 * The shared effects library is effect-agnostic, so the readiness flags that
 * name this profile's effect are declared and set here, in the profile.
 */

declare global {
  interface Window {
    __jitterReady?: boolean;
    __jitterFailed?: boolean;
  }
}

export {};
