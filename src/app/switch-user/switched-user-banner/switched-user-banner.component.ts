import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { AuthService } from '../../core/services/auth.service';
import { SwitchError, switchErrorMessage } from '../switch-error';
import { UserSwitchSessionService } from '../user-switch-session.service';

/**
 * Persistent "viewing as" bar shown on every authenticated page while this tab is switched.
 * It cannot be dismissed: returning to the own account is the only way out.
 */
@Component({
  selector: 'app-switched-user-banner',
  standalone: true,
  templateUrl: './switched-user-banner.component.html',
  styleUrls: ['./switched-user-banner.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SwitchedUserBannerComponent {
  private readonly session = inject(UserSwitchSessionService);
  private readonly auth = inject(AuthService);

  /** Read once: a switch or a return always hard-reloads the page. */
  readonly viewing = this.session.viewingAs;
  readonly busy = signal(false);
  readonly error = signal<string | null>(null);
  readonly expired = signal(false);

  returnToMyAccount(): void {
    if (this.busy()) {
      return;
    }
    this.busy.set(true);
    this.error.set(null);
    this.session.reset().subscribe({
      error: (err: unknown) => {
        this.busy.set(false);
        this.expired.set(err instanceof SwitchError && err.code === 'expired');
        this.error.set(switchErrorMessage(err).text);
      },
    });
  }

  signOut(): void {
    this.auth.logout();
  }
}
