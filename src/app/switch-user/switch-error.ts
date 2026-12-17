export type SwitchErrorCode =
  | 'disabled'
  | 'forbidden'
  | 'unauthenticated'
  | 'same-user'
  | 'no-session'
  | 'bad-profile'
  | 'expired'
  | 'failed';

export class SwitchError extends Error {
  constructor(
    public readonly code: SwitchErrorCode,
    message?: string
  ) {
    super(message || code);
    this.name = 'SwitchError';
  }
}

export interface SwitchMessage {
  severity: 'warn' | 'error';
  text: string;
}

/** User-facing text for any failure of switchTo()/reset(). Never includes tokens or server internals. */
export function switchErrorMessage(err: unknown): SwitchMessage {
  if (err instanceof SwitchError) {
    switch (err.code) {
      case 'disabled':
        return { severity: 'warn', text: 'User switching is not available yet.' };
      case 'same-user':
        return { severity: 'warn', text: 'You are already signed in as this user.' };
      case 'expired':
        return { severity: 'error', text: 'Your original session has expired. Please sign in again.' };
      case 'no-session':
        return { severity: 'warn', text: 'There is no active session to switch from. Please sign in again.' };
      case 'forbidden':
        return { severity: 'warn', text: 'You do not have permission to switch users.' };
      default:
        break;
    }
  }
  const status = (err as { status?: number } | null)?.status;
  if (status === 403) {
    return { severity: 'error', text: 'You do not have permission to switch users.' };
  }
  if (status === 401) {
    return { severity: 'error', text: 'Your session has expired. Please sign in again.' };
  }
  return { severity: 'error', text: 'Unable to switch user. Please try again.' };
}
