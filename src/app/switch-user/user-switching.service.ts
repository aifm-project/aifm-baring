import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, throwError } from 'rxjs';
import { map } from 'rxjs/operators';
import { environment } from '../../environments/environment';
import { AuthService } from '../core/services/auth.service';
import { SwitchError } from './switch-error';
import { canUseSwitchUser } from './switch-user-access';
import { SWITCH_USER_API_ENABLED } from './switch-user.config';

export interface SwitcherRole {
  /** The role string exactly as the backend sends it. This is what goes back in the users call. */
  id: string;
  name: string;
  /** What the picker shows: same role, tidied for reading ("KYC_OPS_ROLE" -> "KYC OPS ROLE"). */
  label?: string;
}

/** Display only. Never send this back to the API. */
export function roleDisplayName(name: string): string {
  return name.replace(/_+/g, ' ').replace(/\s+/g, ' ').trim();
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
  private readonly auth = inject(AuthService);

  /** Null when this call may go ahead, otherwise the reason. Checked in the service, not only the UI. */
  private refusal(): SwitchError | null {
    if (!this.enabled) {
      return new SwitchError('disabled', 'User switching is not enabled.');
    }
    if (!canUseSwitchUser(this.auth.userDetails)) {
      return new SwitchError('forbidden', 'This account may not switch users.');
    }
    return null;
  }

  getRoles(): Observable<SwitcherRole[]> {
    const refusal = this.refusal();
    if (refusal) {
      return throwError(() => refusal);
    }
    return this.http.get<RolesResponse>(environment.aifEndPoint + 'accounts/user/roles').pipe(
      map((res) => {
        this.assertOk(res);
        const seen = new Set<string>();
        return (res?.userSubRoles ?? [])
          .map((r) => (r && r.user_sub_role ? r.user_sub_role.trim() : ''))
          .filter((name) => !!name && !seen.has(name) && !!seen.add(name))
          .map((name) => ({ id: name, name, label: roleDisplayName(name) }));
      })
    );
  }

  getUsersByRole(roleName: string): Observable<SwitcherUser[]> {
    const refusal = this.refusal();
    if (refusal) {
      return throwError(() => refusal);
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
