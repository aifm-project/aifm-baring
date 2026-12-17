# Switch User: API Governance Gate record (aifm-baring)

> Status: **PRE-IMPLEMENTATION: NOT APPROVED.** The feature is built and tested against mocked HTTP,
> and every network call is **off** (`SWITCH_USER_API_ENABLED = false` in
> `src/app/switch-user/switch-user.config.ts`). Do not turn it on, merge it to a shared branch or
> promote it until every blocking row below reads PASS.
>
> Authority: root `CLAUDE.md` rule 9 and `aifm-frontend-react/project-documents/24-API-Governance-Gate-Ruleset.md`.
> That ruleset names `.claude/skills/aifmetrics-api-gate/`, which does not exist in this checkout,
> so this record follows doc 24 directly. No backend repository is in this workspace, so nothing
> here was verified against a real server.

## 1. Classification

| API | Method | Risk (doc 24 §5) | Why |
|---|---|---|---|
| `accounts/user/roles` | GET | 3 HIGH | Lists roles an administrator may impersonate |
| `accounts/user/roles/{role}/users` | GET | 3 HIGH | Lists users, with email and guid, across roles |
| `accounts/user/token` | POST `{ user_guid }` | **4 CRITICAL** | Mints a login token for another user (authentication and authorization) |
| `users/{guid}/userData` | GET | 2 SENSITIVE | Existing endpoint, called with the target user's token |

Classes: NEW API (for Baring), SECURITY-SENSITIVE, MULTI-TENANT. Base host: `bpepindia.aifmetrics.com`.
Consumer: `aifm-baring` navbar Switch User pop-up. Owner: **unknown, must be named by the backend team** (Agent 2 rule: no owner means no approval).

## 2. Specialist matrix

| # | Agent | Status | Blocking | What is known | What blocks |
|---|---|---|---|---|---|
| 1 | API Architect | PENDING | Yes | The sibling app `aif-metrics-frontend` uses these exact shapes in production-like builds | No contract for Baring's host; secret-bearing `userData` shape for another user unconfirmed |
| 2 | Governance | PENDING | Yes | Consumer and purpose are identified | No OpenAPI contract, no named owner, not in an API inventory |
| 3 | Security | **PENDING, highest risk** | Yes | Client sends the guid in the body only; failure leaves the session untouched; nesting blocked; snapshot is per-tab | Backend must confirm: caller role check, target privilege check (no escalation), token TTL or revocation, `act`/impersonator claim, audit log, rate limit |
| 4 | Multi-tenant | **PENDING** | Yes | None | Must prove an `AIFM Service Role` user cannot list or mint tokens for users of another tenant or account (BOLA/IDOR on `user_guid`). A failure here is CRITICAL and not overridable |
| 5 | QA | PARTIAL | Yes | mocked-HTTP specs (services incl. in-service role refusal, interceptor, banner, modal, navbar, rollout modes, dev mock); full suite 298 pass, 21 fail (same 21 as before this feature, unrelated) | No tests against a real backend: 401, 403, 404, 409, 422, 429, 500, cross-tenant |
| 6 | Contract validation | PENDING | Yes | Response shapes are copied from the sibling app's code | Never compared with the real Baring responses; no OpenAPI to validate against |
| 7 | DevOps | PENDING | Yes | Flag defaults to off; `environment.ts` is not touched | No per-environment enablement, no CI job for this; secrets: none added |
| 8 | Performance | NOT ASSESSED | Risk-based | Lookups are fetched on open only; user list is filtered client-side | Size of the user list per role unknown; may need server paging and search |
| 9 | Accessibility | IMPLEMENTED, unaudited | Yes | Labels, `role=alert`/`status`, polite live region, focus trap and return, banner region | No screen-reader or axe run |
| 10 | UI integration | PARTIAL | Yes | Loading, empty, error, retry and busy states are covered by specs | Slow, timeout and partial-failure paths not exercised against a real server |
| 11 | Frontend API architect | PARTIAL | Yes | `switchMap` cancels stale user requests; previous user's `fundState`/`dateState`/`fundInvestorToken` are dropped on swap; other tabs reload | Any further per-user cache (NgRx or service) must be reviewed |
| 12 | Financial validation | NOT APPLICABLE | n/a | Reason: no calculation or financial value is produced. Evidence: the feature only exchanges identities. Risk: the *effect* (viewing another user's financial data) is covered by agents 3 and 4. Approver: pending, must be a named person, not the implementer |

## 3. Unverified assumptions in the code (each one is a place it could be wrong)

1. **Role string.** The gate is `user_sub_role === 'AIFM Service Role'` (copied from the sibling app). Baring's login response was never inspected.
2. **Endpoints exist on the Baring host** and are authorized there. Unchecked.
3. **Encryption mode of the token call.** Baring's interceptor sends `enable-encryption: true` bodies for URLs under `/api/` through an ephemeral-key (ECDH) path built for login. The sibling app encrypts this body with its session key instead. Whether `accounts/user/token` accepts Baring's mode is unknown. A wrong guess shows up as a decrypt error, not as a security hole.
4. **Response shapes:** `{ token }`, `{ userSubRoles }`, `{ users }`, and `userData` (wrapped in `user` or not) for *another* user.
5. **Token lifetime.** Whether the administrator's original token stays valid on the server after the switch, and whether the impersonation token is short-lived or revocable.
6. **Logout while switched.** Baring's logout does not call the server, so the impersonation token is not revoked on logout.
7. **Landing page.** After a switch the user lands on `/documents` (Investor), `/superadmin` (SuperAdmin) or `/dashboard`, mirroring the login redirect.

## 4. Backend questions to put in writing

1. Which roles may call `accounts/user/token`, and is that enforced on the server (not only hidden in the UI)?
2. Can a caller mint a token for a user of another tenant or account? Equal or higher privilege? Another administrator?
3. Is the impersonation token short-lived, flagged (`act` claim), and revocable? Is the original token revoked or left valid?
4. Is every switch audit-logged (actor, target, time, IP), and can calls made with an impersonation token be told apart?
5. Rate limits and replay protection on `accounts/user/token`.
6. Is there, or will there be, a server-side reset endpoint? A server-held original identity would be safer than the per-tab snapshot used here.
7. Which request-encryption mode does `accounts/user/token` expect?

## 4b. Local dev mock (UX only, not gate evidence)

`src/app/switch-user/switch-user-dev-mock.ts` answers the four calls locally so the whole flow can be
seen without a real endpoint or user. It is inert unless `isDevMode()` is true and the browser has
`localStorage.switchUserMock` set (`on`, `slow`, `empty`, `error`, `forbidden`). `SWITCH_USER_API_ENABLED`
reads the same switch, so the feature is on only while the mock answers; a real request cannot go out in
that mode. The mock token is the signed-in user's own token and the mock profile keeps that user's real
guid. It proves UI behaviour only and counts for none of the 12 specialist checks. Before the real API is
enabled, remove it from `app.config.ts`.

## 4c. Observed contract on demov2 (2026-12-17, evidence for the gate, NOT proof for Baring)

Logged in to https://demov2.aifmetrics.com as the AIFM Service Role (test user, OTP given by the owner) and watched the sibling app's card. Read-only lookups, plus ONE token call to a demo account (Operations Role, "ABC Fund Accountant"), then "Return to my account". Nothing was written beyond the session swap.

| Call | Result |
|---|---|
| `GET /api/accounts/user/roles/{role}/users` | 200. With `enable-encryption: true` the body is encrypted with the SESSION key (`iv:cipher`); without the header it is plain JSON `{ errorMessage, users: [{ user_id, user_guid, display_name, email, user_sub_role }] }` |
| `POST /api/accounts/user/token` `{ user_guid }` | 200 with a PLAIN body and no encryption header: `{ errorMessage: "", token }` |
| `GET /api/v1/users/{guid}/userData` with the new token in `x-access-token` | 200; plain JSON without the header, fields at the top level (not wrapped in `user`): `user_guid`, `user_role` (e.g. `AMC`), `user_sub_role` (e.g. `Operations Role`), `account`, ... |
| Return to my account | banner removed, card back, original role restored |

Consequences for Baring: send NO `enable-encryption` header on any of the four calls (Baring has no session-key encryption; its encryption paths are login-only). Roles offered on demov2: 13, from AIFM Service Role to SRM Role.

Still unproven, and demov2 cannot prove it: that Baring's host (bpepindia.aifmetrics.com) has the same endpoints and authorization, cross-tenant isolation, token lifetime and revocation, whether the original token stays valid after a switch, audit logging, rate limits. The demov2 list showed 9 users for the AIFM Service Role and the call was allowed for this role; whether a non-admin or a user of another tenant is refused (403) was NOT tested.

## 5. How to enable after approval

1. All blocking rows above read PASS, with written backend answers to section 4.
2. Confirm the role string against a real login response; edit `SWITCH_USER_ROLE` if it differs.
3. In `switch-user.config.ts`, change the `SWITCH_USER_API_ENABLED` factory to `() => true`.
4. Test with a harmless target account on staging. Never mint a token for a real user without the owner's agreement.
5. Re-run `ng test` for `src/app/switch-user`, the interceptor spec and the navbar spec.

## 6. Rollback

Set the factory back to `() => false`. The icon stays, the pop-up shows a "not available" note, and no
request is sent. To remove the feature entirely, delete `src/app/switch-user/`, the navbar button and
modal host, and the banner tag in `authenticated/layout/layout.component.ts`; the one interceptor line
that reads `SKIP_LOGOUT_ON_401` is harmless to keep.


## 4d. Rollout modes (2026-12-17)

`src/app/switch-user/switch-user.rollout.ts` decides how the API is reached: production follows the
committed constant `SWITCH_USER_ENABLED_IN_PRODUCTION` (false); a stored browser value can never turn it on.
`ng serve` defaults to the mock; `localStorage switchUserMock=real` sends calls to the real backend.
Lookups also refuse any caller whose `user_sub_role` is not exactly `AIFM Service Role`, sending no request.
A runtime kill switch needs a backend field and is not built. See `docs/switch-user-checklist.md`.
