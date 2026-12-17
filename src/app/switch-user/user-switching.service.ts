import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, throwError } from 'rxjs';
import { map } from 'rxjs/operators';
import { environment } from '../../environments/environment';
import { SwitchError } from './switch-error';
import { SWITCH_USER_API_ENABLED } from './switch-user.config';

export interface SwitcherRole {
  id: string;
  name: string;
}

export interface SwitcherUser {
  /** The user's guid: the only identifier sent when switching. */
  id: string;
  userId: number;
  name: string;
  email: string;
  label: string;
}

interface RolesResponse {
  errorMessage?: string;
  userSubRoles?: { user_sub_role: string }[];
}

interface UsersResponse {
  errorMessage?: string;
  users?: { user_id: number; user_guid: string; display_name: string; email: string; user_sub_role: string }[];
}

/**
 * Read-only lookups for the Switch User pop-up.
 *   Roles: GET {aifEndPoint}accounts/user/roles
 *   Users: GET {aifEndPoint}accounts/user/roles/{role}/users
 * x-access-token is added by http-config.interceptor; the backend decides who may see what.
 * Refuses to send anything while the API is not approved (SWITCH_USER_API_ENABLED).
 */
@Injectable({ providedIn: 'root' })
export class UserSwitchingService {
  private readonly http = inject(HttpClient);
  private readonly enabled = inject(SWITCH_USER_API_ENABLED);

  getRoles(): Observable<SwitcherRole[]> {
    if (!this.enabled) {
      return throwError(() => new SwitchError('disabled', 'User switching is not enabled.'));
    }
    return this.http.get<RolesResponse>(environment.aifEndPoint + 'accounts/user/roles').pipe(
      map((res) => {
        this.assertOk(res);
        const seen = new Set<string>();
        return (res?.userSubRoles ?? [])
          .map((r) => (r && r.user_sub_role ? r.user_sub_role.trim() : ''))
          .filter((name) => !!name && !seen.has(name) && !!seen.add(name))
          .map((name) => ({ id: name, name }));
      })
    );
  }

  getUsersByRole(roleName: string): Observable<SwitcherUser[]> {
    if (!this.enabled) {
      return throwError(() => new SwitchError('disabled', 'User switching is not enabled.'));
    }
    if (!roleName) {
      return throwError(() => new Error('A role is required.'));
    }
    const url = environment.aifEndPoint + 'accounts/user/roles/' + encodeURIComponent(roleName) + '/users';
    return this.http.get<UsersResponse>(url).pipe(
      map((res) => {
        this.assertOk(res);
        const seen = new Set<string>();
        return (res?.users ?? [])
          .filter((u) => !!u && !!u.user_guid && !seen.has(u.user_guid) && !!seen.add(u.user_guid))
          .map((u) => {
            const name = (u.display_name || '').trim() || u.email;
            return {
              id: u.user_guid,
              userId: u.user_id,
              name,
              email: u.email,
              label: u.email ? `${name} — ${u.email}` : name,
            };
          });
      })
    );
  }

  private assertOk(res: { errorMessage?: string } | null): void {
    if (res?.errorMessage) {
      throw new Error(res.errorMessage);
    }
  }
}
