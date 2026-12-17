import { HttpClient, HttpContext, HttpHeaders } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Store } from '@ngrx/store';
import { Observable, throwError } from 'rxjs';
import { map, switchMap } from 'rxjs/operators';
import { environment } from '../../environments/environment';
import { AuthService } from '../core/services/auth.service';
import { setAuthData } from '../store/auth/auth.actions';
import { SKIP_LOGOUT_ON_401 } from './skip-logout-on-401';
import { SwitchError } from './switch-error';
import { SWITCH_SESSION_KEY, canUseSwitchUser, hasSwitchSnapshot } from './switch-user-access';
import { SWITCH_USER_API_ENABLED, SWITCH_USER_NAVIGATE } from './switch-user.config';
import { SwitcherUser } from './user-switching.service';

/** The parts of a user profile the swap depends on. Everything else is carried through untouched. */
export interface SessionUser {
  user_guid: string;
  user_role: string;
  user_sub_role?: string;
  display_name?: string;
  email?: string;
  account?: unknown;
  [key: string]: unknown;
}

interface SwitchedTo {
  name: string;
  email: string;
  guid: string;
  role?: string;
}

/** The signed-in identity captured before switching; restored by reset(). Lives in this tab only. */
interface OriginalSession {
  token: string;
  user: SessionUser;
  switchedTo: SwitchedTo;
}

/** localStorage keys that belong to the previous user and must not leak into the next one. */
const PER_USER_CACHE_KEYS = ['fundInvestorToken', 'fundState', 'dateState'];

/**
 * Server-authorized user switching.
 *
 * switchTo(): POST accounts/user/token (guid in the body only) -> a token for the target user, then
 * GET users/{guid}/userData with that token, then installs the new session exactly as login does and
 * hard-reloads into that user's landing page. Nothing in storage changes until BOTH calls succeed,
 * so any failure leaves the administrator's own session intact.
 *
 * The original session is held in sessionStorage (this tab only, cleared when the tab closes) so
 * reset() can restore it. Authorization is the backend's job; the checks here are defence in depth.
 */
@Injectable({ providedIn: 'root' })
export class UserSwitchSessionService {
  private readonly http = inject(HttpClient);
  private readonly store = inject(Store);
  private readonly auth = inject(AuthService);
  private readonly enabled = inject(SWITCH_USER_API_ENABLED);
  private readonly navigate = inject(SWITCH_USER_NAVIGATE);

  isSwitched(): boolean {
    return this.readOriginal() !== null;
  }

  /** Who this tab is currently "viewing as", for the banner. */
  get viewingAs(): { name: string; email: string; role: string | null } | null {
    const original = this.readOriginal();
    return original
      ? { name: original.switchedTo.name, email: original.switchedTo.email, role: original.switchedTo.role ?? null }
      : null;
  }

  switchTo(target: SwitcherUser): Observable<void> {
    if (!this.enabled) {
      return throwError(() => new SwitchError('disabled', 'User switching is not enabled.'));
    }
    const current = this.auth.userDetails as unknown as SessionUser | null;
    const currentToken = localStorage.getItem('authToken');
    if (!current || !currentToken) {
      return throwError(() => new SwitchError('no-session', 'No active session to switch from.'));
    }
    if (hasSwitchSnapshot()) {
      // Nesting would overwrite the original identity; the user must return first. Any snapshot
      // blocks, even an unreadable one: failing closed is safer than overwriting the way back.
      return throwError(() => new SwitchError('failed', 'Return to your own account before switching again.'));
    }
    if (!canUseSwitchUser(current)) {
      return throwError(() => new SwitchError('forbidden', 'This role may not switch users.'));
    }
    if (current.user_guid === target.id) {
      return throwError(() => new SwitchError('same-user', 'Already signed in as this user.'));
    }

    const original: OriginalSession = {
      token: currentToken,
      user: current,
      switchedTo: { name: target.name, email: target.email, guid: target.id },
    };

    return this.requestToken(target.id).pipe(
      switchMap((token) => this.fetchProfile(target.id, token, current).pipe(map((user) => ({ token, user })))),
      map(({ token, user }) => this.applySession(original, token, user))
    );
  }

  reset(): Observable<void> {
    const original = this.readOriginal();
    if (!original) {
      return throwError(() => new SwitchError('no-session', 'There is no switched session to return from.'));
    }
    if (this.isExpired(original.token)) {
      return throwError(() => new SwitchError('expired', 'Your original session has expired.'));
    }
    return new Observable<void>((observer) => {
      try {
        this.install(original.token, original.user);
        sessionStorage.removeItem(SWITCH_SESSION_KEY);
        this.navigate(this.landingFor(original.user));
        observer.next();
        observer.complete();
      } catch {
        observer.error(new SwitchError('failed', 'Unable to restore the original session.'));
      }
    });
  }

  /** Mirrors the post-login redirect in LoginComponent. */
  landingFor(user: Pick<SessionUser, 'user_role'>): string {
    if (user.user_role === 'SuperAdmin') {
      return '/superadmin';
    }
    return user.user_role === 'Investor' ? '/documents' : '/dashboard';
  }

  /**
   * The guid travels only in the request body, never in the URL (URLs end up in history, proxy and
   * access logs). No `enable-encryption` header: on demov2 this endpoint answered 200 to a plain body,
   * and Baring has no session-key encryption (its encryption paths are login-only), so asking for
   * encryption would send an authenticated call down the wrong path. Verified on demov2 only; Baring's
   * own host is still UNVERIFIED (see docs/switch-user-api-gate.md).
   */
  private requestToken(userGuid: string): Observable<string> {
    return this.http
      .post<{ errorMessage?: string; token?: string }>(
        environment.aifEndPoint + 'accounts/user/token',
        { user_guid: userGuid },
        { context: new HttpContext().set(SKIP_LOGOUT_ON_401, true) }
      )
      .pipe(
        map((res) => {
          if (!res || res.errorMessage || !res.token) {
            throw new SwitchError('failed', res?.errorMessage || 'No token returned.');
          }
          return res.token;
        })
      );
  }

  private fetchProfile(userGuid: string, token: string, current: SessionUser): Observable<SessionUser> {
    // Explicit header: the interceptor leaves a caller-supplied x-access-token untouched, so this
    // call runs as the target user without changing any stored token yet.
    return this.http
      .get<{ user?: SessionUser } & Partial<SessionUser>>(
        environment.serverEndPoint + 'users/' + encodeURIComponent(userGuid) + '/userData',
        {
          headers: new HttpHeaders({ 'x-access-token': token }),
          context: new HttpContext().set(SKIP_LOGOUT_ON_401, true),
        }
      )
      .pipe(
        map((res) => {
          const user = (res && res.user ? res.user : res) as Partial<SessionUser> | null;
          if (!user || !user.user_guid || !user.user_role) {
            throw new SwitchError('bad-profile', 'Unexpected user profile response.');
          }
          return { ...user, account: user.account || current.account } as SessionUser;
        })
      );
  }

  private applySession(original: OriginalSession, token: string, user: SessionUser): void {
    const snapshot: OriginalSession = {
      ...original,
      switchedTo: { ...original.switchedTo, role: user.user_sub_role || user.user_role },
    };
    sessionStorage.setItem(SWITCH_SESSION_KEY, JSON.stringify(snapshot));
    try {
      this.install(token, user);
    } catch {
      sessionStorage.removeItem(SWITCH_SESSION_KEY);
      throw new SwitchError('failed', 'Unable to start the switched session.');
    }
    this.navigate(this.landingFor(user));
  }

  /**
   * Stores a session the way LoginComponent.userValidate does (store + authToken + userGuid +
   * userRole + activeSession), then forgets the previous user's cached selections. The cache keys
   * are removed AFTER the dispatch because the store's localStorage sync rewrites them on every action.
   */
  private install(token: string, user: SessionUser): void {
    this.store.dispatch(setAuthData({ userData: user, token }));
    localStorage.setItem('authToken', token);
    localStorage.setItem('userGuid', user.user_guid);
    localStorage.setItem('userRole', user.user_sub_role ?? '');
    sessionStorage.setItem('activeSession', 'true');
    PER_USER_CACHE_KEYS.forEach((key) => localStorage.removeItem(key));
  }

  private readOriginal(): OriginalSession | null {
    const raw = sessionStorage.getItem(SWITCH_SESSION_KEY);
    if (!raw) {
      return null;
    }
    try {
      const parsed = JSON.parse(raw) as Partial<OriginalSession> | null;
      return parsed && typeof parsed.token === 'string' && parsed.user && parsed.switchedTo
        ? (parsed as OriginalSession)
        : null;
    } catch {
      return null;
    }
  }

  /** Best-effort check of the JWT `exp` claim (seconds or milliseconds); false if unreadable. */
  private isExpired(token: string): boolean {
    try {
      const payload = JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
      if (typeof payload.exp !== 'number') {
        return false;
      }
      const expMs = payload.exp > 1e12 ? payload.exp : payload.exp * 1000;
      return expMs <= Date.now();
    } catch {
      return false;
    }
  }
}
