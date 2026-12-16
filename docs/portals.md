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

## Staff console

The console home shows a card for each area below that the user may open, and the sidebar lists the same areas in this order. Each area needs its own permission; a detail page needs the permission of its list. A create, edit or state-change button shows only to a holder of its permission, and the API still has the last word: if it refuses, its message shows and nothing changes. The code of each area is a feature under `src/features`, written by hand, with query keys that start with `'console'` (the company subscriptions list reuses `companyAppsQueryKey` from `company-devices`, so seat counts stay in step with the company portal).

| Area            | Path                             | Permission                          | What it offers                                                                                                                                      |
| --------------- | -------------------------------- | ----------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| Companies       | `/console/companies`             | `cloudverify.company.view`          | The list (search, status, sort) and **Create company** (`cloudverify.company.manage`)                                                               |
| Company         | `/console/companies/:companyId`  | same                                | Tabs: Overview (edit, disable with a reason, enable), Server, Databases and Apps. Links to the company's Members and Devices                        |
| App catalogue   | `/console/catalogue/apps`        | `cloudverify.company.view`          | The apps, and **Add app** (`cloudverify.catalog.manage`)                                                                                            |
| App             | `/console/catalogue/apps/:appId` | same                                | Tabs: Overview (edit), Modules (add, edit, switch off) and Routes (the gateway routes, saved as a set)                                              |
| Service clients | `/console/service-clients`       | `cloudverify.service_client.manage` | The backends that may read a connection string: Add, Rotate secret, Disable and Enable                                                              |
| Users           | `/console/users`                 | `auth.user.view`                    | The list and **Create user**: an invitation email, with roles when the creator may assign them                                                      |
| User            | `/console/users/:userId`         | same                                | Lock, Unlock, Force password reset, Sign out everywhere, Reset two-step verification and Edit roles, each with its own permission                   |
| Roles           | `/console/roles`                 | `auth.role.view`                    | The list (sort by name or date) and **Create role** (`auth.role.manage`)                                                                            |
| Role            | `/console/roles/:roleId`         | same                                | Edit and Delete (not for system roles), and the role's permissions                                                                                  |
| Audit trail     | `/console/audit/trails`          | `audit.trails.view`                 | A read-only, filterable list of recorded changes; **Show changes** opens a row in place                                                             |
| Sign-in log     | `/console/audit/sign-ins`        | `auth.audit.view`                   | A read-only, filterable list of sign-in events; **Show details** opens a row in place                                                               |
| Deliveries      | `/console/deliveries`            | `notifications.delivery.view`       | Each notification delivery, with its masked destination, attempts and last error; **Retry** on a dead-lettered one (`notifications.delivery.retry`) |
| Files           | `/console/files`                 | `files.files.view`                  | A read-only list of every user's files with owner and status filters. Deleting another user's file is not offered                                   |

Actions with their own permission:

| Action                                                        | Permission                                    |
| ------------------------------------------------------------- | --------------------------------------------- |
| Set or replace a company's connection string                  | `cloudverify.server.manage`                   |
| Edit a company, disable and enable it, add or edit a database | `cloudverify.company.manage`                  |
| Subscribe, edit, disable and enable a subscription            | `cloudverify.subscription.manage`             |
| Add and edit apps, modules and routes                         | `cloudverify.catalog.manage`                  |
| Edit a user's roles                                           | `auth.user.assign_roles` and `auth.role.view` |
| Edit a role's permissions                                     | `auth.role.manage` and `auth.permission.view` |

### A company's members and devices

A company's members, a member and its devices are console pages too: `/console/companies/:companyId/members`, `…/members/:memberId` and `…/devices`, guarded by `cloudverify.company.view` to read and `cloudverify.member.manage` to act. Their route modules mount the company portal's `MembersPage`, `MemberPage` and `DevicesPage` with `consoleMemberLinks`, so the two portals share the code. The console differs in what the API allows an Admin: **Add member** offers a type, so staff can add a company admin as well as an app user, and Disable and Enable are offered on company admins. The member page keeps its Apps and Devices tabs inside `company-members` (`MemberAppsTab` and `MemberDevicesTab` are not exported). The crumbs read Companies, then the company's name, then Members.

### How the areas behave

- **Companies.** The code is saved in capitals and never changes. The connection string is write-only: the API never returns it, and the form and the mutation drop it once saved, so the page shows only the server's name and when its login changed. Creating a company and adding a database send an `Idempotency-Key`, made when the dialog opens. The key is kept while the outcome is unknown (a 5xx, a dropped connection, a timeout) and replaced after the API refuses the request outright (a 4xx), because the refused request created nothing and an edited body under the old key would be refused as a reuse. A dialog cannot be closed while its request is pending.
- **Subscriptions.** The app select leaves out apps the company already has and apps with no active module. An edit keeps the modules the company bought that are switched off in the catalogue: they show ticked with an "Inactive" label, can be unticked, and are never ticked newly. Saving only the expiry therefore sends the same modules. The Apps tab lists every bought module and marks the inactive ones. Removing a module also removes it from every member who held it, and the dialog says so; lowering the seat limit keeps the existing grants.
- **Updates under an ETag.** An edit that takes `If-Match` sends the ETag of the detail query and then refetches it. A 412 shows the "changed since you opened it" copy with **Reload**, which refetches and resets the form.
- **Permissions of a role.** The checkboxes are grouped by module, under translated headings (Accounts and access, Companies, Files, Notifications, Audit trail; an unknown module shows its raw name). The groups are keyed on the module names the API reports (`auth`, `cloudverify`, `files`, `notifications`, `audit`); the Companies heading is the translation of `cloudverify`. Each checkbox shows its code and description. A deprecated permission a role already holds shows with a Deprecated badge and disappears once unchecked. SuperAdmin always holds every permission, so its list is read-only. Saving sends the full set and refreshes the users too. It also reads the signed-in user's own permissions again, since they may hold the role. While there are unsaved permission choices the header's **Edit** is disabled with a hint, because a rename would change the role's ETag under the pinned one.
- **Service client secrets.** A secret is shown once, in a dialog that only **Done** closes. It lives in the create or rotate mutation's result (`gcTime: 0`) and nowhere else; `reset()` clears it on Done and when the page goes away. The mock keeps only when the secret last changed.
- **Filters.** Every filter and search is in the URL (`useUrlState`), and a change drops the cursor. Free text follows the URL 300 ms after typing stops. A list that fails on a stale cursor or sort offers **Back to the first page** (`ListErrorState`, [data-fetching.md](data-fetching.md)).
- **Date filters.** From and To are date pickers and keep `yyyy-MM-dd` in the URL. A To before From shows a message and sends nothing. The request covers the whole local day: From is the start of that day and To its last millisecond, both sent as UTC instants (`toISOString()`) that cover the local day, because the API reads a bare date as UTC midnight, which would drop the chosen day and ignore the user's time zone.
- **What is never shown.** A company's connection string, a service client's secret after its reveal, and any token. The audit trail's `"****"` values show as Hidden and are never decoded. A user id in the audit trail or the Files list links to the user only with `auth.user.view`.

### The mock's fixed permissions

The mock API keeps a session's permissions as the fixtures define them (`src/mocks/fixtures/users.ts`). Changing a demo user's roles in the console changes what the console shows for that user, not what that user may do in the mock: the next sign-in and `GET /auth/me` still answer with the fixture's permissions. `staff@example.com` holds the API's Admin-role permissions and none of `cloudverify.*`, `files.*` or `audit.*`, so staff sees Users, Roles, Sign-in log and Deliveries and nothing else. A test that needs a user with fewer permissions uses `mePermissions(permissions)` ([testing.md](testing.md)); it hides UI only, and the mock's write handlers still use the fixture's permissions.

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

`src/features/companies` is the first console screen written this way: the other console areas copy its shape (a feature with its own query keys under `['console', …]`, a thin guarded route, a `paths.console.*` builder and a `consoleNavigation` entry with its permission). What each area offers is in [Staff console](#staff-console).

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
- `e2e/portals.spec.ts` covers the journeys end to end: each portal's sign-in, the company picker and switcher, the wrong-portal refusals, the MFA sign-in and the step-up before an authenticator setup. `e2e/company-portal.spec.ts` covers the company admin journeys as `companyadmin`: approving and rejecting a device, adding an app user, granting and removing an app, disabling and enabling a member, and the overview links. `e2e/console.spec.ts` covers the staff console as superadmin (creating, disabling and enabling a company, a connection string, a subscription, a company admin added from the console, inviting then locking a user, a role with a permission, a service client's one-time secret and the audit trail filter) and as staff (the four areas it may open). `e2e/a11y.spec.ts` runs axe on each portal's key pages, including the member, device and app pages, the console's lists (companies, members, catalogue, service clients, users, roles, audit trail, sign-in log, deliveries and files), a company's detail (its Overview, Server, Databases and Apps tabs), a user, a role and the catalogue app's Routes tab, and the dialogs of the company portal (add member, grant an app, reject a device) and of the account (step-up, authenticator setup). It does not scan the console's dialogs, a console member's detail, a company's devices page, or the catalogue app's Overview and Modules tabs. Each dialog scan waits for the dialog's open animation to finish first.
