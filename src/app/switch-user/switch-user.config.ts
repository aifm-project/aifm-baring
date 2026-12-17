import { InjectionToken } from '@angular/core';

/**
 * Master switch for every network call the Switch User feature makes.
 *
 * Defaults to FALSE and must stay false until the three endpoints
 * (accounts/user/roles, accounts/user/roles/{role}/users, accounts/user/token) have passed the
 * API Governance Gate (see docs/switch-user-api-gate.md). While false the services refuse to
 * send any request and the pop-up explains that switching is not available.
 *
 * To enable after approval, change `factory` to `() => true` (or provide the token per
 * environment). Tests override the token.
 */
export const SWITCH_USER_API_ENABLED = new InjectionToken<boolean>('SWITCH_USER_API_ENABLED', {
  providedIn: 'root',
  factory: () => false,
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
