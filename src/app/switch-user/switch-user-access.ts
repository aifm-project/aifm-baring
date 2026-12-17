/**
 * Who may see the Switch User entry point.
 *
 * This is a UI gate only. The backend must authorize every switch-user call on its own;
 * hiding the icon is not a security control.
 */

/** The only sub-role that may switch users. Matched exactly: no case folding, no trimming. */
export const SWITCH_USER_ROLE = 'AIFM Service Role';

/**
 * Per-tab marker that a switched session is active. It holds the original session so the
 * user can return to it. sessionStorage, not localStorage: the snapshot carries the original
 * user's token, and localStorage is shared across tabs and survives the browser closing.
 */
export const SWITCH_SESSION_KEY = 'switch-original-session';

/** The slice of the logged-in user this gate reads. Only `user_sub_role` grants access. */
export interface SwitchUserCandidate {
  user_sub_role?: string | null;
  user_role?: string | null;
}

/** Fails closed: anything other than an exact role match, or any active switch, denies. */
export function canUseSwitchUser(
  user: SwitchUserCandidate | null | undefined,
  isSwitched = false
): boolean {
  if (isSwitched) {
    return false;
  }
  return typeof user?.user_sub_role === 'string' && user.user_sub_role === SWITCH_USER_ROLE;
}

/** True when this tab is currently viewing as another user. */
export function hasSwitchSnapshot(): boolean {
  try {
    return !!sessionStorage.getItem(SWITCH_SESSION_KEY);
  } catch {
    // Storage blocked: treat as switched so the gate stays closed.
    return true;
  }
}
