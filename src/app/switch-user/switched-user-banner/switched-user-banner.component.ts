import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, afterNextRender, inject, signal } from '@angular/core';
import { AuthService } from '../../core/services/auth.service';
import { SwitchError, switchErrorMessage } from '../switch-error';
import { UserSwitchSessionService } from '../user-switch-session.service';

/** Read by the navbar's sticky offset (navbar.component.scss). */
const BANNER_HEIGHT_VAR = '--su-banner-height';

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
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly destroyRef = inject(DestroyRef);

  /** Read once: a switch or a return always hard-reloads the page. */
  readonly viewing = this.session.viewingAs;
  readonly busy = signal(false);
  readonly error = signal<string | null>(null);
  readonly expired = signal(false);

  constructor() {
    // The bar is pinned to the top of the window (see the scss). The navbar pins itself just under it,
    // so it needs the bar's height, which changes when the text wraps on narrow screens.
    afterNextRender(() => {
      if (!this.viewing || typeof ResizeObserver === 'undefined') {
        return;
      }
      const root = document.documentElement;
      const publish = (): void => {
        const height = this.host.nativeElement.offsetHeight + 'px';
        root.style.setProperty(BANNER_HEIGHT_VAR, height);
        document.body.style.paddingTop = height; // room for the fixed bar
      };
      publish();
      const observer = new ResizeObserver(publish);
      observer.observe(this.host.nativeElement);
      this.destroyRef.onDestroy(() => {
        observer.disconnect();
        root.style.removeProperty(BANNER_HEIGHT_VAR);
        document.body.style.paddingTop = '';
      });
    });
  }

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
