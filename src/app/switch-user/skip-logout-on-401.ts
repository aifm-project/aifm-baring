import { HttpContextToken } from '@angular/common/http';

/**
 * Set on a request to stop http-config.interceptor from logging the user out when it answers 401.
 * Used for the switch-user calls: a refused switch (expired or not permitted) must not destroy
 * the administrator's own session, which is the way back.
 */
export const SKIP_LOGOUT_ON_401 = new HttpContextToken<boolean>(() => false);
