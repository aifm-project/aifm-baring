import { InjectionToken } from '@angular/core';
/**
 * The one committed switch for the whole Switch User feature, on every host and in every build.
 * Who SEES and may USE it is a separate rule (switch-user-access.ts): only user_sub_role === 'AIFM Service Role',
 * and the services refuse everyone else without sending a request.
 *
 * ROLLBACK: set this to false and redeploy. The pop-up then says "Pending API approval" and no call is sent.
 * (A switch the backend can flip without a redeploy needs a field on the /account response: not built yet,
 * see docs/switch-user-checklist.md.)
 */
export const SWITCH_USER_ENABLED = true;

/** Master switch for every network call the feature makes. Tests override the token. */
export const SWITCH_USER_API_ENABLED = new InjectionToken<boolean>('SWITCH_USER_API_ENABLED', {
  providedIn: 'root',
  factory: () => SWITCH_USER_ENABLED,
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
