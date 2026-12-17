import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideRouter } from '@angular/router';
import { Store } from '@ngrx/store';
import { of } from 'rxjs';
import { AuthService } from '../../../core/services/auth.service';
import {
  SWITCH_SESSION_KEY,
  SWITCH_USER_ROLE,
} from '../../../switch-user/switch-user-access';
import { SwitchUserTabSync } from '../../../switch-user/switch-user-tab-sync.service';
import { NavbarComponent } from './navbar.component';

describe('NavbarComponent: switch-user entry point', () => {
  let fixture: ComponentFixture<NavbarComponent>;
  let tabSync: { start: jasmine.Spy; stop: jasmine.Spy };
  let auth: { userDetails: unknown; getUserEmail: () => null; getUserPic: () => unknown; logout: jasmine.Spy };

  const el = (): HTMLElement => fixture.nativeElement;
  const trigger = (): HTMLButtonElement | null =>
    el().querySelector('button[aria-label="Switch user"]');
  const dialog = (): HTMLElement | null => el().querySelector('[role="dialog"]');

  async function create(userDetails: unknown): Promise<void> {
    auth = {
      userDetails,
      getUserEmail: () => null,
      getUserPic: () => of(null),
      logout: jasmine.createSpy('logout'),
    };
    tabSync = { start: jasmine.createSpy('start'), stop: jasmine.createSpy('stop') };
    await TestBed.configureTestingModule({
      imports: [NavbarComponent],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: Store, useValue: { dispatch: () => undefined } },
        { provide: AuthService, useValue: auth },
        { provide: SwitchUserTabSync, useValue: tabSync },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(NavbarComponent);
    fixture.detectChanges();
  }

  afterEach(() => sessionStorage.removeItem(SWITCH_SESSION_KEY));

  it('shows the icon for the AIFM Service Role', async () => {
    await create({ user_sub_role: SWITCH_USER_ROLE });
    expect(trigger()).not.toBeNull();
  });

  it('gives the icon an accessible name and a button type', async () => {
    await create({ user_sub_role: SWITCH_USER_ROLE });
    expect(trigger()!.getAttribute('type')).toBe('button');
    expect(trigger()!.getAttribute('aria-haspopup')).toBe('dialog');
    expect(trigger()!.querySelector('svg')!.getAttribute('aria-hidden')).toBe('true');
  });

  it('shows a visible "Switch User" label next to the icon, like the other nav links', async () => {
    await create({ user_sub_role: SWITCH_USER_ROLE });
    const label = trigger()!.querySelector('span');
    expect(label).not.toBeNull();
    expect(label!.textContent!.trim()).toBe('Switch User');
  });

  it('places the icon in the main nav, directly after the Insights link', async () => {
    await create({ user_sub_role: SWITCH_USER_ROLE });
    const nav = el().querySelector('nav.navbar-links') as HTMLElement;
    const insights = Array.from(nav.querySelectorAll('a')).find((a) =>
      a.textContent?.includes('Insights')
    );
    expect(insights).toBeDefined();
    expect(insights!.nextElementSibling).toBe(trigger());
    expect(el().querySelector('.navbar-actions button[aria-label="Switch user"]')).toBeNull();
  });

  it('leaves no trace in browser storage for other roles (no switch keys are created)', async () => {
    const keys = (): string => JSON.stringify([Object.keys(localStorage).sort(), Object.keys(sessionStorage).sort()]);
    const before = keys();
    await create({ user_sub_role: 'Investor Role' });
    expect(keys()).toBe(before);
    expect(
      [...Object.keys(localStorage), ...Object.keys(sessionStorage)].some((k) => /^switch/i.test(k))
    ).toBeFalse();
  });

  it('hides the icon for other roles', async () => {
    await create({ user_sub_role: 'Investor Role' });
    expect(trigger()).toBeNull();
  });

  it('hides the icon when the user profile is not loaded', async () => {
    await create(undefined);
    expect(trigger()).toBeNull();
  });

  it('hides the icon while a switched session is active', async () => {
    sessionStorage.setItem(SWITCH_SESSION_KEY, '{"token":"x"}');
    await create({ user_sub_role: SWITCH_USER_ROLE });
    expect(trigger()).toBeNull();
  });

  it('reports the pop-up state through aria-expanded', async () => {
    await create({ user_sub_role: SWITCH_USER_ROLE });
    expect(trigger()!.getAttribute('aria-expanded')).toBe('false');
    trigger()!.click();
    fixture.detectChanges();
    expect(trigger()!.getAttribute('aria-expanded')).toBe('true');
  });

  it('renders the modal outside the header stacking context', async () => {
    await create({ user_sub_role: SWITCH_USER_ROLE });
    trigger()!.click();
    fixture.detectChanges();
    const modal = el().querySelector('app-switch-user-modal') as HTMLElement;
    expect(modal.closest('header')).toBeNull();
    expect(modal.closest('nav')).toBeNull();
  });

  it('opens the modal on click and closes it again', async () => {
    await create({ user_sub_role: SWITCH_USER_ROLE });
    expect(dialog()).toBeNull();
    trigger()!.click();
    fixture.detectChanges();
    expect(dialog()).not.toBeNull();
    (el().querySelector('.btn-close') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(dialog()).toBeNull();
  });

  it('returns focus to the icon after the modal closes', async () => {
    await create({ user_sub_role: SWITCH_USER_ROLE });
    document.body.appendChild(el());
    trigger()!.click();
    fixture.detectChanges();
    (el().querySelector('.btn-close') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(document.activeElement).toBe(trigger());
    el().remove();
  });

  it('watches for the session being swapped in another tab, for the service role only', async () => {
    await create({ user_sub_role: SWITCH_USER_ROLE });
    expect(tabSync.start).toHaveBeenCalledTimes(1);
  });

  it('does not watch other tabs for anyone else', async () => {
    await create({ user_sub_role: 'Investor Role' });
    expect(tabSync.start).not.toHaveBeenCalled();
  });

  it('stops watching when the navbar is destroyed', async () => {
    await create({ user_sub_role: SWITCH_USER_ROLE });
    fixture.destroy();
    expect(tabSync.stop).toHaveBeenCalledTimes(1);
  });

  it('does not render the modal at all for users without access', async () => {
    await create({ user_sub_role: 'Investor Role' });
    expect(el().querySelector('app-switch-user-modal')).toBeNull();
  });
});
