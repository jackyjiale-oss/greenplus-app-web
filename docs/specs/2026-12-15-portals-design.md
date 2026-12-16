# GreenPlus web: staff console and company admin portal

Date: 2026-12-15. Status: approved design, awaiting spec review.

## Goal

Turn this React Bedrock template into the GreenPlus website for `greenplus-app-api`. The site has two portals:

- The **staff console** is the internal back office. Any internal staff member may use it: anyone the API grants at least one permission, whether through SuperAdmin, the seeded Admin role or a custom role.
- The **company admin portal** is for each client company's administrators: users with an active `CompanyAdmin` membership.

The two portals have separate login pages and never share a screen. They share widgets. The site is a desktop-first, responsive website. It is not an installable or offline web app.

## Decisions

| Topic                       | Decision                                                                                                                                                                 |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Who uses the "Admin" portal | Company admins (a `CompanyAdmin` membership in `cloud-verify/me/companies`)                                                                                              |
| Who uses the console        | Any user whose `GET auth/me` returns at least one permission                                                                                                             |
| Packaging                   | One SPA and one deploy, with two route trees: `/console/*` and the site root                                                                                             |
| Session model               | One auth layer and one session per tab. Each portal is a config object with its own access rule (approach A)                                                             |
| Token storage               | The access token is kept in memory and the refresh token in `sessionStorage` (through `sessionStore`). A reload keeps the user signed in; closing the tab signs them out |
| Languages                   | en, ms and zh-Hans, the same as the API. The template's `es` locale is removed                                                                                           |
| First-release console scope | Companies, catalogue and service clients, users and roles, audit, deliveries and files                                                                                   |
| PWA / offline               | None. The offline banner is removed                                                                                                                                      |

## API facts this design relies on

- All routes are under `/api/v1`, with camelCase JSON and enums as strings. Errors are RFC 9457 ProblemDetails with `code`, `params`, `traceId`, a localized `detail` and per-field `errors`.
- The API is bearer only, with no cookies:
  - `POST auth/login` returns either tokens or `{ mfaRequired: true, challengeToken, methods }`.
  - `POST auth/mfa/verify` finishes the MFA step.
  - `POST auth/token/refresh` rotates the refresh token. Reusing one revokes the session.
  - `POST auth/logout` ends the session.
  - The access token lasts 10 minutes. The refresh token slides for 14 days, up to 90 days at most.
- Sign-in requests (login, MFA verify) send `X-Client-App: portal`. The user then has one portal session: signing in again anywhere replaces it. Requests on a dead session get 401 with `auth.session_replaced` or `auth.session_not_active`.
- The token carries no roles or permissions. `GET auth/me` returns `{ id, email, emailConfirmed, displayName, locale, timeZone, roles, permissions, phoneNumber, phoneNumberVerifiedAt }`.
- Sensitive actions answer 403 `auth.step_up_required`. `POST auth/step-up` takes a password or code and returns a new access token. The client retries the original request with it.
- Lists use cursor paging: `pageSize`, `cursor`, `sort`, `includeTotalCount` → `{ items, pageSize, nextCursor, previousCursor, totalCount? }`.
- Updates use `ETag`/`If-Match`, and a stale `If-Match` gets 412. Some creates accept `Idempotency-Key`. A 429 carries `Retry-After`.
- Company admins call `cloud-verify/companies/{companyId}/...` (members, grants, devices, apps). Anyone else gets 403 `cloudverify.not_company_admin`.
- The source of truth for the contract is `tests/greenplus_app_api.IntegrationTests/Documentation/OpenApiSnapshotTests.OpenApi_document_matches_snapshot.verified.json` in the API repo.

## Architecture

### Portals

A portal is a config object, defined in `src/app/portals.ts`:

```ts
interface Portal {
  id: 'console' | 'company';
  loginPath: string; // '/console/login' | '/login'
  homePath: () => string; // '/console' | '/select-company' (it redirects when the user has one company)
  navigation(params: { companyId?: string }): NavItem[];
  canUse(access: PortalAccess): boolean;
}
```

`PortalAccess` holds `{ user, companies }`. `user` comes from `auth/me`. `companies` comes from `cloud-verify/me/companies`, filtered to active memberships whose `memberType` is `CompanyAdmin`. The access rules are:

- console: `user.permissions.length > 0`
- company: `companies.length > 0`

The guards become portal-aware:

- `RequireAuth portal` redirects to `portal.loginPath`, carrying the return target.
- `RequirePortal portal` renders a "no access to this portal" page. The page offers sign-out and, when the user qualifies for it, a link to the other portal.
- `RequirePortalGuest portal` (in `src/app`) sends a signed-in, eligible user to `returnTo` inside that portal, or to `portal.homePath()`. The portal-blind `RequireGuest` is removed: its fallback to `/` with no portal check was a weaker `returnTo` path.
- `safeReturnTo` takes a fallback, so it is no longer hard-coded to the dashboard.

A sign-in on the wrong portal is refused. The login page checks `canUse` after it signs in. If the account does not qualify, the page signs out at once and shows an error that names the right portal ("This account can't use the staff console" or "This account doesn't administer any company").

Someone who qualifies for both portals can open either one in the same tab with the same session.

The `core` layer knows nothing about portals. It still exposes only the session and `hasPermission`. The `Portal` objects and the portal-aware guards live in `src/app`, which may import features.

### Auth core (`src/core/auth`)

- A new `token-strategy.ts` implements `AuthStrategy`, and `strategy.ts` switches to it.
- The access token is a module-level variable. The refresh token goes through `sessionStore`. Nothing goes to `localStorage`.
- `login` returns a discriminated result: `{ kind: 'signed-in' }` or `{ kind: 'mfa', challengeToken, methods }`. A new `verifyMfa(challengeToken, code | recoveryCode, rememberDevice)` finishes the second step. Both send `X-Client-App: portal`.
- `prepareRequest` adds `Authorization: Bearer <access>`.
- `refresh` posts the refresh token and stores the rotated pair. The existing single-flight refresh in `core/api/interceptors.ts` is reused.
- On 401 `auth.session_replaced` or `auth.session_not_active`, the session ends with the reason `replaced`. The login page then shows "You were signed out because this account signed in somewhere else".
- On 403 `auth.step_up_required`, the request is held and the step-up dialog opens. The dialog offers password, TOTP code or recovery code. A success swaps in the new access token and retries the request. A cancel rejects the request with the original error. Only one dialog shows at a time, and parallel requests wait on it.
- The trusted-device token from "remember this device" is kept per browser in `localStore`. It is not a credential: it only lets the user skip the MFA prompt.
- `SessionUser` gains `displayName`, `roles` and `locale`. `email` stays.
- `src/config/permissions.ts` holds the API's real permission codes:
  - `auth.user.view`, `auth.user.create`, `auth.user.lock`, `auth.user.reset_password`, `auth.user.revoke_sessions`, `auth.user.reset_mfa`, `auth.user.assign_roles`
  - `auth.role.view`, `auth.role.manage`, `auth.permission.view`, `auth.audit.view`
  - `cloudverify.company.view`, `.company.manage`, `.server.manage`, `.catalog.manage`, `.subscription.manage`, `.member.manage`, `.service_client.manage`
  - `files.files.view`, `files.files.delete`
  - `notifications.delivery.view`, `notifications.delivery.retry`
  - `audit.trails.view`

  Permission codes the site does not know are still dropped, as today.

### API layer (`src/core/api`)

- `errors.ts` parses ProblemDetails into `AppError`, keeping `code`, `detail`, `params`, `traceId`, `status` and the field `errors`.
- `applyServerErrors(form, error)` maps the field `errors` onto React Hook Form fields, matching the field names case-insensitively. An error whose field matches nothing in the form becomes a form-level message.
- A 412 shows a translated "This record changed since you opened it. Reload to see the latest version" message with a reload action.
- A 429 shows "Too many attempts. Try again in N seconds", with N taken from `Retry-After`.
- `withIfMatch(etag)` and `newIdempotencyKey()` are request helpers. Detail query functions return `{ data, etag }`.
- Unexpected errors go to `logger` with their `traceId`.

### API contract and codegen

- `openapi/openapi.json` is a copy of the API snapshot. `pnpm api:sync` copies it from `../greenplus-app-api/tests/.../OpenApiSnapshotTests.OpenApi_document_matches_snapshot.verified.json`, and `pnpm codegen:api` regenerates `src/api/generated`. Both outputs are committed.
- Auth operations keep `skipAuthRefresh`/`silent` through `override.operations`. The auth core uses its own calls, not the generated auth hooks.
- `VITE_API_BASE_URL` defaults to `/api/v1`. In development, the Vite proxy forwards `/api` to `API_PROXY_TARGET` (for the real API, `http://localhost:5000`), so no CORS setup is needed.

## Routes

| Path                                                                  | Portal  | Guard                               | Screen                                                                                                                      |
| --------------------------------------------------------------------- | ------- | ----------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| `/login`                                                              | company | guest                               | company admin sign-in (with the MFA step)                                                                                   |
| `/select-company`                                                     | company | auth + portal                       | company picker; with one company it redirects to that company                                                               |
| `/c/:companyId`                                                       | company | auth + portal + membership          | overview: member count, pending devices, subscribed apps                                                                    |
| `/c/:companyId/members`                                               | company | same                                | members list, add member                                                                                                    |
| `/c/:companyId/members/:memberId`                                     | company | same                                | member detail; tabs: Apps (grant/revoke modules and expiry), Devices (approve/reject/disable/enable); disable/enable member |
| `/c/:companyId/devices`                                               | company | same                                | devices across members, filter `status` (default `pending`)                                                                 |
| `/c/:companyId/apps`                                                  | company | same                                | the company's subscribed apps                                                                                               |
| `/c/:companyId/account`                                               | company | auth + portal + membership          | account area (shared feature)                                                                                               |
| `/console/login`                                                      | console | guest                               | staff sign-in (with the MFA step)                                                                                           |
| `/console`                                                            | console | auth + portal                       | home: shortcut cards for the areas the user's permissions allow                                                             |
| `/console/companies`                                                  | console | `cloudverify.company.view`          | companies list, create                                                                                                      |
| `/console/companies/:id`                                              | console | same                                | tabs: Overview (edit, disable/enable), Server (`server.manage`), Databases, Apps (subscriptions)                            |
| `/console/catalogue/apps`                                             | console | `cloudverify.company.view`          | apps list, create (`catalog.manage`)                                                                                        |
| `/console/catalogue/apps/:id`                                         | console | same                                | tabs: Overview, Modules, Routes                                                                                             |
| `/console/service-clients`                                            | console | `cloudverify.service_client.manage` | list, create (secret shown once), rotate, disable/enable                                                                    |
| `/console/users`                                                      | console | `auth.user.view`                    | users list, create                                                                                                          |
| `/console/users/:id`                                                  | console | same                                | detail; lock/unlock, force reset, revoke sessions, reset MFA, roles                                                         |
| `/console/roles`                                                      | console | `auth.role.view`                    | roles list, create                                                                                                          |
| `/console/roles/:id`                                                  | console | same                                | detail, edit, delete, permissions (`auth.role.manage`)                                                                      |
| `/console/audit/trails`                                               | console | `audit.trails.view`                 | audit trail search                                                                                                          |
| `/console/audit/sign-ins`                                             | console | `auth.audit.view`                   | auth audit log                                                                                                              |
| `/console/deliveries`                                                 | console | `notifications.delivery.view`       | delivery log, retry (`notifications.delivery.retry`)                                                                        |
| `/console/files`                                                      | console | `files.files.view`                  | files list                                                                                                                  |
| `/console/account`                                                    | console | auth + portal                       | account area (shared feature)                                                                                               |
| `/forgot-password`, `/reset-password?token=`, `/confirm-email?token=` | public  | none                                | email-link pages. They end with "Sign in" (company portal) and "Staff sign-in" (console) links                              |

The membership guard on `/c/:companyId/*` checks that `companyId` is one of the user's active `CompanyAdmin` companies. If it is not, the guard shows the forbidden state. The company switcher in the header changes the `:companyId` segment.

`/` redirects to `/select-company`. Not-found and forbidden pages render inside whichever shell matches the path.

The account area inside each portal covers (`/console/account` and `/c/:companyId/account`; the company one sits under a company because the company shell, its navigation and the switcher always need one):

- profile (display name, locale, time zone; `PUT auth/me` with `If-Match`)
- password change
- MFA: TOTP setup with a QR code, confirm, list and remove methods, regenerate recovery codes
- active sessions with revoke, and sign out of all sessions
- trusted devices

## Code layout

### Shared widgets (`src/components`)

- `CursorTable`: the template's `DataTable` driven by cursor paging. `useCursorPagination` keeps `cursor`, `pageSize` and `sort` in the URL through `useUrlState`. It has previous/next buttons and shows a total when the API returns one.
- `DetailList`: a label/value grid.
- `StatusBadge`: maps a status enum to a badge variant.
- `StatCard`: a number with a label and a link.
- `EntityTabs`: tabs bound to the URL (`?tab=`).
- `ReasonDialog`: a confirm dialog with a required reason field.
- `SecretRevealOnce`: shows a secret one time, with copy, and a warning that it cannot be shown again.
- `QrCode`: a wrapper around the new QR library.
- `StepUpDialog`: rendered once by the providers and driven by the auth core.
- `PortalShell`: the template's `AppShell`, extended with `homePath`, `signOutTo` and a `headerExtras` slot. `UserMenu` takes `signOutTo` and an `accountPath` instead of the hard-coded `paths.login()`.

### Features (`src/features/<name>`)

| Feature           | Owns                                                                                                                         |
| ----------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `auth`            | login form (portal-agnostic; takes the portal's copy and its `canUse` check), MFA step, forgot / reset / confirm-email pages |
| `account`         | profile, password, MFA, sessions, trusted devices                                                                            |
| `companies`       | company list, detail, create, edit, disable/enable, server, databases, subscriptions                                         |
| `catalogue`       | apps, modules, gateway routes                                                                                                |
| `service-clients` | service clients                                                                                                              |
| `users`           | user admin                                                                                                                   |
| `roles`           | roles and role permissions (the permission picker is grouped by module)                                                      |
| `audit`           | audit trails, sign-in audit log                                                                                              |
| `deliveries`      | notification delivery log, retry                                                                                             |
| `files-admin`     | files list                                                                                                                   |
| `company-members` | members, app grants, member devices                                                                                          |
| `company-devices` | company device queue, overview counts, subscribed apps                                                                       |

Each feature follows the template's layout: `api/`, `hooks/`, `schemas/`, `types/`, `components/`, `index.ts` and an i18n namespace. Routes stay thin in `src/app/routes/console/**` and `src/app/routes/company/**`. `paths.ts` gains `paths.console.*`, `paths.company.*` and `paths.public.*`. `navigation.ts` exports `consoleNavigation` and `companyNavigation(companyId)`. The company portal's links carry the selected company, so its navigation is a function of the `:companyId` route parameter. The generator anchors stay where they are.

### Removed from the template

- the `example` feature, its routes, its mocks and its E2E spec
- the `itemsExport` flag
- the demo dashboard
- the `es` locale
- `OfflineBanner`
- the cookie strategy, kept only if a test still needs it
- `docs/superpowers`

The app is renamed to GreenPlus (`VITE_APP_NAME`, `package.json` name, README). The tokens keep the template palette until brand colours are supplied.

## Mocks and development

The MSW handlers cover every endpoint used above, with the real shapes, cursor paging, ETags and the error codes. The demo accounts all use the password `demo1234`:

| Account                    | Qualifies for                                      |
| -------------------------- | -------------------------------------------------- |
| `superadmin@example.com`   | console, all permissions. MFA is on, code `123456` |
| `staff@example.com`        | console, Admin-role permissions only               |
| `companyadmin@example.com` | company portal, two companies                      |
| `user@example.com`         | neither portal                                     |

Dev runs on mocks by default. To use the real API, set `VITE_ENABLE_MOCKS=false` and `API_PROXY_TARGET=http://localhost:5000`.

## Testing

Tests come first throughout.

**Vitest and Testing Library:**

- token strategy: login, the MFA result, refresh rotation, sign-out
- the interceptor reacting to `session_replaced`
- the step-up hold-and-retry, including parallel requests and a cancel
- the portal access rules and guards
- `errors.ts` parsing
- `applyServerErrors`
- `useCursorPagination`
- every feature's list, detail and form behaviour against MSW

**Playwright with axe:**

- console sign-in
- company sign-in with the picker
- wrong-portal refusal
- the MFA sign-in
- a step-up on a sensitive action
- creating then disabling a company
- adding a member and approving a device
- the account MFA setup

The existing guards are updated for the new structure: plop anchors, design tokens, locale parity and docker config.

**Gate:** `pnpm lint && pnpm typecheck && pnpm test`. Also run `pnpm build` after dependency or config changes, and `pnpm test:e2e` after flow changes.

## Docs

- New `docs/portals.md` covers the portal model, adding a screen to a portal, and access rules.
- Updated pages:
  - `docs/auth.md`: the token strategy, MFA, step-up and a replaced session
  - `docs/routing.md`: the two trees and the new guards
  - `docs/i18n.md`: en, ms and zh-Hans
  - `docs/security.md`: token storage
  - `docs/api-codegen.md`: `api:sync`
  - `docs/data-fetching.md`: cursor paging, ETag and idempotency
  - `docs/generators.md`: choosing a portal for a page
  - README
- The API repo gets small changes:
  - `Auth:Links` in `appsettings.Development.json` points at `http://localhost:5173`.
  - `docs/deployment/README.md` notes that the website origin goes in `Cors:AllowedOrigins`.

## Delivery

The work goes on one branch, `feat/portals`, in the web repo, with Conventional Commits, in this order:

1. **Foundation:**
   - rename, locales and template removals
   - contract and codegen
   - errors and request helpers
   - token auth, MFA and step-up
   - portals and guards, the two login pages, the public pages
   - `PortalShell`, the account feature and the shared widgets
2. **Company portal:** `company-members` and `company-devices`. Done.
3. **Console**, in order. Done:
   - companies
   - users and roles
   - catalogue and service clients
   - audit, deliveries and files

   Plan 3 refined the spec as follows:

   - **Members and devices are console pages.** A company's members, a member and its devices are `/console/companies/:companyId/members`, `…/members/:memberId` and `…/devices`, linked from the company page's header. The company tabs (Overview, Server, Databases, Apps) are unchanged. The API lets an Admin act on every company's members and devices (`cloudverify.member.manage`), so the company portal's pages are reused.
   - **The member tabs stay internal.** The console reuses the whole `MemberPage`, so `MemberAppsTab` and `MemberDevicesTab` are not exported.
   - **The generator keeps its layout.** It still writes `paths.<name>.list` and `src/app/routes/<name>/list.tsx`. The console features are written by hand.
   - **Files is a list only**, as the route table says. Deleting another user's file (`files.files.delete`) is not offered.
   - **An idempotency key is renewed after a refusal.** A create keeps its `Idempotency-Key` while the outcome is unknown and gets a fresh one after a 4xx, because the refused request created nothing. The key is kept for 408, 429 and 409 `idempotency.in_progress`, because their outcome is unknown.
   - **A subscription edit keeps inactive bought modules.** They show ticked with an "Inactive" label, can be unticked, and are never newly ticked, so a save does not silently remove them or members' grants.
   - **Permission groups are translated.** The role page's group headings are translated labels; an unknown module shows its raw name.
   - **Date filters cover whole days.** The URL keeps `yyyy-MM-dd`; the request sends the UTC instants (`toISOString()`) that start and end that local day, because the API reads a bare date as UTC midnight.
   - **The mock keeps fixed permissions.** A demo user's roles changed in the console do not change what the mock lets that user do.

4. **API-side touches** on the API branch (done in plan 1). Then docs and the full E2E run (done: `e2e/console.spec.ts`, `e2e/a11y.spec.ts`).

## Out of scope

- PWA and offline use
- web push (FCM)
- the SignalR live inbox
- external and social login buttons
- phone sign-in
- self-registration
- the Sample module
- the gateway
- the API's mobile-only `auth/session/company`
- brand colours, until they are supplied
