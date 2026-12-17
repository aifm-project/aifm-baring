import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  HostListener,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { AutoComplete, AutoCompleteCompleteEvent } from 'primeng/autocomplete';
import { Subject, Subscription, of } from 'rxjs';
import { catchError, map, switchMap } from 'rxjs/operators';
import { AutofocusDirective } from '../autofocus.directive';
import { switchErrorMessage } from '../switch-error';
import { switchUserMockMode } from '../switch-user-dev-mock';
import { SWITCH_USER_API_ENABLED } from '../switch-user.config';
import { SwitcherRole, SwitcherUser, UserSwitchingService, roleDisplayName } from '../user-switching.service';
import { UserSwitchSessionService } from '../user-switch-session.service';

const FOCUSABLE =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

type UsersResult = { ok: true; users: SwitcherUser[] } | { ok: false };

/** Switch User pop-up: pick a role, pick a user, switch. */
@Component({
  selector: 'app-switch-user-modal',
  standalone: true,
  imports: [FormsModule, AutoComplete, AutofocusDirective],
  templateUrl: './switch-user-modal.component.html',
  styleUrls: ['./switch-user-modal.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SwitchUserModalComponent {
  readonly open = input(false);
  readonly closed = output<void>();

  protected readonly apiEnabled = inject(SWITCH_USER_API_ENABLED);
  private readonly lookups = inject(UserSwitchingService);
  private readonly session = inject(UserSwitchSessionService);

  private readonly dialog = viewChild<ElementRef<HTMLElement>>('dialog');
  private pressStartedOnBackdrop = false;
  private rolesSub?: Subscription;
  private readonly roleChange$ = new Subject<SwitcherRole | null>();

  readonly roles = signal<SwitcherRole[]>([]);
  readonly users = signal<SwitcherUser[]>([]);
  readonly roleSuggestions = signal<SwitcherRole[]>([]);
  readonly userSuggestions = signal<SwitcherUser[]>([]);
  readonly selectedRole = signal<SwitcherRole | null>(null);
  readonly selectedUser = signal<SwitcherUser | null>(null);
  readonly loadingRoles = signal(false);
  readonly loadingUsers = signal(false);
  readonly busy = signal(false);
  readonly rolesError = signal<string | null>(null);
  readonly usersError = signal<string | null>(null);
  readonly switchError = signal<string | null>(null);
  /** Read out by screen readers through a polite live region. */
  readonly announcement = signal('');

  /** True while the dev mock answers the calls, so the pop-up can say it is showing sample data. */
  protected readonly preview = this.apiEnabled && switchUserMockMode() !== null;

  /** Role name without its "Role" suffix: "Investor Role" -> "Investor", "KYC_OPS_ROLE" -> "KYC OPS". */
  readonly userNoun = computed(() => {
    const name = this.selectedRole()?.name ?? '';
    return name.replace(/[_\s]*role$/i, '').replace(/_/g, ' ').trim() || 'User';
  });
  readonly userLabel = computed(() => (this.selectedRole() ? `Select ${this.userNoun()}` : 'Select User'));
  readonly userPlaceholder = computed(() => {
    const noun = this.userNoun();
    if (!this.selectedRole()) return 'Select a role first';
    if (this.loadingUsers()) return `Loading ${noun}s`;
    if (this.noUsers()) return `No ${noun}s available`;
    return `Search or select ${noun}`;
  });

  readonly canSwitch = computed(
    () =>
      this.apiEnabled && !!this.selectedRole() && !!this.selectedUser() && !this.loadingUsers() && !this.busy()
  );
  readonly noRoles = computed(
    () => this.apiEnabled && !this.loadingRoles() && !this.rolesError() && this.roles().length === 0
  );
  readonly noUsers = computed(
    () => !!this.selectedRole() && !this.loadingUsers() && !this.usersError() && this.users().length === 0
  );

  constructor() {
    // Bootstrap's .modal-open stops the page behind the pop-up from scrolling.
    effect(() => document.body.classList.toggle('modal-open', this.open()));
    inject(DestroyRef).onDestroy(() => document.body.classList.remove('modal-open'));

    // Opening loads the roles; closing forgets everything, so no selection outlives the pop-up.
    effect(() => {
      const isOpen = this.open();
      untracked(() => (isOpen ? this.onOpened() : this.onClosed()));
    });

    // switchMap: choosing another role cancels the previous role's user request.
    this.roleChange$
      .pipe(
        switchMap((role) => {
          if (!role) {
            return of<UsersResult>({ ok: true, users: [] });
          }
          this.loadingUsers.set(true);
          return this.lookups.getUsersByRole(role.name).pipe(
            map((users): UsersResult => ({ ok: true, users })),
            catchError(() => of<UsersResult>({ ok: false }))
          );
        }),
        takeUntilDestroyed()
      )
      .subscribe((result) => {
        this.loadingUsers.set(false);
        if (result.ok) {
          this.users.set(result.users);
          if (this.selectedRole() && result.users.length === 0) {
            this.announcement.set('No users found for this role.');
          }
        } else {
          this.usersError.set('Unable to load users. Choose the role again to retry.');
          this.announcement.set('Unable to load users.');
        }
      });
  }

  close(): void {
    this.closed.emit();
  }

  loadRoles(): void {
    this.rolesSub?.unsubscribe();
    this.rolesError.set(null);
    this.loadingRoles.set(true);
    this.announcement.set('Loading roles');
    this.rolesSub = this.lookups.getRoles().subscribe({
      next: (roles) => {
        this.roles.set(roles.map((r) => ({ ...r, label: r.label ?? roleDisplayName(r.name) })));
        this.loadingRoles.set(false);
        this.announcement.set(roles.length ? '' : 'No roles are available.');
      },
      error: () => {
        this.loadingRoles.set(false);
        this.rolesError.set('Unable to load roles.');
        this.announcement.set('Unable to load roles.');
      },
    });
  }

  filterRoles(event: AutoCompleteCompleteEvent): void {
    const q = (event.query ?? '').trim().toLowerCase();
    this.roleSuggestions.set(this.roles().filter((r) => (r.label ?? r.name).toLowerCase().includes(q)));
  }

  filterUsers(event: AutoCompleteCompleteEvent): void {
    const q = (event.query ?? '').trim().toLowerCase();
    this.userSuggestions.set(this.users().filter((u) => u.label.toLowerCase().includes(q)));
  }

  /** The picker hands back the option object on selection and a plain string while typing. */
  onRoleModelChange(value: SwitcherRole | string | null): void {
    const role = value && typeof value === 'object' ? value : null;
    if (role && role.id === this.selectedRole()?.id) {
      return;
    }
    this.selectedRole.set(role);
    this.selectedUser.set(null);
    this.users.set([]);
    this.usersError.set(null);
    this.switchError.set(null);
    this.roleChange$.next(role);
  }

  onUserModelChange(value: SwitcherUser | string | null): void {
    this.selectedUser.set(value && typeof value === 'object' ? value : null);
    this.switchError.set(null);
  }

  switchUser(): void {
    const user = this.selectedUser();
    if (!user || !this.canSwitch()) {
      return;
    }
    this.busy.set(true);
    this.switchError.set(null);
    this.announcement.set('Switching user');
    this.session.switchTo(user).subscribe({
      // On success the page hard-reloads as the new user, so there is nothing to reset here.
      error: (err: unknown) => {
        this.busy.set(false);
        const message = switchErrorMessage(err).text;
        this.switchError.set(message);
        this.announcement.set(message);
      },
    });
  }

  private onOpened(): void {
    if (this.apiEnabled) {
      this.loadRoles();
    }
  }

  private onClosed(): void {
    this.rolesSub?.unsubscribe();
    this.roleChange$.next(null);
    this.roles.set([]);
    this.users.set([]);
    this.selectedRole.set(null);
    this.selectedUser.set(null);
    this.loadingRoles.set(false);
    this.loadingUsers.set(false);
    this.busy.set(false);
    this.rolesError.set(null);
    this.usersError.set(null);
    this.switchError.set(null);
    this.announcement.set('');
  }

  /** Remembers where a press began, so a drag that ends on the backdrop does not dismiss. */
  onBackdropMouseDown(event: MouseEvent): void {
    this.pressStartedOnBackdrop = event.target === event.currentTarget;
  }

  /** Clicking the dimmed area (not the dialog itself) dismisses the pop-up. */
  onBackdropClick(event: MouseEvent): void {
    const startedHere = this.pressStartedOnBackdrop;
    this.pressStartedOnBackdrop = false;
    if (startedHere && event.target === event.currentTarget) {
      this.close();
    }
  }

  /**
   * Listens on the document, not the dialog: after a click on non-focusable text focus falls
   * back to <body>, and key events would never reach a listener on the dialog.
   */
  @HostListener('document:keydown', ['$event'])
  onDocumentKeydown(event: KeyboardEvent): void {
    if (!this.open()) {
      return;
    }
    if (event.key === 'Escape') {
      this.close();
    } else if (event.key === 'Tab') {
      this.trapFocus(event);
    }
  }

  /** Keeps Tab / Shift+Tab cycling inside the dialog while it is open. */
  private trapFocus(event: KeyboardEvent): void {
    const dialog = this.dialog()?.nativeElement;
    if (!dialog) {
      return;
    }
    const focusable = Array.from(dialog.querySelectorAll<HTMLElement>(FOCUSABLE));
    if (focusable.length === 0) {
      event.preventDefault();
      return;
    }
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    const active = document.activeElement;
    const outside = !dialog.contains(active);
    if (event.shiftKey && (active === first || outside)) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && (active === last || outside)) {
      event.preventDefault();
      first.focus();
    }
  }
}
