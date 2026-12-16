# Portals, plan 2 of 3: company admin portal implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give company admins their tools at `/c/:companyId`: an overview, the company's subscribed apps, the device approval queue, members (list, add, disable/enable) and a member page with app grants and devices. Before any of that, switch the feature generator to the API's cursor paging.

**Architecture:**

- **Two features**, as the spec's code layout names them:
  - `src/features/company-devices`: the device queue, the subscribed apps, and the device and app counts.
  - `src/features/company-members`: members, grants, and a member's devices.
  - `company-members` uses `company-devices` only through that feature's `index.ts`. The reverse never happens, so the two cannot form a cycle.
- **The overview** is composed in its route module from small hooks that both features export.
- **Data:** every call goes through the generated `company-administration` client. Lists use `CursorTable`/`useCursorPagination`, except devices, which the API returns as a plain array (max 200).
- **Pages:** each page task adds its own path, route, sidebar entry and mock handlers.

**Tech stack:** as in plan 1 (React 19, TypeScript 6, React Router v8, TanStack Query v5, React Hook Form and Zod 4, Tailwind v4 and shadcn/ui, i18next, MSW, Vitest, Playwright and axe, Plop). No new dependency.

**Spec:** `docs/specs/2026-12-15-portals-design.md`, Delivery step 2 ("Company portal") and the company routes in its route table. This plan builds on plan 1 as it stands on `feat/portals`. Work on a branch `feat/portals-company` cut from `feat/portals`.

## Global Constraints

- **Plan 1 still applies.** Every global constraint in `docs/plans/2026-12-15-portals-1-foundation.md` holds, including:
  - CLAUDE.md rules 1–10
  - en, ms and zh-Hans in every locale file
  - Conventional Commits that end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`, and never `--no-verify`
  - the gate `pnpm lint && pnpm typecheck && pnpm test`, plus `pnpm build` after dependency or config changes, and `pnpm test:e2e` after flow changes
- **Environment.** Work only in the `C:\gp\web` worktree. The `#` in the original folder path breaks Vite. Run `export PATH=/c/gp/bin:$PATH` (the pnpm shim) first.
- **Mock data.** Mock company ids stay `company-a` "Acme Sdn Bhd" and `company-b` "Beta Trading". `companyadmin@example.com` is CompanyAdmin of both, and `superadmin@example.com` is an AppUser of `company-a`.
- **API calls.** Use the generated functions in `src/api/generated/endpoints/company-administration/company-administration.ts`:
  - companies and apps: `listCompanyApps`
  - members: `listCompanyMembers`, `addCompanyMember`, `getCompanyMember`, `disableCompanyMember`, `enableCompanyMember`
  - grants: `grantMemberApp`, `revokeMemberApp`
  - devices: `listCompanyDevices`, `approveCompanyDevice`, `rejectCompanyDevice`, `disableCompanyDevice`, `enableCompanyDevice`

  `rejectCompanyDevice` and `disableCompanyDevice` take the body `{ reason }` (`ChangeDeviceStatusRequest`) as their fourth argument. Numeric fields typed `number | string` are coerced: by `toCursorPage` for pages, and by `z.coerce.number()` in the feature's boundary schema for other fields.

- **API rules the UI must respect.** They are from `greenplus-app-api/docs/modules/cloud-verify.md` and the CloudVerify endpoints:
  - **Members.** A company admin may add only `AppUser` members. Adding, disabling or enabling a `CompanyAdmin` returns 403 `cloudverify.company_admin_requires_admin`, and disabling yourself returns 409 `cloudverify.cannot_disable_self`. An existing member gives 409 `cloudverify.already_member`. Disabling a member needs `{ reason }`; enabling doesn't.
  - **Grants.**
    - A grant replaces any earlier grant of the same app, and a new grant takes a seat.
    - A module the company didn't buy gives 400 `cloudverify.module_not_subscribed`.
    - When `seatsUsed >= maxUsers`, a new grant (not a replacement) gives 409 `cloudverify.seat_limit_reached`. `maxUsers: null` means unlimited.
    - Revoking a grant that doesn't exist gives 404 `cloudverify.access_not_found`.
  - **Devices.**
    - The list is the newest 200, filtered by `status` (`Pending`, `Approved`, `Rejected`, `Disabled`).
    - Reject and disable need `{ reason }` (400 `validation.failed` without one).
    - Reject works only on `Pending` (409 `cloudverify.device_not_pending`). Approve and enable work from any status.
    - `{deviceId}` is the record's `id` from the list.
  - **Access.** Anyone who isn't an active CompanyAdmin of an active company, and doesn't hold the global permission, gets 403 `cloudverify.not_company_admin`.
- **Error messages.** Show them with `getErrorMessage`. The API's `detail` is already localized. No client translations of `cloudverify.*` codes are needed.
- **Filters in the URL.** Members `?memberType=&status=&sort=` and devices `?status=` go in the URL through `useUrlState` (rule 3). The devices filter defaults to `Pending`.

## Review Focus

1. **A company admin acting on another company admin, or on themself.** The Disable and Enable actions are hidden for `CompanyAdmin` members and for the user's own membership. If the API still refuses, the message shows and nothing changes. Task 6, `disable is not offered for a company admin or for yourself`.
2. **The seat limit on a new grant.** The 409 message shows inside the grant dialog, and the dialog keeps the chosen modules and date. Task 6, `seat limit keeps the dialog and the choices`.
3. **Switching company on a member page.** `/c/company-a/members/<id>` goes to `/c/company-b`, the home, never to a member id of another company. Task 6, `switching company on a member page goes to the new company's home`.
4. **The device list at the 200 cap.** A note says only the newest 200 are shown, so nobody assumes the queue is complete. Task 4, `shows the cap note at 200 devices`.
5. **One device action updates every view.** Approving a device on a member's Devices tab also updates the device queue and the overview's pending count, because they share one cache key. Task 7, `approving from the member tab updates the queue`.

---

### Task 1: Feature generator emits cursor paging

**Files:**

- Modify in `plop/templates/feature/`: `list-page.tsx.hbs`, `api.ts.hbs`, `hook.ts.hbs`, `keys.ts.hbs`, `schemas.ts.hbs`, `types.ts.hbs`, `mock-handlers.ts.hbs`, `list-page.test.tsx.hbs`
- Modify: `docs/generators.md`, removing the note that the templates still page by offset
- Test: the generator round trip in Steps 3–4

**Interfaces:**

- **Generated list page:** uses `useCursorPagination()` and `CursorTable` with a `label`. The query sets `placeholderData: keepPreviousData`, and the list is wrapped in `QueryState` with `isEmpty={(page) => page.items.length === 0}`.
- **Generated API:** `list(params: CursorParams, signal?: AbortSignal): Promise<CursorPage<Entity>>` parses the body with the feature's Zod schema of `{ items, pageSize, nextCursor, previousCursor, totalCount }`, then calls `toCursorPage`.
- **Generated mock:** answers through `cursorPage(records, url)` from `src/mocks/cursor.ts`.

- [ ] **Step 1: Update the template test** (`list-page.test.tsx.hbs`): `renders the first page` (12 records, page size 10), `Next shows the remaining rows` (asserts the 11th record's name) and `Previous returns to the first page`.
- [ ] **Step 2: Switch every listed template to the cursor stack.** Remove `usePagination`, `page` and `total` from all of them.
- [ ] **Step 3: Generate a throwaway feature.** Run `pnpm gen feature widgets widget y`, then `pnpm lint && pnpm typecheck && pnpm test`. Expected: PASS, including the generated test.
- [ ] **Step 4: Remove the throwaway.** Run `git checkout -- . && git clean -fd -- src/features/widgets src/app/routes/widgets src/mocks/handlers/widgets.ts src/locales`, then `git status`. Expected: only the template and doc changes remain. Use `git clean` only with these paths.
- [ ] **Step 5: Run the gate and commit** with `feat(plop): generate cursor-paged feature lists`.

### Task 2: Company-admin mock API

**Files:**

- Create: `src/mocks/fixtures/company-admin.ts`, `src/mocks/handlers/company-admin.ts`, `src/mocks/handlers/company-admin.test.ts`
- Modify: `src/mocks/db.ts` (new collections, plus their reset in `resetMockDb`), `src/mocks/handlers.ts` (register the handlers before `// plop:handlers`)

**Interfaces:**

- `mockDb` gains:
  - `companyApps: MockCompanyApp[]`: the `CompanyAppResponse` fields plus `companyId`, without `seatsUsed`, which is computed from grants
  - `companyMembers: MockCompanyMember[]`: `id`, `companyId`, `userId`, `email`, `displayName`, `memberType`, `employeeCode`, `status`, `statusChangedAt`, `statusReason`, `createdAt`
  - `memberGrants: MockGrant[]`: `memberId`, `companyAppId`, `moduleIds`, `expiryDate`, `grantedAt`, `grantedBy`
  - `companyDevices: MockCompanyDevice[]`: the `CompanyDeviceListItemResponse` fields plus `companyId` and `statusReason`
- Fixtures for `company-a`:
  - **Apps:**
    - `WH` "Warehouse" (database `MAIN`), modules Receiving, Picking and Stocktake (Stocktake `isActive: false`), `maxUsers: 3`, `startDate: 2026-01-01`, `expiryDate: 2027-01-01`
    - `HR` "HR Mobile", modules Leave and Claims, `maxUsers: null`, no expiry
  - **Members:**
    - companyadmin (CompanyAdmin) and superadmin (AppUser)
    - 24 generated AppUsers, `user01@acme.test`…`user24@acme.test`, with names "User 01"…"User 24" and employee codes `E001`…`E024`
    - `user24` is `Disabled` with the reason "Left the company"
    - `createdAt` values are fixed and one day apart
  - **Grants:** superadmin, user01 and user02 have `WH` (3 of 3 seats), and user03 has `HR`.
  - **Devices:** 4 `Pending` (user01 ×2, user05, user06), 3 `Approved` (superadmin, user01, user02), 1 `Rejected` (user07) and 1 `Disabled` (user08). user01 therefore has three devices.
- Fixtures for `company-b`: one app (`WH`, `maxUsers: 10`), companyadmin plus 2 AppUsers, and 1 `Pending` device.
- `requireCompanyActor(session, companyId, write: boolean): Response | null` lets through two kinds of caller:
  - an active CompanyAdmin of an existing company
  - a user with `cloudverify.company.view` for reads, or `cloudverify.member.manage` for writes

  Anyone else gets 403 `cloudverify.not_company_admin`.

- **Handlers:** every route in "API rules the UI must respect", with those exact status codes and error codes.
  - Members list oldest first; `sort=-createdAt` reverses the order. The `memberType` and `status` filters apply, and paging uses `cursorPage`.
  - Adding a member creates a member only, not a login.
  - Devices list newest `requestedAt` first, capped at 200.

- [ ] **Step 1: Write the failing tests** in `company-admin.test.ts`. They call the handlers through `fetch(apiUrl(...))` with a seeded session:
  - `companyadmin lists company-a members, oldest first, 26 in total`
  - `memberType=CompanyAdmin returns one`
  - `staff gets 403 cloudverify.not_company_admin`
  - `adding a CompanyAdmin is 403 company_admin_requires_admin`
  - `adding an existing email is 409 already_member`
  - `disabling yourself is 409 cannot_disable_self`
  - `a fourth WH grant is 409 seat_limit_reached and replacing an existing grant is not`
  - `granting an unknown module is 400 module_not_subscribed`
  - `reject without a reason is 400 with errors.Reason`
  - `rejecting an approved device is 409 device_not_pending`
  - `devices status=Pending returns 4, newest first`
- [ ] **Step 2: Run them.** `pnpm vitest run src/mocks/handlers/company-admin.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** the fixtures, the db collections and the handlers.
- [ ] **Step 4: Run `pnpm vitest run src/mocks`, then the gate.** Expected: PASS.
- [ ] **Step 5: Commit** with `test(mocks): mock the company admin endpoints`.

### Task 3: Subscribed apps page

**Files:**

- Create: `src/features/company-devices/`, in the feature layout of docs/architecture.md:
  - `api/company-apps.ts`, `schemas/company-app.ts`, `types/`
  - `components/company-apps-page.tsx`
  - `hooks/use-company-apps.ts`
  - `index.ts`
  - a `companyDevices` locale namespace in en, ms and zh-Hans, registered at the plop anchors
- Create: `src/app/routes/company/apps.tsx`
- Modify: `src/config/paths.ts` (`paths.company.apps`), `src/app/router.tsx` (under the `/c/:companyId` children), `src/app/navigation.ts` (`companyNavigation` gains "Apps")
- Test: `src/features/company-devices/components/company-apps-page.test.tsx`

**Interfaces:**

- `paths.company.apps(companyId)` → `/c/:companyId/apps`.
- `companyAppsQueryOptions(companyId: string)` has the key `['company', companyId, 'apps']` and returns `CompanyApp[]`, parsed with Zod. Each item has:
  - `id`, `appCode`, `appName`, `databaseCode`
  - `startDate`, `expiryDate: string | null`
  - `seatsUsed: number`, `maxUsers: number | null`
  - `status: 'Active' | 'Disabled'`, `statusReason: string | null`
  - `modules: { id, code, name, isActive }[]`
- `useCompanyApps(companyId)` = `useQuery(companyAppsQueryOptions(companyId))`.
- `CompanyAppsPage()`:
  - `PageHeader` "Apps", then a `DataTable`. It is not a CursorTable, because the list is short and not paged.
  - Columns:
    - app: name and code
    - database
    - valid from
    - expires: "No end date" when null
    - seats: `3 / 3`, or `2 / Unlimited`
    - status: `StatusBadge` with Active→success and Disabled→danger, and the `statusReason` in `title`
    - modules: the active module names, joined
- Exports: `CompanyAppsPage`, `companyAppsQueryOptions`, `useCompanyApps` and the `CompanyApp` type.

- [ ] **Step 1: Write the failing tests:** `lists Warehouse with 3 / 3 seats and Receiving, Picking`, `shows Unlimited and No end date for HR Mobile`, and `the sidebar has an Apps link for the company`.
- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Implement** the feature, route, path and nav entry, with an icon alias from the icons barrel (docs/rules/icons.md).
- [ ] **Step 4: Run the gate.** Expected: PASS.
- [ ] **Step 5: Commit** with `feat(company): list the company's subscribed apps`.

### Task 4: Device approval queue

**Files:**

- Create in `src/features/company-devices/`:
  - `api/company-devices.ts`
  - `components/devices-page.tsx`, `components/device-actions.tsx`, `components/device-status-badge.tsx`
  - `hooks/use-pending-device-count.ts`
- Create: `src/app/routes/company/devices.tsx`
- Modify: `paths.company.devices`, the router, `companyNavigation` ("Devices", placed before "Apps"), the `companyDevices` locales
- Test: `components/devices-page.test.tsx`, `components/device-actions.test.tsx`

**Interfaces:**

- `paths.company.devices(companyId, status?: DeviceStatus)` → `/c/:companyId/devices`. It adds `?status=` only when `status` is not `Pending`.
- `companyDevicesQueryKey(companyId)` = `['company', companyId, 'devices']`.
- `companyDevicesQueryOptions(companyId, status?: DeviceStatus)` has the key `[...companyDevicesQueryKey(companyId), status ?? 'all']` and returns `CompanyDevice[]`. `status` is optional because Task 7 reads every status.
- `usePendingDeviceCount(companyId)` returns `{ count: number | undefined, query }`. It uses the `Pending` list.
- `useDeviceAction(companyId)` returns `{ approve(device), reject(device, reason), disable(device, reason), enable(device) }`.
  - Each one invalidates `companyDevicesQueryKey(companyId)`, so every device list for the company refreshes.
  - Reject and disable send `{ reason }`.
- `DeviceActions({ device, companyId })` shows the action buttons that fit the device's status:
  - Pending: Approve, Reject
  - Approved: Disable
  - Rejected: Approve
  - Disabled: Enable, Approve

  Reject and Disable open `ReasonDialog`. Approve and Enable run straight away and confirm with `notify.success`.

- `DeviceStatusBadge({ status })`: Pending→warning, Approved→success, Rejected→danger, Disabled→neutral.
- `DevicesPage()`:
  - A status select holds the 4 statuses. It is stored in `?status=` and defaults to `Pending`.
  - Below it is a `DataTable` with these columns:
    - member: name and email
    - device: name, model and platform
    - requested: `formatRelative`
    - last seen
    - status
    - actions
  - The Pending empty state reads "No devices are waiting for approval."
  - With exactly 200 rows, a muted note reads "Showing the 200 most recent devices."
  - Task 6 turns the member name into a link.
- Exports: `DevicesPage`, `DeviceActions`, `DeviceStatusBadge`, `DeviceCapNote`, `companyDevicesQueryOptions`, `companyDevicesQueryKey`, `usePendingDeviceCount`, and the `CompanyDevice` and `DeviceStatus` types.

- [ ] **Step 1: Write the failing tests:**
  - `lists the 4 pending devices by default`
  - `the status filter shows approved devices and keeps ?status=Approved`
  - `approve removes the device from the pending list and shows a success toast`
  - `reject asks for a reason and sends it`
  - `a refused reject shows the message and keeps the dialog open` (use `server.use` for a 409 `cloudverify.device_not_pending`)
  - `shows the cap note at 200 devices` (use `server.use` to return 200 rows) **(Review Focus 4)**
- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run the gate.** Expected: PASS.
- [ ] **Step 5: Commit** with `feat(company): approve and manage members' devices`.

### Task 5: Members list and adding a member

**Files:**

- Create: `src/features/company-members/`:
  - `api/members.ts`, `schemas/`, `types/`
  - `components/members-page.tsx`, `components/add-member-dialog.tsx`, `components/member-status-badge.tsx`
  - `hooks/use-member-count.ts`
  - `index.ts`
  - a `companyMembers` locale namespace in en, ms and zh-Hans, registered at the anchors
- Create: `src/app/routes/company/members.tsx`
- Modify: `paths.company.members`, the router, and `companyNavigation`, whose order becomes Overview, Members, Devices, Apps
- Test: `components/members-page.test.tsx`, `components/add-member-dialog.test.tsx`

**Interfaces:**

- `paths.company.members(companyId)` → `/c/:companyId/members`.
- `membersQueryKey(companyId)` = `['company', companyId, 'members']`.
- `membersQueryOptions(companyId, params: CursorParams & { memberType?: MemberType; status?: 'Active' | 'Disabled' })` has the key `[...membersQueryKey(companyId), 'list', params]` and returns `CursorPage<CompanyMember>`.
- `useMemberCount(companyId)` returns `{ count: number | undefined, query }`. It is `totalCount` from `membersQueryOptions(companyId, { pageSize: 10, includeTotalCount: true })`.
- `useAddMember(companyId)` posts `addCompanyMember` with `memberType: 'AppUser'`, then invalidates `membersQueryKey(companyId)`. It returns the created `{ id }`.
- `MembersPage()`:
  - `PageHeader` "Members", with an "Add member" action.
  - Filters for type (All / Company admin / App user) and status (All / Active / Disabled), plus a sort select (Oldest first `createdAt` / Newest first `-createdAt`), all in the URL.
  - A filter change calls `pagination.reset()`.
  - Below them, a `CursorTable` with these columns:
    - name
    - email
    - employee code
    - type
    - status (`MemberStatusBadge`)
    - added (`formatDate`)
- `AddMemberDialog`:
  - Fields: email (required, valid), display name (required, up to 100), employee code (optional, up to 50). There is no type field.
  - Its description reads "The member is added as an app user. If they have no GreenPlus login yet, they get an email to set a password."
  - On 201: close and call `notify.success`. Task 6 makes it open the new member.
  - On 409 or 400: show the message or map the field errors (`applyServerErrors`), and stay open.
- Exports: `MembersPage`, `membersQueryKey`, `membersQueryOptions`, `useMemberCount` and the `CompanyMember` type.

- [ ] **Step 1: Write the failing tests:**
  - `shows 10 members and 26 total, oldest first`
  - `Next shows the next page`
  - `the Disabled status filter shows User 24 and is kept in the URL`
  - `changing a filter returns to the first page`
  - `adding a member closes the dialog and the list refetches`
  - `adding an existing email shows the already-member message and keeps the dialog`
  - `the add form validates email and name`
- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run the gate.** Expected: PASS.
- [ ] **Step 5: Commit** with `feat(company): list members and add app users`.

### Task 6: Member page, disable/enable and app grants

**Files:**

- Create in `src/features/company-members/`: `api/member.ts`, `components/member-page.tsx`, `components/member-apps-tab.tsx`, `components/grant-app-dialog.tsx`
- Create: `src/app/routes/company/member.tsx`
- Modify:
  - `paths.company.member`
  - the router
  - the name links in `members-page.tsx` and in `company-devices`' `devices-page.tsx` (through `paths.company.member`)
  - `add-member-dialog.tsx`, which now navigates to the new member
- Test: `components/member-page.test.tsx`, `components/grant-app-dialog.test.tsx`, and one case in `src/app/router.test.tsx`

**Interfaces:**

- `paths.company.member(companyId, memberId)` → `/c/:companyId/members/:memberId`.
- `memberQueryOptions(companyId, memberId)` has the key `[...membersQueryKey(companyId), 'detail', memberId]` and returns `CompanyMemberDetail`. That is the `CompanyMemberResponse` shape, whose `apps` items have `{ companyAppId, appCode, expiryDate, grantedAt, modules }`.
- `useMemberStatus(companyId, memberId)` returns `{ disable(reason), enable() }`. Both invalidate `membersQueryKey(companyId)`.
- `useGrant(companyId, memberId)` returns `{ grant(companyAppId, moduleIds: string[], expiryDate: string | null), revoke(companyAppId) }`. Both invalidate `membersQueryKey(companyId)` and `['company', companyId, 'apps']`, because seats change.
- `MemberPage()`:
  - `PageHeader` with the display name, falling back to the email.
  - `DetailList` showing email, employee code, type, status, the status reason with when it changed, and added.
  - A header action:
    - Disable opens a `ReasonDialog` titled "Disable member".
    - Enable runs straight away.
    - Neither appears for a `CompanyAdmin` member, or for the user's own membership (the member's `userId` equals `useAuth().user.id`).
  - `EntityTabs` with `resetListParams`, holding Apps (this task) and Devices (Task 7).
  - A 404 shows `NotFoundState`, linking back to Members.
- `MemberAppsTab`:
  - Shows each subscription from `useCompanyApps` (from `@/features/company-devices`), merged with the member's grant for it.
  - Each row shows granted or not granted, the granted modules and the expiry.
  - "Grant" or "Edit access" opens `GrantAppDialog`. "Remove access" goes through `useConfirm`, then `revoke`.
  - A disabled subscription shows its badge and no actions.
- `GrantAppDialog({ app, current })`:
  - Checkboxes for the app's active modules only, preselected from the current grant. At least one is required.
  - An optional expiry `DatePicker`. The date can't be in the past or after the subscription's `expiryDate`.
  - The seat line reads "2 of 3 seats used". With no current grant, it adds "Granting takes a seat".
  - On 409 or 400: the message shows and the dialog stays open with the choices kept.
- The company switcher already falls back to the new company's home for routes with a param other than `companyId`. The router test pins that.

- [ ] **Step 1: Write the failing tests:**
  - `shows the member's details and Warehouse granted with Receiving, Picking` (for superadmin's membership)
  - `disable asks for a reason, then shows Disabled with the reason`
  - `disable is not offered for a company admin or for yourself` **(Review Focus 1)**
  - `granting HR Mobile with Leave saves and shows it granted`
  - `seat limit keeps the dialog and the choices` (grant WH to User 04 while 3 of 3 are used) **(Review Focus 2)**
  - `remove access asks first and frees the seat` (the Apps page then shows `2 / 3`)
  - `an unknown member shows not found with a link to Members`
  - `switching company on a member page goes to the new company's home` (in `router.test.tsx`) **(Review Focus 3)**
- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run the gate.** Expected: PASS.
- [ ] **Step 5: Commit** with `feat(company): manage a member's status and app access`.

### Task 7: Member devices tab

**Files:**

- Create: `src/features/company-members/components/member-devices-tab.tsx`
- Modify: `member-page.tsx` (add the tab)
- Test: `components/member-devices-tab.test.tsx`

**Interfaces:**

- Consumes from `@/features/company-devices`: `companyDevicesQueryOptions(companyId)` (every status), `DeviceActions`, `DeviceStatusBadge` and `DeviceCapNote`.
- `MemberDevicesTab({ companyId, memberId })`:
  - Filters the company list client-side on `device.memberId === memberId`, because the API has no per-member endpoint.
  - Columns: device, requested, last seen, status, actions.
  - Empty state: "This member has no devices yet."
  - When the company list holds 200 rows, it shows `DeviceCapNote`.

- [ ] **Step 1: Write the failing tests:**
  - `shows User 01's three devices with their statuses`
  - `approving from the member tab updates the queue`. It renders a router with both `/c/company-a/members/<user01>` and `/c/company-a/devices`, approves on the tab, navigates to the queue, and asserts the device has left the Pending list. **(Review Focus 5)**
- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run the gate.** Expected: PASS.
- [ ] **Step 5: Commit** with `feat(company): show and act on a member's devices`.

### Task 8: Company overview

**Files:**

- Modify: `src/app/routes/company/overview.tsx`. It replaces plan 1's "coming soon" `EmptyState`, composing the two features' hooks with no feature-to-feature import.
- Modify: locales. Remove `companyOverview.comingSoon` from all three, and add the overview copy to `common` (`companyOverview.*`).
- Test: `src/app/routes/company/overview.test.tsx`

**Interfaces:**

- Consumes:
  - `useMemberCount` (`@/features/company-members`)
  - `usePendingDeviceCount` and `useCompanyApps` (`@/features/company-devices`)
  - `useAdministeredCompanies` (`@/features/auth`), for the name
- The page:
  - `PageHeader` with the company name.
  - Three `StatCard`s, each linking to its page:
    - Members → Members
    - Pending devices → Devices
    - Apps → Apps
  - A compact apps summary: name, seats and expiry, with an "Expires in N days" warning badge when the expiry is within 30 days.
  - Each card loads and fails on its own. A failed count shows "—" and a "Try again" button, and the other cards still render.

- [ ] **Step 1: Write the failing tests:**
  - `shows 26 members, 4 pending devices and 2 apps for Acme`
  - `the cards link to Members, Devices and Apps`
  - `a failing member count shows a dash and Try again while the others load`
  - `warns when an app expires within 30 days` (use `vi.setSystemTime` and `server.use` for an expiry 10 days ahead)
- [ ] **Step 2: Run them.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run the gate.** Expected: PASS.
- [ ] **Step 5: Commit** with `feat(company): fill the company overview`.

### Task 9: E2E and docs

**Files:**

- Create: `e2e/company-portal.spec.ts`
- Modify: `e2e/a11y.spec.ts`, adding `/c/company-a/members`, a member page, `/c/company-a/devices` and `/c/company-a/apps`
- Modify the docs:
  - `docs/portals.md`: the company portal's pages, and what a company admin can and cannot do
  - `docs/routing.md`: the new routes
  - `docs/specs/2026-12-15-portals-design.md`: mark Delivery step 2 done

**Interfaces:** none new.

- [ ] **Step 1: Write the E2E journeys** as companyadmin, through the `e2e/fixtures.ts` sign-in helper:
  - `approve a pending device from the queue`
  - `reject a device with a reason`
  - `add an app user and land on their page`
  - `grant HR Mobile to a member and remove it again`
  - `disable and re-enable a member`
  - `the overview counts link to their pages`
- [ ] **Step 2: Run `pnpm build && pnpm test:e2e`.** Expected: PASS, with no axe violations on the new pages.
- [ ] **Step 3: Write the docs.**
- [ ] **Step 4: Run the full gate.** Expected: PASS.
- [ ] **Step 5: Commit** with `docs: document the company portal and cover it end to end`.

## What comes next

Plan 3 is the console: companies, users and roles, catalogue and service clients, and audit, deliveries and files. Each goes into `consoleNavigation` through the cursor-paged generator from Task 1. The console's company detail page can reuse `DeviceStatusBadge`, `DeviceActions` and the member components through the features' indexes.
