import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../environments/environment';
import { AuthService } from '../core/services/auth.service';
import { SWITCH_USER_ROLE } from './switch-user-access';
import { SWITCH_USER_API_ENABLED } from './switch-user.config';
import { SwitchError } from './switch-error';
import { SwitcherRole, SwitcherUser, UserSwitchingService } from './user-switching.service';

describe('UserSwitchingService', () => {
  let service: UserSwitchingService;
  let httpMock: HttpTestingController;
  const rolesUrl = environment.aifEndPoint + 'accounts/user/roles';
  let currentUser: { user_sub_role?: string } | null;

  function setup(enabled: boolean): void {
    currentUser = { user_sub_role: SWITCH_USER_ROLE };
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: SWITCH_USER_API_ENABLED, useValue: enabled },
        { provide: AuthService, useValue: { get userDetails() { return currentUser; } } },
      ],
    });
    service = TestBed.inject(UserSwitchingService);
    httpMock = TestBed.inject(HttpTestingController);
  }

  afterEach(() => httpMock.verify());

  describe('while the API is not approved (default)', () => {
    beforeEach(() => setup(false));

    it('refuses to look up roles and sends no request', (done) => {
      service.getRoles().subscribe({
        error: (e) => {
          expect(e instanceof SwitchError && e.code).toBe('disabled');
          httpMock.expectNone(rolesUrl);
          done();
        },
      });
    });

    it('refuses to look up users and sends no request', (done) => {
      service.getUsersByRole('Investor Role').subscribe({
        error: (e) => {
          expect(e instanceof SwitchError && e.code).toBe('disabled');
          httpMock.expectNone(() => true);
          done();
        },
      });
    });
  });

  describe('for anyone who is not the AIFM Service Role (defence in depth: the UI gate is not trusted)', () => {
    beforeEach(() => setup(true));

    const others: Array<[string, { user_sub_role?: string } | null]> = [
      ['an Investor', { user_sub_role: 'Investor Role' }],
      ['a different case', { user_sub_role: 'aifm service role' }],
      ['trailing whitespace', { user_sub_role: 'AIFM Service Role ' }],
      ['no sub-role', {}],
      ['no profile loaded', null],
    ];

    for (const [label, user] of others) {
      it('refuses to look up roles for ' + label + ' and sends no request', (done) => {
        currentUser = user;
        service.getRoles().subscribe({
          error: (e) => {
            expect(e instanceof SwitchError && e.code).toBe('forbidden');
            httpMock.expectNone(() => true);
            done();
          },
        });
      });

      it('refuses to look up users for ' + label + ' and sends no request', (done) => {
        currentUser = user;
        service.getUsersByRole('Investor Role').subscribe({
          error: (e) => {
            expect(e instanceof SwitchError && e.code).toBe('forbidden');
            httpMock.expectNone(() => true);
            done();
          },
        });
      });
    }
  });

  describe('once enabled', () => {
    beforeEach(() => setup(true));

    it('is off by default once the dev mock is switched off (production always is)', () => {
      // The default follows the dev mock switch (switch-user.config.ts); see the dev mock spec.
      localStorage.setItem('switchUserMock', 'off');
      try {
        TestBed.resetTestingModule();
        TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
        expect(TestBed.inject(SWITCH_USER_API_ENABLED)).toBeFalse();
        httpMock = TestBed.inject(HttpTestingController);
      } finally {
        localStorage.removeItem('switchUserMock');
      }
    });

    it('loads roles, trimming blanks and removing duplicates', () => {
      let roles: SwitcherRole[] = [];
      service.getRoles().subscribe((r) => (roles = r));
      httpMock.expectOne(rolesUrl).flush({
        userSubRoles: [
          { user_sub_role: ' AIFM Service Role ' },
          { user_sub_role: 'Investor Role' },
          { user_sub_role: 'Investor Role' },
          { user_sub_role: '' },
          { user_sub_role: '   ' },
        ],
      });
      expect(roles).toEqual([
        { id: 'AIFM Service Role', name: 'AIFM Service Role', label: 'AIFM Service Role' },
        { id: 'Investor Role', name: 'Investor Role', label: 'Investor Role' },
      ]);
    });

    it('keeps the backend role string as the id and tidies only the display label', () => {
      let roles: SwitcherRole[] = [];
      service.getRoles().subscribe((r) => (roles = r));
      httpMock.expectOne(rolesUrl).flush({ userSubRoles: [{ user_sub_role: 'KYC_OPS_ROLE' }] });
      expect(roles).toEqual([{ id: 'KYC_OPS_ROLE', name: 'KYC_OPS_ROLE', label: 'KYC OPS ROLE' }]);
    });

    it('returns an empty list when the server sends no roles', () => {
      let roles: SwitcherRole[] | undefined;
      service.getRoles().subscribe((r) => (roles = r));
      httpMock.expectOne(rolesUrl).flush({});
      expect(roles).toEqual([]);
    });

    it('turns a server errorMessage into an error', () => {
      let message = '';
      service.getRoles().subscribe({ error: (e: Error) => (message = e.message) });
      httpMock.expectOne(rolesUrl).flush({ errorMessage: 'Not allowed' });
      expect(message).toBe('Not allowed');
    });

    it('url-encodes the role when loading users', () => {
      service.getUsersByRole('IT Admin Role/x').subscribe();
      httpMock
        .expectOne(environment.aifEndPoint + 'accounts/user/roles/IT%20Admin%20Role%2Fx/users')
        .flush({ users: [] });
    });

    it('maps users, drops entries without a guid and removes duplicates', () => {
      let users: SwitcherUser[] = [];
      service.getUsersByRole('Investor Role').subscribe((u) => (users = u));
      httpMock.expectOne(environment.aifEndPoint + 'accounts/user/roles/Investor%20Role/users').flush({
        users: [
          { user_id: 1, user_guid: 'g1', display_name: ' Asha Rao ', email: 'asha@x.com', user_sub_role: 'Investor Role' },
          { user_id: 2, user_guid: 'g1', display_name: 'Dup', email: 'dup@x.com', user_sub_role: 'Investor Role' },
          { user_id: 3, user_guid: '', display_name: 'No Guid', email: 'n@x.com', user_sub_role: 'Investor Role' },
          { user_id: 4, user_guid: 'g4', display_name: '', email: 'only@x.com', user_sub_role: 'Investor Role' },
          { user_id: 5, user_guid: 'g5', display_name: 'No Mail', email: '', user_sub_role: 'Investor Role' },
        ],
      });
      expect(users.map((u) => u.id)).toEqual(['g1', 'g4', 'g5']);
      expect(users[0]).toEqual({
        id: 'g1', userId: 1, name: 'Asha Rao', email: 'asha@x.com', label: 'Asha Rao — asha@x.com',
      });
      expect(users[1].name).toBe('only@x.com');
      expect(users[2].label).toBe('No Mail');
    });

    it('rejects an empty role without sending a request', (done) => {
      service.getUsersByRole('').subscribe({
        error: () => {
          httpMock.expectNone(() => true);
          done();
        },
      });
    });
  });
});
