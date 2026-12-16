# Authentication and permissions

## Flow (bearer tokens)

The app signs in against the greenplus-app-api with its bearer tokens (`src/core/auth/token-strategy.ts`).

**Where the tokens live** (`src/core/auth/token-store.ts`, internal to `core/auth`):

| Token                | Where                                                                  | Lifetime                                                       |
| -------------------- | ---------------------------------------------------------------------- | -------------------------------------------------------------- |
| Access token         | A module variable, in memory only. Never written to any storage        | Until it expires (minutes) or the page reloads                 |
| Refresh token        | `sessionStore` (`STORAGE_KEYS.refreshToken`), nowhere else             | Until the tab closes, sign-out, or a refused refresh           |
| Trusted-device token | `localStore` (`STORAGE_KEYS.trustedDevice`), the only auth value there | Until the API's `trustedDeviceExpiresAt`; it survives sign-out |

Nothing else about the session is persisted: the user (`SessionUser`) lives in the session store, in memory.

Because the refresh token is per tab, **a new tab starts signed out** and must sign in; with one portal session per user (below), that sign-in replaces the first tab's session. docs/portals.md explains the model for users, and docs/security.md the `sessionStorage` trade-off and the "Duplicate tab" case.

1. **App start (bootstrap):** `AuthProvider` calls `fetchCurrentUser()` and shows a full-page loader until it settles.
   - No access token and no refresh token: nobody is signed in. No request is made.
   - A refresh token but no access token (the usual case after a reload): `POST /auth/token/refresh` first, then `GET /auth/me`.
   - The refresh is refused (a 4xx other than 408 and 429, for example a revoked or reused token): the tokens are cleared and the visitor is signed out.
   - The refresh or `/auth/me` fails for a transient reason (offline, a 5xx, a 408, or a 429 from the refresh endpoint's rate limit of 10 a minute): the provider logs `Could not restore the session` and starts signed out, but the refresh token is **kept**, so the next load can try again.
   - `GET /auth/me` fills the session store: `SessionUser` is `{ id, name, email, roles, locale, permissions }`, where `name` is the API's `displayName`.
2. **Login:** `POST /auth/login { email, password, trustedDeviceToken? }` with the header `X-Client-App: portal`. The answer (`LoginResult`) is either tokens or an MFA challenge:
   - tokens: the strategy keeps them, loads `/auth/me`, and `login()` resolves `{ kind: 'signed-in', user }`. The provider clears the query cache and sets the user.
   - challenge (`mfaRequired: true`): `login()` resolves `{ kind: 'mfa', challengeToken, methods }` and the session stays **anonymous**. Answer it with `verifyMfa({ challengeToken, code | recoveryCode, rememberDevice? })`, which posts `POST /auth/mfa/verify` (also with `X-Client-App: portal`) and signs in like the token branch. With `rememberDevice`, the API returns a trusted-device token, which the next login sends to skip the challenge on this browser.

   **`X-Client-App: portal`** binds the session to the portal: the API keeps one portal session per user, so signing in elsewhere replaces this one (its next request answers 401 `auth.session_replaced`). Only the two sign-in requests carry the header; every other request is identified by its token.

3. **Every request:** `prepareRequest` sets `Authorization: Bearer <access token>` when there is one.
4. **401:** the HTTP layer calls `refresh()` **once**, even for many concurrent requests (and not again for a request that was already in flight when it finished), then retries each request once. `refresh()` posts `{ refreshToken }` to `POST /auth/token/refresh` and stores the rotated pair. The strategy also shares one refresh between its own callers (the bootstrap, StrictMode's second bootstrap, the HTTP layer): the API rotates the refresh token and revokes the session when an old one is used twice. If the refresh is refused, the session is ended once (reason `expired`) and `<RequireAuth>` redirects to login. If it fails for a transient reason (offline, timeout, a 5xx, a 408 or a 429), the session is kept and the request fails with that error. A 401 `auth.session_replaced` (signed in elsewhere) or `auth.session_not_active` (revoked) is never refreshed: the session ends at once, with reason `replaced` or `expired`, even when it is the refresh that answers it (a reload of a replaced tab also ends `replaced`).
5. **Step-up:** `stepUp({ password } | { code } | { recoveryCode })` posts `POST /auth/step-up` and keeps the new access token it returns (same session, freshly re-authenticated). A wrong credential is a 400 (`auth.current_password_incorrect` or `auth.invalid_mfa_code`) and leaves the session alone; an expired access token is refreshed first, like any request. A 403 `auth.step_up_required` from any other request opens a step-up through `stepUpController` (`src/core/auth/step-up-controller.ts`): the HTTP layer holds the request (one step-up for every request that needs it), the step-up dialog calls `stepUp` and then `stepUpController.resolve()`, and the request is retried once with the new access token. `stepUpController.cancel()` fails the held requests with their 403 and no toast (the step-up rejects with `StepUpCancelledError`); so do the end of the session and the unmount of `AuthProvider`.

   **A cancelled step-up is silent everywhere.** The user chose to stop, so nothing reports it as a failure. The 403 the request rejects with keeps its code (`auth.step_up_required`) and status, and is marked `stepUpCancelled: true`; `isStepUpCancelled(error)` from `@/core/api` tells. The mutation cache neither toasts nor logs it (and the query cache does not log it, nor retry it), and `applyServerErrors` returns `true` for it without setting anything, so the usual form pattern (`if (!applyServerErrors(form, error)) form.setError('root.server', …)`) leaves the form exactly as it was, values included. Code that shows an error another way (component state, as `TotpSetupDialog` and `ReasonDialog` do) checks `isStepUpCancelled` first. A step-up that fails for another reason (a fault in the dialog) is not marked: it is logged as `HTTP step-up failed` and its 403 shows as usual. The step-up request itself is flagged `_stepUpRequest` (and its URL is checked too), so its own 403 never waits for a step-up.

   **The step-up dialog** (`src/core/auth/step-up-dialog.tsx`) is the piece that answers the controller. `AuthProvider` renders it once, with the strategy it was given; it is not exported. It is open while `stepUpController.isOpen()` (read with `useSyncExternalStore`). The client cannot tell whether the user has MFA, so it offers all three methods in a radio group (Password, Authenticator code, Recovery code), Password selected first, and one field for the chosen method. The API takes only the strongest factor the account has: a code (authenticator or recovery) from an account with a confirmed MFA method, the password from one without; the other is a 400 `auth.step_up_method_not_allowed`, shown above the form like any wrong credential. The field is required, and a code must be 6 digits (a recovery code is trimmed). On submit it calls `strategy.stepUp`; success calls `stepUpController.resolve()`, and a failure (say a wrong password) shows through `getErrorMessage` above the form and leaves the dialog open. Cancel, Escape and the close button call `stepUpController.cancel()`. Focus starts in the field, and the form is empty with Password selected the next time. Its text is under `common:stepUp.*`.

   **A refresh never beats a step-up.** `stepUp` first waits for a refresh already in flight, and the token store keeps a version of the access token: a refresh that started before a newer access token was stored still saves its rotated refresh token, but not its access token (whose `auth_time` predates the step-up, so the held request's retry would get 403 again).

6. **Logout:** `POST /auth/logout` (after an idle spell the access token has expired: the HTTP layer refreshes it and retries, so the server session really ends), then the tokens, the session store, the whole query cache and the app's sessionStorage keys are cleared, and the session ends with reason `signed-out` (it replaces `expired` when the logout had to refresh, but never `replaced`: a user signing out of a session that was replaced meanwhile is told it was replaced). The tokens are cleared even if the logout request fails (offline, timeout, a 5xx); the app then logs a warning and shows a warning toast (`auth.signOutIncomplete`: signed out on this device; the server session ends when it expires or at the next sign-in, which replaces it) that stays until the user closes it. A 401 (the refresh was refused, so the session is already dead) shows no toast. There is no automatic retry of the logout request.

**Why the session ended** is kept in the session store as `endReason` (`'signed-out' | 'expired' | 'replaced'`, or null): `useAuth().endReason` or `useSessionEndReason()`. `clear(reason)` sets it and the next `setUser` resets it. The login page explains two of them, read once when it mounts and dropped when a new sign-in starts: `replaced` as an error ("You were signed out because this account signed in somewhere else.", `auth:login.replaced`) and `expired` (a revoked session, a refused refresh, a session signed out elsewhere) as a neutral `role="status"` line ("Your session has ended. Please sign in again.", `auth:login.expired`). A sign-out, or no previous session, shows nothing.

`useAuth().refreshUser()` re-reads `/auth/me` (after a profile change) and updates the user without clearing the query cache.

Backend endpoints the app calls (the MSW mocks in `src/mocks/handlers/auth.ts` implement them; paths are relative to `VITE_API_BASE_URL`, `/api/v1`):

- `POST /auth/login` → 200 `LoginResult` (tokens, or `mfaRequired` with `challengeToken` and `methods`), or 401 `auth.invalid_credentials`
- `POST /auth/mfa/verify` → 200 `MfaVerifyResponse` (tokens, plus `trustedDeviceToken` when remembered), or 401 `auth.invalid_mfa_code`
- `POST /auth/token/refresh { refreshToken }` → 200 `LoginResponse` (a rotated pair), or 401
- `GET /auth/me` → 200 `MeResponse`, or 401
- `POST /auth/step-up` → 200 `StepUpResponse`, or 400 `auth.current_password_incorrect` (wrong password) / `auth.invalid_mfa_code` (wrong code) / `auth.step_up_method_not_allowed` (a password from an account with a confirmed MFA method, or a code from one without)
- Step-up is required by `POST /auth/mfa/totp/setup`, `POST /auth/mfa/totp/confirm`, `DELETE /auth/mfa/methods/{id}`, `POST /auth/mfa/recovery-codes/regenerate`, and `POST /auth/password/change` for an account with a confirmed MFA method (a password-only account's current password is its re-verification). For an account with a confirmed MFA method only a step-up with a code counts. The mock API enforces the same rules (`src/mocks/session.ts`, `requireStepUp`), except that a fresh sign-in never counts as a step-up there.
- `POST /auth/logout` → 204
- Login, MFA verify and the refresh are sent with `skipAuthRefresh: true, silent: true`: their 401 is an answer, and the refresh must not wait for itself. Logout, step-up and `GET /auth/me` are `silent` only: their 401 only ever means an expired access token, so the HTTP layer refreshes and retries them (`src/core/auth/token-strategy.test.ts` checks the options of each call).
- **Reserve 401 for "not signed in".** The HTTP layer treats every 401 from an ordinary endpoint as an expired session: it refreshes, retries once, and if the retry is a 401 too it signs the user out. An endpoint that answers 401 for another reason (say a wrong current password when changing a password) would therefore end the session. Answer 403 or 422 there, or send that one request with `{ skipAuthRefresh: true }` (docs/data-fetching.md).

## Using auth in components

```tsx
const { user, isAuthenticated, hasPermission, login, logout } = useAuth();

<Can permission="auth.user.create">
  <Button>{t('actions.create')}</Button>
</Can>;
```

- Guards: see docs/routing.md.
- Sidebar entries take a `permission` and are hidden without it.
- Permissions are listed in `src/config/permissions.ts` (`<resource>.<action>`). Permissions the server sends that the frontend doesn't know are ignored.
- **The server is the real authority.** Frontend checks only decide what to show.

## The login pages

Each portal has its own page, `LoginPage` in `src/features/auth`: `/login` (company admins) and `/console/login` (staff). Both show the email and password step, then the MFA step when the account has one (a 6-digit code or a recovery code, and "Remember this device"). The page never navigates: its portal's guest guard (`RequirePortalGuest`) sends an eligible user to `returnTo` or the portal home.

- After signing in, the route module's `checkAccess(user)` says whether the account may use this portal (console: `user.permissions.length > 0`; company: at least one active `CompanyAdmin` membership). When it says no, or fails, the page signs the user out and shows why in an alert (the refusal lives in `useLoginNoticeStore`, because the guard remounts the page while the memberships load). A failed check never lets the user in.
- When the session ended as `replaced`, the page opens with the replaced-session message until a new sign-in starts.
- The mock demo hint (`src/app/routes/demo-hint.tsx`) is passed in by the route modules only when `VITE_ENABLE_MOCKS` is on.
- The route-level tests are in `src/app/routes/login-pages.test.tsx` (features may not import from `src/app`).

## Switching strategy

Everything strategy-specific is behind `AuthStrategy` (`src/core/auth/types.ts`): `login`, `verifyMfa`, `stepUp`, `logout`, `fetchCurrentUser`, `refresh` and `prepareRequest`. To switch, write another implementation and change the one export in `src/core/auth/strategy.ts`. The app ships `tokenStrategy` (above).

Keep secrets out of the errors your strategy throws: when `refresh()` fails, the HTTP layer logs that error's message (and Sentry receives it when configured).

Guards, `useAuth` and the interceptors use only the interface, so they do not change. `AuthProvider` also calls `clearTokens()` from the token store when a session ends. The tests sign users in through the mock API: `render(ui, { auth: 'staff' })` (and `seedMockSession(key)`) in `src/test/render.tsx` start a mock session and store its refresh token in `sessionStore`, so the bootstrap restores it. `AuthProvider` forgets the in-memory access token when it unmounts (a test's cleanup, a hot reload), so it does not leak into the next mount; the refresh token stays and renews it.

## Demo accounts (mock API only)

| Email                    | Password | Permissions                                  | Portal                                 |
| ------------------------ | -------- | -------------------------------------------- | -------------------------------------- |
| superadmin@example.com   | demo1234 | every permission (MFA on: code `123456`)     | console                                |
| staff@example.com        | demo1234 | the API's Admin role (`auth.user.view`, ...) | console                                |
| companyadmin@example.com | demo1234 | none                                         | company: Acme Sdn Bhd and Beta Trading |
| user@example.com         | demo1234 | none                                         | neither (both login pages refuse it)   |

The portals, their access rules and how to add a screen to one are in docs/portals.md.

## The account area (`src/features/account`)

`/console/account` and `/c/:companyId/account` both render `<AccountPage signOutTo={…} />`, which shows `PageHeader` (the only h1) and `EntityTabs` (`?tab=`). The tabs come from `useAccountTabs()` in `hooks/use-account-tabs.tsx`; it also holds the Sessions and Devices tabs. `signOutTo` is the portal's sign-in path (`paths.console.login()` or `paths.company.login()`); tabs that end the session read it with `useAccountContext()`.

- **Profile.** Reads `GET /auth/me` through `http` (query key `['account', 'profile']`) to keep the `ETag`, and saves with `PUT /auth/me` and `If-Match`. The PUT response and its new ETag replace the cache entry. On success the form calls `refreshUser()` (the header name updates), `changeLocale()` when the language changed, and `notify.success`. A 412 shows the stale message with a "Reload" button that refetches and resets the form. The time zone is a `Select` over `Intl.supportedValuesOf('timeZone')` (the current value only where that is unsupported); type in the open list to jump to a zone.
- **Password.** `POST /auth/password/change`. A 400 `auth.current_password_incorrect` carries field errors keyed `CurrentPassword`, which `applyServerErrors` puts on the field. A success resets the form. For an account with a confirmed MFA method the API first wants a step-up with a code (403 `auth.step_up_required`): the global step-up dialog asks and retries the request. Cancelling it leaves the form as it was, with no error.
- **Security.** `SecurityTab` lists `GET /auth/mfa/methods` (query key `['account', 'mfa']`: only the list is cached, never a secret). Each method shows its type, a `StatusBadge` (Confirmed, or Not confirmed for a setup that was never finished) and when it was last used, with a Remove button behind `useConfirm`. "Set up authenticator app" calls `POST /auth/mfa/totp/setup`, which needs a step-up (the global dialog asks and retries). Its answer (`secret`, `otpAuthUri`) goes into component state only (the mutation has `gcTime: 0`, it is never logged) and opens `TotpSetupDialog`: a `QrCode` (qrcode.react, ISC licence, always dark on a light card with a 4-module quiet zone, in both themes, through the `--qr-background` and `--qr-foreground` tokens), the secret in groups of four with a copy button, and a 6-digit code field. A wrong code is a 400 `auth.invalid_mfa_code` shown in the dialog, which stays open. A right one calls `POST /auth/mfa/totp/confirm` (which needs a step-up too; the one taken for the setup still counts) and returns the recovery codes, shown once in `RecoveryCodesDialog` (a `SecretRevealOnce` list). Only its "I've saved these codes" button closes it (Escape and the overlay are off), and closing drops the codes from state. An abandoned setup stays in the list as Not confirmed with a Remove button; nothing deletes it automatically. "Regenerate recovery codes" (`POST /auth/mfa/recovery-codes/regenerate`) and Remove (`DELETE /auth/mfa/methods/:id`) also need a step-up. Every change invalidates `['account', 'mfa']`. Cancelling any of these step-ups leaves the tab as it was, with no toast. In the mock API, superadmin starts with one confirmed authenticator app (so it steps up with the code `123456`, never its password), setup returns the secret `JBSWY3DPEHPK3PXP`, and the code `123456` confirms. Once an account confirms its first method, the password step-up it took no longer counts: the next sensitive action asks for a code.
- **Sessions.** `SessionsTab` is a `CursorTable` over `GET /auth/sessions` (query key `['account', 'sessions', params]`, `keepPreviousData`): device (the user agent underneath, cut short, the full value in its `title`), IP, last seen (relative), expires, and a "This session" badge on `isCurrent`. "Revoke" (`DELETE /auth/sessions/:id`, behind `useConfirm`) is on the other sessions only: revoking the current one is signing out, so use "Sign out everywhere". That confirms, calls `POST /auth/logout-all`, then `useAuth().logout()` and navigates with replace to `signOutTo`. The dead session makes the logout request answer 401, which `logout()` tolerates (no toast); the interceptor may end the session as `expired` first, but the final end reason is `signed-out`.
- **Devices.** `DevicesTab` is a `CursorTable` over `GET /auth/trusted-devices`: device, last used, expires, and "Forget" (`DELETE /auth/trusted-devices/:id`). The browser cannot tell which row is its own, so forgetting any device also calls `forgetTrustedDevice()` from `@/core/auth` (it removes `STORAGE_KEYS.trustedDevice`): the next sign-in in this browser asks for MFA. The confirmation says so.
- **One URL, two lists.** Sessions and Devices both use `useCursorPagination`, so they share `?cursor=`, `?pageSize=` and `?sort=`. `AccountPage` passes `resetListParams` to `EntityTabs`, which drops all three when the tab changes (one list's cursor or sort means nothing to the other, and the API answers 400 to a sort field it does not know). A stale link such as `?tab=devices&cursor=<a sessions cursor>` can still make the API answer 400: both tabs then show the error state with "Try again" and "Back to the first page" (`reset()`).
- In the mock API, each demo user gets two extra active sessions (not bound to the portal, so a portal sign-in never replaces them) the first time they sign in, and superadmin has one trusted device; "Remember this device" adds one. `DELETE` of an id that is not the caller's answers 404.
- Strings live in the `account` namespace (en, ms, zh-Hans).
