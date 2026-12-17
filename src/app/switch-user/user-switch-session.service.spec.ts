import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Store } from '@ngrx/store';
import { environment } from '../../environments/environment';
import { AuthService } from '../core/services/auth.service';
import { setAuthData } from '../store/auth/auth.actions';
import { SKIP_LOGOUT_ON_401 } from './skip-logout-on-401';
import { SwitchError, switchErrorMessage } from './switch-error';
import { SWITCH_SESSION_KEY, SWITCH_USER_ROLE } from './switch-user-access';
import { SWITCH_USER_API_ENABLED, SWITCH_USER_NAVIGATE } from './switch-user.config';
import { SwitcherUser } from './user-switching.service';
import { UserSwitchSessionService } from './user-switch-session.service';

const KEYS = ['authToken', 'userGuid', 'userRole', 'fundInvestorToken', 'fundState', 'dateState'];
const tokenUrl = environment.aifEndPoint + 'accounts/user/token';

const admin = { user_guid: 'admin-guid', user_role: 'AMC', user_sub_role: SWITCH_USER_ROLE, display_name: 'Ada Admin', email: 'ada@x.com', account: { id: 7 } };
const target: SwitcherUser = { id: 'g2', userId: 2, name: 'Rahul Sharma', email: 'rahul@x.com', label: 'Rahul Sharma — rahul@x.com' };
const profile = { user_guid: 'g2', user_role: 'AMC', user_sub_role: 'Fund Manager Role', display_name: 'Rahul Sharma', email: 'rahul@x.com' };

/** Minimal JWT whose `exp` (seconds) is the given offset from now. */
function jwt(expiresInSeconds: number): string {
  const payload = btoa(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + expiresInSeconds }));
  return `h.${payload.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')}.s`;
}

describe('UserSwitchSessionService', () => {
  let service: UserSwitchSessionService;
  let httpMock: HttpTestingController;
  let dispatch: jasmine.Spy;
  let navigate: jasmine.Spy;
  let auth: { userDetails: unknown; logout: jasmine.Spy };
  const originalToken = jwt(3600);

  function setup(opts: { enabled?: boolean; user?: unknown } = {}): void {
    dispatch = jasmine.createSpy('dispatch');
    navigate = jasmine.createSpy('navigate');
    auth = { userDetails: 'user' in opts ? opts.user : admin, logout: jasmine.createSpy('logout') };
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: Store, useValue: { dispatch } },
        { provide: AuthService, useValue: auth },
        { provide: SWITCH_USER_API_ENABLED, useValue: opts.enabled ?? true },
        { provide: SWITCH_USER_NAVIGATE, useValue: navigate },
      ],
    });
    service = TestBed.inject(UserSwitchSessionService);
    httpMock = TestBed.inject(HttpTestingController);
  }

  function seedAdminSession(): void {
    localStorage.setItem('authToken', originalToken);
    localStorage.setItem('userGuid', 'admin-guid');
    localStorage.setItem('userRole', SWITCH_USER_ROLE);
    localStorage.setItem('fundState', 'admin-fund');
    localStorage.setItem('dateState', 'admin-date');
  }

  /** Runs switchTo to completion against mocked HTTP. */
  function switchWith(token: string, user: unknown): { error?: unknown; done: boolean } {
    const result: { error?: unknown; done: boolean } = { done: false };
    service.switchTo(target).subscribe({ next: () => (result.done = true), error: (e) => (result.error = e) });
    httpMock.expectOne(tokenUrl).flush({ token });
    httpMock.expectOne(environment.serverEndPoint + 'users/g2/userData').flush(user);
    return result;
  }

  beforeEach(() => {
    KEYS.forEach((k) => localStorage.removeItem(k));
    sessionStorage.removeItem(SWITCH_SESSION_KEY);
  });

  afterEach(() => {
    httpMock?.verify();
    KEYS.forEach((k) => localStorage.removeItem(k));
    sessionStorage.removeItem(SWITCH_SESSION_KEY);
  });

  describe('switchTo guards', () => {
    it('is refused while the API is not approved, with no request', (done) => {
      setup({ enabled: false });
      seedAdminSession();
      service.switchTo(target).subscribe({
        error: (e) => {
          expect(e instanceof SwitchError && e.code).toBe('disabled');
          httpMock.expectNone(() => true);
          done();
        },
      });
    });

    it('is refused with no signed-in session', (done) => {
      setup({ user: null });
      service.switchTo(target).subscribe({
        error: (e) => {
          expect(e.code).toBe('no-session');
          done();
        },
      });
    });

    it('is refused when there is a profile but no token', (done) => {
      setup();
      service.switchTo(target).subscribe({
        error: (e) => {
          expect(e.code).toBe('no-session');
          done();
        },
      });
    });

    it('is refused for anyone but the AIFM Service Role, even if the UI gate was bypassed', (done) => {
      setup({ user: { ...admin, user_sub_role: 'Investor Role' } });
      seedAdminSession();
      service.switchTo(target).subscribe({
        error: (e) => {
          expect(e.code).toBe('forbidden');
          httpMock.expectNone(() => true);
          done();
        },
      });
    });

    it('is refused when the target is the signed-in user', (done) => {
      setup();
      seedAdminSession();
      service.switchTo({ ...target, id: 'admin-guid' }).subscribe({
        error: (e) => {
          expect(e.code).toBe('same-user');
          done();
        },
      });
    });

    it('also refuses when a snapshot exists but is unreadable, rather than overwrite it', (done) => {
      setup();
      seedAdminSession();
      sessionStorage.setItem(SWITCH_SESSION_KEY, '{not json');
      service.switchTo(target).subscribe({
        error: (e) => {
          expect(e.code).toBe('failed');
          httpMock.expectNone(() => true);
          expect(sessionStorage.getItem(SWITCH_SESSION_KEY)).toBe('{not json');
          done();
        },
      });
    });

    it('refuses to nest: a switched session must be reset first', (done) => {
      setup();
      seedAdminSession();
      sessionStorage.setItem(SWITCH_SESSION_KEY, '{"token":"t","user":{}}');
      service.switchTo(target).subscribe({
        error: (e) => {
          expect(e.code).toBe('failed');
          httpMock.expectNone(() => true);
          done();
        },
      });
    });
  });

  describe('switchTo happy path', () => {
    beforeEach(() => {
      setup();
      seedAdminSession();
      localStorage.setItem('fundInvestorToken', 'legacy');
    });

    it('requests the token with the guid in a plain body (no encryption header), never in the URL', () => {
      service.switchTo(target).subscribe();
      const req = httpMock.expectOne(tokenUrl);
      expect(req.request.method).toBe('POST');
      expect(req.request.body).toEqual({ user_guid: 'g2' });
      expect(req.request.url).not.toContain('g2');
      // Observed on demov2: the server accepts a plain body, and Baring has no session-key encryption,
      // so asking for encryption would send this authenticated call down the login-only ECDH path.
      expect(req.request.headers.has('enable-encryption')).toBeFalse();
      expect(req.request.context.get(SKIP_LOGOUT_ON_401)).toBeTrue();
      req.flush({ token: 'new-token' });
      httpMock.expectOne(environment.serverEndPoint + 'users/g2/userData').flush(profile);
    });

    it('loads the profile as the target user, explicitly, without logging out on 401', () => {
      service.switchTo(target).subscribe();
      httpMock.expectOne(tokenUrl).flush({ token: 'new-token' });
      const req = httpMock.expectOne(environment.serverEndPoint + 'users/g2/userData');
      expect(req.request.method).toBe('GET');
      expect(req.request.headers.get('x-access-token')).toBe('new-token');
      expect(req.request.context.get(SKIP_LOGOUT_ON_401)).toBeTrue();
      req.flush(profile);
    });

    it('touches no storage until both calls have succeeded', () => {
      service.switchTo(target).subscribe();
      httpMock.expectOne(tokenUrl).flush({ token: 'new-token' });
      expect(localStorage.getItem('authToken')).toBe(originalToken);
      expect(sessionStorage.getItem(SWITCH_SESSION_KEY)).toBeNull();
      expect(dispatch).not.toHaveBeenCalled();
      httpMock.expectOne(environment.serverEndPoint + 'users/g2/userData').flush(profile);
    });

    it('installs the new session exactly as a login does, then reloads into the landing page', () => {
      const result = switchWith('new-token', { user: profile });
      expect(result.done).toBeTrue();
      const expectedUser = { ...profile, account: admin.account };
      expect(dispatch).toHaveBeenCalledWith(setAuthData({ userData: expectedUser, token: 'new-token' }));
      expect(localStorage.getItem('authToken')).toBe('new-token');
      expect(localStorage.getItem('userGuid')).toBe('g2');
      expect(localStorage.getItem('userRole')).toBe('Fund Manager Role');
      expect(sessionStorage.getItem('activeSession')).toBe('true');
      expect(navigate).toHaveBeenCalledOnceWith('/dashboard');
    });

    it('accepts a profile that is not wrapped in { user }', () => {
      expect(switchWith('new-token', profile).done).toBeTrue();
    });

    it('drops the previous user’s cached fund and date selection and legacy token', () => {
      switchWith('new-token', { user: profile });
      expect(localStorage.getItem('fundState')).toBeNull();
      expect(localStorage.getItem('dateState')).toBeNull();
      expect(localStorage.getItem('fundInvestorToken')).toBeNull();
    });

    it('keeps the original session in this tab only, so it can be restored', () => {
      switchWith('new-token', { user: profile });
      const snapshot = JSON.parse(sessionStorage.getItem(SWITCH_SESSION_KEY) as string);
      expect(snapshot.token).toBe(originalToken);
      expect(snapshot.user.user_guid).toBe('admin-guid');
      expect(snapshot.switchedTo).toEqual({
        name: 'Rahul Sharma', email: 'rahul@x.com', guid: 'g2', role: 'Fund Manager Role',
      });
      expect(localStorage.getItem(SWITCH_SESSION_KEY)).toBeNull();
      expect(service.isSwitched()).toBeTrue();
      expect(service.viewingAs).toEqual({ name: 'Rahul Sharma', email: 'rahul@x.com', role: 'Fund Manager Role' });
    });

    it('lands an Investor on /documents and a SuperAdmin on /superadmin', () => {
      switchWith('t', { user: { ...profile, user_role: 'Investor' } });
      expect(navigate).toHaveBeenCalledWith('/documents');
      expect(service.landingFor({ ...profile, user_role: 'SuperAdmin' } as never)).toBe('/superadmin');
    });
  });

  describe('switchTo failures leave the current session untouched', () => {
    beforeEach(() => {
      setup();
      seedAdminSession();
    });

    function expectUntouched(): void {
      expect(localStorage.getItem('authToken')).toBe(originalToken);
      expect(localStorage.getItem('fundState')).toBe('admin-fund');
      expect(sessionStorage.getItem(SWITCH_SESSION_KEY)).toBeNull();
      expect(dispatch).not.toHaveBeenCalled();
      expect(navigate).not.toHaveBeenCalled();
    }

    it('when the token call is forbidden', () => {
      let status = 0;
      service.switchTo(target).subscribe({ error: (e) => (status = e.status) });
      httpMock.expectOne(tokenUrl).flush('no', { status: 403, statusText: 'Forbidden' });
      expect(status).toBe(403);
      expect(switchErrorMessage({ status }).text).toBe('You do not have permission to switch users.');
      expectUntouched();
    });

    it('when the token call answers 401, without logging the admin out', () => {
      let status = 0;
      service.switchTo(target).subscribe({ error: (e) => (status = e.status) });
      httpMock.expectOne(tokenUrl).flush('no', { status: 401, statusText: 'Unauthorized' });
      expect(status).toBe(401);
      expect(auth.logout).not.toHaveBeenCalled();
      expectUntouched();
    });

    it('when the server returns an errorMessage instead of a token', () => {
      let error: unknown;
      service.switchTo(target).subscribe({ error: (e) => (error = e) });
      httpMock.expectOne(tokenUrl).flush({ errorMessage: 'Target not allowed' });
      expect((error as SwitchError).code).toBe('failed');
      expectUntouched();
    });

    it('when the response carries no token', () => {
      let error: unknown;
      service.switchTo(target).subscribe({ error: (e) => (error = e) });
      httpMock.expectOne(tokenUrl).flush({});
      expect((error as SwitchError).code).toBe('failed');
      expectUntouched();
    });

    it('when the profile is not a usable user', () => {
      let error: unknown;
      service.switchTo(target).subscribe({ error: (e) => (error = e) });
      httpMock.expectOne(tokenUrl).flush({ token: 'new-token' });
      httpMock.expectOne(environment.serverEndPoint + 'users/g2/userData').flush({ user: { display_name: 'x' } });
      expect((error as SwitchError).code).toBe('bad-profile');
      expectUntouched();
    });

    it('when the profile call fails', () => {
      let status = 0;
      service.switchTo(target).subscribe({ error: (e) => (status = e.status) });
      httpMock.expectOne(tokenUrl).flush({ token: 'new-token' });
      httpMock.expectOne(environment.serverEndPoint + 'users/g2/userData').flush('x', { status: 500, statusText: 'x' });
      expect(status).toBe(500);
      expectUntouched();
    });

    it('rolls the snapshot back if installing the new session throws', () => {
      dispatch.and.throwError('store down');
      let error: unknown;
      service.switchTo(target).subscribe({ error: (e) => (error = e) });
      httpMock.expectOne(tokenUrl).flush({ token: 'new-token' });
      httpMock.expectOne(environment.serverEndPoint + 'users/g2/userData').flush(profile);
      expect((error as SwitchError).code).toBe('failed');
      expect(sessionStorage.getItem(SWITCH_SESSION_KEY)).toBeNull();
      expect(navigate).not.toHaveBeenCalled();
    });
  });

  describe('reset', () => {
    function seedSwitched(token = originalToken): void {
      sessionStorage.setItem(
        SWITCH_SESSION_KEY,
        JSON.stringify({ token, user: admin, switchedTo: { name: 'Rahul', email: 'r@x.com', guid: 'g2' } })
      );
      localStorage.setItem('authToken', 'switched-token');
      localStorage.setItem('userGuid', 'g2');
      localStorage.setItem('fundState', 'rahul-fund');
    }

    beforeEach(() => setup());

    it('fails when nothing is switched', (done) => {
      service.reset().subscribe({
        error: (e) => {
          expect(e.code).toBe('no-session');
          done();
        },
      });
    });

    it('restores the original session, forgets the switched user’s cache and reloads', () => {
      seedSwitched();
      let done = false;
      service.reset().subscribe(() => (done = true));
      expect(done).toBeTrue();
      expect(dispatch).toHaveBeenCalledWith(setAuthData({ userData: admin as never, token: originalToken }));
      expect(localStorage.getItem('authToken')).toBe(originalToken);
      expect(localStorage.getItem('userGuid')).toBe('admin-guid');
      expect(localStorage.getItem('userRole')).toBe(SWITCH_USER_ROLE);
      expect(localStorage.getItem('fundState')).toBeNull();
      expect(sessionStorage.getItem(SWITCH_SESSION_KEY)).toBeNull();
      expect(service.isSwitched()).toBeFalse();
      expect(navigate).toHaveBeenCalledOnceWith('/dashboard');
    });

    it('refuses when the original token has expired and keeps the snapshot', (done) => {
      seedSwitched(jwt(-60));
      service.reset().subscribe({
        error: (e) => {
          expect(e.code).toBe('expired');
          expect(sessionStorage.getItem(SWITCH_SESSION_KEY)).not.toBeNull();
          expect(navigate).not.toHaveBeenCalled();
          done();
        },
      });
    });

    it('treats a token it cannot read as unexpired and lets the server decide', () => {
      seedSwitched('not-a-jwt');
      let done = false;
      service.reset().subscribe(() => (done = true));
      expect(done).toBeTrue();
    });

    it('ignores a corrupt snapshot', () => {
      sessionStorage.setItem(SWITCH_SESSION_KEY, '{not json');
      expect(service.isSwitched()).toBeFalse();
      expect(service.viewingAs).toBeNull();
    });
  });

  describe('switchErrorMessage', () => {
    it('never leaks server internals', () => {
      expect(switchErrorMessage(new Error('stack at db.js:1')).text).toBe('Unable to switch user. Please try again.');
      expect(switchErrorMessage({ status: 401 }).text).toBe('Your session has expired. Please sign in again.');
      expect(switchErrorMessage(new SwitchError('same-user')).severity).toBe('warn');
      expect(switchErrorMessage(new SwitchError('expired')).text).toContain('original session has expired');
      expect(switchErrorMessage(new SwitchError('disabled')).text).toContain('not available');
    });
  });
});
