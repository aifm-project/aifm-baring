import { Injectable, inject } from '@angular/core';
import { SWITCH_USER_RELOAD } from './switch-user.config';

/**
 * Tabs of one browser share localStorage, so when one tab swaps the session (switch or return),
 * every other tab would keep showing the previous user while sending the new user's token.
 * The `storage` event fires only in the OTHER tabs; they reload and boot as the new identity.
 */
@Injectable({ providedIn: 'root' })
export class SwitchUserTabSync {
  private readonly reload = inject(SWITCH_USER_RELOAD);
  private listening = false;

  private readonly onStorage = (event: StorageEvent): void => {
    // A removed token is a logout elsewhere (not our concern); an unchanged value is noise.
    if (event.key === 'authToken' && event.oldValue && event.newValue && event.oldValue !== event.newValue) {
      this.reload();
    }
  };

  start(): void {
    if (this.listening) {
      return;
    }
    this.listening = true;
    window.addEventListener('storage', this.onStorage);
  }

  stop(): void {
    window.removeEventListener('storage', this.onStorage);
    this.listening = false;
  }
}
