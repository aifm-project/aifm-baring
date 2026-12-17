import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Observable, Subject, of, throwError } from 'rxjs';
import { AuthService } from '../../core/services/auth.service';
import { SwitchError } from '../switch-error';
import { UserSwitchSessionService } from '../user-switch-session.service';
import { SwitchedUserBannerComponent } from './switched-user-banner.component';

describe('SwitchedUserBannerComponent', () => {
  let fixture: ComponentFixture<SwitchedUserBannerComponent>;
  let session: { viewingAs: unknown; reset: jasmine.Spy };
  let logout: jasmine.Spy;

  const el = (): HTMLElement => fixture.nativeElement;
  const button = (text: string): HTMLButtonElement | undefined =>
    Array.from(el().querySelectorAll('button')).find((b) => b.textContent?.includes(text));

  function create(viewingAs: unknown, reset: () => Observable<void> = () => of(undefined)): void {
    logout = jasmine.createSpy('logout');
    session = { viewingAs, reset: jasmine.createSpy('reset').and.callFake(reset) };
    TestBed.configureTestingModule({
      imports: [SwitchedUserBannerComponent],
      providers: [
        { provide: UserSwitchSessionService, useValue: session },
        { provide: AuthService, useValue: { logout } },
      ],
    });
    fixture = TestBed.createComponent(SwitchedUserBannerComponent);
    fixture.detectChanges();
  }

  it('publishes its height for the navbar to stick below, and clears it on destroy', async () => {
    create({ name: 'Rahul Sharma', email: 'rahul@x.com', role: 'Investor Role' });
    await fixture.whenStable();
    const root = document.documentElement;
    expect(root.style.getPropertyValue('--su-banner-height')).toMatch(/^\d+px$/);
    expect(document.body.style.paddingTop).toBe(root.style.getPropertyValue('--su-banner-height'));
    fixture.destroy();
    expect(root.style.getPropertyValue('--su-banner-height')).toBe('');
    expect(document.body.style.paddingTop).toBe('');
  });

  it('is fixed to the top of the window, above the navbar', () => {
    create({ name: 'Rahul Sharma', email: 'rahul@x.com', role: 'Investor Role' });
    const style = getComputedStyle(el());
    expect(style.position).toBe('fixed');
    expect(style.top).toBe('0px');
    expect(Number(style.zIndex)).toBeGreaterThan(1001);
  });

  it('publishes nothing when not viewing as anyone', async () => {
    create(null);
    await fixture.whenStable();
    expect(document.documentElement.style.getPropertyValue('--su-banner-height')).toBe('');
  });

  it('renders nothing when this tab is not viewing as anyone', () => {
    create(null);
    expect(el().querySelector('section')).toBeNull();
  });

  it('says who the user is viewing as, in a labelled region', () => {
    create({ name: 'Rahul Sharma', email: 'rahul@x.com', role: 'Fund Manager Role' });
    const region = el().querySelector('section[role="region"]') as HTMLElement;
    expect(region.getAttribute('aria-label')).toBeTruthy();
    expect(region.textContent).toContain('Rahul Sharma');
    expect(region.textContent).toContain('rahul@x.com');
    expect(region.textContent).toContain('Fund Manager Role');
  });

  it('omits the role separator when the role is unknown', () => {
    create({ name: 'Rahul', email: 'r@x.com', role: null });
    expect(el().textContent).not.toContain('·');
  });

  it('cannot be dismissed: the only control is returning to the own account', () => {
    create({ name: 'R', email: 'r@x.com', role: null });
    expect(el().querySelectorAll('button').length).toBe(1);
    expect(button('Return to my account')).toBeDefined();
  });

  it('resets the session when asked to return', () => {
    create({ name: 'R', email: 'r@x.com', role: null });
    button('Return to my account')!.click();
    expect(session.reset).toHaveBeenCalledTimes(1);
  });

  it('disables the button while returning, so it cannot be fired twice', () => {
    const pending = new Subject<void>();
    create({ name: 'R', email: 'r@x.com', role: null }, () => pending);
    button('Return to my account')!.click();
    fixture.detectChanges();
    expect(button('Returning')!.disabled).toBeTrue();
    button('Returning')!.click();
    expect(session.reset).toHaveBeenCalledTimes(1);
  });

  it('shows an alert and re-enables the button when returning fails', () => {
    create({ name: 'R', email: 'r@x.com', role: null }, () => throwError(() => new SwitchError('failed')));
    button('Return to my account')!.click();
    fixture.detectChanges();
    const alert = el().querySelector('[role="alert"]') as HTMLElement;
    expect(alert.textContent?.trim().length).toBeGreaterThan(0);
    expect(button('Return to my account')!.disabled).toBeFalse();
  });

  it('offers to sign out when the original session has expired', () => {
    create({ name: 'R', email: 'r@x.com', role: null }, () => throwError(() => new SwitchError('expired')));
    button('Return to my account')!.click();
    fixture.detectChanges();
    expect(el().querySelector('[role="alert"]')?.textContent).toContain('expired');
    button('Sign out')!.click();
    expect(logout).toHaveBeenCalledTimes(1);
  });
});
