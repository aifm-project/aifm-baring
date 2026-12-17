import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { fakeAsync, TestBed, tick } from '@angular/core/testing';
import { AuthService } from '../core/services/auth.service';
import {
  SWITCH_USER_MOCK_KEY,
  switchUserDevMockInterceptor,
  switchUserMockMode,
} from './switch-user-dev-mock';
import { SWITCH_USER_API_ENABLED } from './switch-user.config';

describe('Switch User dev mock', () => {
  let http: HttpClient;
  let backend: HttpTestingController;

  const setup = (): void => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([switchUserDevMockInterceptor])),
        provideHttpClientTesting(),
        { provide: AuthService, useValue: { userDetails: { user_guid: 'real-admin-guid', account: 'acc' } } },
      ],
    });
    http = TestBed.inject(HttpClient);
    backend = TestBed.inject(HttpTestingController);
  };

  afterEach(() => localStorage.removeItem(SWITCH_USER_MOCK_KEY));

  describe('by default in a dev build', () => {
    it('uses the real API: no mock answers, requests reach the network', () => {
      localStorage.removeItem(SWITCH_USER_MOCK_KEY);
      expect(switchUserMockMode()).toBeNull();
      setup();
      expect(TestBed.inject(SWITCH_USER_API_ENABLED)).toBeTrue();
      http.get('https://host.test/api/accounts/user/roles').subscribe();
      backend.expectOne('https://host.test/api/accounts/user/roles').flush({});
      backend.verify();
    });
  });

  describe('when the switch is off', () => {
    beforeEach(() => localStorage.setItem(SWITCH_USER_MOCK_KEY, 'off'));

    it('reports no mock mode and keeps the API disabled', () => {
      expect(switchUserMockMode()).toBeNull();
      setup();
      expect(TestBed.inject(SWITCH_USER_API_ENABLED)).toBeFalse();
    });

    it('ignores unknown switch values (fails closed)', () => {
      localStorage.setItem(SWITCH_USER_MOCK_KEY, 'true');
      expect(switchUserMockMode()).toBeNull();
    });

    it('passes requests through untouched', () => {
      setup();
      http.get('https://host.test/api/accounts/user/roles').subscribe();
      backend.expectOne('https://host.test/api/accounts/user/roles').flush({});
      backend.verify();
    });
  });

  describe('when the switch is on', () => {
    beforeEach(() => localStorage.setItem(SWITCH_USER_MOCK_KEY, 'on'));

    it('enables the API flag, and only because the mock answers the calls', () => {
      setup();
      expect(switchUserMockMode()).toBe('on');
      expect(TestBed.inject(SWITCH_USER_API_ENABLED)).toBeTrue();
    });

    it('answers the roles call without any request reaching the network', fakeAsync(() => {
      setup();
      let body: any;
      http.get('https://host.test/api/accounts/user/roles').subscribe((b) => (body = b));
      tick(300);
      expect(body.userSubRoles.length).toBeGreaterThan(0);
      backend.verify();
    }));

    it('answers the users call for a role, URL-decoding the role name', fakeAsync(() => {
      setup();
      let body: any;
      http
        .get('https://host.test/api/accounts/user/roles/' + encodeURIComponent('Operations Role') + '/users')
        .subscribe((b) => (body = b));
      tick(300);
      expect(body.users[0].user_guid).toBe('mock-guid-5-0');
      backend.verify();
    }));

    it('returns the signed-in user token for the token call, never a fabricated credential', fakeAsync(() => {
      setup();
      localStorage.setItem('authToken', 'real.session.token');
      let body: any;
      http.post('https://host.test/api/accounts/user/token', { user_guid: 'mock-guid-2-0' }).subscribe((b) => (body = b));
      tick(300);
      expect(body.token).toBe('real.session.token');
      localStorage.removeItem('authToken');
      backend.verify();
    }));

    it('keeps the real guid in the mock profile so later app requests still work', fakeAsync(() => {
      setup();
      let body: any;
      http.get('https://host.test/api/v1/users/mock-guid-2-0/userData').subscribe((b) => (body = b));
      tick(300);
      expect(body.user.user_guid).toBe('real-admin-guid');
      expect(body.user.email).toBe('meera.das.20@example.test');
      expect(body.user.user_sub_role).toBe('Investor Role');
      expect(body.user.account).toBe('acc');
      backend.verify();
    }));

    it('answers 404 for a profile it does not know', fakeAsync(() => {
      setup();
      let status = 0;
      http.get('https://host.test/api/v1/users/nobody/userData').subscribe({ error: (e) => (status = e.status) });
      tick(300);
      expect(status).toBe(404);
    }));

    it('does not touch unrelated requests', () => {
      setup();
      http.get('https://host.test/api/v1/funds').subscribe();
      backend.expectOne('https://host.test/api/v1/funds').flush({});
    });
  });

  describe('failure modes', () => {
    it('empty returns no roles and no users', fakeAsync(() => {
      localStorage.setItem(SWITCH_USER_MOCK_KEY, 'empty');
      setup();
      let roles: any;
      let users: any;
      http.get('https://host.test/api/accounts/user/roles').subscribe((b) => (roles = b));
      http.get('https://host.test/api/accounts/user/roles/Investor%20Role/users').subscribe((b) => (users = b));
      tick(300);
      expect(roles.userSubRoles).toEqual([]);
      expect(users.users).toEqual([]);
    }));

    it('error fails the lookups with a 500', fakeAsync(() => {
      localStorage.setItem(SWITCH_USER_MOCK_KEY, 'error');
      setup();
      let status = 0;
      http.get('https://host.test/api/accounts/user/roles').subscribe({ error: (e) => (status = e.status) });
      tick(300);
      expect(status).toBe(500);
    }));

    it('forbidden fails the token call with a 403', fakeAsync(() => {
      localStorage.setItem(SWITCH_USER_MOCK_KEY, 'forbidden');
      setup();
      let status = 0;
      http.post('https://host.test/api/accounts/user/token', {}).subscribe({ error: (e) => (status = e.status) });
      tick(300);
      expect(status).toBe(403);
    }));

    it('slow holds the response for about 3 seconds', fakeAsync(() => {
      localStorage.setItem(SWITCH_USER_MOCK_KEY, 'slow');
      setup();
      let done = false;
      http.get('https://host.test/api/accounts/user/roles').subscribe(() => (done = true));
      tick(1000);
      expect(done).toBeFalse();
      tick(2100);
      expect(done).toBeTrue();
    }));
  });
});
