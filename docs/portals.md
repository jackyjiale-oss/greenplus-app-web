# The two portals

The website has two portals over greenplus-app-api. They share one sign-in session per tab, but never a shell: each has its own login page, layout, navigation and home.

| Portal                  | Who                                    | Login            | Home                                                     | Account                 |
| ----------------------- | -------------------------------------- | ---------------- | -------------------------------------------------------- | ----------------------- |
| Staff console           | GreenStem staff (any API permission)   | `/console/login` | `/console` (a card per area the user may open)           | `/console/account`      |
| Company admin portal    | Company admins of at least one company | `/login`         | `/select-company`, then `/c/:companyId` for each company | `/c/:companyId/account` |
| Public email-link pages | anyone                                 | none             | `/forgot-password`, `/reset-password`, `/confirm-email`  | none                    |

`/` redirects to `/select-company`. The design and the full route table are in [specs/2026-12-15-portals-design.md](specs/2026-12-15-portals-design.md); the route tree is in [routing.md](routing.md).

## Who may use which portal

What a user may open is computed once, in `usePortalAccess()` (`src/app/portals.ts`), from the session user (`GET /auth/me`) and the companies the user administers (`GET /cloud-verify/me/companies`, kept to active memberships whose `memberType` is `CompanyAdmin`):

- **Console:** `user.permissions.length > 0`. Any API permission opens the console; each area then needs its own permission.
- **Company admin portal:** at least one administered company. Under `/c/:companyId` the company must be one of them.

The rules are applied in four places:

- **At sign-in.** Each login page checks its rule right after signing in. An account that does not qualify is signed out at once, and the page says why, in the copy of the portal it tried:
  - console: "This account can't use the staff console."
  - company: "This account doesn't administer any company."
- **On every portal page.** `RequirePortal` shows "No access" (with Sign out, and a link to the other portal when the user may use it) to a signed-in user the portal refuses, for example someone who lost their last permission. A failed companies query is not "no companies": the company portal says the check failed and offers Try again.
- **Under `/c/:companyId`.** `RequireCompanyMembership` shows the forbidden state, with a link back to `/select-company`, for a company the user does not administer.
- **On the login pages.** `RequirePortalGuest` sends a user who may already use the portal to `returnTo` (only inside that portal) or the portal's home.

A user who qualifies for both portals (superadmin in the mock API administers no company, so none of the demo accounts does) can open either one in the same tab, with the same session.

These checks only decide what the website shows. The API enforces every permission and membership itself.

### The company switcher

The company portal's header has a **Company** select (`CompanySwitcher`, hidden when the user administers one company). It keeps the page: `/c/company-a/account` becomes `/c/company-b/account`. A page that belongs to the old company (a route with a parameter besides `companyId`, such as a member id, or the 404) goes to the new company's overview instead. A user with exactly one company skips `/select-company` and lands on that company.

## Company admin portal

Pages, all under `/c/:companyId` (routes in [routing.md](routing.md)):

| Page     | Path                        | What it does                                                                                                    |
| -------- | --------------------------- | --------------------------------------------------------------------------------------------------------------- |
| Overview | `/c/:companyId`             | Three cards: members, pending devices and subscribed apps, each linking to its page, with a summary of the apps |
| Members  | `/c/:companyId/members`     | The member list with type, status and sort filters (kept in the URL), and **Add member** (an app user by email) |
| Member   | `/c/:companyId/members/:id` | Details, **Disable** (with a reason) and **Enable**; an Apps tab (grant, edit, remove) and a Devices tab        |
| Devices  | `/c/:companyId/devices`     | The device queue, filtered by status (Pending by default): approve, reject, disable (with a reason) and enable  |
| Apps     | `/c/:companyId/apps`        | The company's subscriptions: database, validity, seats used of the maximum, status and active modules           |

The code is in `src/features/company-members` and `src/features/company-devices`. Both are read through their `index.ts`.

### What a company admin can and cannot do

- **Only app users.** A company admin manages app users. The website offers no Disable or Enable on another company admin or on yourself, because the API refuses both (403 for another company admin, 409 for yourself). Adding a member always adds an app user: the API refuses to let a company admin add a company admin (403).
- **Seats.** Granting an app takes a seat. When an app has a seat limit and all seats are used, the API refuses the grant and the dialog shows its message, with the module choices kept. An app with no limit shows "Unlimited". Replacing a grant keeps its seat; removing it frees the seat. When every seat is used, the Apps tab says "No seats left" next to **Grant** (and in the dialog's seat line) for a member without the app, but still lets the admin try: the API decides. The dialog reads the app from the query, so after a refusal its seat line shows the refreshed count.
- **Modules and end date.** A grant needs at least one module the company subscribes to. The dialog offers only the app's active modules, and keeps only those of the current grant, so a module that is no longer active is dropped when the grant is replaced. The optional end date cannot be in the past or after the subscription ends.
- **Reject only when pending.** A pending device can be approved or rejected. An approved device can be disabled. A rejected device can be approved. A disabled device can be enabled or approved. Reject and disable ask for a reason. The reason dialog belongs to the list, not the row (`useDeviceReasonDialog` and `DeviceReasonDialog` from `@/features/company-devices`, passed to `DeviceActions` as `onAsk`): a refused reject refetches the list first, and a row that drops out of it must not take the dialog, and its error, with it. Each button's accessible name starts with its visible text and names the device as the row does, for example "Approve User 01's Pixel 8 of User 01".
- **The newest 200 devices.** The device list is one request for the newest 200 devices of a status, with no paging. The page says so when the cap is reached ("Showing the 200 most recent devices"), and the overview shows `200+` pending devices at the cap. A member's Devices tab filters that list, so at the cap it says "None of this member's devices are among the newest 200" rather than "no devices yet".

These checks only decide what the website offers. The API enforces them and the website shows its message when it refuses.

### Adding a company page by hand

The generators only move console pages, so a company page is added by hand:

1. Add a builder to `paths.company` in `src/config/paths.ts`, taking the `companyId`.
2. Add a thin route module in `src/app/routes/company/` that exports `Component` and delegates to a feature.
3. Register the route in the `/c/:companyId` group of `src/app/router.tsx`, with `handle: titled(…)`.
4. Add an entry to `companyNavigation(companyId)` in `src/app/navigation.ts`, and its label to `nav.*` in every locale's `common.json`.
5. Cover it in `e2e/company-portal.spec.ts`, and add its path to `SIGNED_IN_PAGES` in `e2e/a11y.spec.ts`.

## Adding a screen to a portal

1. **The path.** Add a builder to `paths.console.*` or `paths.company.*` in `src/config/paths.ts`. A company path takes the `companyId`: `/c/${encodeURIComponent(companyId)}/members`.
2. **The route.** Create a thin route module in `src/app/routes/console/` or `src/app/routes/company/` that exports `Component` and delegates to a feature. Register it in `src/app/router.tsx` inside that portal's page group: the console shell's group (where `// plop:routes` is) or the `/c/:companyId` shell's group. The shell, its portal guard and the error boundary come with the group. Give it `handle: titled(…)` for the tab title.
3. **The navigation entry.** Add it to `consoleNavigation` or to `companyNavigation(companyId)` in `src/app/navigation.ts`, with the `permission` it needs. The sidebar hides an entry the user lacks the permission for, and the console home shows a card for each console entry the user may open.
4. **The permission in the route.** Wrap the page in `<RequirePermission permission="…">` (`@/core/auth`), so a user who types the URL sees the forbidden state instead of a page whose requests the API refuses. The navigation entry alone only hides the link.

`src/features/companies` (the Companies list and its create dialog at `/console/companies`, and the company page at `/console/companies/:companyId` with its Overview, Server, Databases and Apps tabs; the connection string is write-only and is dropped from the form and the mutation once saved. The Apps tab lists the company's subscriptions, read through `companyAppsQueryOptions` from `company-devices` so seat counts match the company portal, and Subscribe, Edit, Disable and Enable need `cloudverify.subscription.manage`. A company's members, a member and its devices are console pages too, at `/console/companies/:companyId/members`, `…/members/:memberId` and `…/devices`: their route modules mount the company portal's `MembersPage`, `MemberPage` and `DevicesPage` with `consoleMemberLinks` and `cloudverify.member.manage` as the access. The Users list and its invite dialog (`src/features/users`, `/console/users`; the roles picker needs `auth.user.assign_roles` and `auth.role.view`, and `roleIds` is left out when none are chosen) read roles through `allRolesQueryOptions` from the `roles` feature. The Roles list (`src/features/roles`, `/console/roles`, `auth.role.view`) sorts by name or date and offers Create role with `auth.role.manage`; the role page (`/console/roles/:roleId`) reads the role with its ETag and offers Edit and Delete (with a confirmation) for roles that are not system roles. Its permissions are a checkbox per permission grouped by module, read through `allPermissionsQueryOptions` (deprecated ones left out, so a deprecated permission the role holds shows from the role itself with a Deprecated badge and disappears once unchecked). They are editable with `auth.role.manage` and `auth.permission.view` for every role but SuperAdmin, save the full set with `If-Match` (a 412 offers Reload) and refresh the users too; without them the codes are a plain list. The user page (`/console/users/:userId`) reads the user with its ETag and offers Lock, Unlock, Force password reset, Sign out everywhere and Reset two-step verification, each with its own permission and a confirmation that says what happens (Lock and Reset two-step verification are never offered on your own user), and Edit roles (`auth.user.assign_roles` and `auth.role.view`), which sends `If-Match` and offers Reload on a 412. The Service clients page (`src/features/service-clients`, `/console/service-clients`, `cloudverify.service_client.manage`) lists the backends that may read a connection string and offers Add, Rotate secret and Disable (each with a confirmation that says what happens) and Enable. A secret is shown once, in a dialog only **Done** closes: it lives in the create or rotate mutation's result (`gcTime: 0`) and nowhere else, `reset()` clears it on Done and when the page goes away, and the mock keeps only when it last changed. The Audit trail (`src/features/audit`, `/console/audit/trails`, `audit.trails.view`) and the Sign-in log (`/console/audit/sign-ins`, `auth.audit.view`, read from the auth audit log) are read-only, filterable, cursor-paged lists: free-text filters follow the URL 300 ms after typing stops, From and To are date pickers sending `yyyy-MM-dd`, and a To before From shows a message and sends nothing. Show changes and Show details open a row in place without refetching; the trail's `"****"` values show as Hidden and are never decoded, and a user id links to the user only with `auth.user.view`. Their filter controls (`AllSelect`, `TextFilter`, `useListFilters`) are shared in `components/ui` and `hooks`. The Deliveries list (`src/features/deliveries`, `/console/deliveries`, `notifications.delivery.view`) shows each notification delivery with its masked destination, attempts and last error, filtered by status, channel, type code and recipient; a dead-lettered row offers Retry with `notifications.delivery.retry`, which runs at once, shows a toast, and the list then shows the delivery as Pending (a 409, not retryable or expired, shows the API's message). The Files list (`src/features/files-admin`, `/console/files`, `files.files.view`) is a read-only, cursor-paged list of every user's files with the owner and status filters, sizes through `formatBytes` (binary units, one decimal at most) and the owner linking to the user only with `auth.user.view`. The staff-side `src/features/catalogue` holds the app catalogue's read API; its pages come later) is the first console screen written this way: the other console areas copy its shape (a feature with its own query keys under `['console', …]`, a thin guarded route, a `paths.console.*` builder and a `consoleNavigation` entry with its permission).

Then add the permission to `src/config/permissions.ts` if it is new, give it to the demo users that should have it in `src/mocks/fixtures/users.ts`, add the mock handlers, and cover the screen in `e2e/` (axe included) if it is a key page. `pnpm gen feature <plural> <singular> y` and `pnpm gen page` do steps 1 to 3 for the console; a company screen is added by hand (see [Adding a company page by hand](#adding-a-company-page-by-hand)).

## The session: where the tokens live, and why a new tab signs in again

The API issues bearer tokens. The website keeps them as follows ([auth.md](auth.md), [security.md](security.md#where-the-tokens-live)):

- the **access token** in memory only, so it never touches storage and dies with the page
- the **refresh token** in `sessionStorage` (through `sessionStore`), so a reload restores the session, and closing the tab ends it
- the **trusted-device token** ("Remember this device") in `localStorage`. It only skips the MFA step at this browser's next sign-in; on its own it signs nobody in

Every sign-in sends `X-Client-App: portal`, and the API keeps **one portal session per user**. Signing in anywhere else replaces the session here, and this tab is signed out with "You were signed out because this account signed in somewhere else."

So **a new tab must sign in again.** `sessionStorage` belongs to one tab: a new tab has no refresh token, and signing in there replaces the first tab's session. Both portals are in the same tab, so a user who may use both switches between them without signing in again. Two caveats:

- A browser's "Duplicate tab" copies `sessionStorage`, so both tabs share one refresh token; the first refresh rotates it and the API's reuse detection then revokes the session in both. Sign in again in the tab you keep.
- The refresh token in `sessionStorage` is readable by a script running in the page. That trade-off, and what limits it, is in [security.md](security.md#where-the-tokens-live).

Sensitive actions (setting up or confirming an authenticator app, removing one, regenerating recovery codes, and changing the password of an account with MFA) answer 403 `auth.step_up_required`. The step-up dialog then asks for the password, an authenticator code or a recovery code, and retries the action ([auth.md](auth.md), "Step-up"). An account with MFA must use a code: the API refuses its password. Cancelling the dialog is silent: no toast, and the form or tab stays as it was.

## Known behaviour

These follow from the session model above. They are accepted, not bugs:

- **A link opened in a new tab is signed out.** `sessionStorage` belongs to one tab, so the new tab has no refresh token and shows the login page. Signing in there replaces the portal session, and the first tab is signed out with the replaced-session message.
- **"Duplicate tab" signs both tabs out.** It copies `sessionStorage`, refresh token included. The first tab to refresh rotates the token; when the other then refreshes with the old one, the API's reuse detection revokes the session, and both tabs end up on the login page.
- **Signing in at the wrong portal still replaces the session.** The login page can only check the account's access after the sign-in, which already started a portal session and replaced the previous one; the page then signs out and shows the refusal. So a company admin who mistypes `/console/login` in a new tab loses the session of their open company tab, which is signed out with the replaced-session message.

## Demo accounts (mock API)

| Email                    | Password | Portal                                                                       |
| ------------------------ | -------- | ---------------------------------------------------------------------------- |
| superadmin@example.com   | demo1234 | console, every permission; MFA on (code `123456`, recovery code `AAAA-BBBB`) |
| staff@example.com        | demo1234 | console, the API's Admin role; no MFA                                        |
| companyadmin@example.com | demo1234 | company portal: Acme Sdn Bhd (`company-a`) and Beta Trading (`company-b`)    |
| user@example.com         | demo1234 | neither: both login pages refuse it                                          |

The mock API keeps its sessions in the page, so a full reload signs you out in `pnpm dev` and in the E2E tests ([testing.md](testing.md)).

## The API in development

- **No CORS setup.** `pnpm dev` proxies `/api` to `API_PROXY_TARGET` (`http://localhost:5000` for a local greenplus-app-api), so the browser sees one origin. A deployment that serves the website from another origin than the API lists the website's origin in the API's `Cors:AllowedOrigins` (the API's `docs/deployment/README.md`).
- **Email links.** The confirm-email and reset-password emails link to this website's public pages. The API's base settings point them at `http://localhost:3000`; for development, set `Auth:Links:ConfirmEmailUrl` to `http://localhost:5173/confirm-email?token={token}` and `Auth:Links:ResetPasswordUrl` to `http://localhost:5173/reset-password?token={token}` in the API's git-ignored `appsettings.Development.json` (or its user secrets). Mailpit (`http://localhost:8025`) then shows emails whose links open `pnpm dev`.

## Tests

- `src/app/router.test.tsx` and `src/app/portal-guards.test.tsx` cover the routes and guards; `src/app/routes/login-pages.test.tsx` the refusal copy.
- `e2e/portals.spec.ts` covers the journeys end to end: each portal's sign-in, the company picker and switcher, the wrong-portal refusals, the MFA sign-in and the step-up before an authenticator setup. `e2e/company-portal.spec.ts` covers the company admin journeys as `companyadmin`: approving and rejecting a device, adding an app user, granting and removing an app, disabling and enabling a member, and the overview links. `e2e/a11y.spec.ts` runs axe on each portal's key pages, including the member, device and app pages and their dialogs.
