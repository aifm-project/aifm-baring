import { InjectionToken } from '@angular/core';
import { switchUserApiMode } from './switch-user.rollout';

/**
 * Master switch for every network call the Switch User feature makes: true unless the rollout mode is
 * 'off' (see switch-user.rollout.ts). In a production build it follows SWITCH_USER_ENABLED_IN_PRODUCTION
 * (false until the API Governance Gate has passed on the Baring host: docs/switch-user-api-gate.md).
 * In `ng serve` it is true for the real API (default) or the dev mock (opt-in). While false the services
 * refuse to send any request and the pop-up shows "Pending API approval". Tests override the token.
 */
export const SWITCH_USER_API_ENABLED = new InjectionToken<boolean>('SWITCH_USER_API_ENABLED', {
  providedIn: 'root',
  factory: () => switchUserApiMode() !== 'off',
});

/** Hard navigation, so every component, cache and store boots under the new identity. */
export const SWITCH_USER_NAVIGATE = new InjectionToken<(path: string) => void>('SWITCH_USER_NAVIGATE', {
  providedIn: 'root',
  factory: () => (path: string) => {
    window.location.href = path;
  },
});

/** Reloads this tab; replaceable in tests. */
export const SWITCH_USER_RELOAD = new InjectionToken<() => void>('SWITCH_USER_RELOAD', {
  providedIn: 'root',
  factory: () => () => window.location.reload(),
});
