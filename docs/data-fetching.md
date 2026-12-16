# Data fetching

## HTTP client (`@/core/api`)

There is **one** Axios instance: `http`. Hand-written services and Orval-generated hooks (docs/api-codegen.md) both use it, so every call gets the same behaviour. Never import `axios` directly (ESLint enforces this).

```ts
import { http } from '@/core/api';

export async function getMyAccess(signal?: AbortSignal) {
  const { data } = await http.get<unknown>('/cloud-verify/me/access', { signal }); // TanStack Query passes `signal` for cancellation
  return myAccessSchema.parse(data); // validate at the boundary (Zod)
}
```

Pass paths relative to the API base (`/auth/me`, not `/api/v1/auth/me`: `VITE_API_BASE_URL` carries the `/api/v1`). `http` sets `allowAbsoluteUrls: false`, so an absolute or `//host` URL is appended to the base instead of being called: the headers and credentials of this client never reach another origin.

| Interceptor       | What it does                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| ----------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Request           | Sets `Accept-Language` (current locale) and `X-Request-Id` (a UUID for tracing), logs at debug level, and lets the auth layer (`AuthProvider` registers its adapter when it mounts) add credentials                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| 401               | With the auth adapter registered (`AuthProvider` does it): calls the adapter's `refresh()` **once**, even for concurrent requests, then retries each request once. A 401 `auth.session_replaced` or `auth.session_not_active` (signed in elsewhere, or revoked) is never refreshed: `onSessionExpired(error)` runs at once (reason `replaced` or `expired`) and the request fails, also when it was the retry or the refresh itself. If the refresh is refused (a 401, 403 or other 4xx) or the adapter fails, the adapter's `onSessionExpired` runs (the session is cleared and the guards redirect to login). If the refresh fails for a transient reason (offline, timeout, cancelled, a 5xx, a 408 or a 429), the session is **kept** and the request fails with that error instead (with the usual connectivity toast unless the request is `silent`). Without a registered adapter, a 401 is logged and rejected like any other error. A request sent before the latest refresh finished is retried without refreshing again. |
| 403               | Code `auth.step_up_required` (a sensitive action): the request is held while the step-up dialog asks the user to prove their identity (one dialog for every request that needs it), then retried once. Cancelled, it fails with the original 403 and no toast. Never for `/auth/step-up` itself or a retried request. Any other 403 shows a "no permission" toast (by status: the API's codes vary, `http.403`, `cloudverify.not_company_admin`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| Offline / timeout | Shows a connectivity toast (de-duplicated)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| Every failure     | Rejects with an `AppError` `{ code, message, status, details?, requestId?, userMessage? }` and logs it with the request id. `userMessage` is the server's own message, set for 4xx responses only: a 5xx body is technical text and stays in `message` (logs)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |

Per-request flags: `{ skipAuthRefresh: true }` (for the login, logout and refresh calls of the auth layer) and `{ silent: true }` (no global toast; it does not silence logging).

Requests time out after `HTTP_TIMEOUT_MS` (30 s, `src/config/constants.ts`) with code `TIMEOUT`; pass `{ timeout }` to change it for one call. Cancelling through an `AbortSignal` rejects with code `CANCELLED` and is not logged.

**Logged URLs carry no query string or fragment:** queries often hold tokens or personal data (`?token=…`), so the interceptor logs `/lookup`, never `/lookup?token=…`. It does not log request `params`, headers or bodies either. Still keep secrets out of URLs: browsers, proxies and servers record them.

**Errors for users:** `getErrorMessage(error)` returns a translated message. Add `errors:codes.<YOUR_CODE>` to the locale files to translate backend-specific error codes; server codes must be UPPER_SNAKE_CASE, any other code is never used as a translation key.

**Cross-origin APIs:** `X-Request-Id` is a custom header, so browsers send a CORS preflight. The backend must allow it (`Access-Control-Allow-Headers: X-Request-Id, Accept-Language, Content-Type`) and may expose `X-Request-Id` in its responses. The same-origin `/api` proxy of the Docker setup (the production image and `docker compose up`, configured with `API_PROXY_TARGET`: docs/docker.md) avoids all of this.

## Server state with TanStack Query

All API data goes through TanStack Query. The client (`src/core/api/query-client.ts`) sets:

| Setting                | Value                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `staleTime`            | 30 s (`QUERY_STALE_TIME_MS`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| Query retries          | 1, but none for 4xx responses and none for a cancelled request                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| Mutation retries       | 0                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `refetchOnWindowFocus` | off. It is a default of the `queryClient` export: change it in `src/core/api/query-client.ts`, or build your own client with `createQueryClient({ refetchOnWindowFocus: true })`; a single query can also set the option itself                                                                                                                                                                                                                                                                                                                                                                                   |
| Failed query           | Logged. An error that came from `http` is logged by the HTTP interceptor with the request id (a warning for 4xx, an error for network errors, timeouts and 5xx). Any other failure is logged by the query cache as `Query failed`, with the query key: as an **error** when what was thrown is not an `AppError` (a `TypeError`, a `ZodError`, a raw Axios error: unexpected, so production sees it), as a warning for an `AppError` thrown by your own code. A cancelled request is neither logged nor retried. `meta: { silent: true }` skips the query-cache log only, so it does not silence the interceptor. |
| Failed mutation        | Logged the same way (`Mutation failed`), **and toasted**; a cancelled mutation is neither. `meta: { silent: true }` skips the toast only: add it when you handle the error yourself, e.g. when mapping field errors with `applyServerErrors`. The failure is still logged, and the interceptor still toasts a 403, an offline or a timeout error (the request flag `{ silent: true }` skips that toast, see above).                                                                                                                                                                                               |
| Errors                 | Typed as `AppError` everywhere (`Register.defaultError`). That is only a type: the caches normalise whatever was thrown with `toAppError` before they classify, log or toast it. Services built on `http` already throw an `AppError`; in any other `queryFn` or `mutationFn`, throw `toAppError(error)` so that your own `onError` handlers and `error` values match the type.                                                                                                                                                                                                                                   |

React Query Devtools appear in development only (bottom-left button); they are not part of the production bundle.

### Query keys: one per list, owned by the feature

```ts
// src/features/account/api/sessions.ts
export const sessionsQueryKey = ['account', 'sessions'] as const;

export function sessionsQueryOptions(params: CursorParams) {
  return queryOptions({
    queryKey: [...sessionsQueryKey, params],
    queryFn: async ({ signal }) => toCursorPage(await listSessions(params, undefined, signal)),
    placeholderData: keepPreviousData, // the previous page stays on screen while the next one loads
  });
}
```

A feature's keys start with its own prefix (`['account', …]`, `['me', 'companies']`), and the query options live next to them in the feature's `api/` folder. Invalidate broadly after mutations: revoking a session invalidates `sessionsQueryKey`, which every page of the list starts with (`onSettled`, so a refused revoke refetches too). A cursor-paged list has one more case: a link with a stale or foreign `?cursor=` or `?sort=` makes the API answer 400 (`pagination.invalid_cursor`, `pagination.invalid_sort`, `pagination.cursor_mismatch`), and "Try again" would repeat it. When the list has no data and the query failed, show `ListErrorState` (`@/components/feedback`) with `onClear={pagination.clear}`: it adds **Back to the first page**, and `clear()` drops the cursor and the sort and keeps the page size. A failed refetch with data on screen keeps the data. `reset()` is the other call: it drops only the cursor, for filter changes. Through `QueryState`: `error={(error, retry) => <ListErrorState error={error} onRetry={retry} onClear={pagination.clear} />}`.

The account area (`src/features/account/api/`) shows the pattern for cursor lists (`sessions.ts`), a list whose changes need a step-up (`mfa.ts`) and an ETag-guarded read and update (`profile.ts`).

### Reads that need an ETag

The generated client's mutator returns only the body, so it drops the response headers. A detail read whose update needs `If-Match` therefore calls `http.get` in a feature query function, validates the body with Zod, and returns `{ data, etag }` with `etagOf(response.headers)`. The update sends `withIfMatch(etag)` through `http.put` and writes the response (and its new ETag) back with `queryClient.setQueryData`. See `src/features/account/api/profile.ts` (query key `['account', 'profile']`).

### The console's calls

The staff console calls the generated client (`src/api/generated`), one function per operation, named after its `operationId` in camelCase.

- **Conditional updates.** A detail read keeps the ETag (as above). The update passes `withIfMatch(etag)` as the generated function's `options` argument, then invalidates the detail query; the refetch brings the new ETag. A 412 shows the stale copy with **Reload**.
- **Idempotent creates.** `createCompany` and `addCompanyDatabase` send `{ headers: { 'Idempotency-Key': key } }`, with the key from `newIdempotencyKey()` made when the dialog opens. A retry whose outcome is unknown (5xx, network, timeout) keeps the key. After a definite 4xx refusal the dialog makes a fresh key, because the refused request created nothing and a changed body under the old key would be refused as a key reuse. The dialog cannot close while the request is pending, so a second submit cannot start a second create.
- **Numbers.** A field typed `number | string` in the spec is coerced with `z.coerce.number()` in the boundary schema.
- **Query keys.** Every console key starts with `'console'`: `['console', '<area>', …]`.
- **Date filters.** The URL keeps `yyyy-MM-dd`; the request sends the UTC instants (`toISOString()`) that start and end that local day.

## Rendering async state: `QueryState`

Every async view handles loading, empty, error and success. `QueryState` does it for you:

```tsx
<QueryState
  query={companiesQuery}
  loading={<TableSkeleton rows={10} />}
  empty={<EmptyState title={t('companies:list.emptyTitle')} />}
  isEmpty={(data) => data.items.length === 0}
>
  {(data) => <CompaniesTable data={data.items} />}
</QueryState>
```

- **Minimal usage:** `<QueryState query={q}>{(data) => …}</QueryState>`. Every slot has a default:

  | Slot    | Default                                             |
  | ------- | --------------------------------------------------- |
  | loading | `PageLoader`                                        |
  | empty   | `EmptyState` (used for `null` and `[]`)             |
  | error   | `ErrorState` with **Try again** → `query.refetch()` |

- **No skeleton flash:** loading UI appears only after 200 ms (`SKELETON_DELAY_MS`), so fast responses never flash a skeleton.
- **Cached data wins:** if a background refetch fails while data is cached, the cached data stays on screen and the failure is logged: a warning for a 4xx, an error for network errors, timeouts and 5xx (in production the console shows errors only, and Sentry gets a breadcrumb for each warning).
- **Custom error slot:** pass `error={(err, retry) => …}` to take over the error view.
- **The query must be able to run:** a disabled query (`enabled: false`) or a first load paused while offline stays `pending`, so `QueryState` shows its loader until it runs. Render something else until it is enabled.
- **A custom loader is already delayed:** `QueryState` waits 200 ms before it renders `loading`, so give a `PageLoader` `delayMs={0}` (its own default would add another 200 ms).

## Suspense style: `AsyncBoundary`

For `useSuspenseQuery` (or lazy components), wrap the subtree once:

```tsx
<AsyncBoundary loading={<DetailSkeleton />}>
  <CompanyDetails id={id} /> {/* calls useSuspenseQuery inside */}
</AsyncBoundary>
```

`AsyncBoundary` combines `Suspense`, an error boundary and TanStack Query's `QueryErrorResetBoundary`, so **Try again** also refetches the failed queries. Use `resetKeys={[id]}` to clear the error automatically when the input changes.

The `Suspense` fallback waits `SUSPENSE_FALLBACK_DELAY_MS` (350 ms) before it appears. That is longer than the 200 ms of `QueryState` because React holds a Suspense reveal for about 300 ms after the fallback mounts, so a shorter delay would still flash the loader on fast responses. A custom `loading` node is delayed the same way (pass `delayMs={0}` to a `PageLoader`), and `loading={null}` renders nothing while suspended.

## Exporting rows as CSV

`toCsv(rows)` (`@/lib/csv`) turns an array of rows into RFC 4180 text with CRLF line endings. A value with a comma, quote or line break is quoted (and its quotes doubled), and `null` and `undefined` become empty cells. A value that starts with `=`, `+`, `-`, `@`, a tab or a carriage return gets a leading quote so a spreadsheet does not evaluate it as a formula (CSV injection). Numbers are written as they are, so a negative number also gets the quote (`-5` becomes `'-5`). The console lists will use it behind the `consoleCsvExport` flag (`src/config/features.ts`): export the rows on screen, with translated column headings.
