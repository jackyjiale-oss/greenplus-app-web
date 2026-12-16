# Routing

React Router v8, in data mode (`createBrowserRouter`). The tree lives in `src/app/router.tsx`:

```
/ (RootLayout: document title, scroll restoration, navigation progress, focus; errorElement)
├── index → redirect to /select-company
├── company guest layout (RequirePortalGuest(company) + AuthLayout)
│   └── /login
├── console guest layout (RequirePortalGuest(console) + AuthLayout)
│   └── /console/login
├── public layout (AuthLayout, no guard)
│   ├── /forgot-password, /reset-password, /confirm-email
│   └── * → 404 with a link to /login (a path outside both portals)
├── /select-company (RequirePortalAuth + RequirePortal(company) + AuthLayout) → CompanyPicker
├── console shell, pathless (RequirePortalAuth + RequirePortal(console) + AppShell)
│   └── page group (element: PageBoundary = AsyncBoundary; errorElement: RouteError, inside the shell)
│       ├── /console → ConsoleHome
│       ├── /console/account
│       ├── /console/companies, /console/companies/:companyId (?tab=overview|server|databases|apps)
│       ├── /console/companies/:companyId/members, …/members/:memberId, …/devices?status=
│       ├── /console/catalogue/apps, /console/catalogue/apps/:appId (?tab=overview|modules|routes)
│       ├── /console/service-clients
│       ├── /console/users, /console/users/:userId
│       ├── /console/roles, /console/roles/:roleId
│       ├── /console/audit/trails, /console/audit/sign-ins
│       ├── /console/deliveries
│       ├── /console/files
│       ├── (plop:routes: generated pages)
│       └── /console/* → 404
└── /c/:companyId (RequirePortalAuth + RequirePortal(company) + RequireCompanyMembership + AppShell
    │              with the CompanySwitcher in the header)
    └── page group (as in the console)
        ├── index → CompanyOverview
        ├── /c/:companyId/members (list, filters, add an app user)
        ├── /c/:companyId/members/:memberId (details, Disable/Enable; Apps and Devices tabs)
        ├── /c/:companyId/devices?status= (the device queue; Pending by default)
        ├── /c/:companyId/apps
        ├── /c/:companyId/account
        └── * → 404
```

A guard that turns the user away (`RequirePortal`: No access, or a failed companies check; `RequireCompanyMembership`: a company that is not theirs) shows a page of its own in place of the shell, in `AuthLayout`: one `<main id="main-content">`, one h1, and Sign out (plus a link to the other portal or to `/select-company` where one applies). It never renders inside the shell, whose navigation belongs to a portal or company the user may not use.

The two portals never share a shell. Each `AppShell` gets its portal's navigation (`consoleNavigation`, or `companyNavigation(companyId)` in `src/app/navigation.ts`), its home (where the sidebar logo leads) and its user-menu targets (the Account page, and the login page that Sign out lands on). The company shell stays mounted when only `:companyId` changes. The `CompanySwitcher` (hidden for a user with one company) keeps the page: `/c/a/account` becomes `/c/b/account`. A page that belongs to the old company (a route with a parameter besides `companyId`, or the 404) goes to the new company's overview instead.

## Paths: never hard-code a URL

```tsx
import { paths } from '@/config/paths';

<Link to={paths.company.account(companyId)} />;
navigate(paths.company.login(location.pathname));
```

Each builder carries its `.pattern` (e.g. `/c/:companyId/account`), which only the router uses. The portals' paths are grouped: `paths.console.*` for the staff console, `paths.company.*` for the company admin portal and `paths.public.*` for the email-link pages. `paths.test.ts` checks that every builder matches its pattern.

### The console routes

Every route below is a thin module in `src/app/routes/console/` that wraps its feature in `<RequirePermission>`. The builders are `paths.console.*`, each id segment passed through `encodeURIComponent`.

| Builder                              | Path                                              | Permission                                       |
| ------------------------------------ | ------------------------------------------------- | ------------------------------------------------ |
| `companies()`                        | `/console/companies`                              | `cloudverify.company.view`                       |
| `company(companyId)`                 | `/console/companies/:companyId`                   | same                                             |
| `companyMembers(companyId)`          | `/console/companies/:companyId/members`           | same to read, `cloudverify.member.manage` to act |
| `companyMember(companyId, memberId)` | `/console/companies/:companyId/members/:memberId` | same                                             |
| `companyDevices(companyId, status?)` | `/console/companies/:companyId/devices`           | same; `?status=` only when it is not `Pending`   |
| `catalogueApps()`                    | `/console/catalogue/apps`                         | `cloudverify.company.view`                       |
| `catalogueApp(appId)`                | `/console/catalogue/apps/:appId`                  | same                                             |
| `serviceClients()`                   | `/console/service-clients`                        | `cloudverify.service_client.manage`              |
| `users()`, `user(userId)`            | `/console/users`, `/console/users/:userId`        | `auth.user.view`                                 |
| `roles()`, `role(roleId)`            | `/console/roles`, `/console/roles/:roleId`        | `auth.role.view`                                 |
| `auditTrails()`                      | `/console/audit/trails`                           | `audit.trails.view`                              |
| `signIns()`                          | `/console/audit/sign-ins`                         | `auth.audit.view`                                |
| `deliveries()`                       | `/console/deliveries`                             | `notifications.delivery.view`                    |
| `files()`                            | `/console/files`                                  | `files.files.view`                               |

The sidebar shows these in the order of `consoleNavigation` (Companies, App catalogue, Service clients, Users, Roles, Audit trail, Sign-in log, Deliveries, Files) and hides an entry the user lacks the permission for. A tab, a filter and a page's cursor live in the query string, so a link keeps them. A company's tab is `?tab=`, absent for Overview. The generator still writes `paths.<name>.list` and `src/app/routes/<name>/list.tsx`; the console areas above were written by hand because each needs the generated client, its own filters and mocks.

## Where to fetch data

Fetch in components, through TanStack Query (docs/data-fetching.md), not in route `loader`s. `createBrowserRouter` runs when `router.tsx` is imported, before the mock worker starts and before `AuthProvider` registers the HTTP auth adapter, so a loader's request would skip the mocks, the bearer token and the refresh flow.

## Adding a page

docs/portals.md has the portal-specific checklist (which path group, which layout, the nav entry and its permission). The mechanics:

The page generator (`pnpm gen page <name> <Title>`, docs/generators.md) does steps 1 to 3 for you, and writes the title into `common.json` for every locale. By hand:

1. Add a builder to `src/config/paths.ts`.
2. Create `src/app/routes/<name>.tsx` that exports `function Component()`, the lazy-route convention. Keep it thin and delegate to a feature.
3. Add the route under `// plop:routes` in `router.tsx` (the console shell's page group; a company page goes in the `/c/:companyId` group instead), with `lazy: () => import('./routes/<name>')` and `handle: titled((i18n) => i18n.t('…'))` for the translated tab title.
4. Optionally, add a sidebar entry to `consoleNavigation` (or `companyNavigation`) in `src/app/navigation.ts` (label key, icon, path, required permission). The console home lists the console entries as cards.

## Guards

| Guard                                               | Effect                                                                                                                              |
| --------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| `<RequirePortalAuth portal>` (`src/app`)            | `RequireAuth` with the portal's login page: signed-out users go to `/console/login?returnTo=…` or `/login?returnTo=…` and come back |
| `<RequirePortal portal>` (`src/app`)                | Lets in only users who may use the portal (docs/portals.md); anyone else sees "No access" with Sign out                             |
| `<RequirePortalGuest portal>` (`src/app`)           | On a portal's login page: sends a user who may use the portal to `returnTo` (inside that portal only) or the portal's home          |
| `<RequireCompanyMembership>` (`src/app`)            | Under `/c/:companyId`: the company must be one the user administers; otherwise the forbidden state with a link to `/select-company` |
| `<RequireAuth loginPath>` (`@/core/auth`)           | Signed-out users go to `loginPath(returnTo)` and come back after signing in                                                         |
| `<RequirePermission permission="auth.user.create">` | Renders the 403 state without the permission (its title is the page's h1)                                                           |

Guards wrap an `<Outlet />` by default, or take children. `returnTo` always goes through `safeReturnTo` before anyone navigates to it (docs/security.md); the login page does not navigate by itself, its portal's `<RequirePortalGuest>` does it once the session is set.

## Tab title, scroll and focus

`RootLayout` handles these for every page:

- **Title:** the deepest route with a `handle.title` sets the tab title to `<title> · <app name>`. The title is a function of the i18next instance, so it follows the language.
- **Scroll:** `<ScrollRestoration />` scrolls to the top on a new page and restores the position on back and forward.
- **Focus:** after a link click, a `navigate()` call or the back button to a different path, focus moves to the new page's `<main id="main-content">` (`AppShell` and `AuthLayout` both render it with `tabIndex={-1}`), so keyboard and screen reader users start at the content. The first load and redirects (`replace`) leave focus alone, which keeps "Skip to main content" the first Tab stop. A change that only touches the query string does not move focus.

## Loading and errors

- **Lazy chunks:** the first page load shows `PageLoader`; later navigations show a thin progress bar.
- **Suspense:** pages may call `useSuspenseQuery`. `PageBoundary` (`src/app/routes/page-boundary.tsx`), the element of the page group, wraps every page in an `AsyncBoundary` that resets on navigation.
- **Page errors:** a page that throws while it renders, or a `useSuspenseQuery` that fails, shows `ErrorState` (its title is the page's h1, because the failed page took its own with it) inside the shell with **Try again** (it resets the failed queries and renders the page again) and **Reload page**. The error clears when the user navigates to another page.
- **Router errors:** the page group's `errorElement` (`RouteError`) handles what only the router sees: a page chunk that fails to load, a thrown `Response` (a 404 renders the "not found" state) and a loader or action error. It is logged, and shows **Reload page**, which also fixes chunks that went stale after a deploy.

The boundary has to sit below the router's `errorElement`: the router wraps the subtree of a route that has an `errorElement` in its own boundary, which would otherwise catch page errors before `PageBoundary` could offer **Try again**.

## URL state

Put filters, search, sort, page and tab in the URL, not in component state (the other shared hooks are listed in docs/hooks.md):

- `useUrlState(shape)`: typed search params, with invalid values falling back to defaults. Define `shape` at module level, with one Zod schema per parameter (`z.coerce.number()` for numbers); `setState(update, { replace })` replaces the history entry by default.
- `usePagination()`: `?page=&pageSize=` ↔ DataTable pagination; call `resetPage()` when filters or search change.

A search box keeps its own text and writes `q` to the URL once typing pauses (`useDebouncedCallback`, `SEARCH_DEBOUNCE_MS`). Typing adds no history entries for two reasons: the debounce turns a burst of keystrokes into one write, and `setState` replaces the current entry by default. That one write also resets the page, in the same `setState` call, so `q` and the page can never be out of step. When the URL changes by other means (Back, Forward, a link), show the URL's value in the box. A list also has to cope with a page past the end (a stale link, or the last row of the last page was just deleted): move to the last page that exists, as `ItemsListPage` does.

Writes made in the same tick build on each other, even from different hook instances, so `setState({ q })` followed by `resetPage()` in one handler keeps both. Compute the whole update first and call `setState` once; a write made after an `await` in the same handler starts from the last rendered URL and can drop an earlier write.

## Unsaved changes

`useUnsavedChangesWarning(when)` asks for confirmation before the user leaves a page with unsaved changes: in-app navigation to another path shows a Leave / Stay dialog, and closing or reloading the tab shows the browser's own prompt. Changes that keep the same path (a tab in the query string) pass.

```tsx
useUnsavedChangesWarning(form.formState.isDirty);
```

After **Leave**, focus goes to the new page's main content, like any other navigation; **Stay** returns focus to the link that was clicked. (`ConfirmProvider` gives focus back to the element that opened a dialog only if nothing else has taken it meanwhile.) Signing out does not ask: it unmounts the page before any navigation, so unsaved changes are lost.

The guard blocks for as long as `when` is `true`, so a save that ends in a navigation has to turn it off first. The reference form does not use the snippet above: it passes `isDirty && !isSubmitting` and navigates from inside its submit handler, because `isSubmitting` has already rendered by then and the guard is off (the pattern is in docs/forms.md, "Server errors, submitting, and leaving with unsaved changes"). With a plain `isDirty`, set `when` to `false` after the save and navigate once that has rendered (from an effect or the next event): navigating in the same handler that clears it still sees the old value and opens the dialog.
