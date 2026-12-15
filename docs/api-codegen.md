# API code generation (Orval)

`pnpm codegen:api` reads the OpenAPI spec and writes typed clients to `src/api/generated/`:

| Output                     | Contents                                                                                                                                                                                                                    |
| -------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `endpoints/<tag>/<tag>.ts` | request functions, query hooks (`useGetItem`, `useListItems`, `…Suspense` variants, `get…QueryKey` helpers) and mutation hooks (`useCreateItem`, `useUpdateItem`, `useDeleteItem`)                                          |
| `model/`                   | TypeScript types for every schema                                                                                                                                                                                           |
| `zod/`                     | Zod schemas for every request and success response (parameters, bodies and 2xx responses). They are not applied automatically: call `ListItemsResponse.parse(data)` yourself where you want the contract checked at runtime |

- **Generated files are committed** and excluded from ESLint, Prettier, the design-token guard and test coverage. Never edit them by hand; change the spec and regenerate. The output is deterministic, so a clean `git status --porcelain -- src/api/generated` after `pnpm codegen:api` means the committed files are up to date. CI runs that check on every pull request (the `verify` job in `.github/workflows/ci.yml`). An Orval update changes the generated output, so the pull request that bumps Orval fails the check until you run `pnpm codegen:api` and commit the result.
- **The spec:** `openapi/openapi.json` is a copy of the greenplus-app-api snapshot (OpenAPI 3.1, every path under `/api/v1`). Refresh it with `pnpm api:sync`, which copies `../greenplus-app-api/tests/greenplus_app_api.IntegrationTests/Documentation/OpenApiSnapshotTests.OpenApi_document_matches_snapshot.verified.json` (or the file given by `--from <path>`), then run `pnpm codegen:api` and commit both. `openapi/strip-base-path.cjs` is an Orval input transformer that drops the leading `/api/v1` from every path, because `VITE_API_BASE_URL` (default `/api/v1`) already carries it: generated URLs are `/auth/me`, and `/.well-known/jwks.json` is unchanged. The snapshot types its numbers as `integer | string`, so generated number fields are `number | string`; coerce them where they are read.
- **Three settings in `orval.config.ts` matter:** `urlEncodeParameters: true` encodes path parameters like the hand-written client does; `override.query.useQuery` stays unset (with `useQuery: true`, Orval turns every POST, PATCH and DELETE into a query hook that sends the write as soon as the component mounts); and `override.operations` gives the auth endpoints their request options (below).

## Why the generated hooks behave like the rest of the app

Orval's **custom mutator** (`src/core/api/mutator.ts`) sends every generated call through the shared `http` instance. So generated calls get:

- the auth refresh on 401 (the auth operations opt out, see below)
- `X-Request-Id` and `Accept-Language`
- `AppError` normalisation and the 403 / offline toasts
- logging

**The auth endpoints are the exception.** The session layer (`src/core/auth/token-strategy.ts`) sends `login`, `verifyMfa`, `stepUp`, `logout` and the refresh call with `skipAuthRefresh: true, silent: true`, because a 401 from them is an answer (wrong password, no session), not an expired session to refresh. Orval does not know that, so `orval.config.ts` sets the same options on the generated `login`, `logout`, `refreshToken`, `verifyMfa` and `stepUp` (and `silent` on `getCurrentUser`) through `override.operations`, keyed by the API's operationIds (`Login`, `Logout`, `RefreshToken`, `VerifyMfa`, `StepUp`, `GetCurrentUser`). Without it, a refused password sent through `useLogin()` while signed in would refresh the session, retry, and then sign the user out.

- Sign in and out through `useAuth()`, not through the generated auth hooks.
- A new auth operation needs the same `override.operations` entry under its operationId.
- Any single call can set the options itself: `request: { skipAuthRefresh: true, silent: true }` (hooks) or the second argument of a generated function. They are merged key by key: a key you pass wins, and the others keep the values from `orval.config.ts`.

`src/api/generated-client.test.tsx` proves the headers, the `AppError` normalisation, the path encoding, that a mutation sends nothing until it is called and that a refused login keeps the session.

```tsx
import { useListMyCompanies } from '@/api/generated/endpoints/cloud-verification/cloud-verification';

const { data } = useListMyCompanies();

// A failed mutation toasts through the global handler. Pass `meta: { silent: true }` to handle it yourself.
// const revoke = useRevokeSession({ mutation: { meta: { silent: true } } });
```

Generated mutations do not touch the cache. Invalidate in `onSuccess`, for example `queryClient.invalidateQueries({ queryKey: getListSessionsQueryKey() })`: the key is a prefix of every list key.

## No OpenAPI spec? Hand-write the service

The reference feature does exactly this (`src/features/example/`):

1. `api/items-api.ts`: functions that call `http` and validate responses with Zod.
2. `api/item-keys.ts`: a query key factory.
3. `api/item-queries.ts`: `queryOptions` with `signal`.
4. `hooks/`: `useQuery` / `useMutation` wrappers.

The patterns are the same, but the generated hooks are not drop-in replacements: they return the raw response (no Zod check, no `keepPreviousData`), take mutation variables as `{ data }` or `{ itemId }`, and use their own query keys (`['/items', params]`, not `itemKeys`). To move a feature to codegen, wrap the generated functions in the feature's `hooks/` and keep the hook names, so components do not change.
