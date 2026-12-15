# Portals, plan 1 of 3: foundation implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Turn the React Bedrock template into the GreenPlus website foundation. It talks to `greenplus-app-api` with bearer tokens (MFA, step-up, replaced sessions). It has two portals, each with its own login page and shell: the staff console at `/console` and the company admin portal at the site root. It also has the shared widgets and the account area that plans 2 and 3 build on.

**Architecture:**

- One SPA with one auth layer.
  - `src/core/auth` swaps the cookie strategy for a token strategy: the access token in memory and the refresh token in `sessionStore`.
  - The HTTP interceptors learn the API's dead-session and step-up answers.
- Portals are config objects in `src/app/portals.ts`.
  - Portal-aware guards in `src/app` decide who may enter.
  - Each portal gets its own route tree and shell, built from the template's `AppShell`.
- Shared widgets live in `src/components`, and features follow the template's layout.

**Tech stack:**

- React 19, TypeScript 6 (strict), Vite 8, pnpm 12
- React Router v8 (data mode, lazy routes)
- TanStack Query v5, Axios through `http`, Zustand
- React Hook Form and Zod 4
- Tailwind v4 and shadcn/ui
- i18next, MSW, Vitest and Testing Library, Playwright and axe
- Orval
- New dependency: `qrcode.react` (ISC licence)

**Spec:** `docs/specs/2026-12-15-portals-design.md`. Read it before any task. This plan is phase 1 ("Foundation") of its Delivery section. Plan 2 covers the company portal and plan 3 the console.

## Global Constraints

- Follow `CLAUDE.md` rules 1–10. In particular:
  - tokens only, no hex colours or raw pixel values
  - the wrappers (`http`, `notify`, `logger`, `localStore`/`sessionStore`, `@/lib/format`, `env`)
  - all text through `t()`, with the key in **every** locale
  - exactly one `h1` per page via `PageHeader`
  - imports only through `@/features/<name>` and `@/core/<module>`
- Locales are exactly `en`, `ms` and `zh-Hans`. `en` is the source of truth. Every new key goes in all three files, translated, not copied in English.
- The refresh token is stored only through `sessionStore` (key `refreshToken`). The access token is never stored anywhere. Nothing auth-related goes to `localStorage` except the trusted-device token (key `trustedDevice`).
- Every sign-in request (`POST auth/login`, `POST auth/mfa/verify`) sends the header `X-Client-App: portal`.
- `VITE_API_BASE_URL` defaults to `/api/v1`. Generated and hand-written calls use paths without the `/api/v1` prefix.
- Dead-session codes: `auth.session_replaced` and `auth.session_not_active` (both 401). The step-up code is `auth.step_up_required` (403).
- Portal access:
  - console: `user.permissions.length > 0`
  - company: at least one membership from `GET cloud-verify/me/companies` with `memberType === 'CompanyAdmin'` and `isActive === true`
- Demo accounts use the password `demo1234`:
  - `superadmin@example.com` (every permission, MFA on, code `123456`)
  - `staff@example.com` (the Admin-role permissions)
  - `companyadmin@example.com` (CompanyAdmin of two companies)
  - `user@example.com` (no permissions, no companies)
- Wrong-portal error copy (en):
  - console: "This account can't use the staff console."
  - company: "This account doesn't administer any company."
- Replaced-session copy (en): "You were signed out because this account signed in somewhere else."
- Conventional Commits. Each commit ends with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. Never use `--no-verify`.
- Gate every task with `pnpm lint && pnpm typecheck && pnpm test`. Also run `pnpm build` after dependency or config changes.

## Refinement of the spec

- **The company account page** is at `/c/:companyId/account`, not `/account`. The company shell, its navigation and the company switcher always need a selected company, and this path gives them one. Task 18 updates the spec's route table to match.
- **`StepUpDialog`** lives in `src/core/auth`, not `src/components`. It is driven by the auth core's step-up controller, and `src/components` may not import `src/core/auth` internals.
- **The API dev-link change** lands in this plan, not at the end of the whole project, because the public pages it points at are built here.

## Review Focus

1. **A second tab.** `sessionStorage` is per tab, so a new tab starts signed out. Signing in there replaces the first tab's session (one `portal` session per user). The first tab's next request gets 401 `auth.session_replaced` and must land on its login page with the replaced-session message. It must not try a refresh. Covered in Task 7 (`does not refresh on a dead-session 401`) and Task 10 (`shows the replaced-session message`).
2. **A reload with an expired access token.** Bootstrap must refresh from the stored refresh token before calling `auth/me`. If the refresh token was revoked, it must end anonymous with the stored token cleared, not loop. Covered in Task 6.
3. **A cancelled step-up.** The held request rejects with the original error, with no toast, and the form stays usable. Two parallel step-up answers open one dialog, and both retry after one success. Covered in Tasks 7 and 8.
4. **A `returnTo` into the other portal or off-site.** For example, `/login?returnTo=/console/users` or `//evil.example`. The user must land on the portal's own home. Covered in Task 9 (`safeReturnTo` portal-prefix tests).
5. **A non-ProblemDetails error body.** For example, an HTML 502 from a proxy, or an empty 500. It must give the generic translated message and never throw while classifying. Covered in Task 4.

---

### Task 1: Rename the app and switch languages to en, ms and zh-Hans

**Files:**

- Modify: `package.json` (`name: "greenplus-web"`)
- Modify: `src/config/env.ts` (`VITE_APP_NAME` default `"GreenPlus"`)
- Modify: `.env.example`, `docker-compose.yml`, `README.md` (title and intro)
- Modify: `src/config/constants.ts:8` (`SUPPORTED_LOCALES = ['en', 'ms', 'zh-Hans'] as const`)
- Modify: `src/core/i18n/detect.ts`, `src/lib/format-locale.ts`, `src/lib/format.ts`
- Modify: `src/core/i18n/resources.ts`
- Create: `src/locales/ms/*.json` and `src/locales/zh-Hans/*.json`, translated from `en`
- Delete: `src/locales/es/`
- Modify: every test listed by `git grep -n "'es'" -- src e2e` (switch it to `'ms'`), plus `e2e/i18n.spec.ts`

**Interfaces:**

- Produces: `matchLocale(tag: unknown): Locale | undefined`. Exact match is case-insensitive (`'zh-hans'` gives `'zh-Hans'`). Otherwise it goes by base language: `zh*` gives `'zh-Hans'`, `ms*` gives `'ms'`, `en*` gives `'en'`.
- `setFormatLocale` uses `matchLocale`.
- `DATE_FNS_LOCALES` maps `ms` to `date-fns/locale/ms` and `zh-Hans` to `date-fns/locale/zh-CN`.

- [ ] **Step 1: Write the failing tests in `src/core/i18n/detect.test.ts`**

  Replace the `es` cases with:

  ```ts
  it.each([
    ['ms', 'ms'],
    ['ms-MY', 'ms'],
    ['zh-Hans', 'zh-Hans'],
    ['zh-hans', 'zh-Hans'],
    ['zh-CN', 'zh-Hans'],
    ['zh', 'zh-Hans'],
    ['en-GB', 'en'],
    ['fr', undefined],
    [42, undefined],
  ])('matchLocale(%j) is %j', (tag, expected) => {
    expect(matchLocale(tag)).toBe(expected);
  });
  ```

  Also add `setFormatLocale('zh-CN')` → `getFormatLocale() === 'zh-Hans'` in `src/lib/format.test.ts`.

- [ ] **Step 2: Run it**

  Run `pnpm vitest run src/core/i18n src/lib/format.test.ts`. Expected: FAIL. Neither `'ms'` nor `'zh-Hans'` is a locale yet.

- [ ] **Step 3: Implement the changes in the Files list**

  - Translate every `en` key into Malay and Simplified Chinese.
  - Change the remaining `'es'` tests to `'ms'`.

- [ ] **Step 4: Check it**

  Run `pnpm lint && pnpm typecheck && pnpm test`. Expected: PASS, including `src/core/i18n/resources.test.ts` (locale parity).

- [ ] **Step 5: Commit**

  `feat(i18n): rename the app to GreenPlus and ship en, ms and zh-Hans`

### Task 2: Remove the template example and adopt the API's permissions

**Files:**

- Follow `docs/starting-a-new-project.md`, "remove the example", steps 1–4. Skip the `openapi.yaml` edit: Task 3 replaces that file.
- Delete: `src/components/feedback/offline-banner.tsx` and its test, and its export and use in `app-shell.tsx`
- Delete: `docs/superpowers/`
- Modify: `src/config/permissions.ts`, holding exactly the codes in the spec's "Auth core" section
- Modify: `src/config/features.ts`. Replace `itemsExport` with `consoleCsvExport: false`, which keeps the flag tests' mechanism.
- Modify: `src/mocks/fixtures/users.ts`
  - `MOCK_USER_IDS = { superadmin: 'user-superadmin', staff: 'user-staff', companyadmin: 'user-companyadmin', user: 'user-plain' }`
  - `MockUserKey` follows from it.
  - The users carry the spec's demo accounts. `staff` gets the Admin-role defaults: `auth.user.view`, `auth.user.create`, `auth.user.lock`, `auth.user.reset_password`, `auth.user.revoke_sessions`, `auth.user.reset_mfa`, `auth.role.view`, `auth.permission.view`, `auth.audit.view`, `notifications.delivery.view`, `notifications.delivery.retry`.
- Modify: `src/app/routes/dashboard.tsx`. Keep it as the only signed-in page until Task 12 removes it.

**Interfaces:**

- Produces: `PERMISSIONS` and `Permission` (the real codes).
- Produces: `MOCK_USER_IDS`, `MockUserKey = 'superadmin' | 'staff' | 'companyadmin' | 'user'`, `DEMO_PASSWORD`, `DEMO_EMAILS`.

- [ ] **Step 1: Write the failing test in `src/config/permissions.test.ts`**

  The test asserts:
  - `PERMISSIONS` contains `'cloudverify.company.view'` and `'audit.trails.view'`
  - it does not contain `'items.read'`
  - every entry matches `/^[a-z]+(\.[a-z_]+)+$/`

- [ ] **Step 2: Run it**

  Run `pnpm vitest run src/config/permissions.test.ts`. Expected: FAIL.

- [ ] **Step 3: Apply the removals and replacements in the Files list**

  Let `pnpm typecheck` and the guide's `git grep` commands list the rest. Point the tests that used `items.*` at `auth.user.view`, and point `generated-client.test.tsx` at the `useLogin` test only. Task 3 brings real generated hooks back.

- [ ] **Step 4: Check it**

  Run `pnpm lint && pnpm typecheck && pnpm test && pnpm build`. Expected: PASS.

- [ ] **Step 5: Commit**

  `refactor: remove the template example and adopt the API permission codes`

### Task 3: API contract and codegen

**Files:**

- Delete: `openapi/openapi.yaml`
- Create: `openapi/openapi.json` (a copy of the API snapshot)
- Create: `scripts/api-sync.mjs`, with a `package.json` script `"api:sync": "node scripts/api-sync.mjs"`
  - It copies `../greenplus-app-api/tests/greenplus_app_api.IntegrationTests/Documentation/OpenApiSnapshotTests.OpenApi_document_matches_snapshot.verified.json` to `openapi/openapi.json`.
  - It exits 1 with a clear message when the source is missing. It takes an optional `--from <path>`.
- Create: `openapi/strip-base-path.cjs`. This is an Orval input transformer that removes the leading `/api/v1` from every key of `paths`.
- Modify: `orval.config.ts`
  - Both targets read `./openapi/openapi.json` with `override.transformer: './openapi/strip-base-path.cjs'`.
  - `override.operations` sets `skipAuthRefresh`/`silent` for `Login`, `Logout`, `RefreshToken`, `VerifyMfa` and `StepUp`, and `silent` for `GetCurrentUser`.
- Modify: `src/config/env.ts`, `.env.example`, `docker-compose.yml`, `docs/docker.md`, `playwright.config.ts` (`VITE_API_BASE_URL` default `/api/v1`)
- Regenerate: `src/api/generated/**`
- Modify: `src/api/generated-client.test.tsx`. Add one test: `useListMyCompanies` fetches `apiUrl('/cloud-verify/me/companies')`, so `server.use` intercepts it.
- Test: a Vitest test that imports the transformer (`openapi/strip-base-path.test.ts`, included by the Vitest config, or under `src/test/`)

**Interfaces:**

- Produces generated functions and hooks. The names come from the operationIds, for example `listMyCompanies`, `useListMyCompanies`, `getCurrentUser`, `updateProfile`, `listSessions`, `revokeSession`, `setUpTotp`, `confirmTotp`, `getMfaMethods`, `removeMfaMethod`, `regenerateRecoveryCodes`, `listTrustedDevices`, `revokeTrustedDevice`, `changePassword`, `forgotPassword`, `resetPassword`, `confirmEmail`, `logoutAll`.
- Produces the models: `MeResponse`, `MyCompanyResponse`, `MemberType`, `LoginResult`, `SessionResponse`, `TrustedDeviceResponse`, `MfaMethodResponse`, `TotpSetupResponse`, `RecoveryCodesResponse`, and `CursorPageOf*`.

- [ ] **Step 1: Write the failing test**

  `stripBasePath({ paths: { '/api/v1/auth/me': {}, '/.well-known/jwks.json': {} } })` returns `paths` with the keys `['/auth/me', '/.well-known/jwks.json']`.

- [ ] **Step 2: Run it.** Expected: FAIL, because the module is missing.

- [ ] **Step 3: Implement the transformer, the sync script and the config changes, then run `pnpm api:sync && pnpm codegen:api`**

- [ ] **Step 4: Check it**

  Run `pnpm lint && pnpm typecheck && pnpm test && pnpm build`. Expected: PASS, and `git status` shows `src/api/generated` regenerated.

- [ ] **Step 5: Commit**

  `feat(api): generate the client from the greenplus-app-api contract`

### Task 4: ProblemDetails errors and request helpers

**Files:**

- Modify: `src/core/api/errors.ts`, `src/core/api/form-errors.ts`
- Create: `src/core/api/request-helpers.ts`, `src/core/api/cursor-page.ts`
- Modify: `src/core/api/index.ts`
- Modify: `src/locales/*/errors.json`
- Test: `src/core/api/errors.test.ts`, `form-errors.test.ts`, `request-helpers.test.ts`, `cursor-page.test.ts`

**Interfaces:**

- `AppError` gains:
  - `traceId?: string`
  - `params?: Record<string, unknown>`
  - `fieldErrors?: Record<string, string[]>`
  - `retryAfterSeconds?: number`
- `requestId` keeps the `X-Request-Id` behaviour.
- The body schema is ProblemDetails: `{ type?, title?, status?, detail?, code?, params?, traceId?, errors? }`.
  - `code` falls back to `codeForStatus(status)`.
  - `userMessage = detail` for 4xx.
  - `retryAfterSeconds` comes from the `Retry-After` header: integer seconds, or an HTTP date relative to now.
- `CODE_PATTERN` accepts both the template codes (`/^[A-Z][A-Z0-9_]*$/`) and the API codes (`/^[a-z][a-z0-9_]*(\.[a-z0-9_]+)+$/`, for example `auth.invalid_credentials` or `http.401`).
- `getErrorMessage(error)` picks the first of:
  1. status 429 → `t('errors:rateLimited', { seconds })`, or `errors:codes.RATE_LIMITED` when `retryAfterSeconds` is undefined
  2. status 412 → `t('errors:stale')`
  3. a translation at `errors:codes.<code>`
  4. the 4xx `detail`
  5. the generic message
- `getFieldErrors(error): Record<string, string>` takes the first message per field from `fieldErrors`.
- `applyServerErrors(form: Pick<UseFormReturn<T>, 'setError' | 'getValues'>, error): boolean` matches the keys of `fieldErrors` to the keys of `form.getValues()` case-insensitively. A key matching no field becomes a `root.server` error. It returns true when anything was set.
- `withIfMatch(etag: string): AxiosRequestConfig` sets `headers: { 'If-Match': etag }`.
- `newIdempotencyKey(): string` returns `crypto.randomUUID()`.
- `etagOf(headers: unknown): string | undefined` reads the `etag` header.
- `CursorPage<T> = { items: T[]; pageSize: number; nextCursor: string | null; previousCursor: string | null; totalCount: number | null }`.
- `toCursorPage<T>(raw: { items: T[]; pageSize: number | string; nextCursor?: string | null; previousCursor?: string | null; totalCount?: number | string | null }): CursorPage<T>` coerces the numeric strings.

- [ ] **Step 1: Write the failing tests**

  In `errors.test.ts`:
  - `parses a ProblemDetails body`. A 403 with body `{ status: 403, code: 'cloudverify.not_company_admin', detail: 'Not allowed', traceId: 't-1', errors: { Email: ['Taken'] } }` gives `code === 'cloudverify.not_company_admin'`, `traceId === 't-1'`, `userMessage === 'Not allowed'` and `fieldErrors.Email[0] === 'Taken'`.
  - `reads Retry-After seconds`. A 429 with header `retry-after: 12` gives `retryAfterSeconds === 12`, and `getErrorMessage` contains `12`.
  - `stale 412 message`. `getErrorMessage` of a 412 equals `i18n.t('errors:stale')`.
  - `HTML 502 body`. A 502 with string body `<html>` gives `code === 'SERVER_ERROR'`, and `getErrorMessage` is the generic server message. `toAppError` does not throw. **(Review Focus 5)**
  - `empty 500 body`. The same as above with `data: ''`. **(Review Focus 5)**
  - `translated code wins over detail`. With `errors:codes.auth.invalid_credentials` defined, it is returned instead of `detail`.

  In `form-errors.test.ts`:
  - `maps PascalCase server fields onto camelCase form fields`. `{ Email: ['Taken'] }` sets the `email` field to `'Taken'`.
  - `unknown field becomes root.server`.

  In `request-helpers.test.ts`:
  - `withIfMatch('"v1"')` has `headers['If-Match'] === '"v1"'`.
  - `etagOf({ etag: '"v2"' }) === '"v2"'`.
  - two `newIdempotencyKey()` calls differ.

  In `cursor-page.test.ts`:
  - `toCursorPage({ items: [1], pageSize: '20', totalCount: '41' })` gives `pageSize === 20`, `totalCount === 41`, `nextCursor === null`.

- [ ] **Step 2: Run them**

  Run `pnpm vitest run src/core/api`. Expected: FAIL.

- [ ] **Step 3: Implement the parsing, the helpers and the locale keys**

  The locale keys are `errors:rateLimited` ("Too many attempts. Try again in {{seconds}} seconds."), `errors:stale` (the spec's 412 copy) and `errors:codes.auth.invalid_credentials` ("Wrong email or password."), each in all three locales.

- [ ] **Step 4: Check it**

  Run `pnpm lint && pnpm typecheck && pnpm test`. Expected: PASS.

- [ ] **Step 5: Commit**

  `feat(api): read the API's ProblemDetails, ETags and cursor pages`

### Task 5: Mock API for auth, sessions and companies

**Files:**

- Rewrite: `src/mocks/handlers/auth.ts`
- Create: `src/mocks/problem.ts`, `src/mocks/session.ts`, `src/mocks/cursor.ts`, `src/mocks/handlers/my-companies.ts`, `src/mocks/fixtures/companies.ts`
- Modify: `src/mocks/db.ts`, `src/mocks/handlers.ts` (register them before `// plop:handlers`)
- Modify: `src/core/storage/storage-keys.ts` (add `refreshToken` and `trustedDevice`)
- Modify: `src/test/render.tsx`. The `auth` option calls `signInMock(key)` and writes `session.refreshToken` to `sessionStore` under `STORAGE_KEYS.refreshToken`.
- Test: `src/mocks/handlers/auth.test.ts`, `src/mocks/handlers/my-companies.test.ts`

**Interfaces:**

- `problem(status: number, code: string, detail?: string, extra?: { errors?: Record<string, string[]>; headers?: Record<string, string> }): HttpResponse`. It returns `application/problem+json` with `{ status, code, detail, traceId: 'mock-trace' }`.
- `mockDb` gains:
  - `sessions: MockSession[]`, where `MockSession = { id; userId; accessToken; refreshToken; status: 'active' | 'replaced' | 'revoked'; stepUpUntil: number }`
  - `companies`, `memberships` and `trustedDevices`
- `sessionUserId` is removed.
- `startMockSession(userId: string, { app }: { app: 'portal' | null }): MockSession`. With `app === 'portal'`, it marks the user's other active portal sessions `replaced`.
- `signInMock(key: MockUserKey): MockSession` (exported from `src/mocks/session.ts`) is `startMockSession(MOCK_USER_IDS[key], { app: 'portal' })`.
- `requireSession(request: Request): MockSession | HttpResponse`:
  - a missing or unknown bearer token gives 401 `http.401`
  - a replaced session gives 401 `auth.session_replaced`
  - a revoked session gives 401 `auth.session_not_active`
- `requirePermission(session, permission)` gives 403 `http.403` when the user lacks it.
- `requireStepUp(session)` gives 403 `auth.step_up_required` unless `stepUpUntil > Date.now()`.
- `cursorPage<T>(all: T[], url: URL): { items; pageSize; nextCursor; previousCursor; totalCount }`. The cursor is the base64 of the offset. `pageSize` defaults to 20, and `totalCount` is present when `includeTotalCount=true`.
- Handlers:
  - `POST /auth/login`: 401 `auth.invalid_credentials`. For a user with MFA and no valid `trustedDeviceToken`, it returns `{ mfaRequired: true, challengeToken: 'challenge.<userId>', methods: ['totp','recovery_code'], …nulls }`. Otherwise it returns the tokens. The portal binding applies only when the request carries `X-Client-App: portal`.
  - `POST /auth/mfa/verify`: code `123456` or recovery code `AAAA-BBBB` succeed. With `rememberDevice`, it also returns `trustedDeviceToken: 'trusted.<userId>'`.
  - `POST /auth/token/refresh`: rotates the tokens. An old refresh token gives 401 `auth.refresh_token_reused` and revokes the session.
  - `GET /auth/me` and `PUT /auth/me`. The PUT has an ETag `"me-<n>"` and gives 412 on a stale `If-Match`.
  - `POST /auth/logout`, `POST /auth/logout-all`, `POST /auth/step-up` (password `demo1234` or code `123456`; it sets `stepUpUntil` to now plus 10 minutes and returns a new access token).
  - `POST /auth/password/forgot` (202), `POST /auth/password/reset` (204, or token `bad` → 400 `auth.invalid_token`), `POST /auth/email/confirm` (204, or token `bad` → 400).
  - `GET /cloud-verify/me/companies`.
- Companies fixture: `company-a` "Acme Sdn Bhd" and `company-b` "Beta Trading". `companyadmin` is a CompanyAdmin of both. `superadmin` is an AppUser of `company-a`.

- [ ] **Step 1: Write the failing tests in `auth.test.ts`**

  The tests call the handlers through `fetch(apiUrl(...))` under the MSW test server:
  - `login without MFA returns tokens`
  - `login of superadmin returns an MFA challenge`
  - `mfa verify with 123456 returns tokens and, when remembered, a trusted-device token`
  - `a second portal login replaces the first session`. After the second login, `GET /auth/me` with the first access token is a 401 whose body `code` is `auth.session_replaced`.
  - `refresh rotates and rejects reuse`
  - `PUT /auth/me with a stale If-Match is 412`

  In `my-companies.test.ts`: `companyadmin sees two CompanyAdmin memberships`.

- [ ] **Step 2: Run them.** Expected: FAIL.

- [ ] **Step 3: Implement the handlers, the helpers, the fixtures and the `render` change**

- [ ] **Step 4: Check it**

  Run `pnpm vitest run src/mocks`. Expected: PASS. The full suite may still fail here, until Task 6 switches the strategy.

- [ ] **Step 5: Commit**

  `test(mocks): mock the API's token auth, MFA, step-up and companies`

### Task 6: Token strategy and session bootstrap

**Files:**

- Create: `src/core/auth/token-strategy.ts`, `src/core/auth/token-store.ts`
- Modify: `types.ts`, `strategy.ts`, `auth-provider.tsx`, `auth-context.ts`, `index.ts` (in `src/core/auth`), and `src/stores/session-store.ts`
- Delete: `src/core/auth/cookie-strategy.ts`, with its export and tests
- Test: `src/core/auth/token-strategy.test.ts`, `auth-provider.test.tsx`, `src/stores/session-store.test.ts`

**Interfaces:**

- `SessionUser = { id; name; email; roles: readonly string[]; locale: string; permissions: readonly Permission[] }`. `name` holds the API's `displayName`.
- The session store gains `endReason: SessionEndReason | null`, where `SessionEndReason = 'signed-out' | 'expired' | 'replaced'`.
  - `clear(reason?: SessionEndReason)` sets it.
  - `setUser` resets it to null.
  - New selector: `useSessionEndReason()`.
- `token-store.ts` (internal to core/auth):
  - `getAccessToken(): string | null`
  - `getRefreshToken(): string | null` (reads `sessionStore`)
  - `saveTokens({ accessToken, refreshToken }): void`
  - `setAccessToken(token: string): void`
  - `clearTokens(): void`
- Types:
  - `LoginOutcome = { kind: 'signed-in'; user: SessionUser } | { kind: 'mfa'; challengeToken: string; methods: readonly ('totp' | 'recovery_code')[] }`
  - `MfaInput = { challengeToken: string; code?: string; recoveryCode?: string; rememberDevice?: boolean }`
  - `StepUpInput = { password: string } | { code: string } | { recoveryCode: string }`
- `AuthStrategy`:
  - `login(c: LoginCredentials): Promise<LoginOutcome>`
  - `verifyMfa(i: MfaInput): Promise<SessionUser>`
  - `stepUp(i: StepUpInput): Promise<void>` (saves the returned access token)
  - `logout(): Promise<void>`
  - `fetchCurrentUser(): Promise<SessionUser | null>`
  - `refresh(): Promise<void>`
  - `prepareRequest`
- `AuthContextValue` gains:
  - `verifyMfa(i: MfaInput): Promise<SessionUser>`
  - `refreshUser(): Promise<void>` (re-reads `auth/me`, used after a profile change)
  - `endReason: SessionEndReason | null`
  - `login` now returns `Promise<LoginOutcome>`.
- Behaviour:
  - `login` and `verifyMfa` send `X-Client-App: portal`.
  - `login` sends the trusted-device token from `localStore` when present.
  - `verifyMfa` saves the returned `trustedDeviceToken`.
  - `fetchCurrentUser`:
    - with no access token and no refresh token, it returns null with no request
    - with only a refresh token, it calls `refresh()` first
    - a refused refresh clears the tokens and returns null
  - `refresh` posts `{ refreshToken }` and saves the rotated pair.
  - `logout` posts `auth/logout` and always clears the tokens.
  - `prepareRequest` sets `Authorization: Bearer <access>` when there is a token.
  - `endSession(reason)` in the provider clears the tokens as well.

- [ ] **Step 1: Write the failing tests**

  In `token-strategy.test.ts`, against the Task 5 mocks:
  - `login returns signed-in and stores the refresh token in sessionStore only`. Assert `localStorage` has no key containing `refresh`.
  - `login sends X-Client-App: portal`. Capture it with `server.use`.
  - `superadmin login returns kind mfa`
  - `verifyMfa signs in and remembers the device when asked`
  - `fetchCurrentUser with only a stored refresh token refreshes first` **(Review Focus 2)**
  - `fetchCurrentUser with a revoked refresh token returns null and clears it` **(Review Focus 2)**
  - `logout clears tokens even when the request fails`

  In `auth-provider.test.tsx`:
  - `bootstraps a signed-in user from the stored refresh token`. Use `render(..., { auth: 'staff' })` and find the user name.
  - `login with an MFA outcome leaves the session anonymous until verifyMfa`

- [ ] **Step 2: Run them**

  Run `pnpm vitest run src/core/auth src/stores`. Expected: FAIL.

- [ ] **Step 3: Implement the strategy, the token store, and the provider and store changes**

  Switch `strategy.ts` to `tokenStrategy`.

- [ ] **Step 4: Check it**

  Run `pnpm lint && pnpm typecheck && pnpm test`. Expected: PASS. The login page from Task 10 does not exist yet. Update `src/app/routes/login.tsx` minimally so it compiles against `LoginOutcome`, treating `kind: 'mfa'` as "not supported yet". Task 10 replaces it.

- [ ] **Step 5: Commit**

  `feat(auth): sign in with the API's bearer tokens and MFA challenge`

### Task 7: Dead sessions and step-up in the HTTP layer

**Files:**

- Modify: `src/core/api/auth-bridge.ts`, `src/core/api/interceptors.ts`
- Create: `src/core/auth/step-up-controller.ts`
- Modify: `src/core/auth/auth-provider.tsx` (registers the new adapter fields)
- Test: `src/core/api/interceptors.test.ts`, `src/core/auth/step-up-controller.test.ts`

**Interfaces:**

- `HttpAuthAdapter`:
  - `onSessionExpired(cause: AppError): void`
  - `stepUp?: () => Promise<void>`. It resolves after a successful step-up and rejects when cancelled.
- Interceptor rules:
  - A 401 whose code is `auth.session_replaced` or `auth.session_not_active` calls `onSessionExpired(error)` at once, with no refresh, and throws.
  - A 403 whose code is `auth.step_up_required`, with `auth.stepUp` defined and `!config._steppedUp`, awaits one shared step-up promise and retries with `_steppedUp: true`. If the step-up is rejected, it throws the original error and does not notify.
  - The global toast fires for `status === 403` except `auth.step_up_required`. It keeps `NETWORK_ERROR` and `TIMEOUT`. Replace the code-based `FORBIDDEN` check.
- The provider maps `onSessionExpired(cause)` to `endSession('replaced')` when `cause.code === 'auth.session_replaced'`, and to `endSession('expired')` otherwise.
- `stepUpController`:
  - `request(): Promise<void>` (single-flight: a second call returns the same promise)
  - `resolve(): void`
  - `cancel(): void`
  - `subscribe(listener): () => void`
  - `isOpen(): boolean`
- Add `_steppedUp?: boolean` to the Axios config augmentation, next to `_retried`.

- [ ] **Step 1: Write the failing tests in `interceptors.test.ts`**

  These use a fake adapter, the way the existing tests do:
  - `does not refresh on a dead-session 401`. `refresh` is not called, `onSessionExpired` is called once with code `auth.session_replaced`, and the call rejects. **(Review Focus 1)**
  - `step-up then retries once`. The first response is 403 `auth.step_up_required` and the second is 200. `stepUp` is called once and the call resolves with the 200 data.
  - `parallel step-up answers share one stepUp call` **(Review Focus 3)**
  - `cancelled step-up rejects with the original error and no toast` **(Review Focus 3)**
  - `a plain 403 still toasts`

  In `step-up-controller.test.ts`:
  - `request is single-flight`
  - `cancel rejects the pending promise`
  - `resolve settles it and closes`

- [ ] **Step 2: Run them**

  Run `pnpm vitest run src/core/api/interceptors.test.ts src/core/auth/step-up-controller.test.ts`. Expected: FAIL.

- [ ] **Step 3: Implement the changes**

- [ ] **Step 4: Check it**

  Run `pnpm lint && pnpm typecheck && pnpm test`. Expected: PASS.

- [ ] **Step 5: Commit**

  `feat(auth): end replaced sessions and hold requests for step-up`

### Task 8: Step-up dialog

**Files:**

- Create: `src/core/auth/step-up-dialog.tsx`, rendered once inside `AuthProvider`
- Modify: `src/locales/*/common.json` (`stepUp.*` keys)
- Test: `src/core/auth/step-up-dialog.test.tsx`

**Interfaces:**

- Consumes `stepUpController` and `strategy.stepUp` (Tasks 6 and 7).
- Produces a modal dialog, open while `stepUpController.isOpen()`.
  - The client cannot tell whether the user has MFA, so the dialog offers all three methods: "Password", "Authenticator code" or "Recovery code", chosen with a radio group, then submitted.
  - A success calls `stepUpController.resolve()`.
  - Cancel or Escape calls `stepUpController.cancel()`.
  - An error from `auth/step-up` shows inline through `getErrorMessage`, and the dialog stays open.
  - Copy (en): the title is "Confirm it's you" and the description is "For your security, confirm your identity to continue."

- [ ] **Step 1: Write the failing tests**

  These render `AuthProvider` with `auth: 'staff'`, then call `stepUpController.request()`:
  - `opens and resolves after the right password`
  - `shows the error and stays open on a wrong password`
  - `cancel rejects the request`
  - `is labelled and focus moves into it` (`getByRole('dialog', { name: "Confirm it's you" })`)

- [ ] **Step 2: Run them.** Expected: FAIL.

- [ ] **Step 3: Implement the dialog with React Hook Form, Zod and the shadcn Dialog and RadioGroup**

- [ ] **Step 4: Check it**

  Run `pnpm lint && pnpm typecheck && pnpm test`. Expected: PASS.

- [ ] **Step 5: Commit**

  `feat(auth): ask for step-up confirmation in a dialog`

### Task 9: Paths, portals and portal guards

**Files:**

- Modify: `src/config/paths.ts`
- Modify: `src/core/auth/guards.tsx` (`RequireAuth` takes `loginPath`) and `src/core/auth/return-to.ts`
- Create: `src/app/portals.ts`, `src/app/portal-guards.tsx`
- Create: `src/features/auth/`, by hand, in the feature layout of docs/architecture.md. It holds `api/my-companies.ts`, `hooks/use-administered-companies.ts`, `types/` and `index.ts`, plus the `auth` locale namespace (`src/locales/*/auth.json`) registered in `src/core/i18n/resources.ts` at the plop anchors.
- Test: `src/config/paths.test.ts`, `src/core/auth/return-to.test.ts`, `src/app/portal-guards.test.tsx`, `src/features/auth/hooks/use-administered-companies.test.tsx`

**Interfaces:**

- `paths`:
  - `paths.home` is `/`.
  - `paths.public.forgotPassword` is `/forgot-password`.
  - `paths.public.resetPassword` is `/reset-password`.
  - `paths.public.confirmEmail` is `/confirm-email`.
  - `paths.company.login(returnTo?)` is `/login`.
  - `paths.company.selectCompany` is `/select-company`.
  - `paths.company.home(companyId)` is `/c/:companyId`.
  - `paths.company.account(companyId)` is `/c/:companyId/account`.
  - `paths.console.login(returnTo?)` is `/console/login`.
  - `paths.console.home` is `/console`.
  - `paths.console.account` is `/console/account`.
  - `paths.login`, `paths.dashboard` and `paths.forbidden` are removed.
  - `// plop:paths` stays.
- `safeReturnTo(value, { fallback: string; within?: (path: string) => boolean }): string`. It keeps today's open-redirect checks, and also returns `fallback` when `within` is given and rejects the path.
- `RequireAuth({ loginPath: (returnTo: string) => string, children? })`
- `useAdministeredCompanies(): { companies: AdministeredCompany[] | undefined; isPending: boolean; error: unknown }`. `AdministeredCompany = { id: string; code: string; name: string }`, filtered to `memberType === 'CompanyAdmin' && isActive`. It uses the generated `listMyCompanies` through `myCompaniesQueryOptions()` (query key `['me', 'companies']`, also exported for Task 10) and is enabled only when authenticated.
- `portals.ts`:
  - `PortalId = 'console' | 'company'`
  - `PortalAccess = { user: SessionUser; companies: readonly AdministeredCompany[] }`
  - `Portal = { id: PortalId; loginPath(returnTo?: string): string; homePath(): string; isWithin(path: string): boolean; canUse(access: PortalAccess): boolean }`
  - `consolePortal.isWithin = (p) => p === '/console' || p.startsWith('/console/')`
  - `companyPortal.isWithin = (p) => !consolePortal.isWithin(p)`
  - `companyPortal.homePath()` is `paths.company.selectCompany()`.
  - `portals: Record<PortalId, Portal>`
  - `usePortalAccess(): { access: PortalAccess | null; isPending: boolean }` (null when signed out)
- `portal-guards.tsx`:
  - `RequirePortalAuth({ portal })` wraps `RequireAuth` with `loginPath = portal.loginPath`.
  - `RequirePortal({ portal })` shows `PageLoader` while pending. When `canUse` is false, it shows `NoPortalAccess`: an h1 "No access", the wrong-portal copy, a "Sign out" button, and a link to the other portal when `canUse` is true for it.
  - `RequirePortalGuest({ portal })` redirects to `safeReturnTo(returnTo, { fallback: portal.homePath(), within: portal.isWithin })`, only when authenticated, access is resolved and `canUse` is true. Otherwise it renders its children.
  - `RequireCompanyMembership()` checks that `:companyId` is in `companies`. If not, it shows `ForbiddenState headingLevel={1}`.

- [ ] **Step 1: Write the failing tests**

  In `return-to.test.ts`:
  - `rejects a path outside the portal`. `safeReturnTo('/console/users', { fallback: '/select-company', within: companyPortal.isWithin })` is `'/select-company'`. **(Review Focus 4)**
  - `keeps a path inside the portal`
  - the existing `//evil.example` cases with the new signature **(Review Focus 4)**

  In `portal-guards.test.tsx`:
  - `staff is let into the console`
  - `companyadmin at /console sees No access with a link to the company portal`
  - `user sees No access in both portals and no cross link`
  - `signed-out visit to /c/company-a goes to /login?returnTo=%2Fc%2Fcompany-a`
  - `companyadmin at /c/unknown sees the forbidden state`
  - `RequirePortalGuest sends an eligible user home and leaves an ineligible one on the login page`

  In `use-administered-companies.test.tsx`: `returns only active CompanyAdmin memberships`.

- [ ] **Step 2: Run them.** Expected: FAIL.

- [ ] **Step 3: Implement the changes**

  Update every caller of the removed paths that `pnpm typecheck` lists. `UserMenu` gets its targets in Task 12, so pass `paths.company.login()` for now.

- [ ] **Step 4: Check it**

  Run `pnpm lint && pnpm typecheck && pnpm test`. Expected: PASS.

- [ ] **Step 5: Commit**

  `feat(app): define the console and company portals and their guards`

### Task 10: Login pages with the MFA step

**Files:**

- Create in `src/features/auth/`:
  - `components/login-form.tsx`
  - `components/mfa-step.tsx`
  - `components/login-page.tsx`
  - `schemas/login.ts`
  - `index.ts` exports
- Modify: `src/locales/*/auth.json`
- Create: `src/app/routes/company/login.tsx`, `src/app/routes/console/login.tsx`, `src/app/routes/company/guest-layout.tsx`, `src/app/routes/console/guest-layout.tsx`
- Delete: `src/app/routes/login.tsx`, `login.test.tsx`, `guest-layout.tsx`
- Modify: `src/app/router.tsx`
- Test: `src/features/auth/components/login-page.test.tsx`

**Interfaces:**

- `LoginPage({ portal: 'console' | 'company'; checkAccess: (user: SessionUser) => Promise<boolean>; demoHint?: ReactNode })`.
  - Copy by portal:
    - console: title "Staff sign-in", description "Sign in to the GreenPlus console."
    - company: title "Sign in", description "Manage your company's users and devices."
  - Flow:
    1. The email and password form calls `useAuth().login`.
    2. `kind: 'mfa'` swaps in `MfaStep`. It has a code field, a "Use a recovery code" toggle and a "Remember this device" checkbox, and calls `verifyMfa`.
    3. When signed in, it awaits `checkAccess(user)`. When that is false, it calls `logout()` and shows the portal's wrong-portal copy in an alert.
    4. The guest guard redirects eligible users, so the page itself never navigates.
  - When `endReason === 'replaced'`, an alert shows the replaced-session copy.
  - It links "Forgot password?" to `paths.public.forgotPassword()`.
  - It has a footer link to the other portal ("Staff sign-in" or "Company admin sign-in").
- Each route module passes `checkAccess`.
  - company: `queryClient.fetchQuery(myCompaniesQueryOptions())`, then at least one active CompanyAdmin membership
  - console: `user.permissions.length > 0`
- Each route module also passes the `demoHint`, listing `DEMO_EMAILS` and `DEMO_PASSWORD` when `env.VITE_ENABLE_MOCKS`. It is imported in the route module, as today.

- [ ] **Step 1: Write the failing tests in `login-page.test.tsx`**

  These run under MSW with the real router subtree from `routes`:
  - `staff signs in to the console and lands on /console`
  - `companyadmin at /console/login is refused with the console copy and stays signed out`
  - `user at /login is refused with the company copy`
  - `superadmin goes through the MFA step with 123456`
  - `recovery code path works`
  - `wrong password shows "Wrong email or password."`
  - `shows the replaced-session message`. Seed the session store with `clear('replaced')`. **(Review Focus 1)**
  - `a 429 shows the retry seconds`. Use `server.use` with a 429 `retry-after: 30`.

- [ ] **Step 2: Run them.** Expected: FAIL.

- [ ] **Step 3: Implement the pages and the routes**

- [ ] **Step 4: Check it**

  Run `pnpm lint && pnpm typecheck && pnpm test`. Expected: PASS.

- [ ] **Step 5: Commit**

  `feat(auth): separate staff and company admin sign-in pages with MFA`

### Task 11: Public email-link pages

**Files:**

- Create in `src/features/auth/components/`: `forgot-password-page.tsx`, `reset-password-page.tsx`, `confirm-email-page.tsx`
- Create: `src/app/routes/public/{layout,forgot-password,reset-password,confirm-email}.tsx`
- Modify: `src/app/router.tsx`, `src/locales/*/auth.json`
- Test: `src/features/auth/components/public-pages.test.tsx`

**Interfaces:**

- Forgot password: email form posting `forgotPassword`. It always shows "If an account exists for that email, we've sent a link to reset the password." (202 or 400 alike, so it never reveals whether an account exists).
- Reset password: reads `?token=`. A missing token shows an error state. The form has a new password and a confirmation; Zod requires them to match and the password to be at least 8 characters. It posts `resetPassword`. A success shows "Your password is set." plus links to both login pages. A 400 shows `getErrorMessage`.
- Confirm email: on mount it posts `confirmEmail` once (guarded against StrictMode double-run with a ref), then shows success or the error, plus links to both login pages.
- The layout is `AuthLayout`, with no guard.

- [ ] **Step 1: Write the failing tests**

  - `forgot shows the neutral message`
  - `reset without token shows the error state`
  - `reset with mismatched passwords shows a field error`
  - `reset success shows both sign-in links`
  - `reset with token bad shows the API error`
  - `confirm email posts once and shows success`

- [ ] **Step 2: Run them.** Expected: FAIL.

- [ ] **Step 3: Implement the pages**

- [ ] **Step 4: Check it**

  Run `pnpm lint && pnpm typecheck && pnpm test`. Expected: PASS.

- [ ] **Step 5: Commit**

  `feat(auth): add the forgot-password, reset-password and confirm-email pages`

### Task 12: Portal shells, company picker and switcher, home pages

**Files:**

- Modify in `src/components/layout/`: `app-shell.tsx`, `header.tsx`, `user-menu.tsx`, `sidebar.tsx`, their tests and stories
- Modify: `src/app/navigation.ts`. It exports `consoleNavigation: NavItem[]` and `companyNavigation(companyId: string): NavItem[]`, and keeps the `// plop:nav` anchors inside `consoleNavigation`.
- Create: `src/app/routes/console/{layout,home,not-found}.tsx`, `src/app/routes/company/{layout,select-company,overview,not-found}.tsx`
- Create in `src/features/auth/components/`: `company-switcher.tsx`, `company-picker.tsx`
- Delete: `src/app/routes/{app-layout,dashboard,forbidden,not-found}.tsx`
- Modify: `src/app/router.tsx`, `src/app/router.test.tsx`, `src/test/plop-anchors.guard.test.ts` (if the anchor file list changed)
- Test: `src/components/layout/app-shell.test.tsx`, `user-menu.test.tsx`, `src/app/router.test.tsx`, `src/features/auth/components/company-switcher.test.tsx`

**Interfaces:**

- `AppShell({ navItems, homePath: string, headerExtras?: ReactNode, userMenu: { signOutTo: string; accountPath: string }, children })`
- `UserMenu({ signOutTo, accountPath })` adds an "Account" item.
- The `Sidebar` logo links to `homePath`.
- `consoleNavigation` (plan 1): `[{ labelKey: 'nav.home', to: paths.console.home(), end: true }]`. Plan 3 adds areas.
- `companyNavigation(id)` (plan 1): `[{ labelKey: 'nav.overview', to: paths.company.home(id), end: true }]`. Plan 2 adds areas.
- `/console` shell routes: index → `ConsoleHome`, `account` → Task 15's page, `*` → not found.
  - `ConsoleHome` renders `PageHeader` "Console" and one card link per visible `consoleNavigation` entry other than Home. Its `EmptyState` says "No areas are available to your account yet." when there are none.
- `/select-company`: `RequirePortalAuth` + `RequirePortal(company)` + `AuthLayout` → `CompanyPicker`. With one company, it navigates `replace` to `paths.company.home(id)`. Otherwise it lists the companies as links.
- `/c/:companyId`: `RequirePortalAuth` + `RequirePortal(company)` + `RequireCompanyMembership` + `AppShell` with `headerExtras={<CompanySwitcher companyId=… />}`. The index is `CompanyOverview`: `PageHeader` with the company name. Plan 2 fills in its content; until then an `EmptyState` says "Company tools arrive here.".
  - `CompanySwitcher({ companyId })` is a select of administered companies. A change navigates to the same sub-path under the new id, and falls back to that company's home.
- The root index `/` navigates to `paths.company.selectCompany()`.
- An unknown top-level path renders `NotFoundState` in `AuthLayout`.

- [ ] **Step 1: Write the failing tests**

  In `router.test.tsx`:
  - `/ sends a signed-out visitor to /login`
  - `staff at /console sees the console shell and no company switcher`
  - `companyadmin at /select-company sees both companies`
  - `a single-company admin goes straight to its overview`. Use `server.use` to return one company.
  - `the switcher moves /c/company-a/account to /c/company-b/account`
  - `sign out from the console returns to /console/login`
  - `unknown /console/xyz renders not found inside the console shell`

  In `user-menu.test.tsx`: `Account item links to accountPath`.

- [ ] **Step 2: Run them.** Expected: FAIL.

- [ ] **Step 3: Implement the shells, the picker, the switcher and the routes**

- [ ] **Step 4: Check it**

  Run `pnpm lint && pnpm typecheck && pnpm test && pnpm build`. Expected: PASS.

- [ ] **Step 5: Commit**

  `feat(app): give each portal its own shell and home`

### Task 13: Cursor paging and `CursorTable`

**Files:**

- Create: `src/hooks/use-cursor-pagination.ts`, `src/components/ui/cursor-table.tsx`, with its story
- Test: `src/hooks/use-cursor-pagination.test.tsx`, `src/components/ui/cursor-table.test.tsx`

**Interfaces:**

- `useCursorPagination({ defaultSort?: string } = {})` returns:
  - `params: { pageSize: number; cursor?: string; sort?: string; includeTotalCount: true }`, ready to spread into a generated list call
  - `goTo(cursor: string | null): void`, which pushes history
  - `setPageSize(size: number): void`, which resets the cursor
  - `setSort(sort: string | undefined): void`, which resets the cursor
  - `reset(): void`, for filter changes
- The URL keys are `cursor`, `pageSize` (one of `PAGE_SIZE_OPTIONS`, default `DEFAULT_PAGE_SIZE`) and `sort`.
- `CursorTable<T>({ columns: ColumnDef<T>[]; page: CursorPage<T> | undefined; pagination: ReturnType<typeof useCursorPagination>; isFetching?: boolean; label: string; empty?: ReactNode; getRowId?: (row: T) => string })`
  - It renders the template's `DataTable` without its page-number pagination.
  - The Previous and Next buttons are disabled when `previousCursor` or `nextCursor` is null.
  - It shows "{{count}} total" when `totalCount` is not null, and a page-size select.

- [ ] **Step 1: Write the failing tests**

  In `use-cursor-pagination.test.tsx`:
  - `reads pageSize and cursor from the URL`
  - `goTo sets cursor`
  - `setPageSize clears cursor`
  - `an invalid pageSize falls back to the default`

  In `cursor-table.test.tsx`:
  - `Next is disabled without nextCursor`
  - `clicking Next calls goTo with nextCursor`
  - `shows the total`
  - `renders empty`

- [ ] **Step 2: Run them.** Expected: FAIL.

- [ ] **Step 3: Implement the hook and the table**

- [ ] **Step 4: Check it**

  Run `pnpm lint && pnpm typecheck && pnpm test`. Expected: PASS.

- [ ] **Step 5: Commit**

  `feat(ui): add cursor pagination and CursorTable`

### Task 14: Display widgets

**Files:**

- Create in `src/components/ui/`: `detail-list.tsx`, `status-badge.tsx`, `stat-card.tsx`, `entity-tabs.tsx`, `reason-dialog.tsx`, `secret-reveal-once.tsx`, each with a story and a test

**Interfaces:**

- `DetailList({ items: { label: string; value: ReactNode }[] })` renders a `<dl>`. An empty value renders "—" (`common:empty`).
- `StatusBadge({ status: string; tone: Record<string, 'success' | 'warning' | 'danger' | 'neutral'>; label: string })` maps the tone to the existing badge variants.
- `StatCard({ label: string; value: number | string; to?: string })` uses `formatNumber` for numbers and is a link when `to` is set.
- `EntityTabs({ tabs: { id: string; label: string; content: ReactNode }[]; defaultTab?: string })` keeps the selected tab in `?tab=` through `useUrlState`.
- `ReasonDialog({ open; onOpenChange; title: string; description?: string; confirmLabel: string; onConfirm: (reason: string) => Promise<void> })`
  - The reason is required, at most 500 characters.
  - It stays open and shows `getErrorMessage` on a rejection.
  - It closes on success.
- `SecretRevealOnce({ label: string; secret: string | string[] })` shows a monospaced value, a copy button (`useCopyToClipboard`) and the warning "Copy it now. It won't be shown again."

- [ ] **Step 1: Write the failing tests, one file per widget**

  - `DetailList renders terms and an em dash for empty`
  - `StatusBadge picks the tone variant`
  - `StatCard links when to is set`
  - `EntityTabs syncs ?tab=`
  - `ReasonDialog requires a reason, keeps open on error, closes on success`
  - `SecretRevealOnce copies and warns`

- [ ] **Step 2: Run them.** Expected: FAIL.

- [ ] **Step 3: Implement the widgets, using tokens only**

- [ ] **Step 4: Check it**

  Run `pnpm lint && pnpm typecheck && pnpm test`. Expected: PASS, including the design-tokens guard.

- [ ] **Step 5: Commit**

  `feat(ui): add detail, status, stat, tab, reason and secret widgets`

### Task 15: Account: profile and password

**Files:**

- Create: `src/features/account/`, with:
  - `api/` (query options over the generated `getCurrentUser` with ETag and `updateProfile`, and `changePassword`)
  - `components/account-page.tsx`, `profile-form.tsx`, `password-form.tsx`
  - `schemas/`, `index.ts`
  - the `account` locale namespace in all three languages
- Create: `src/app/routes/console/account.tsx`, `src/app/routes/company/account.tsx`. Both are thin: `<AccountPage signOutTo={…} />`.
- Modify: `src/mocks/handlers/auth.ts` (`POST /auth/password/change`: a wrong current password gives 400 with `errors.CurrentPassword`)
- Test: `src/features/account/components/profile-form.test.tsx`, `password-form.test.tsx`

**Interfaces:**

- `AccountPage({ signOutTo: string })` renders `PageHeader` "Account" and `EntityTabs`: Profile, Password, Security (Task 16), Sessions (Task 17), Devices (Task 17). Tasks 16 and 17 add their tabs. The route modules pass `paths.console.login()` or `paths.company.login()`.
- `ProfileForm` has display name (required, at most 100 characters), language (`SUPPORTED_LOCALES`) and time zone (`Intl.supportedValuesOf('timeZone')`). It sends `updateProfile` with `withIfMatch(etag)`. On success it calls `useAuth().refreshUser()` and `changeLocale(locale)`, then shows `notify.success`. A 412 shows the stale message with a "Reload" action that refetches.
- `PasswordForm` has current password, new password (at least 8 characters) and confirmation. Server field errors go on the fields through `applyServerErrors`. A success resets the form and shows `notify.success`.

- [ ] **Step 1: Write the failing tests**

  - `profile saves with If-Match and updates the header name`
  - `profile 412 shows the stale message and reload refetches`
  - `password wrong current shows the field error`
  - `password success resets the form`

- [ ] **Step 2: Run them.** Expected: FAIL.

- [ ] **Step 3: Implement the feature and the routes**

- [ ] **Step 4: Check it**

  Run `pnpm lint && pnpm typecheck && pnpm test`. Expected: PASS.

- [ ] **Step 5: Commit**

  `feat(account): edit the profile and change the password`

### Task 16: Account: MFA

**Files:**

- Add dependency: `qrcode.react` (`pnpm add qrcode.react`). It must be ISC-licensed with no usage fees; record it in the PR description.
- Create: `src/components/ui/qr-code.tsx`, a `QrCode({ value: string; label: string })` wrapper around `QRCodeSVG` with `fgColor="currentColor"`, `bgColor="transparent"` and `role="img"` with `aria-label`
- Create in `src/features/account/components/`: `security-tab.tsx`, `totp-setup-dialog.tsx`, `recovery-codes-dialog.tsx`
- Modify: `src/mocks/handlers/auth.ts` (`GET /auth/mfa/methods`, `POST /auth/mfa/totp/setup`, `POST /auth/mfa/totp/confirm`, `DELETE /auth/mfa/methods/:id`, `POST /auth/mfa/recovery-codes/regenerate`). Setup, remove and regenerate answer `requireStepUp` first.
- Test: `src/features/account/components/security-tab.test.tsx`, `src/components/ui/qr-code.test.tsx`

**Interfaces:**

- `SecurityTab` lists the MFA methods (label, type, confirmed, last used).
- "Set up authenticator app" opens `TotpSetupDialog`. It calls `setUpTotp`, shows `QrCode(otpAuthUri)` and the secret as text, takes a 6-digit code, then calls `confirmTotp`. The returned `recoveryCodes` show in `RecoveryCodesDialog`, built on `SecretRevealOnce` with a list.
- "Remove" goes through `useConfirm`, then `removeMfaMethod`.
- "Regenerate recovery codes" goes through `useConfirm`, then `RecoveryCodesDialog`.
- After each change, `queryClient.invalidateQueries({ queryKey: ['account','mfa'] })`.

- [ ] **Step 1: Write the failing tests**

  - `setup steps up, shows the QR and confirms with a code, then shows recovery codes`. The mock requires a step-up, so the test answers Task 8's dialog with the password first.
  - `wrong code shows the error and keeps the dialog`
  - `remove asks for confirmation`
  - `QrCode has an accessible name`

- [ ] **Step 2: Run them.** Expected: FAIL.

- [ ] **Step 3: Implement the tab, the dialogs and the QR wrapper**

- [ ] **Step 4: Check it**

  Run `pnpm lint && pnpm typecheck && pnpm test && pnpm build`. Expected: PASS.

- [ ] **Step 5: Commit**

  `feat(account): set up authenticator MFA and recovery codes`

### Task 17: Account: sessions and trusted devices

**Files:**

- Create in `src/features/account/components/`: `sessions-tab.tsx`, `devices-tab.tsx`
- Modify: `src/mocks/handlers/auth.ts` (`GET /auth/sessions`, `DELETE /auth/sessions/:id`, `GET /auth/trusted-devices`, `DELETE /auth/trusted-devices/:id`, all through `cursorPage`)
- Test: `src/features/account/components/sessions-tab.test.tsx`, `devices-tab.test.tsx`

**Interfaces:**

- `SessionsTab({ signOutTo })` is a `CursorTable` with device, IP, last seen (`formatRelative`) and expires, plus a "This session" badge when `isCurrent`.
  - "Revoke" on the other sessions goes through `useConfirm`, then `revokeSession`.
  - "Sign out everywhere" goes through `useConfirm`, then `logoutAll`, then `useAuth().logout()`, then navigates to `signOutTo`.
- `DevicesTab` is a `CursorTable` with device, last used and expires, plus "Forget" (`revokeTrustedDevice`). The browser cannot tell which row is its own. So forgetting any device also clears the `trustedDevice` key in `localStore`, and the next sign-in in this browser asks for MFA again.

- [ ] **Step 1: Write the failing tests**

  - `lists sessions with the current one marked`
  - `revoking another session refetches the list`
  - `sign out everywhere ends the local session and navigates to signOutTo`
  - `forgetting a device clears the stored trusted-device token`

- [ ] **Step 2: Run them.** Expected: FAIL.

- [ ] **Step 3: Implement the tabs**

- [ ] **Step 4: Check it**

  Run `pnpm lint && pnpm typecheck && pnpm test`. Expected: PASS.

- [ ] **Step 5: Commit**

  `feat(account): manage active sessions and trusted devices`

### Task 18: E2E, docs and the API's dev links

**Files:**

- Modify: `e2e/fixtures.ts`, `e2e/auth.spec.ts`, `e2e/navigation.spec.ts`, `e2e/a11y.spec.ts`, `e2e/i18n.spec.ts`, `e2e/theme.spec.ts`
- Create: `e2e/portals.spec.ts`
- Create: `docs/portals.md`
- Modify:
  - `docs/auth.md`, `docs/routing.md`, `docs/i18n.md`, `docs/security.md`, `docs/api-codegen.md`, `docs/data-fetching.md`, `docs/generators.md`
  - `docs/starting-a-new-project.md` (mark steps 1, 2, 5 and 6 as done in this project)
  - `README.md`
  - `docs/specs/2026-12-15-portals-design.md` (the route-table refinement above)
- Modify, in the API repo (`../greenplus-app-api`):
  - `src/Host/greenplus_app_api.Api/appsettings.Development.json`: `Auth:Links` reset and confirm-email templates point at `http://localhost:5173/reset-password?token={token}` and `http://localhost:5173/confirm-email?token={token}`. Keep the key names and placeholders the API's `appsettings.json` uses.
  - `docs/deployment/README.md`: one paragraph saying the website's origin goes in `Cors:AllowedOrigins`, and that the dev setup needs none because of the Vite proxy.

**Interfaces:** none new.

- [ ] **Step 1: Write the E2E specs**

  `portals.spec.ts` covers:
  - `staff signs in at /console/login and sees the console home`
  - `companyadmin signs in at /login, picks Beta Trading, and the switcher changes company`
  - `companyadmin is refused at /console/login with the console copy`
  - `superadmin signs in with MFA code 123456`
  - `setting up an authenticator app asks for step-up and succeeds after the password`
  - axe has no violations on `/login`, `/console/login`, `/console`, `/select-company`, `/c/company-a` and `/console/account`.

  Rewrite the existing specs' `/items` and "Desk lamp" assertions against these pages.

- [ ] **Step 2: Run them**

  Run `pnpm test:e2e`. Expected: PASS. The first time, run `pnpm exec playwright install chromium`, with port 4173 free.

- [ ] **Step 3: Write the docs**

  `docs/portals.md` explains:
  - the portal model and access rules (with the spec's copy)
  - how to add a screen to a portal: a path in `paths.console.*` or `paths.company.*`, a route under that portal's layout, a nav entry with its `permission`, and `RequirePermission` in the route
  - the token storage choice and why a new tab must sign in

- [ ] **Step 4: Check both repos**

  - Web: `pnpm lint && pnpm typecheck && pnpm test && pnpm build`.
  - API: `dotnet build -c Release` and `dotnet format --verify-no-changes`.

  Expected: all PASS.

- [ ] **Step 5: Commit, once in each repo**

  - Web: `docs: document the portals and cover them end to end`
  - API, on its current branch: `chore(auth): point the development email links at the website dev server`

## What comes next

- **Plan 2 (company portal)** fills the company overview and adds `company-members` and `company-devices`, using `CursorTable`, `EntityTabs`, `ReasonDialog` and `StatCard`.
- **Plan 3 (console)** adds companies, users and roles, catalogue and service clients, audit, deliveries and files to `consoleNavigation`.

Each is written once the previous plan has landed, against the code as it then stands.
