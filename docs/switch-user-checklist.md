# Switch User (aifm-baring): release checklist

Status as of 2026-12-17. **Production stays OFF** (`SWITCH_USER_ENABLED_IN_PRODUCTION = false` in
`src/app/switch-user/switch-user.rollout.ts`) until every item in section C is closed and the API
Governance Gate (`docs/switch-user-api-gate.md`) has passed on the Baring host.

Legend: ✅ done and evidenced · ⬜ open · 🔒 needs a person (credentials, backend, approval)

## A. How it behaves (what the owner asked for)

| # | Requirement | Status | Evidence |
|---|---|---|---|
| A1 | Only a user who logs in with the exact role `AIFM Service Role` sees Switch User | ✅ | `canUseSwitchUser` is a strict equality (no case folding, no trimming); navbar spec: icon, label, modal host and tab sync absent for Investor, wrong case, trailing space, no role, no profile |
| A2 | Everyone else gets nothing: no DOM, no request, no storage key | ✅ | Navbar renders the button and modal with `@if`, not CSS; lookup service and switch service each refuse non-service callers with no HTTP request (specs `…is not the AIFM Service Role…`); navbar spec "leaves no trace in browser storage" |
| A3 | Pop-up: Select Role, Select <role>, Switch User; same workflow as aif-metrics-frontend | ✅ | Compared with the sibling card and observed live on demov2 (labels, role noun rule, order of calls) |
| A4 | Switch, banner "viewing as", Return to my account, other tabs reload | ✅ in mock · ⬜ on Baring | Specs for session, banner, tab sync; observed end to end on demov2 (sibling app) |
| A5 | Failed switch never logs the admin out | ✅ | `SKIP_LOGOUT_ON_401` interceptor specs (3) |

## B. Modes (how it connects to the API)

| Mode | When | Calls go to |
|---|---|---|
| `mock` | `ng serve` + `localStorage.setItem('switchUserMock','on')` + reload | the dev mock (13 sample roles); nothing reaches the network |
| `real` | `ng serve`, **default** (or `switchUserMock='real'`) | the actual backend at your own `environment.ts` API base |
| `real` (allow-listed host) | deployed build whose hostname is in `SWITCH_USER_ENABLED_HOSTS` (`ext-bpepindia2.aifmetrics.com`) | the real backend; every other deployed host stays `off` |
| `off` | production on any other host, or `localStorage 'switchUserMock'='off'` in dev | nowhere; pop-up says "Pending API approval" |

A browser-stored value can never enable the feature in a production build (spec). Flipping the
production constant is guarded by a tripwire spec that must be updated deliberately.

## B2. Live evidence, ext-bpepindia2, AIFM Service Role login (2026-12-17, read-only)
- Login page flow: email, role dropdown (Product Role / AIFM Service Role), OTP. Role string stored after login is exactly `AIFM Service Role`.
- The deployed build had the Switch User link and the "Pending API approval" pop-up, so the only reason it did nothing was the production constant being false.
- The app's API origin is `https://bpepindia.aifmetrics.com/api/` (not the page host).
- `GET accounts/user/roles` returned 200, plain JSON, 12 roles. `GET accounts/user/roles/{role}/users` returned 200 with `user_id/user_guid/display_name/email/user_sub_role` (24, 1646 and 3 users for Product, Investor and AIFM Service roles).
- About 55 seconds idle after login: no 401, no logout, token kept.
- NOT tested: `POST accounts/user/token` (mints a token; needs the owner's OK and a test target), 403 for a non-service caller, cross-tenant refusal, token expiry/revocation, audit log.

## C. Before the real API is switched on for real users (all must be ✅)

### C1. Backend answers (🔒 backend owner, in writing)
- ⬜ `accounts/user/roles`, `accounts/user/roles/{role}/users`, `accounts/user/token`, `users/{guid}/userData` exist on `bpepindia.aifmetrics.com` with the contract in section 4c of the gate doc
- ⬜ The role string a Baring login returns for this person is exactly `AIFM Service Role` (check `user_sub_role` in a real login response)
- ⬜ The server refuses (403) a caller who is not an AIFM Service Role user, on all four calls
- ⬜ The server refuses a token for a user of another tenant or account (cross-tenant), and for a higher-privileged user if that is the rule
- ⬜ The impersonation token has a short life, is revocable, and carries who the real actor is
- ⬜ The original token stays valid after a switch (or the app re-authenticates on Return)
- ⬜ Every switch is audit-logged (actor, target, time, source IP)
- ⬜ Rate limit on `accounts/user/token`
- ⬜ CORS allows the app origin (local dev was CORS-blocked after login on other hosts)

### C2. One supervised real run on Baring (🔒 owner supplies the login and OTP)
- ⬜ Log in with a Baring AIFM Service Role account, set `switchUserMock` = `real`, reload
- ⬜ Network tab: roles list, users list, token call, profile call return 200 with the shapes in the gate doc
- ⬜ Switch to a harmless test user: banner shows, dashboard loads for that role, logout works
- ⬜ Return to my account restores the original user; a second open tab reloads on the swap
- ⬜ A non-service Baring account sees no icon and the Network tab shows none of the four calls

### C3. No breaking change (✅ unless noted)
| Check | Status | Evidence |
|---|---|---|
| `environment.ts` is not part of the commit | ✅ | `git status` shows it modified and unstaged; never staged |
| Only intended files changed | ✅ | `git diff --stat` list in the PR |
| Existing interceptor behaviour for every other request unchanged | ✅ | Change is `&& !context.get(SKIP_LOGOUT_ON_401)`, default `false`; interceptor specs: a normal 401 still logs out, a flagged one does not |
| Full unit suite: same failures as before, none new | ✅ | 21 failing specs before and after, by name (validators, iframe pipe, pdf viewer, App title): see PR notes |
| Feature specs green | ✅ | `ng test` over `src/app/switch-user`, interceptors, navbar |
| Type and template check | ✅ | `ngc` exit 0 |
| Production build is green and the mock is inert in it | ⬜ | `ng build --configuration production`, then load the app with `localStorage switchUserMock=real` and confirm the pop-up still says "Pending API approval" and no switch request is sent |
| Navbar layout with the extra link at 1440, 1024, 768 | ⬜ | look at it with the role on |
| Browser pass as another role (no icon, console clean) and as the service role | ⬜ | needs a login for each |

### C4. Rollout and rollback
1. **Stage 0 (today):** production off. Local dev can use `mock` or `real`.
2. **Stage 1:** a staging build with `SWITCH_USER_ENABLED_IN_PRODUCTION = true`, owner's account only, after C1 and C2.
3. **Stage 2:** production, after the gate passes and C3 is complete.
4. **Rollback:** set the constant back to `false` and redeploy. The icon is then never shown and no call is sent. (A runtime kill switch needs a backend field such as a flag on the `/account` response: ⬜ not built, ask the backend team.)
5. **Smoke test after every deploy (⬜ to script):** log in as the service role (stored session, never fire an OTP), switch, assert the banner, return, assert the original user is restored.

## D. Known limits (not defects, but know them)
- Baring has no session-key encryption. The four calls are sent plain, which the demov2 backend accepted. If the Baring backend demands encryption on these routes, that is new work.
- Baring's logout does not call the server, so an impersonation token is not revoked on logout (see C1).
- The role gate is a UI control. The server must enforce authorization (C1).
