import { isDevMode } from '@angular/core';

/**
 * Where the Switch User API calls go. Three modes:
 *  - 'real': the actual backend (accounts/user/roles, .../users, accounts/user/token, users/{guid}/userData).
 *  - 'mock': the dev-only mock interceptor answers; nothing reaches the network.
 *  - 'off' : no request is ever sent; the pop-up shows "Pending API approval".
 *
 * PRODUCTION BUILDS (isDevMode() false) follow ONE committed constant, SWITCH_USER_ENABLED_IN_PRODUCTION.
 * A value stored in the browser can never turn the feature on in a production build.
 *
 * DEVELOPMENT BUILDS (`ng serve`) default to 'real': the calls go to the API base in your own
 * environment.ts. To use the offline sample data instead, run this in the browser console and reload:
 *   localStorage.setItem('switchUserMock', 'on')
 * Other values: 'slow' | 'empty' | 'error' | 'forbidden' (mock variants), 'off' (disabled),
 * 'real' or removeItem for the default.
 *
 * Who SEES the feature is a separate rule (switch-user-access.ts): only user_sub_role === 'AIFM Service Role'.
 * This file decides only whether the calls are allowed at all.
 */
export type SwitchUserApiMode = 'real' | 'mock' | 'off';

/**
 * Rollout switch for deployed (production) builds. Keep FALSE until the API Governance Gate has passed
 * on the Baring host: see docs/switch-user-api-gate.md and docs/switch-user-checklist.md. To roll back,
 * set it back to false and redeploy; the icon stays hidden behind the role gate and no call is sent.
 */
export const SWITCH_USER_ENABLED_IN_PRODUCTION = false;

export const SWITCH_USER_MOCK_KEY = 'switchUserMock';

const MOCK_VARIANTS: readonly string[] = ['on', 'slow', 'empty', 'error', 'forbidden'];

/** The raw value stored for the dev switch, or null when unset or storage is blocked. */
export function readStoredSwitchUserMode(): string | null {
  try {
    return localStorage.getItem(SWITCH_USER_MOCK_KEY);
  } catch {
    return null;
  }
}

/** Pure for testing: pass devMode and the stored value explicitly. */
export function switchUserApiMode(
  devMode: boolean = isDevMode(),
  stored: string | null = readStoredSwitchUserMode()
): SwitchUserApiMode {
  if (!devMode) {
    return SWITCH_USER_ENABLED_IN_PRODUCTION ? 'real' : 'off';
  }
  if (stored === null || stored === 'real') {
    return 'real';
  }
  return MOCK_VARIANTS.includes(stored) ? 'mock' : 'off';
}
