# Portals, plan 3 of 3: staff console implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give GreenStem staff the back office at `/console`: companies (details, server, databases, subscriptions, and each company's members and devices), users and roles, the app catalogue and service clients, the audit trail and sign-in log, notification deliveries and files. Each area shows only to staff whose permissions allow it. Before any of that, finish the three items plan 2 deferred (its Ruling 5).

**Architecture:**

- **Eight features**, as the spec's code layout names them: `companies`, `users`, `roles`, `catalogue`, `service-clients`, `audit`, `deliveries` and `files-admin`. Each follows the template's feature layout (`api/`, `hooks/`, `schemas/`, `types/`, `components/`, `index.ts`) and has its own locale namespace.
  - Feature-to-feature imports go through `index.ts` and only point one way:
    - `companies` reads `catalogue` and `company-devices`
    - `users` reads `roles`
    - nothing reads `companies` or `users`
- **Each company's members and devices** are the company portal's own pages, made reusable in Task 2. They are mounted under `/console/companies/:companyId/members` and `…/devices`. They are separate pages, not tabs on the company page: both lists keep a `status` filter in the URL, and as tabs they would overwrite each other's.
- **Data.** Lists and actions go through the generated client in `src/api/generated/endpoints/`. Each list is parsed with a Zod boundary schema; cursor pages then go through `toCursorPage`.
  - A detail page whose update needs `If-Match` reads through `http.get` and returns `{ data, etag }` (docs/data-fetching.md, "Reads that need an ETag").
- **Routes.** Every console page sits in the console shell's route group in `src/app/router.tsx` (where `// plop:routes` is). A thin route module wraps it in `<RequirePermission permission="…">`. Its sidebar entry in `consoleNavigation` carries the same permission, so the console home's cards follow on their own.
- **Mocks.** Each area's first task writes its MSW handlers and fixtures with the API's shapes, paging, ETags and error codes. The page tasks that follow only consume them.

**Tech stack:** as in plans 1 and 2 (React 19, TypeScript 6, React Router v8, TanStack Query v5, React Hook Form and Zod 4, Tailwind v4 and shadcn/ui, i18next, MSW, Vitest, Playwright and axe). No new dependency.

**Spec:** `docs/specs/2026-12-15-portals-design.md`: Delivery step 3 ("Console"), the console rows of its route table, and the features table. This plan builds on plans 1 and 2 as they stand on `feat/portals-company`. Work on a branch `feat/portals-console` cut from `feat/portals-company`.

## Global Constraints

- **Plans 1 and 2 still apply.** Every global constraint in `docs/plans/2026-12-15-portals-1-foundation.md` and `docs/plans/2026-12-16-portals-2-company-portal.md` holds, including:
  - CLAUDE.md rules 1–10
  - en, ms and zh-Hans in every locale file, translated, not copied in English
  - exactly one `h1` per page, through `PageHeader`
  - Conventional Commits that end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`, and never `--no-verify`
  - the gate `pnpm lint && pnpm typecheck && pnpm test`, plus `pnpm build` after dependency or config changes, and `pnpm test:e2e` after flow changes
- **Environment.** Work only in the `C:\gp\web` worktree (the `#` in the original folder path breaks Vite). Run `export PATH=/c/gp/bin:$PATH` first, for the pnpm shim.
- **Paths.** Every console builder goes under `paths.console` in `src/config/paths.ts`, using `route(pattern, build)`, with each id segment passed through `encodeURIComponent`:

  | Builder                              | Pattern                                                                                                             |
  | ------------------------------------ | ------------------------------------------------------------------------------------------------------------------- |
  | `companies()`                        | `/console/companies`                                                                                                |
  | `company(companyId)`                 | `/console/companies/:companyId`                                                                                     |
  | `companyMembers(companyId)`          | `/console/companies/:companyId/members`                                                                             |
  | `companyMember(companyId, memberId)` | `/console/companies/:companyId/members/:memberId`                                                                   |
  | `companyDevices(companyId, status?)` | `/console/companies/:companyId/devices`, with `?status=` only when it is not `Pending` (as `paths.company.devices`) |
  | `catalogueApps()`                    | `/console/catalogue/apps`                                                                                           |
  | `catalogueApp(appId)`                | `/console/catalogue/apps/:appId`                                                                                    |
  | `serviceClients()`                   | `/console/service-clients`                                                                                          |
  | `users()`                            | `/console/users`                                                                                                    |
  | `user(userId)`                       | `/console/users/:userId`                                                                                            |
  | `roles()`                            | `/console/roles`                                                                                                    |
  | `role(roleId)`                       | `/console/roles/:roleId`                                                                                            |
  | `auditTrails()`                      | `/console/audit/trails`                                                                                             |
  | `signIns()`                          | `/console/audit/sign-ins`                                                                                           |
  | `deliveries()`                       | `/console/deliveries`                                                                                               |
  | `files()`                            | `/console/files`                                                                                                    |

- **Console navigation**, in this order after Home. The labels are `nav.*` keys in every locale's `common.json`; icon aliases come from the icons barrel (docs/rules/icons.md):

  | Entry           | Key                  | Permission                          |
  | --------------- | -------------------- | ----------------------------------- |
  | Companies       | `nav.companies`      | `cloudverify.company.view`          |
  | App catalogue   | `nav.catalogue`      | `cloudverify.company.view`          |
  | Service clients | `nav.serviceClients` | `cloudverify.service_client.manage` |
  | Users           | `nav.users`          | `auth.user.view`                    |
  | Roles           | `nav.roles`          | `auth.role.view`                    |
  | Audit trail     | `nav.auditTrails`    | `audit.trails.view`                 |
  | Sign-in log     | `nav.signIns`        | `auth.audit.view`                   |
  | Deliveries      | `nav.deliveries`     | `notifications.delivery.view`       |
  | Files           | `nav.files`          | `files.files.view`                  |

  Detail pages are guarded with the permission of their list.

- **Actions follow permissions.** Every create, edit and state change is shown only to holders of its permission, checked with `useAuth().hasPermission` or `<Can>`. The API stays the authority: if it still refuses, its message shows and nothing changes.
- **API calls.** Each generated function is named after its `operationId` in camelCase, for example `ListCompanies` becomes `listCompanies`. They live in:
  - `endpoints/cloud-verification-administration/cloud-verification-administration.ts` (companies, databases, server, catalogue, routes, subscriptions, service clients)
  - `endpoints/company-administration/company-administration.ts` (`listCompanyApps` and every member and device call)
  - `endpoints/auth-administration/auth-administration.ts`
  - `endpoints/audit-administration/audit-administration.ts`
  - `endpoints/notifications-administration/notifications-administration.ts`
  - `endpoints/files/files.ts` (`listAllFiles`)

  How they are called:

  - **Conditional updates.** An update that takes `If-Match` passes `withIfMatch(etag)` as the generated function's `options` argument, then invalidates the detail query. That refetch brings the new ETag.
  - **Idempotent creates.** `createCompany` and `addCompanyDatabase` send `{ headers: { 'Idempotency-Key': key } }`. The key is made with `newIdempotencyKey()` when the dialog opens and is kept across retries. A new key is made only when the dialog opens again.
  - **Numbers.** Fields typed `number | string` are coerced with `z.coerce.number()` in the boundary schema.

- **Query keys.** Every console key starts with `'console'`: `['console', '<area>', …]`. The exception is the company subscriptions list, which reuses `companyAppsQueryKey(companyId)` from `@/features/company-devices`, so seat counts stay in step with the company portal.
- **Errors.**
  - Messages show through `getErrorMessage`, since the API's `detail` is already localized. Field errors go to forms through `applyServerErrors`.
  - A 412 shows the `errors:stale` copy with a **Reload** button. Reload refetches the detail and resets the form to the new values, as the account profile form does.
  - Dialogs whose errors show inside them set `meta: { silent: true }` on their mutation, which turns off the shared mutation toast.
- **Filters in the URL.** Every filter and search is kept in the URL through `useUrlState`. A change calls `pagination.reset()`.
  - Free-text filters (search, ids, type codes) update the URL 300 ms after typing stops (`useDebounce` from `@/hooks/use-debounce`).
  - Date filters are `DatePicker`s that send `yyyy-MM-dd`.
  - "To" may not be earlier than "From". The form says so and sends nothing.
- **Mock data.**
  - The company ids stay `company-a` (`ACME`, "Acme Sdn Bhd") and `company-b` (`BETA`, "Beta Trading"). Every other mock id is a readable string, for example `db-acme-main` or `app-warehouse`. The client never assumes ids are UUIDs.
  - The demo accounts and their permissions do not change. `staff@example.com` holds the API's Admin-role permissions and no `cloudverify.*`, `files.*` or `audit.*` permission. So staff sees Users, Roles, Sign-in log and Deliveries, and nothing else.
  - The mock keeps a session's permissions as the fixtures define them. Changing a demo user's roles in the console does not change what that user may do in the mock. `docs/portals.md` notes it.
  - **Fewer permissions in a test.** Component tests that need a user with fewer permissions use `mePermissions(permissions)` from `src/test/permissions.ts` (Task 4). It hides UI only. The mock's write handlers still use the fixture's permissions.
- **What the console never shows.** A company's connection string (the API never returns it). A service client's secret after its one-time reveal. Any token. The audit trail's `"****"` values are shown as "Hidden", never decoded.

## Refinements of the spec

- **Each company's members and devices are console pages** (`/console/companies/:companyId/members`, `…/members/:memberId`, `…/devices`). The company page links to them from its header. The spec's company tabs (Overview, Server, Databases, Apps) are unchanged. The API lets an Admin act on every company's members and devices (`cloudverify.member.manage`), and plan 2's Ruling 5 asked for those pages to be reusable.
- **The member tabs stay internal.** Ruling 5 also asked to export `MemberAppsTab` and `MemberDevicesTab`. The console reuses the whole `MemberPage`, so they stay private to `company-members` (YAGNI).
- **The generator keeps its layout.** It still writes `paths.<name>.list` and `src/app/routes/<name>/list.tsx`. The console features here are written by hand, because each one needs the generated client, its own filters and the mocks of its area's first task. Task 1 only gives its list page stale-link recovery.
- **Files is a list only**, as the spec's route table says. Deleting another user's file (`files.files.delete`) is not offered in this release.

## Review Focus

1. **A staff member with some permissions but not others.** The sidebar, the console home and every create or change button show only what the user may do. A typed URL to a page they may not open shows the forbidden state. Task 4: `staff sees no Companies link, and /console/companies is forbidden`. Task 4: `without company.manage there is no Create button`.
2. **Someone else changed the record (412).** Saving an edit opened before another admin's change shows the stale-record message and keeps the form. Reload loads the new values. Task 5: `a 412 on save keeps the form, and Reload shows the new values`.
3. **A one-time secret.** After a service client is created or rotated, the secret shows once. Closing the dialog removes it from the screen, from the query cache and from the mutation state, and no list or detail ever shows it again. Task 13: `the secret is gone after closing and is not in the query cache`.
4. **Acting on yourself or on a super admin.** Lock and Reset MFA are not offered on your own user, because the API refuses both. A staff member acting on a SuperAdmin gets the API's message and nothing changes. Task 9: `lock and reset MFA are not offered on your own user` and `staff locking the super admin shows the refusal and the status stays`.
5. **Replacing the route table.**
   - Saving with a prefix listed twice keeps every row and shows the conflict.
   - Saving with rows removed asks first, naming how many routes will go.
   - Task 12: `a prefix listed twice keeps the rows and shows the message` and `removing a route asks before saving`.

---

### Task 1: List pages recover from a stale cursor or sort

**Files:**

- Modify: `src/hooks/use-cursor-pagination.ts` (add `clear`)
- Create: `src/components/feedback/list-error-state.tsx`, and export it from `src/components/feedback/index.ts`
- Modify: `src/features/company-members/components/members-page.tsx` (use `ListErrorState`)
- Modify: `plop/templates/feature/list-page.tsx.hbs` and `list-page.test.tsx.hbs`
- Modify: the `common` locales (`list.backToFirstPage`, moved from `companyMembers` `members.list.backToFirstPage`, which is removed), `docs/data-fetching.md` (cursor paging) and `docs/generators.md`
- Test: `src/hooks/use-cursor-pagination.test.tsx`, `src/components/feedback/list-error-state.test.tsx`

**Interfaces:**

- **`useCursorPagination().clear(): void`** drops `cursor` and `sort` and keeps `pageSize`. This is the recovery from a link whose cursor or sort the API refuses (400 `pagination.invalid_cursor`, `pagination.invalid_sort`, `pagination.cursor_mismatch`). `reset()` keeps its meaning: it drops the cursor only, for filter changes.
- **`ListErrorState({ error, onRetry, onClear }: { error: unknown; onRetry: () => void; onClear: () => void })`** shows `ErrorState` (message and Try again), plus a "Back to the first page" outline button that calls `onClear`.
  - Used by every cursor-paged list in this plan when the list has no data and the query failed. A failed refetch with data still on screen keeps the data.

- [ ] **Step 1: Write the failing tests:**
  - `clear drops the cursor and the sort and keeps the page size` (hook test)
  - `back to the first page calls onClear` (component test)
  - In the template test: `a refused sort offers back to the first page, which loads the first page`. It uses `server.use` to answer 400 `pagination.invalid_sort` while `sort` is in the URL. It starts at `?sort=bogus&cursor=x` and asserts that after the click the URL has neither key and the first row shows.
- [ ] **Step 2: Run them.** Run `pnpm vitest run src/hooks/use-cursor-pagination.test.tsx src/components/feedback`. Expected: FAIL.
- [ ] **Step 3: Implement** `clear` and `ListErrorState`. Switch the members page and the list-page template to them.
- [ ] **Step 4: Run the generator round trip.** Run `pnpm gen feature widgets widget y`, then the gate. Expected: PASS, including the generated test. Then remove the throwaway: `git checkout -- . && git clean -fd -- src/features/widgets src/app/routes/widgets src/mocks/handlers/widgets.ts src/locales`, then `git status`. Expected: only this task's changes remain. Use `git clean` only with these paths.
- [ ] **Step 5: Commit** with `feat(ui): recover cursor-paged lists from a stale cursor or sort`.

### Task 2: Company pages reusable from the console; mock company status and memberships

**Files:**

- Modify in `src/features/company-members/`: `components/members-page.tsx`, `member-page.tsx`, `add-member-dialog.tsx`, `member-apps-tab.tsx` and `member-devices-tab.tsx`, `types/index.ts`, `index.ts`, and the locales
- Modify in `src/features/company-devices/`: `components/devices-page.tsx`, `index.ts`
- Create: `src/app/routes/company/member-links.ts`
- Modify: `src/app/routes/company/members.tsx`, `member.tsx`, `devices.tsx` (pass the new props)
- Modify: `src/components/layout/page-header.tsx` (export its breadcrumb item type as `Breadcrumb`, if it is not exported) and `src/components/layout/index.ts`
- Modify: `src/mocks/fixtures/companies.ts`, `src/mocks/db.ts`, `src/mocks/handlers/company-admin.ts`, `src/mocks/handlers/my-companies.ts`
- Test: `add-member-dialog.test.tsx`, `member-page.test.tsx`, `members-page.test.tsx`, `devices-page.test.tsx`, `src/mocks/handlers/company-admin.test.ts`, `src/mocks/handlers/my-companies.test.ts`

**Interfaces:**

- **In `company-members`:**
  ```ts
  export interface MemberLinks {
    members: string;
    member: (memberId: string) => string;
    /** Crumbs shown before "Members", e.g. Companies › Acme Sdn Bhd in the console. */
    parents?: Breadcrumb[];
  }
  export interface MemberAccess {
    /** Add, disable and enable members; grant, edit and remove apps; act on devices. */
    canManage: boolean;
    /** Also add a CompanyAdmin, and disable or enable one (never yourself). */
    canManageAdmins: boolean;
  }
  export const COMPANY_ADMIN_ACCESS: MemberAccess = { canManage: true, canManageAdmins: false };
  ```
- **`MembersPage({ companyId, links, access })` and `MemberPage({ companyId, memberId, links, access })`** take everything as props and no longer read `useParams` or `paths`.
  - Breadcrumbs are `[...(links.parents ?? []), Members, name]`.
  - The not-found state links back to `links.members`.
  - The add dialog navigates to `links.member(created.id)`.
- **`access.canManage === false`** hides Add member, Disable and Enable, Grant, Edit access, Remove access, and every device action.
- **`access.canManageAdmins === true`:**
  - `AddMemberDialog` gains a **Type** radio group: "App user" (the default) and "Company admin", sent as `memberType`. Choosing "Company admin" changes the description to "A company admin manages this company's members and devices in the company admin portal."
  - `MemberPage` offers Disable and Enable on `CompanyAdmin` members too, never on the user's own membership.
- **In `company-devices`:** `DevicesPage({ companyId, memberLink, canManage, breadcrumbs })`, where `memberLink: (memberId: string) => string` and `breadcrumbs?: Breadcrumb[]`. With `canManage === false`, the actions column is left out. `DeviceActions` is unchanged. `MemberDevicesTab` renders it only when `access.canManage`.
- **`companyMemberLinks(companyId: string): MemberLinks`** (in `src/app/routes/company/member-links.ts`) builds the company portal's links. The company route modules pass it, `COMPANY_ADMIN_ACCESS` and `canManage: true`.
- **New exports:** `company-members` exports `MemberLinks`, `MemberAccess` and `COMPANY_ADMIN_ACCESS`.
- **Mock company status.**
  - `MockCompany` gains `status: 'Active' | 'Disabled'`. Both fixtures are `Active`.
  - `requireCompanyActor` lets a CompanyAdmin through only while the company is `Active`, as the API does. A permission holder is let through whatever the status.
- **One source for memberships.**
  - `MOCK_MEMBERSHIPS` and `mockDb.memberships` are removed.
  - `GET /cloud-verify/me/companies` derives the caller's companies from `mockDb.companyMembers` joined with `mockDb.companies`, with the same response shape and order as today.
  - Every reader of the old collection switches to the new source.

- [ ] **Step 1: Write the failing tests:**
  - `with canManage false there is no Add member, Disable, Grant or device action` (`member-page.test.tsx` and `members-page.test.tsx`)
  - `with canManageAdmins the add dialog sends memberType CompanyAdmin` (`add-member-dialog.test.tsx`)
  - `with canManageAdmins a company admin member can be disabled, but not your own membership` (`member-page.test.tsx`)
  - `the member link and breadcrumbs come from the props` (`devices-page.test.tsx`: a `memberLink` that returns `/x/<id>`)
  - `a company admin of a disabled company gets 403 not_company_admin` and `a company.view holder still reads a disabled company` (mock tests, after setting `company-a` to `Disabled` in `mockDb`)
  - `me/companies drops a membership disabled through the member endpoint` (mock test: disable companyadmin's `company-b` membership as superadmin, then read `me/companies` as companyadmin)
- [ ] **Step 2: Run them.** Run `pnpm vitest run src/features/company-members src/features/company-devices src/mocks`. Expected: FAIL.
- [ ] **Step 3: Implement** the props, the link helper, the type field and the two mock changes. Leave the company portal's behaviour unchanged: its existing tests must pass as they are, apart from passing the new props.
- [ ] **Step 4: Run the gate and `pnpm test:e2e e2e/company-portal.spec.ts`.** Expected: PASS.
- [ ] **Step 5: Commit** with `refactor(company): make the member and device pages reusable from the console`.

### Task 3: Mock the company, catalogue and subscription administration

**Files:**

- Create: `src/mocks/fixtures/console-companies.ts`, `src/mocks/fixtures/catalogue.ts`, `src/mocks/handlers/console-companies.ts`, `src/mocks/handlers/console-companies.test.ts`
- Modify: `src/mocks/fixtures/companies.ts` (the richer `MockCompany`), `src/mocks/fixtures/company-admin.ts` (subscriptions point at the catalogue), `src/mocks/db.ts` (new collections and their reset), `src/mocks/handlers.ts` (register the handlers before `// plop:handlers`)
- Modify: the company portal tests that assert the app codes `WH` and `HR` (now `warehouse` and `hr`)

**Interfaces:**

- **`MockCompany`** gains the `CompanyResponse` fields: `registrationNumber`, `email`, `phoneNumber`, `address`, `statusChangedAt`, `statusChangedBy`, `statusReason`, `createdAt`, `server: { serverDisplay, secretChangedAt, secretChangedBy } | null`, and `version: number` (for the ETag `"company-<id>-<version>"`).
- **`mockDb` gains:**
  - `companyDatabases: MockDatabase[]`: the `CompanyDatabaseResponse` fields plus `companyId` and `version`
  - `catalogueApps: MockApp[]`: the `AppResponse` fields plus `version`. Each module has a `version` too.
  - `appRoutes: Record<appId, { routes: RouteItem[]; version: number }>`
  - Subscriptions stay in `companyApps`, which gains `appId`, `databaseId` and `version`, so `listCompanyApps` answers the full `CompanyAppResponse`. `appCode`, `appName` and the module rows now come from the catalogue, and `databaseCode` from `companyDatabases`.
- **Fixtures:**
  - **Companies:**
    - `company-a` and `company-b` as before, with full details. `company-a` has a server (`sql01.greenplus.test,1433`); `company-b` has none.
    - 23 more, `company-01`…`company-23`, coded `C01`…`C23` and named "Company 01"…"Company 23". 25 in all.
    - `company-07` is `Disabled`, with the reason "Contract ended".
    - `createdAt` values are fixed and one day apart.
  - **Databases:**
    - `company-a`: `db-acme-main` (`MAIN`, `ACME_MAIN`, "Main") and `db-acme-hr` (`HR`, `ACME_HR`, "Payroll and HR")
    - `company-b`: `db-beta-main` (`MAIN`, `BETA_MAIN`, "Main")
  - **Catalogue**, in this order:
    - `app-warehouse`: `warehouse` "Warehouse", with modules `warehouse.receiving`, `warehouse.picking`, and `warehouse.stocktake` (inactive)
    - `app-hr`: `hr` "HR Mobile", with modules `hr.leave` and `hr.claims`
    - `app-sales`: `sales` "Sales Order", inactive, with module `sales.orders`
  - **Routes of `app-warehouse`:**
    - `receiving` → receiving, 30 s, 512 KB, active
    - `picking` → picking, no limits, active
    - `stock` → no module, inactive
  - **Subscriptions:** the plan 2 ones, re-pointed at `app-warehouse` and `app-hr`, on `db-acme-main` and `db-beta-main`.
- **Handlers.** Every `Cloud verification administration` route under `/admin/cloud-verify/companies…` and `/admin/cloud-verify/apps…`, with the API's status codes and error codes (`greenplus-app-api/docs/modules/cloud-verify.md`):
  - **Permissions:** `cloudverify.company.view` for the reads, and the matching `.manage` permission for each write (company, server, catalog, subscription).
  - **Companies list:**
    - `sort` takes `name` (the default), `-name`, `createdAt` or `-createdAt`.
    - `search` matches a substring of the code or the name, ignoring case.
    - `status` filters.
    - Paging goes through `cursorPage`.
  - **ETags:**
    - Detail GETs set `ETag`.
    - PUTs check `If-Match`, answer 412 `concurrency.precondition_failed` when it is stale, bump `version`, and answer 204 with the new `ETag`.
    - An app's route table has its own version, apart from the app's.
  - **Creates:**
    - **Codes.** A new company's code is trimmed and upper-cased, a database code upper-cased, and an app code lower-cased. A module code is stored as `{appCode}.{code}`.
    - **Taken codes and names:** 409 `company_code_taken`, `database_code_taken`, `database_name_taken`, `app_code_taken` and `app_module_code_taken`.
    - **Reserved app code:** `portal` is refused with 400 `app_code_reserved`.
    - **`Idempotency-Key`.** The same key with the same body returns the first answer and creates nothing new.
  - **Disable and enable.** Disable needs `{ reason }` (400 `validation.failed`, with `errors.Reason`). Disabling a company that is already disabled keeps its first reason.
  - **Server.** `connectionString` must contain `Server=` or `Data Source=`, ignoring case; otherwise 400 `invalid_connection_string`. On success, `serverDisplay` becomes that value, `secretChangedAt` becomes now, and the string is never stored.
  - **Subscribe and update:**
    - 409 `app_already_subscribed`, `app_inactive` or `database_inactive`
    - 400 `invalid_subscription_period` when the expiry is before the start
    - 404 `app_module_not_found` for a module of another app
    - Updating removes member grants of modules no longer bought.
  - **Routes PUT.** A prefix listed twice, ignoring case, answers 409 `route_prefix_taken` with `params.prefix`. A `moduleId` outside the app answers 404 `app_module_not_found`. Otherwise the table is replaced.

- [ ] **Step 1: Write the failing tests** in `console-companies.test.ts`, called through `fetch(apiUrl(...))` with a seeded session:
  - `superadmin lists 25 companies by name, 10 per page`
  - `search=acm returns Acme`
  - `staff gets 403 on the companies list`
  - `creating code " neo " stores NEO, and the same Idempotency-Key returns the same id`
  - `an existing code is 409 company_code_taken`
  - `a stale If-Match on a company update is 412`
  - `a connection string without a server is 400 invalid_connection_string`
  - `the company detail never contains the connection string`
  - `subscribing to the inactive Sales Order app is 409 app_inactive`
  - `removing Picking from Warehouse drops it from members' grants`
  - `routes with a prefix listed twice are 409 route_prefix_taken`
  - `app code portal is 400 app_code_reserved`
- [ ] **Step 2: Run them.** Run `pnpm vitest run src/mocks/handlers/console-companies.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** the fixtures, the collections and the handlers. Update the company portal tests that assert `WH` or `HR`.
- [ ] **Step 4: Run `pnpm vitest run src/mocks`, then the gate.** Expected: PASS.
- [ ] **Step 5: Commit** with `test(mocks): mock the company, catalogue and subscription administration`.

### Task 4: Companies list and creating a company

**Files:**

- Create: `src/test/permissions.ts`
- Create: `src/features/companies/` with:
  - `api/companies.ts`, `schemas/company.ts`, `types/index.ts`
  - `components/companies-page.tsx`, `components/create-company-dialog.tsx`, `components/company-status-badge.tsx`
  - `index.ts`
  - a `companies` locale namespace in en, ms and zh-Hans, registered in `src/core/i18n/resources.ts` at the plop anchors
- Create: `src/app/routes/console/companies.tsx`
- Modify: `paths.console.companies` and `paths.console.company` (the page itself comes in Task 5), `src/app/router.tsx`, `consoleNavigation` (Companies), and the `nav.companies` labels
- Test: `components/companies-page.test.tsx`, `components/create-company-dialog.test.tsx`, `src/app/routes/console/home.test.tsx` (one case)

**Interfaces:**

- **`mePermissions(permissions: Permission[]): HttpHandler`** (in `src/test/permissions.ts`) answers `GET /auth/me` as superadmin with only the given permissions. Use it as `server.use(mePermissions([...]))` before rendering with `auth: 'superadmin'`.
- **`companiesQueryKey`** = `['console', 'companies']`.
- **`companiesQueryOptions(params: CursorParams & { status?: CompanyStatus; search?: string })`** has the key `[...companiesQueryKey, 'list', params]` and returns `CursorPage<CompanyListItem>`, where each item is `{ id, code, name, status, createdAt }`.
- **`useCreateCompany()`** has the mutation variables `{ values: CreateCompanyValues; idempotencyKey: string }` and returns `{ id }`. It invalidates `companiesQueryKey`.
- **`CompanyStatusBadge({ status })`**: Active→success, Disabled→danger.
- **`CompaniesPage()`:**
  - `PageHeader` "Companies". A **Create company** action appears with `cloudverify.company.manage`.
  - A search box (`?search=`, "Code or name"), a status filter (All / Active / Disabled, `?status=`) and a sort select: Name A–Z `name`, Name Z–A `-name`, Newest `-createdAt`, Oldest `createdAt`.
  - A `CursorTable` with these columns:
    - code
    - name, linking to `paths.console.company(id)`
    - status
    - created (`formatDate`)
  - The no-data error state is `ListErrorState`.
- **`CreateCompanyDialog`:**
  - Fields:
    - code: required, trimmed. The hint says "Letters and digits; saved in capitals and never changed".
    - name: required
    - registration number, email (valid when given), phone number and address: optional
  - On 201: close, `notify.success`, and navigate to the new company.
  - On 409 or 400: show the message or the field errors, and keep the values.
- **Exports:** `CompaniesPage`, `CompanyStatusBadge`, `companiesQueryKey` and the `CompanyStatus` type.

- [ ] **Step 1: Write the failing tests:**
  - `lists 10 of 25 companies by name and pages to the next 10`
  - `searching acm leaves Acme and keeps ?search=acm`
  - `the Disabled filter shows Company 07`
  - `creating a company lands on its page`
  - `a taken code shows the message and keeps the values`
  - `a retried create sends the same Idempotency-Key` (it captures the header twice through `server.use`; the first answer is a 500)
  - `without company.manage there is no Create button` (`mePermissions(['cloudverify.company.view'])`) **(Review Focus 1)**
  - `staff sees no Companies link, and /console/companies is forbidden` (in `home.test.tsx`, signed in as staff) **(Review Focus 1)**
- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Implement** the helper, the feature, the route (wrapped in `RequirePermission` for `cloudverify.company.view`), the paths, the nav entry and the locales.
- [ ] **Step 4: Run the gate.** Expected: PASS.
- [ ] **Step 5: Commit** with `feat(console): list and create companies`.

### Task 5: Company page: overview, server and databases

**Files:**

- Create in `src/features/companies/`:
  - `api/company.ts`, `api/databases.ts`
  - `components/company-page.tsx`, `company-overview-tab.tsx`, `edit-company-dialog.tsx`, `company-server-tab.tsx`, `company-databases-tab.tsx`, `database-dialog.tsx`
- Create: `src/app/routes/console/company.tsx`
- Modify: the router, `index.ts` (export `CompanyPage`, `companyQueryOptions`), the locales
- Test: `components/company-page.test.tsx`, `edit-company-dialog.test.tsx`, `company-server-tab.test.tsx`, `company-databases-tab.test.tsx`

**Interfaces:**

- **`companyQueryOptions(companyId)`** has the key `[...companiesQueryKey, 'detail', companyId]` and returns `{ data: CompanyDetail; etag: string | undefined }`. `CompanyDetail` is the `CompanyResponse` shape.
- **`useUpdateCompany(companyId)`** has the variables `{ values: UpdateCompanyValues; etag: string | undefined }`. It is silent, and invalidates `companiesQueryKey`.
- **`useCompanyStatus(companyId)`** returns `{ disable(reason: string), enable() }`. Both invalidate `companiesQueryKey`.
- **`useSetCompanyServer(companyId)`** has the variable `{ connectionString: string }`. It is silent. After it succeeds, the dialog calls `mutation.reset()`, so the string doesn't stay in the mutation state.
- **Databases:**
  - `databaseQueryOptions(companyId, databaseId)` returns `{ data: CompanyDatabase; etag }`.
  - `useAddDatabase(companyId)` takes `{ values, idempotencyKey }`.
  - `useUpdateDatabase(companyId, databaseId)` takes `{ values, etag }`.
  - All of them invalidate the company detail.
- **`CompanyPage({ companyId })`:**
  - `PageHeader` with the company name and the code as description. The breadcrumbs are Companies › name.
  - The header actions:
    - **Members** and **Devices** outline links, to `paths.console.companyMembers` and `paths.console.companyDevices`
    - with `company.manage`: **Disable** (`ReasonDialog` "Disable company") or **Enable**
  - `EntityTabs` holds the tabs Overview, Server, Databases and Apps. Apps comes in Task 6.
  - A 404 shows `NotFoundState`, linking back to Companies.
- **The Overview tab:**
  - A `DetailList` showing code, name, registration number, email, phone, address, status, the status reason with who changed it and when (while disabled), and created.
  - **Edit** (with `company.manage`) opens `EditCompanyDialog`. It has the same fields as create without the code, prefilled, and saves with the ETag.
  - On 412, the dialog shows the stale-record message with **Reload**, which refetches and resets the fields.
- **The Server tab:**
  - With no server: "No server login yet."
  - Otherwise: the server and when its login changed.
  - **Set connection string** or **Replace connection string** (with `server.manage`) opens a dialog with one password-type input, which is never prefilled. Its description reads "The connection string is encrypted when saved and can't be shown again."
  - On success, the tab shows the new server, and the input is cleared.
- **The Databases tab:**
  - A `DataTable` with code, database name, label and an Active/Inactive badge.
  - **Add database** (with `company.manage`) and **Edit**, per row, both open `DatabaseDialog({ companyId, database? })`.
    - Add has the fields code, database name and label, all required.
    - Edit has database name, label and an active switch. It reads the database with its ETag when it opens.
  - Client check: a database name may not contain `;`, `=`, quotes or brackets, with the message "Can't contain ; = quotes or brackets".

- [ ] **Step 1: Write the failing tests:**
  - `shows Acme's details and its two databases`
  - `disable asks for a reason, then shows Disabled with the reason; Enable restores it`
  - `editing the name saves and the header shows the new name`
  - `a 412 on save keeps the form, and Reload shows the new values` (a second, direct PUT changes the record after the dialog opened) **(Review Focus 2)**
  - `setting the connection string shows the server and never the string` (it asserts the string is in neither the DOM nor the query cache)
  - `adding database HR2 lists it; a taken name keeps the dialog with the message`
  - `an unknown company shows not found with a link to Companies`
- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run the gate.** Expected: PASS.
- [ ] **Step 5: Commit** with `feat(console): show a company with its server and databases`.

### Task 6: Company subscriptions, and each company's members and devices

**Files:**

- Create: `src/features/catalogue/` with `api/apps.ts`, `schemas/app.ts`, `types/index.ts`, `index.ts` and a `catalogue` locale namespace (registered). Task 11 adds its pages.
- Create in `src/features/companies/`: `api/subscriptions.ts`, `schemas/subscription.ts`, `components/company-apps-tab.tsx`, `components/subscription-dialog.tsx`
- Create: `src/app/routes/console/company-members.tsx`, `company-member.tsx`, `company-devices.tsx` and `console-member-links.ts`
- Modify: `paths.console.companyMembers`, `companyMember` and `companyDevices`, the router, `company-page.tsx` (the Apps tab), the locales
- Test: `components/company-apps-tab.test.tsx`, `components/subscription-dialog.test.tsx`, `src/app/routes/console/company-members.test.tsx`

**Interfaces:**

- **In `catalogue`:**
  - `catalogueQueryKey` = `['console', 'catalogue']`.
  - `catalogueAppsQueryOptions()` has the key `[...catalogueQueryKey, 'apps']` and returns `CatalogueApp[]` (the `AppResponse` shape, numbers coerced).
  - Exports: `catalogueQueryKey`, `catalogueAppsQueryOptions` and the `CatalogueApp` and `CatalogueModule` types.
- **Subscriptions:**
  - The list uses `companyAppsQueryOptions(companyId)` from `@/features/company-devices`.
  - `subscriptionQueryOptions(companyId, companyAppId)` returns `{ data: Subscription; etag }`, where `Subscription` is the full `CompanyAppResponse` shape (with `appId` and `databaseId`).
  - `useSubscribe(companyId)`, `useUpdateSubscription(companyId, companyAppId)` (with `etag`) and `useSubscriptionStatus(companyId, companyAppId)` (`{ disable(reason), enable() }`) each invalidate `companyAppsQueryKey(companyId)` and the company detail.
- **`CompanyAppsTab({ company })`:**
  - A `DataTable` with these columns:
    - app (name and code)
    - database code
    - valid from and to ("No end date" when there is none)
    - seats (`3 / 3`, or `2 / Unlimited`)
    - status, with the reason in `title`
    - bought modules
  - With `subscription.manage`, the tab adds **Subscribe**, plus **Edit** and **Disable**/**Enable** per row. Disable opens `ReasonDialog` "Disable app for this company", whose description reads "Members keep their grants and get them back when it is enabled."
- **`SubscriptionDialog({ companyId, company, companyAppId? })`:**
  - When editing, it loads `subscriptionQueryOptions` when it opens.
  - Fields:
    - **app:** a select of the active catalogue apps the company doesn't subscribe to yet. Create only.
    - **database:** a select of the company's active databases.
    - **start date:** required.
    - **expiry:** optional, not before the start.
    - **max users:** optional, a whole number of at least 1. Empty means unlimited.
    - **modules:** checkboxes of the chosen app's active modules. At least one is required.
  - When editing, the dialog shows two notes: "Removing a module also removes it from every member who was granted it." and "A lower seat limit keeps the existing grants."
  - With no active database, the dialog says "Add an active database first" and disables Save.
- **The console member and device pages:**
  - **Links.** `consoleMemberLinks(companyId, companyName): MemberLinks` uses `paths.console.companyMembers` and `paths.console.companyMember`. Its `parents` are Companies › company name.
  - **Company name.** The route modules read it through `companyQueryOptions` from `@/features/companies`, which `src/app` may import. While it loads, the crumb shows the company code from the URL's company.
  - **Props passed.** With `canManage = hasPermission('cloudverify.member.manage')`:
    - `MembersPage` and `MemberPage` get `access = { canManage, canManageAdmins: canManage }`.
    - `DevicesPage` gets `canManage`, `memberLink` from the same links, and `breadcrumbs` set to the links' `parents`.
  - **Guard.** Each page is wrapped in `RequirePermission` for `cloudverify.company.view`.

- [ ] **Step 1: Write the failing tests:**
  - `lists Warehouse with 3 / 3 seats and HR Mobile with Unlimited`
  - `subscribing Beta to HR Mobile with Leave shows it in the list`
  - `the app select leaves out Sales Order and the apps already subscribed`
  - `an expiry before the start is refused before sending`
  - `removing Picking in an edit warns and saves`
  - `disable asks for a reason and shows Disabled`
  - `the console members page lists Acme's members with Companies › Acme Sdn Bhd crumbs` (`company-members.test.tsx`)
  - `a superadmin can add a company admin from the console` (it asserts the request body `memberType: 'CompanyAdmin'`)
- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run the gate.** Expected: PASS.
- [ ] **Step 5: Commit** with `feat(console): manage company subscriptions, members and devices`.

### Task 7: Mock the user, role, permission and sign-in log administration

**Files:**

- Create: `src/mocks/fixtures/admin-users.ts`, `src/mocks/fixtures/roles.ts`, `src/mocks/fixtures/auth-audit.ts`, `src/mocks/handlers/auth-admin.ts`, `src/mocks/handlers/auth-admin.test.ts`
- Modify: `src/mocks/fixtures/users.ts` (export `ADMIN_ROLE_PERMISSIONS`), `src/mocks/db.ts` (collections and their reset), `src/mocks/handlers.ts`

**Interfaces:**

- **`mockDb` gains:**
  - `adminUsers: MockAdminUser[]`: the `UserResponse` fields (without `mfaEnabled`, which comes from `mockDb.mfaMethods`) plus `roleIds` and `version`
  - `roles: MockRole[]`: `id`, `name`, `description`, `isSystem`, `createdAt`, `permissionIds` and `version`
  - `permissions: MockPermission[]`: the `PermissionResponse` fields
  - `authAuditLogs: MockAuthAuditLog[]`: the `AuditLogResponse` fields
- **Fixtures:**
  - **Users:**
    - the four demo users
    - every distinct login in `mockDb.companyMembers`, with its email and name
    - `user20@acme.test` is `Suspended` and locked out
    - Roles: superadmin has SuperAdmin, staff has Admin, and the rest have User.
    - `createdAt` values are fixed and one day apart, the demo users oldest.
  - **Roles:**
    - `role-superadmin` SuperAdmin (system): every permission
    - `role-admin` Admin (system): `ADMIN_ROLE_PERMISSIONS`
    - `role-user` User (system): none
    - `role-helpdesk` "Help desk" (custom): `auth.user.view` and `auth.user.reset_password`
  - **Permissions:**
    - one per `PERMISSIONS` code, with id `perm-<code>`
    - `module` is `auth`, `companies` (for `cloudverify.*`), `files`, `notifications` or `audit`
    - an English `name` and `description`
    - plus a deprecated `auth.legacy.export`, held by no role
  - **Sign-in log:** 30 entries over the demo users, newest first, a minute apart. It mixes `auth.login_succeeded`, `auth.login_failed` (with an `attemptedIdentifier` and a `failureReason`), `auth.locked_out`, `auth.mfa_verified`, `auth.logout` and `auth.admin_user_locked`.
- **Handlers.** Every `Auth administration` route, with each route's permission from `src/config/permissions.ts` and the API's codes (`greenplus-app-api/docs/modules/auth.md`, "User administration" and "Role, permission and audit log administration"):
  - **Users list:**
    - `search` is a prefix of the email, ignoring case.
    - `status` filters.
    - `sort` takes `-createdAt` (the default), `createdAt`, `email` or `-email`.
  - **Create user:**
    - It takes `{ email, displayName, locale?, roleIds? }`. Without `roleIds`, the user gets the User role. `roleIds` also needs `auth.user.assign_roles` (403 `auth.role_assignment_not_allowed`).
    - 409 `auth.email_taken`. 404 `auth.role_not_found`.
  - **Actions on a user:**
    - `lock` on yourself: 400 `auth.cannot_lock_self`.
    - Lock, unlock, force reset, revoke sessions, reset MFA or roles on a SuperAdmin user, by someone who isn't a SuperAdmin: 403 `auth.cannot_manage_super_admin`.
    - Locking, or removing the role of, the only active SuperAdmin: 409 `auth.last_super_admin`.
    - `force-password-reset` on a suspended user: 403 `auth.account_inactive`.
    - `reset-mfa` on yourself: 400 `auth.cannot_reset_own_mfa`. On a user without MFA it answers 204 and changes nothing.
  - **Roles of a user:** the `PUT` checks `If-Match` against the user's version (412 when stale). Adding a role that grants a permission the caller lacks gives 403 `auth.permission_grant_not_allowed`.
  - **Roles:**
    - The list sorts by `name` (the default), `-name`, `createdAt` or `-createdAt`.
    - Create and update: a name up to 100 and a description up to 500, which may be empty. 409 `auth.role_name_taken`.
    - Renaming or deleting a system role: 409 `auth.system_role_protected`.
    - Setting SuperAdmin's permissions: 409 `auth.system_role_protected`.
    - An unknown permission id, or a deprecated one the role doesn't hold yet: 400 `auth.permission_not_found`.
    - Update and permissions share the role's `version` for `If-Match`.
    - Delete soft-deletes the role and removes it from users.
  - **Permissions list:** sorted by `code`, with `includeDeprecated` (default false), paged.
  - **Sign-in log:**
    - Filters: `userId`, `eventType` (unknown: 400 `validation.failed` with `errors.EventType`), `succeeded`, and `from`/`to` (both inclusive; `to` before `from` gives 400 with `errors.To`).
    - Sorted by `-occurredAt` (the default) or `occurredAt`.

- [ ] **Step 1: Write the failing tests** in `auth-admin.test.ts`:
  - `superadmin lists users newest first, with search by email prefix`
  - `staff creating a user with roleIds but without assign_roles is 403 role_assignment_not_allowed`
  - `locking yourself is 400 cannot_lock_self`
  - `staff locking superadmin is 403 cannot_manage_super_admin`
  - `removing the only SuperAdmin's role is 409 last_super_admin`
  - `a stale If-Match on the roles of a user is 412`
  - `renaming Admin is 409 system_role_protected; setting Admin's permissions is allowed`
  - `granting the deprecated permission is 400 permission_not_found`
  - `the sign-in log filters by eventType and refuses to before from`
- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run `pnpm vitest run src/mocks`, then the gate.** Expected: PASS.
- [ ] **Step 5: Commit** with `test(mocks): mock the user, role and sign-in log administration`.

### Task 8: Users list and creating a user

**Files:**

- Create: `src/features/roles/` with `api/roles.ts` (the list queries only), `schemas/`, `types/`, `index.ts` and a `roles` locale namespace (registered). Task 10 adds its pages.
- Create: `src/features/users/` with:
  - `api/users.ts`, `schemas/user.ts`, `types/index.ts`
  - `components/users-page.tsx`, `components/create-user-dialog.tsx`, `components/user-status-badge.tsx`
  - `index.ts`
  - a `users` locale namespace (registered)
- Create: `src/app/routes/console/users.tsx`
- Modify: `paths.console.users` and `paths.console.user`, the router, `consoleNavigation` (Users), the `nav.users` labels
- Test: `components/users-page.test.tsx`, `components/create-user-dialog.test.tsx`

**Interfaces:**

- **In `roles`:**
  - `rolesQueryKey` = `['console', 'roles']`.
  - `rolesQueryOptions(params: CursorParams)` returns `CursorPage<RoleListItem>`.
  - `allRolesQueryOptions()` reads every page at `pageSize` 100, following `nextCursor`, and returns `RoleListItem[]` sorted by name. It is for pickers.
  - Exports: those three and the `RoleListItem` type.
- **In `users`:**
  - `usersQueryKey` = `['console', 'users']`.
  - `usersQueryOptions(params: CursorParams & { search?: string; status?: UserStatus })` returns `CursorPage<UserListItem>`.
  - `useCreateUser()` posts `{ email, displayName, locale, roleIds? }`, leaving `roleIds` out when none are chosen. It returns `{ id }` and invalidates `usersQueryKey`.
- **`UserStatusBadge({ status, isLockedOut })`:** Active→success and Suspended→danger, plus a neutral "Locked out" badge when `isLockedOut` and the status is Active.
- **`UsersPage()`:**
  - `PageHeader` "Users". **Create user** appears with `auth.user.create`.
  - Search (`?search=`, "Email starts with…"), status (All / Active / Suspended), and sort: Newest `-createdAt`, Oldest `createdAt`, Email A–Z `email`, Email Z–A `-email`.
  - A `CursorTable` with these columns:
    - email, linking to `paths.console.user(id)`
    - name
    - status
    - email confirmed (Yes / No)
    - last sign-in (`formatRelative`, or "Never")
    - created
- **`CreateUserDialog`:**
  - Fields:
    - email: required, valid
    - display name: required, up to 100
    - language: en, ms or zh-Hans, defaulting to the current UI language
    - roles: checkboxes from `allRolesQueryOptions()`, shown only with both `auth.user.assign_roles` and `auth.role.view`. With none chosen, the hint reads "The user gets the User role".
  - Its description reads "The user gets an email with a link to set a password."
  - On 201: close, `notify.success` "Invitation sent to {{email}}", and navigate to the user.
- **Exports from `users`:** `UsersPage`, `usersQueryKey` and the `UserListItem` type.

- [ ] **Step 1: Write the failing tests:**
  - `lists 10 users newest first and pages on`
  - `searching user0 narrows to the user0x logins and keeps ?search=`
  - `the Suspended filter shows user20 with Suspended`
  - `creating a user with the Help desk role sends roleIds and lands on the user`
  - `without assign_roles the dialog has no roles and sends none` (`mePermissions(['auth.user.view', 'auth.user.create'])`)
  - `an existing email shows the message and keeps the dialog`
- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run the gate.** Expected: PASS.
- [ ] **Step 5: Commit** with `feat(console): list and invite users`.

### Task 9: User page: account actions and roles

**Files:**

- Create in `src/features/users/`: `api/user.ts`, `components/user-page.tsx`, `components/user-actions.tsx`, `components/edit-user-roles-dialog.tsx`
- Create: `src/app/routes/console/user.tsx`
- Modify: the router, `index.ts` (export `UserPage`), the locales
- Test: `components/user-page.test.tsx`, `components/edit-user-roles-dialog.test.tsx`

**Interfaces:**

- **`userQueryOptions(userId)`** has the key `[...usersQueryKey, 'detail', userId]` and returns `{ data: UserDetail; etag }`. `UserDetail` is the `UserResponse` shape.
- **`useUserAction(userId)`** returns `{ lock(), unlock(), forcePasswordReset(), revokeSessions(), resetMfa() }`. Each one invalidates `usersQueryKey`.
- **`useAssignRoles(userId)`** has the variables `{ roleIds: string[]; etag }`. It is silent.
- **`UserPage({ userId })`:**
  - `PageHeader` with the display name and the email as description. The breadcrumbs are Users › name.
  - A `DetailList` showing:
    - email, with confirmed or not
    - language and time zone
    - status (`UserStatusBadge`) and "Locked until" (`lockoutEnd`, when set)
    - two-step verification (On / Off)
    - password: "Not set yet" when `hasPassword` is false, otherwise when it was changed
    - last sign-in and created
  - A **Roles** section listing the role names. **Edit roles** appears with `auth.user.assign_roles` and `auth.role.view`.
  - A 404 shows `NotFoundState`, linking back to Users.
- **`UserActions({ user })`**, in the header. Each action appears with its permission and goes through `useConfirm` first, with copy that says what happens:
  - **Lock** (`auth.user.lock`, while Active): "Lock {{name}}? They are signed out everywhere and can't sign in until unlocked." Hidden on your own user.
  - **Unlock** (`auth.user.lock`, while Suspended or locked out): runs straight away.
  - **Force password reset** (`auth.user.reset_password`): "They are signed out everywhere and get an email to choose a new password." Disabled while Suspended, with the hint "Unlock the account first".
  - **Sign out everywhere** (`auth.user.revoke_sessions`).
  - **Reset two-step verification** (`auth.user.reset_mfa`, only when `mfaEnabled`, never on your own user): "Use this only when they lost their authenticator and every recovery code. They are signed out everywhere and sign in with their password alone."
  - Each success shows `notify.success`. A refusal shows the API's message.
- **`EditUserRolesDialog({ user, etag })`:**
  - Checkboxes for every role (`allRolesQueryOptions`), with the user's preselected. System roles carry a "System" badge.
  - Saving with none checked asks first: "Remove every role? The user keeps no permissions."
  - On 412: the stale-record message with **Reload**. On 403 or 409: the message, keeping the choices.

- [ ] **Step 1: Write the failing tests:**
  - `shows user01's details with the User role`
  - `lock asks first, then shows Suspended; Unlock makes them Active`
  - `lock and reset MFA are not offered on your own user` (superadmin on superadmin) **(Review Focus 4)**
  - `staff locking the super admin shows the refusal and the status stays` **(Review Focus 4)**
  - `reset two-step verification shows only for a user with MFA`
  - `force password reset is disabled while suspended`
  - `editing roles adds Help desk with If-Match`
  - `a 412 on the roles keeps the dialog and Reload shows the current roles`
- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run the gate.** Expected: PASS.
- [ ] **Step 5: Commit** with `feat(console): manage a user's account and roles`.

### Task 10: Roles list, role page and permissions

**Files:**

- Create in `src/features/roles/`:
  - `api/role.ts`, `api/permissions.ts`
  - `components/roles-page.tsx`, `create-role-dialog.tsx`, `role-page.tsx`, `edit-role-dialog.tsx`, `role-permissions.tsx`
- Create: `src/app/routes/console/roles.tsx`, `src/app/routes/console/role.tsx`
- Modify: `paths.console.roles` and `paths.console.role`, the router, `consoleNavigation` (Roles), the `nav.roles` labels, `index.ts`
- Test: `components/roles-page.test.tsx`, `role-page.test.tsx`, `role-permissions.test.tsx`

**Interfaces:**

- **`roleQueryOptions(roleId)`** has the key `[...rolesQueryKey, 'detail', roleId]` and returns `{ data: RoleDetail; etag }`. `RoleDetail` is the `RoleResponse` shape.
- **Mutations:**
  - `useCreateRole()` returns `{ id }`.
  - `useUpdateRole(roleId)` has the variables `{ values, etag }`.
  - `useDeleteRole(roleId)`.
  - `useSetRolePermissions(roleId)` has the variables `{ permissionIds, etag }`.
  - All of them invalidate `rolesQueryKey`. `useSetRolePermissions` also invalidates `['console', 'users']`, written as a literal, because `roles` doesn't import `users`.
- **`allPermissionsQueryOptions()`** reads every page of `listPermissions` with `includeDeprecated: false` at `pageSize` 100, and returns `Permission[]`. `groupPermissions(permissions): { module: string; permissions: Permission[] }[]` groups them by `module`, both levels sorted by code.
- **`RolesPage()`:**
  - `PageHeader` "Roles". **Create role** appears with `auth.role.manage`.
  - A sort select: Name A–Z `name`, Name Z–A `-name`, Newest `-createdAt`.
  - A `CursorTable` with these columns:
    - name, linking to the role
    - description
    - a "System" badge
    - the number of permissions
    - created
- **`CreateRoleDialog`:** a name (required, up to 100) and a description (up to 500, may be empty). On 201 it navigates to the role, which starts with no permissions.
- **`RolePage({ roleId })`:**
  - `PageHeader` with the name, plus a "System" badge for system roles. The description is shown.
  - With `auth.role.manage` and a role that isn't a system role: **Edit**, which opens `EditRoleDialog` with the ETag, and **Delete**, which uses `useConfirm` ("Delete {{name}}? Users in this role lose its permissions.") and navigates to Roles.
  - `RolePermissions` sits below.
- **`RolePermissions({ role, etag })`:**
  - Editable with `auth.role.manage` and `auth.permission.view`, for any role except SuperAdmin. SuperAdmin shows "SuperAdmin always holds every permission."
  - Editable: a fieldset per module with a legend, holding a checkbox per permission (code, name, and the description as hint), preselected from the role. A held permission that is deprecated (in `role.permissions` with `isDeprecated`) shows with a "Deprecated" badge. It can be unchecked, but not added again.
  - Save sends the full set with `If-Match`. A 412 shows the stale-record message with Reload. A 403 `permission_grant_not_allowed` shows the message and keeps the choices.
  - Read-only, and with no `auth.permission.view`: the role's codes as a plain list.

- [ ] **Step 1: Write the failing tests:**
  - `lists the four roles by name with Help desk not marked System`
  - `creating Auditors lands on its page with no permissions`
  - `Admin shows no Edit or Delete but its permissions are editable`
  - `SuperAdmin's permissions are read-only with the explanation`
  - `granting audit.trails.view to Help desk saves with If-Match and shows it checked`
  - `permissions are grouped under auth, companies, files, notifications and audit`
  - `deleting Help desk asks first and returns to Roles`
  - `a role page without permission.view lists the codes read-only` (`mePermissions(['auth.role.view', 'auth.role.manage'])`)
- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run the gate.** Expected: PASS.
- [ ] **Step 5: Commit** with `feat(console): manage roles and their permissions`.

### Task 11: App catalogue: apps, app page and modules

**Files:**

- Create in `src/features/catalogue/`:
  - `api/app.ts`, `api/modules.ts`
  - `components/apps-page.tsx`, `create-app-dialog.tsx`, `app-page.tsx`, `edit-app-dialog.tsx`, `app-modules-tab.tsx`, `module-dialog.tsx`
- Create: `src/app/routes/console/catalogue-apps.tsx`, `src/app/routes/console/catalogue-app.tsx`
- Modify: `paths.console.catalogueApps` and `paths.console.catalogueApp`, the router, `consoleNavigation` (App catalogue), the `nav.catalogue` labels, `index.ts`
- Test: `components/apps-page.test.tsx`, `app-page.test.tsx`, `app-modules-tab.test.tsx`

**Interfaces:**

- **`catalogueAppQueryOptions(appId)`** has the key `[...catalogueQueryKey, 'app', appId]` and returns `{ data: CatalogueApp; etag }`. `catalogueModuleQueryOptions(appId, moduleId)` returns `{ data: CatalogueModule; etag }`.
- **Mutations:**
  - `useCreateApp()` returns `{ id }`.
  - `useUpdateApp(appId)` has the variables `{ values, etag }`.
  - `useAddModule(appId)`.
  - `useUpdateModule(appId, moduleId)` has the variables `{ values, etag }`.
  - All of them invalidate `catalogueQueryKey`.
- **`AppsPage()`:**
  - `PageHeader` "App catalogue". **Add app** appears with `cloudverify.catalog.manage`.
  - A `DataTable` in display order, not paged, with these columns:
    - name, linking to the app
    - code
    - status
    - the number of active modules
    - minimum and latest app version
- **`CreateAppDialog`:**
  - Fields:
    - code: required, lower-case letters, digits and hyphens. The hint reads "Used in the gateway's address; never changed".
    - name: required
    - description: optional
    - sort order: a whole number, default 0
  - A refused code (`app_code_reserved`, `app_code_taken`) shows on the code field.
- **`AppPage({ appId })`:**
  - `PageHeader` with the name and the code. The breadcrumbs are App catalogue › name.
  - `EntityTabs` with the tabs Overview, Modules and Routes. Routes comes in Task 12.
  - A 404 shows `NotFoundState`.
- **The Overview tab:** a `DetailList` (description, status, sort order, minimum app version, latest app version). **Edit** (with `catalog.manage`) opens `EditAppDialog`, which has name, description, sort order, an active switch, minimum version and latest version. Switching an app off shows the note "An inactive app takes no new subscriptions. Existing ones keep working."
- **The Modules tab:**
  - A `DataTable` with code, name, sort order and status.
  - **Add module** and per-row **Edit** (with `catalog.manage`) open `ModuleDialog({ app, moduleId? })`.
    - Add has code, name and sort order. The hint shows the stored code live: `warehouse.` + the typed code.
    - Edit has name, sort order and an active switch, loaded with the module's ETag.

- [ ] **Step 1: Write the failing tests:**
  - `lists Warehouse, HR Mobile and Sales Order in order, Sales Order inactive`
  - `adding app code portal shows the reserved message on the code field`
  - `adding module stock to Warehouse lists warehouse.stock`
  - `editing Warehouse's latest version saves with If-Match`
  - `switching an app off shows the subscriptions note`
  - `staff can't open the catalogue` (forbidden at `/console/catalogue/apps`)
- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run the gate.** Expected: PASS.
- [ ] **Step 5: Commit** with `feat(console): manage the app catalogue and its modules`.

### Task 12: App routes at the gateway

**Files:**

- Create in `src/features/catalogue/`: `api/routes.ts`, `components/app-routes-tab.tsx`
- Modify: `app-page.tsx` (add the Routes tab), the locales
- Test: `components/app-routes-tab.test.tsx`

**Interfaces:**

- **`appRoutesQueryOptions(appId)`** has the key `[...catalogueQueryKey, 'routes', appId]` and returns `{ data: RouteItem[]; etag }`.
- **`useSetAppRoutes(appId)`** has the variables `{ routes: RouteItem[]; etag }`. It is silent.
- **`AppRoutesTab({ app })`:**
  - A form (`useFieldArray`) with one row per route:
    - path prefix: required, trimmed, without a leading `/`
    - module: a select of "Any module" (`null`) or the app's modules
    - timeout: optional, a whole number of seconds from 1 to 300
    - max body: optional, a whole number of KB, at least 1
    - an active switch
    - **Remove**
  - Under the rows: **Add route**, and **Save routes**. Save is enabled only when the form is dirty.
  - Its description reads "A request to `/api/v1/gateway/{code}/{prefix}/…` goes to the route with the longest matching prefix."
  - **Client checks.** A prefix listed twice, compared exactly, marks both rows: "Listed twice".
  - **Removed rows.** When rows that were loaded are gone, Save first asks through `useConfirm`: "{{count}} routes will be removed. Requests to them will no longer reach the backend."
  - **Refusals.**
    - 409 `route_prefix_taken`: the message shows, every row stays, and the row with `params.prefix` is marked.
    - 404 `app_module_not_found`: the message shows.
    - 412: the stale-record message with Reload.
  - **Read-only.** Without `catalog.manage`, the tab is a plain table.

- [ ] **Step 1: Write the failing tests:**
  - `shows Warehouse's three routes with their modules and limits`
  - `adding a route stock-count to Stocktake saves the whole table with If-Match`
  - `a prefix listed twice keeps the rows and shows the message`. It covers the client-side check, and the API's 409 for a case-only duplicate (`Picking` against `picking`), which the client lets through. **(Review Focus 5)**
  - `removing a route asks before saving` **(Review Focus 5)**
  - `without catalog.manage the routes are read-only` (`mePermissions(['cloudverify.company.view'])`)
- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run the gate.** Expected: PASS.
- [ ] **Step 5: Commit** with `feat(console): edit an app's gateway routes`.

### Task 13: Service clients

**Files:**

- Create: `src/mocks/fixtures/service-clients.ts`, `src/mocks/handlers/service-clients.ts` (registered), `src/mocks/handlers/service-clients.test.ts`
- Create: `src/features/service-clients/` with:
  - `api/service-clients.ts`, `schemas/`, `types/`
  - `components/service-clients-page.tsx`, `components/create-service-client-dialog.tsx`, `components/secret-dialog.tsx`
  - `index.ts`
  - a `serviceClients` locale namespace (registered)
- Create: `src/app/routes/console/service-clients.tsx`
- Modify: `paths.console.serviceClients`, the router, `consoleNavigation` (Service clients), the `nav.serviceClients` labels, `mockDb` (`serviceClients` and its reset)
- Test: `components/service-clients-page.test.tsx`

**Interfaces:**

- **Mock:**
  - `serviceClients` holds `erp-backend` "ERP backend" (active) and `report-worker` "Report worker" (disabled).
  - Create and rotate answer a fresh `secret` once. The mock keeps only that the secret changed, and when.
  - 409 `service_client_id_taken`. 404 `service_client_not_found`.
  - Everything needs `cloudverify.service_client.manage`.
- **Feature:**
  - `serviceClientsQueryKey` = `['console', 'service-clients']`.
  - `serviceClientsQueryOptions()` returns `ServiceClient[]` (no secret field in the schema).
  - `useCreateServiceClient()` and `useRotateSecret(id)` return `{ id, clientId, secret }`. They set `gcTime: 0` and `meta: { silent: true }`, and invalidate the list.
  - `useServiceClientStatus(id)` returns `{ disable(), enable() }`.
- **`ServiceClientsPage()`:**
  - `PageHeader` "Service clients", with the description "Backends that may read a company's connection string." **Add service client** sits in the header.
  - A `DataTable` with these columns:
    - client id
    - name
    - status
    - secret changed (`formatRelative`)
    - actions:
      - **Rotate secret**, after confirming "The old secret stops working at once."
      - **Disable**, after confirming
      - **Enable**
- **`SecretDialog({ secret, clientId, onClose })`:** `SecretRevealOnce` labelled "Secret for {{clientId}}". It can only be closed with **Done**. Closing it calls the mutation's `reset()` and drops the secret from component state.

- [ ] **Step 1: Write the failing tests** (mock and page):
  - `creating report-worker is 409 service_client_id_taken` (mock)
  - `lists both clients with their status`
  - `creating a client shows its secret once`
  - `the secret is gone after closing and is not in the query cache` (it checks `queryClient.getQueryCache()` and the mutation cache for the secret string) **(Review Focus 3)**
  - `rotating asks first and shows the new secret`
  - `disabling asks first and shows Disabled`
- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run the gate.** Expected: PASS.
- [ ] **Step 5: Commit** with `feat(console): manage service clients and their one-time secrets`.

### Task 14: Audit trail and sign-in log

**Files:**

- Create: `src/mocks/fixtures/audit-trails.ts`, `src/mocks/handlers/audit-trails.ts` (registered), `src/mocks/handlers/audit-trails.test.ts`
- Create: `src/features/audit/` with:
  - `api/trails.ts`, `api/sign-ins.ts`, `schemas/`, `types/`
  - `components/audit-trails-page.tsx`, `components/changes-table.tsx`, `components/sign-ins-page.tsx`
  - `constants.ts` (`AUTH_EVENT_TYPES`, `ENTITY_CHANGE_ACTIONS`)
  - `index.ts`
  - an `audit` locale namespace (registered)
- Create: `src/app/routes/console/audit-trails.tsx`, `src/app/routes/console/sign-ins.tsx`
- Modify: `paths.console.auditTrails` and `paths.console.signIns`, the router, `consoleNavigation` (Audit trail, Sign-in log), the labels, `mockDb` (`auditTrails`)
- Test: `components/audit-trails-page.test.tsx`, `changes-table.test.tsx`, `sign-ins-page.test.tsx`

**Interfaces:**

- **Mock trail:** 25 entries, newest first, a minute apart. They include:
  - `CloudVerify` `Company` `company-a` `Updated` with `{"Name":{"old":"Acme","new":"Acme Sdn Bhd"}}`
  - `CloudVerify` `CompanyServer` `Updated` with `{"ConnectionStringEncrypted":{"old":"****","new":"****"}}`
  - `Auth` `User` `Created`
  - `Auth` `Role` `SoftDeleted`

  Filters `module`, `entityType` and `entityId` (equality, ignoring case), `userId`, `changeSetId`, `action` (exact spelling, otherwise 400 with `errors.Action`) and `from`/`to`. It needs `audit.trails.view`.

- **Constants:** `ENTITY_CHANGE_ACTIONS` = `['Created', 'Updated', 'Deleted', 'SoftDeleted', 'Restored']`. `AUTH_EVENT_TYPES` lists every event type in `greenplus-app-api/docs/modules/auth.md`, "Audit events".
- **Queries:**
  - `auditTrailsQueryOptions(params: CursorParams & TrailFilters)` returns `CursorPage<AuditTrailEntry>`, with `changes` parsed as `Record<string, { old?: unknown; new?: unknown }>`.
  - `signInsQueryOptions(params: CursorParams & SignInFilters)` returns `CursorPage<SignInEntry>`.
  - Keys: `['console', 'audit', 'trails', …]` and `['console', 'audit', 'sign-ins', …]`.
- **`ChangesTable({ changes })`:** a table of field, before and after. Values are shown as text: a string as-is, anything else with `JSON.stringify`, a missing side as "—", and `"****"` as "Hidden".
- **`AuditTrailsPage()`:**
  - Filters: module, entity type, entity id, user id, action (All plus the five), and from/to.
  - A `CursorTable` with these columns:
    - when (`formatDateTime`)
    - module
    - entity (type and id)
    - action
    - user: the id, linking to `paths.console.user(id)` with `auth.user.view`
    - changes: "{{count}} fields", with a **Show changes** toggle that expands a `ChangesTable` row below
- **`SignInsPage()`:**
  - Filters: user id, event (All plus `AUTH_EVENT_TYPES`), result (All / Succeeded / Failed), and from/to.
  - Columns:
    - when
    - event
    - result (a success or danger badge)
    - user, or the attempted identifier when there is no user
    - IP address
    - failure reason
    - details: a toggle that shows `details` and the user agent

- [ ] **Step 1: Write the failing tests:**
  - `action=created is 400 with errors.Action` (mock)
  - `lists the trail newest first and filters by entity type Company`
  - `Show changes lists Name from Acme to Acme Sdn Bhd`
  - `a masked value shows as Hidden`
  - `the sign-in log shows failed sign-ins only with Result Failed`
  - `a To date before From is refused before sending`
  - `a user id links to the user only with auth.user.view` (`mePermissions(['audit.trails.view'])` for the case without)
- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run the gate.** Expected: PASS.
- [ ] **Step 5: Commit** with `feat(console): search the audit trail and the sign-in log`.

### Task 15: Notification deliveries

**Files:**

- Create: `src/mocks/fixtures/deliveries.ts`, `src/mocks/handlers/deliveries.ts` (registered), `src/mocks/handlers/deliveries.test.ts`
- Create: `src/features/deliveries/` with `api/`, `schemas/`, `types/`, `components/deliveries-page.tsx`, `components/delivery-status-badge.tsx`, `index.ts` and a `deliveries` locale namespace (registered)
- Create: `src/app/routes/console/deliveries.tsx`
- Modify: `paths.console.deliveries`, the router, `consoleNavigation` (Deliveries), the labels, `mockDb` (`deliveries`)
- Test: `components/deliveries-page.test.tsx`

**Interfaces:**

- **Mock:**
  - 25 deliveries, newest first, a minute apart, over `Email` and `InApp`, with type codes `auth.email_confirmation`, `auth.password_reset` and `auth.new_sign_in`.
  - `delivery-dead-1` is `DeadLettered` and can be retried. `delivery-dead-expired` is `DeadLettered` but past its expiry.
  - Email destinations are masked (`a****@example.com`); in-app ones are `null`.
  - Retry gives 202 and makes the delivery `Pending`, with `attemptCount` 0 and `nextAttemptAt` now.
  - Retrying anything that isn't dead-lettered gives 409 `notifications.delivery_not_retryable`. The expired one gives 409 `notifications.delivery_expired`.
  - Filters: `status`, `channel`, `typeCode` and `recipientUserId`.
- **Feature:**
  - `deliveriesQueryKey` = `['console', 'deliveries']`.
  - `deliveriesQueryOptions(params: CursorParams & DeliveryFilters)`.
  - `useRetryDelivery()` takes `id` and invalidates `deliveriesQueryKey`.
- **`DeliveryStatusBadge({ status })`:** Pending→warning, Sent→success, DeadLettered→danger, Expired→neutral.
- **`DeliveriesPage()`:**
  - Filters: status, channel (All / Email / In-app), type code and recipient user id.
  - Columns:
    - created
    - type
    - channel
    - destination (or "In-app")
    - status
    - attempts
    - next attempt
    - last error, truncated, with the full text in `title`
    - sent
  - A **Retry** button shows on `DeadLettered` rows with `notifications.delivery.retry`. It runs straight away and shows `notify.success` "Queued to send again". A 409 shows its message.

- [ ] **Step 1: Write the failing tests:**
  - `retrying a sent delivery is 409 delivery_not_retryable` (mock)
  - `lists 10 deliveries newest first with masked emails`
  - `the Dead-lettered filter shows two`
  - `retry queues the delivery and it shows Pending`
  - `retrying the expired one shows the expired message`
  - `without delivery.retry there is no Retry button` (`mePermissions(['notifications.delivery.view'])`)
- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run the gate.** Expected: PASS.
- [ ] **Step 5: Commit** with `feat(console): show notification deliveries and retry dead letters`.

### Task 16: Files

**Files:**

- Create: `src/mocks/fixtures/admin-files.ts`, `src/mocks/handlers/admin-files.ts` (registered), `src/mocks/handlers/admin-files.test.ts`
- Create: `src/features/files-admin/` with `api/`, `schemas/`, `types/`, `components/files-page.tsx`, `index.ts` and a `filesAdmin` locale namespace (registered)
- Create: `src/app/routes/console/files.tsx`
- Modify: `src/lib/format.ts` (add `formatBytes`, with a test in `format.test.ts`), `paths.console.files`, the router, `consoleNavigation` (Files), the labels, `mockDb` (`adminFiles`)
- Test: `components/files-page.test.tsx`

**Interfaces:**

- **`formatBytes(bytes: number): string`** uses binary units through `Intl.NumberFormat` in the current locale, with at most one decimal: `1536` gives "1.5 KB", `0` gives "0 B", and `5 * 1024 ** 3` gives "5 GB".
- **Mock:** 15 files over superadmin, user01 and user02, newest first:
  - kinds `Image` (with width, height and a thumbnail), `Document` and `Video`
  - statuses `Available` (12), `Scanning` (2) and `Quarantined` (1)
  - filters `ownerUserId` and `status`
  - it needs `files.files.view`
- **`FilesPage()`:**
  - Filters: owner user id and status (All / Available / Scanning / Quarantined).
  - Columns:
    - name
    - kind
    - type (`contentType`)
    - size (`formatBytes`)
    - dimensions (`width × height`, or "—")
    - status: Available→success, Scanning→warning, Quarantined→danger
    - owner: the id, linking to the user with `auth.user.view`
    - uploaded

- [ ] **Step 1: Write the failing tests:**
  - `formatBytes` cases (in `format.test.ts`)
  - `status=Quarantined returns one` (mock)
  - `lists 10 of 15 files with size and dimensions`
  - `the Quarantined filter shows one with a danger badge`
- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run the gate.** Expected: PASS.
- [ ] **Step 5: Commit** with `feat(console): list every user's files`.

### Task 17: E2E and docs

**Files:**

- Create: `e2e/console.spec.ts`
- Modify: `e2e/a11y.spec.ts`. Add these console pages to `SIGNED_IN_PAGES`, as superadmin:
  - companies and a company page (each tab)
  - the console members page
  - users and a user page
  - roles and a role page
  - the catalogue and an app page (Routes tab)
  - service clients
  - the audit trail and the sign-in log
  - deliveries
  - files
- Modify the docs:
  - `docs/portals.md`: a "Staff console" section with each area, its permission and what it offers. Also the console's company members and devices, and the mock's fixed permissions.
  - `docs/routing.md`: the console routes
  - `docs/testing.md`: `mePermissions`
  - `docs/specs/2026-12-15-portals-design.md`: mark Delivery step 3 done, and record this plan's refinements
  - `docs/data-fetching.md`: `ListErrorState` and `clear`, if Task 1 didn't already add them

**Interfaces:** none new.

- [ ] **Step 1: Write the E2E journeys** through the `e2e/fixtures.ts` sign-in helper:
  - as superadmin (MFA code `123456`):
    - `create a company, then disable and enable it`
    - `set a company's connection string`
    - `subscribe a company to an app`
    - `add a company admin to a company from the console`
    - `invite a user with a role, then lock and unlock them`
    - `create a role and grant it a permission`
    - `create a service client and see its secret once`
    - `filter the audit trail and open a change`
  - as staff: `staff sees Users, Roles, Sign-in log and Deliveries only`
- [ ] **Step 2: Run `pnpm build && pnpm test:e2e`.** Expected: PASS, with no axe violations on the new pages.
- [ ] **Step 3: Write the docs.**
- [ ] **Step 4: Run the full gate.** Expected: PASS.
- [ ] **Step 5: Commit** with `docs: document the staff console and cover it end to end`.

## What comes next

The spec's delivery is complete after this plan. Its step 4, the API-side touches, landed in plan 1. Open follow-ups, outside this plan:

- the step-up dialog's default by MFA status (plan 1, Ruling 13)
- proxying to `https://localhost:5001` with `NODE_EXTRA_CA_CERTS`
- a native-speaker review of the ms and zh-Hans copy
- deleting another user's file from the console (`files.files.delete`)
- merging `feat/portals` into `main`
