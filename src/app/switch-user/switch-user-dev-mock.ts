import { HttpInterceptorFn, HttpResponse, HttpErrorResponse } from '@angular/common/http';
import { inject } from '@angular/core';
import { Observable, of, throwError, timer } from 'rxjs';
import { mergeMap } from 'rxjs/operators';
import { AuthService } from '../core/services/auth.service';
import { SWITCH_USER_MOCK_KEY, readStoredSwitchUserMode, switchUserApiMode } from './switch-user.rollout';

export { SWITCH_USER_MOCK_KEY };

/**
 * DEV-ONLY MOCK for the Switch User API. It lets the whole flow (pickers, loading, empty, error,
 * switch, banner, return) be exercised locally without calling any real endpoint or touching a
 * real user, while the API Governance Gate (docs/switch-user-api-gate.md) is still open.
 *
 * It proves UI behaviour only. It says nothing about the real backend.
 *
 * It is ON by default in a dev build (`ng serve`). To pick a variant or turn it off, use the
 * browser console, then reload:
 *   localStorage.setItem('switchUserMock', 'on')        normal data (the default)
 *   localStorage.setItem('switchUserMock', 'off')       mock off: the pop-up shows "Pending API approval"
 *   localStorage.setItem('switchUserMock', 'slow')      3 second responses (loading states)
 *   localStorage.setItem('switchUserMock', 'empty')     no roles / no users
 *   localStorage.setItem('switchUserMock', 'error')     server errors (retry paths)
 *   localStorage.setItem('switchUserMock', 'forbidden') 403 on the token call
 *   localStorage.setItem('switchUserMock', 'real')      NO mock: calls go to the real backend (see switch-user.rollout.ts)
 * Back to the default: localStorage.removeItem('switchUserMock')
 *
 * Guarantees:
 *  - Inert unless the rollout mode is 'mock', which needs isDevMode(): a production build never uses it.
 *  - In mock mode SWITCH_USER_API_ENABLED is true and this interceptor answers every Switch User call,
 *    so a real request cannot go out while the mock is on.
 *  - The mock token is the signed-in user's own token, so the real session is not broken by a fake
 *    one, and the mock profile keeps that user's real guid, so later app requests still work.
 */
export type SwitchUserMockMode = 'on' | 'slow' | 'empty' | 'error' | 'forbidden';

const MODES: readonly SwitchUserMockMode[] = ['on', 'slow', 'empty', 'error', 'forbidden'];
const SLOW_MS = 3000;
const NORMAL_MS = 250;

/**
 * The active mock variant, or null when the mock is not answering the calls.
 * The mock answers only when the rollout mode is 'mock' (switch-user.rollout.ts): never in a
 * production build, and not when the dev switch says 'real' or 'off'.
 */
export function switchUserMockMode(): SwitchUserMockMode | null {
  if (switchUserApiMode() !== 'mock') {
    return null;
  }
  const stored = readStoredSwitchUserMode();
  return MODES.find((mode) => mode === stored) ?? 'on';
}

interface MockUser {
  user_id: number;
  user_guid: string;
  display_name: string;
  email: string;
  user_sub_role: string;
  user_role: string;
}

// Sample data only. Role names mirror the 13 roles the real backend offers (observed on demov2),
// each with a few sample users, so the pickers can be judged with a realistic list length.
const MOCK_ROLE_NAMES = [
  'AIFM Service Role', 'FA Role', 'Investor Role', 'IT Admin Role', 'KYC_OPS_ROLE', 'Operations Role',
  'Product Role', 'Prospective Advisor Role', 'Prospective Investor Role', 'Relationship Manager Role',
  'Sales Role', 'Single Login Distributor Role', 'SRM Role',
];
const MOCK_FIRST = ['Asha', 'Rohan', 'Meera', 'Kabir', 'Isha', 'Dev', 'Nisha', 'Arjun'];
const MOCK_LAST = ['Verma', 'Iyer', 'Nair', 'Shah', 'Rao', 'Mehta', 'Das', 'Kapoor'];

function buildMockUsers(): Record<string, MockUser[]> {
  const out: Record<string, MockUser[]> = {};
  MOCK_ROLE_NAMES.forEach((role, r) => {
    const count = 4 + (r % 4); // 4 to 7 users per role
    out[role] = Array.from({ length: count }, (_, i) => {
      const first = MOCK_FIRST[(r + i) % MOCK_FIRST.length];
      const last = MOCK_LAST[(r * 3 + i) % MOCK_LAST.length];
      return {
        user_id: 9000 + r * 100 + i,
        user_guid: 'mock-guid-' + r + '-' + i,
        display_name: first + ' ' + last,
        email: (first + '.' + last).toLowerCase() + '.' + r + i + '@example.test',
        user_sub_role: role,
        user_role: role.replace(/\s+/g, ''),
      };
    });
  });
  return out;
}

const MOCK_USERS: Record<string, MockUser[]> = buildMockUsers();
const ALL_USERS = Object.values(MOCK_USERS).flat();

function ok(body: unknown, wait: number): Observable<HttpResponse<unknown>> {
  return timer(wait).pipe(mergeMap(() => of(new HttpResponse({ status: 200, body }))));
}

function fail(status: number, wait: number): Observable<never> {
  return timer(wait).pipe(
    mergeMap(() => throwError(() => new HttpErrorResponse({ status, statusText: status === 403 ? 'Forbidden' : 'Server Error' })))
  );
}

/** Builds a token-shaped string whose `exp` is an hour away, so "Return to my account" treats it as live. */
function mockJwt(): string {
  const payload = btoa(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + 3600, mock: true }));
  return `mock.${payload}.mock`;
}

export const switchUserDevMockInterceptor: HttpInterceptorFn = (req, next) => {
  const mode = switchUserMockMode();
  if (!mode) {
    return next(req);
  }

  const url = req.url.split('?')[0];
  const wait = mode === 'slow' ? SLOW_MS : NORMAL_MS;

  if (req.method === 'GET' && url.endsWith('/accounts/user/roles')) {
    if (mode === 'error') return fail(500, wait);
    const userSubRoles = mode === 'empty' ? [] : Object.keys(MOCK_USERS).map((user_sub_role) => ({ user_sub_role }));
    return ok({ userSubRoles }, wait);
  }

  const usersMatch = /\/accounts\/user\/roles\/([^/]+)\/users$/.exec(url);
  if (req.method === 'GET' && usersMatch) {
    if (mode === 'error') return fail(500, wait);
    const users = mode === 'empty' ? [] : MOCK_USERS[decodeURIComponent(usersMatch[1])] ?? [];
    return ok({ users }, wait);
  }

  if (req.method === 'POST' && url.endsWith('/accounts/user/token')) {
    if (mode === 'forbidden') return fail(403, wait);
    if (mode === 'error') return fail(500, wait);
    // The signed-in user's own token: the real session keeps working after the mock swap.
    return ok({ token: localStorage.getItem('authToken') || mockJwt() }, wait);
  }

  const profileMatch = /\/users\/([^/]+)\/userData$/.exec(url);
  if (req.method === 'GET' && profileMatch) {
    const target = ALL_USERS.find((u) => u.user_guid === decodeURIComponent(profileMatch[1]));
    if (!target) return fail(404, wait);
    const current = inject(AuthService).userDetails as unknown as Record<string, unknown> | undefined;
    // Keep the real user's guid and data; only the identity shown and the role change.
    const user = {
      ...(current ?? {}),
      user_guid: (current?.['user_guid'] as string) || localStorage.getItem('userGuid') || target.user_guid,
      display_name: target.display_name,
      email: target.email,
      user_role: target.user_role,
      user_sub_role: target.user_sub_role,
    };
    return ok({ user }, wait);
  }

  return next(req);
};
