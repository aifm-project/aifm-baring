import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { Store } from '@ngrx/store';
import { NEVER, Observable, Subject, of, throwError } from 'rxjs';
import { AuthService } from '../../core/services/auth.service';
import { SWITCH_USER_API_ENABLED } from '../switch-user.config';
import { SwitcherRole, SwitcherUser, UserSwitchingService } from '../user-switching.service';
import { UserSwitchSessionService } from '../user-switch-session.service';
import { SwitchUserModalComponent } from './switch-user-modal.component';

const roles: SwitcherRole[] = [
  { id: 'Fund Manager Role', name: 'Fund Manager Role' },
  { id: 'Investor Role', name: 'Investor Role' },
];
const users: SwitcherUser[] = [
  { id: 'g1', userId: 1, name: 'Asha Rao', email: 'asha@x.com', label: 'Asha Rao — asha@x.com' },
  { id: 'g2', userId: 2, name: 'Bala K', email: 'bala@x.com', label: 'Bala K — bala@x.com' },
];

describe('SwitchUserModalComponent', () => {
  let fixture: ComponentFixture<SwitchUserModalComponent>;
  let closedCount: number;

  const el = (): HTMLElement => fixture.nativeElement;
  const dialog = (): HTMLElement | null => el().querySelector('[role="dialog"]');
  const setOpen = (open: boolean): void => {
    fixture.componentRef.setInput('open', open);
    fixture.detectChanges();
  };

  function create(
    opts: {
      enabled?: boolean;
      getRoles?: () => Observable<SwitcherRole[]>;
      getUsers?: (role: string) => Observable<SwitcherUser[]>;
      switchTo?: (u: SwitcherUser) => Observable<void>;
    } = {}
  ): { lookups: jasmine.SpyObj<UserSwitchingService>; session: jasmine.SpyObj<UserSwitchSessionService> } {
    const lookups = jasmine.createSpyObj<UserSwitchingService>('lookups', ['getRoles', 'getUsersByRole']);
    lookups.getRoles.and.callFake(opts.getRoles ?? (() => of(roles)));
    lookups.getUsersByRole.and.callFake(opts.getUsers ?? (() => of(users)));
    const session = jasmine.createSpyObj<UserSwitchSessionService>('session', ['switchTo']);
    session.switchTo.and.callFake(opts.switchTo ?? (() => of(undefined)));
    TestBed.configureTestingModule({
      imports: [SwitchUserModalComponent],
      providers: [
        provideNoopAnimations(),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: Store, useValue: { dispatch: () => undefined } },
        { provide: AuthService, useValue: { userDetails: null, logout: () => undefined } },
        // Always pinned: the real default now depends on the dev mock switch (see switch-user.config.ts).
        { provide: SWITCH_USER_API_ENABLED, useValue: opts.enabled ?? false },
        { provide: UserSwitchingService, useValue: lookups },
        { provide: UserSwitchSessionService, useValue: session },
      ],
    });
    fixture = TestBed.createComponent(SwitchUserModalComponent);
    closedCount = 0;
    fixture.componentInstance.closed.subscribe(() => closedCount++);
    fixture.detectChanges();
    return { lookups, session };
  }

  describe('dialog behaviour', () => {
    beforeEach(() => create());

    it('renders nothing while closed', () => {
      expect(dialog()).toBeNull();
      expect(el().querySelector('.modal-backdrop')).toBeNull();
    });

    it('renders an accessible modal dialog when opened', () => {
      setOpen(true);
      const d = dialog();
      expect(d).not.toBeNull();
      expect(d!.getAttribute('aria-modal')).toBe('true');
      const labelId = d!.getAttribute('aria-labelledby');
      expect(labelId).toBeTruthy();
      expect(el().querySelector('#' + labelId)?.textContent).toContain('Switch User');
      expect(el().querySelector('.modal-backdrop')).not.toBeNull();
    });

    it('moves focus into the dialog when opened', () => {
      document.body.appendChild(el());
      setOpen(true);
      expect(el().contains(document.activeElement)).toBeTrue();
      el().remove();
    });

    it('emits closed from the header close button', () => {
      setOpen(true);
      (el().querySelector('.btn-close') as HTMLButtonElement).click();
      expect(closedCount).toBe(1);
    });

    it('emits closed from the footer Close button', () => {
      setOpen(true);
      (el().querySelector('.modal-footer button') as HTMLButtonElement).click();
      expect(closedCount).toBe(1);
    });

    it('emits closed on Escape', () => {
      setOpen(true);
      dialog()!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      expect(closedCount).toBe(1);
    });

    const pressOnBackdrop = (): void => {
      const modal = el().querySelector('.modal') as HTMLElement;
      modal.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
      modal.click();
    };

    it('emits closed when the backdrop is clicked, but not when the dialog body is', () => {
      setOpen(true);
      (el().querySelector('.modal-body') as HTMLElement).click();
      expect(closedCount).toBe(0);
      pressOnBackdrop();
      expect(closedCount).toBe(1);
    });

    it('does not close when a drag starts inside the dialog and is released on the backdrop', () => {
      setOpen(true);
      const body = el().querySelector('.modal-body') as HTMLElement;
      const modal = el().querySelector('.modal') as HTMLElement;
      body.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
      modal.click();
      expect(closedCount).toBe(0);
    });

    it('still closes on Escape after the user clicked non-focusable text inside the dialog', () => {
      document.body.appendChild(el());
      setOpen(true);
      (document.activeElement as HTMLElement | null)?.blur();
      document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      expect(closedCount).toBe(1);
      el().remove();
    });

    it('ignores Escape while closed', () => {
      document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      expect(closedCount).toBe(0);
    });

    it('keeps Tab focus inside the dialog', () => {
      document.body.appendChild(el());
      setOpen(true);
      const focusable = Array.from(el().querySelectorAll<HTMLElement>('button:not([disabled])'));
      expect(focusable.length).toBeGreaterThan(1);
      focusable[focusable.length - 1].focus();
      const tab = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true });
      dialog()!.dispatchEvent(tab);
      expect(tab.defaultPrevented).toBeTrue();
      expect(document.activeElement).toBe(focusable[0]);
      el().remove();
    });

    it('pulls focus back in when Tab is pressed with focus outside the dialog', () => {
      document.body.appendChild(el());
      setOpen(true);
      (document.activeElement as HTMLElement | null)?.blur();
      const tab = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true });
      document.body.dispatchEvent(tab);
      expect(tab.defaultPrevented).toBeTrue();
      expect(el().contains(document.activeElement)).toBeTrue();
      el().remove();
    });

    it('wraps Shift+Tab from the first control to the last', () => {
      document.body.appendChild(el());
      setOpen(true);
      const focusable = Array.from(el().querySelectorAll<HTMLElement>('button:not([disabled])'));
      focusable[0].focus();
      const shiftTab = new KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, bubbles: true, cancelable: true });
      document.activeElement!.dispatchEvent(shiftTab);
      expect(shiftTab.defaultPrevented).toBeTrue();
      expect(document.activeElement).toBe(focusable[focusable.length - 1]);
      el().remove();
    });

    it('locks page scroll while open and releases it on close and on destroy', () => {
      setOpen(true);
      expect(document.body.classList.contains('modal-open')).toBeTrue();
      setOpen(false);
      expect(document.body.classList.contains('modal-open')).toBeFalse();
      setOpen(true);
      fixture.destroy();
      expect(document.body.classList.contains('modal-open')).toBeFalse();
    });
  });

  describe('while the API is not approved (default)', () => {
    it('still shows the whole form, disabled, with a pending-approval notice and no lookups', () => {
      const { lookups } = create({ enabled: false });
      setOpen(true);
      expect(el().querySelectorAll('p-autocomplete').length).toBe(2);
      expect(el().querySelector('.modal-body')?.textContent).toContain('Pending API approval');
      expect(el().querySelector('.modal-body')?.textContent).not.toContain('not available yet');
      const inputs = Array.from(el().querySelectorAll<HTMLInputElement>('p-autocomplete input'));
      expect(inputs.length).toBe(2);
      expect(inputs.every((i) => i.disabled)).toBeTrue();
      expect((el().querySelector('button[type="submit"]') as HTMLButtonElement).disabled).toBeTrue();
      expect(lookups.getRoles).not.toHaveBeenCalled();
    });

    it('never sends a switch request even if the form is submitted', () => {
      const { session } = create({ enabled: false });
      setOpen(true);
      fixture.componentInstance.switchUser();
      expect(session.switchTo).not.toHaveBeenCalled();
    });
  });

  describe('guidance and readability', () => {
    const text = (): string => el().textContent ?? '';

    it('tells the user to choose a role first, and says why Switch User is off', () => {
      create({ enabled: true });
      setOpen(true);
      fixture.detectChanges();
      expect(text()).toContain('Choose a role first.');
      expect(text()).toContain('Select a role and a user to continue.');
    });

    it('drops the "choose a role" hint once a role is chosen', () => {
      create({ enabled: true });
      setOpen(true);
      fixture.componentInstance.onRoleModelChange({ id: 'Investor Role', name: 'Investor Role' });
      fixture.detectChanges();
      expect(text()).not.toContain('Choose a role first.');
      expect(text()).toContain('Select a role and a user to continue.');
    });

    it('shows no guidance while the API is not enabled (the pending notice is enough)', () => {
      create({ enabled: false });
      setOpen(true);
      fixture.detectChanges();
      expect(text()).not.toContain('Choose a role first.');
      expect(text()).not.toContain('Select a role and a user to continue.');
    });

    it('hides the footer hint once a role and a user are chosen', () => {
      create({ enabled: true });
      setOpen(true);
      fixture.componentInstance.onRoleModelChange({ id: 'Investor Role', name: 'Investor Role' });
      fixture.componentInstance.onUserModelChange(users[0]);
      fixture.detectChanges();
      expect(text()).not.toContain('Select a role and a user to continue.');
    });

    it('shows tidy role names but sends the original one to the users call', () => {
      const { lookups } = create({
        enabled: true,
        getRoles: () => of([{ id: 'KYC_OPS_ROLE', name: 'KYC_OPS_ROLE' }]),
      });
      setOpen(true);
      fixture.detectChanges();
      expect(fixture.componentInstance.roles()[0].label).toBe('KYC OPS ROLE');
      fixture.componentInstance.onRoleModelChange(fixture.componentInstance.roles()[0]);
      expect(lookups.getUsersByRole).toHaveBeenCalledWith('KYC_OPS_ROLE');
    });

    it('marks the loading spinner as decorative', () => {
      create({ enabled: true, getRoles: () => NEVER });
      setOpen(true);
      fixture.detectChanges();
      const spinner = el().querySelector('.su-spinner');
      expect(spinner?.getAttribute('aria-hidden')).toBe('true');
      expect(text()).toContain('Loading roles');
    });
  });

  describe('labels follow the reference card', () => {
    const labelTexts = (): string[] =>
      Array.from(el().querySelectorAll('label')).map((l) => l.textContent?.trim() ?? '');

    it('says "Select Role" and "Select User" before a role is chosen', async () => {
      create({ enabled: true });
      setOpen(true);
      fixture.detectChanges();
      expect(labelTexts()).toEqual(['Select Role', 'Select User']);
    });

    it('names the user picker after the chosen role, without the "Role" suffix', async () => {
      create({ enabled: true });
      setOpen(true);
      fixture.componentInstance.onRoleModelChange({ id: 'Investor Role', name: 'Investor Role' });
      fixture.detectChanges();
      expect(labelTexts()).toEqual(['Select Role', 'Select Investor']);
      fixture.componentInstance.onRoleModelChange({ id: 'KYC_OPS_ROLE', name: 'KYC_OPS_ROLE' });
      fixture.detectChanges();
      expect(labelTexts()).toEqual(['Select Role', 'Select KYC OPS']);
    });

    it('falls back to "User" when the role name is only the word Role', () => {
      create({ enabled: true });
      setOpen(true);
      fixture.componentInstance.onRoleModelChange({ id: 'Role', name: 'Role' });
      fixture.detectChanges();
      expect(labelTexts()[1]).toBe('Select User');
    });
  });

  describe('once the API is enabled', () => {
    const switchButton = (): HTMLButtonElement => el().querySelector('button[type="submit"]') as HTMLButtonElement;
    const alert = (): HTMLElement | null => el().querySelector('[role="alert"]');
    const settle = async (): Promise<void> => {
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
    };
    const pickRole = async (r: SwitcherRole = roles[0]): Promise<void> => {
      fixture.componentInstance.onRoleModelChange(r);
      await settle();
    };
    const pickUser = async (u: SwitcherUser = users[0]): Promise<void> => {
      fixture.componentInstance.onUserModelChange(u);
      await settle();
    };

    it('loads the roles when opened, and not before', async () => {
      const { lookups } = create({ enabled: true });
      expect(lookups.getRoles).not.toHaveBeenCalled();
      setOpen(true);
      await settle();
      expect(lookups.getRoles).toHaveBeenCalledTimes(1);
      expect(el().querySelectorAll('p-autocomplete').length).toBe(2);
    });

    it('labels both pickers', async () => {
      create({ enabled: true });
      setOpen(true);
      await settle();
      const labels = Array.from(el().querySelectorAll('label')).map((l) => l.textContent?.trim());
      expect(labels).toEqual(jasmine.arrayContaining(['Select Role', 'Select User']));
      for (const l of Array.from(el().querySelectorAll('label'))) {
        expect(el().querySelector('#' + l.getAttribute('for'))).not.toBeNull();
      }
    });

    it('loads that role’s users once a role is chosen, and keeps Switch disabled until a user is too', async () => {
      const { lookups } = create({ enabled: true });
      setOpen(true);
      await settle();
      expect(switchButton().disabled).toBeTrue();
      await pickRole();
      expect(lookups.getUsersByRole).toHaveBeenCalledOnceWith('Fund Manager Role');
      expect(switchButton().disabled).toBeTrue();
      await pickUser();
      expect(switchButton().disabled).toBeFalse();
    });

    it('clears the chosen user when the role changes', async () => {
      create({ enabled: true });
      setOpen(true);
      await pickRole();
      await pickUser();
      await pickRole(roles[1]);
      expect(fixture.componentInstance.selectedUser()).toBeNull();
      expect(switchButton().disabled).toBeTrue();
    });

    it('ignores the answer for a role that is no longer selected', async () => {
      const first = new Subject<SwitcherUser[]>();
      const second = new Subject<SwitcherUser[]>();
      create({ enabled: true, getUsers: (r) => (r === 'Fund Manager Role' ? first : second) });
      setOpen(true);
      await pickRole(roles[0]);
      await pickRole(roles[1]);
      second.next([users[1]]);
      first.next([users[0]]);
      await settle();
      expect(fixture.componentInstance.users()).toEqual([users[1]]);
    });

    it('switches to the chosen user when the form is submitted', async () => {
      const { session } = create({ enabled: true });
      setOpen(true);
      await pickRole();
      await pickUser(users[1]);
      switchButton().click();
      expect(session.switchTo).toHaveBeenCalledOnceWith(users[1]);
    });

    it('will not switch without both a role and a user', async () => {
      const { session } = create({ enabled: true });
      setOpen(true);
      await pickRole();
      fixture.componentInstance.switchUser();
      expect(session.switchTo).not.toHaveBeenCalled();
    });

    it('disables the form while switching so it cannot be submitted twice', async () => {
      const pending = new Subject<void>();
      const { session } = create({ enabled: true, switchTo: () => pending });
      setOpen(true);
      await pickRole();
      await pickUser();
      switchButton().click();
      await settle();
      expect(switchButton().disabled).toBeTrue();
      fixture.componentInstance.switchUser();
      expect(session.switchTo).toHaveBeenCalledTimes(1);
    });

    it('shows a friendly alert when the switch fails and lets the user try again', async () => {
      create({ enabled: true, switchTo: () => throwError(() => ({ status: 403 })) });
      setOpen(true);
      await pickRole();
      await pickUser();
      switchButton().click();
      await settle();
      expect(alert()?.textContent).toContain('do not have permission');
      expect(switchButton().disabled).toBeFalse();
    });

    it('does not show a raw error for an unexpected failure', async () => {
      create({ enabled: true, switchTo: () => throwError(() => new Error('SequelizeDatabaseError at line 4')) });
      setOpen(true);
      await pickRole();
      await pickUser();
      switchButton().click();
      await settle();
      expect(alert()?.textContent).not.toContain('Sequelize');
      expect(alert()?.textContent).toContain('Unable to switch user');
    });

    it('shows an alert with Retry when roles fail to load, and Retry loads them again', async () => {
      let calls = 0;
      const { lookups } = create({
        enabled: true,
        getRoles: () => (++calls === 1 ? throwError(() => new Error('boom')) : of(roles)),
      });
      setOpen(true);
      await settle();
      expect(alert()?.textContent).toContain('roles');
      (Array.from(el().querySelectorAll('button')).find((b) => b.textContent?.includes('Retry')) as HTMLButtonElement).click();
      await settle();
      expect(lookups.getRoles).toHaveBeenCalledTimes(2);
      expect(alert()).toBeNull();
    });

    it('says so when there are no roles to switch to', async () => {
      create({ enabled: true, getRoles: () => of([]) });
      setOpen(true);
      await settle();
      expect(el().textContent).toContain('No roles');
    });

    it('announces progress to screen readers through a polite live region', async () => {
      create({ enabled: true });
      setOpen(true);
      await settle();
      expect(el().querySelector('[aria-live="polite"]')).not.toBeNull();
    });

    it('forgets the selection when closed and reopened', async () => {
      create({ enabled: true });
      setOpen(true);
      await pickRole();
      await pickUser();
      setOpen(false);
      setOpen(true);
      await settle();
      expect(fixture.componentInstance.selectedRole()).toBeNull();
      expect(fixture.componentInstance.selectedUser()).toBeNull();
    });
  });
});
