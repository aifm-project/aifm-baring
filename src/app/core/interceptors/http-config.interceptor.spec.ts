import { HttpClient, HttpContext, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { NgxSpinnerService } from 'ngx-spinner';
import { environment } from '../../../environments/environment';
import { SKIP_LOGOUT_ON_401 } from '../../switch-user/skip-logout-on-401';
import { AuthService } from '../services/auth.service';
import { PreAuthEncryptionService } from '../services/pre-auth-encryption.service';
import { httpConfigInterceptor } from './http-config.interceptor';

describe('httpConfigInterceptor: 401 handling', () => {
  let http: HttpClient;
  let httpMock: HttpTestingController;
  let logout: jasmine.Spy;
  const url = environment.serverEndPoint + 'something';

  beforeEach(() => {
    logout = jasmine.createSpy('logout');
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([httpConfigInterceptor])),
        provideHttpClientTesting(),
        { provide: AuthService, useValue: { logout } },
        { provide: NgxSpinnerService, useValue: { show: () => undefined, hide: () => undefined } },
        { provide: PreAuthEncryptionService, useValue: {} },
      ],
    });
    http = TestBed.inject(HttpClient);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpMock.verify());

  it('logs the user out on a 401 (existing behaviour)', () => {
    http.get(url).subscribe({ error: () => undefined });
    httpMock.expectOne(url).flush('', { status: 401, statusText: 'Unauthorized' });
    expect(logout).toHaveBeenCalledTimes(1);
  });

  it('does not log out on a 401 when the request opts out, and still surfaces the error', () => {
    let status: number | undefined;
    http
      .get(url, { context: new HttpContext().set(SKIP_LOGOUT_ON_401, true) })
      .subscribe({ error: (e) => (status = e.status) });
    httpMock.expectOne(url).flush('', { status: 401, statusText: 'Unauthorized' });
    expect(logout).not.toHaveBeenCalled();
    expect(status).toBe(401);
  });

  it('does not log out on other errors', () => {
    http.get(url).subscribe({ error: () => undefined });
    httpMock.expectOne(url).flush('', { status: 403, statusText: 'Forbidden' });
    expect(logout).not.toHaveBeenCalled();
  });
});
