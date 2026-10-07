# Auth And Permissions

Auth flow:

- Session resolution happens in `src/lib/auth/session.ts` via `requireSession(request)`. The function reads the `x-demo-user` header, matches it against `getMockDatabase().sessions`, and throws `AuthenticationError` if the header is unknown. A **missing** header is not rejected: `session.ts:22` substitutes `"user_admin"`, so an unauthenticated request runs as the admin. Nothing in the header is secret, so this is identity by assertion, not authentication.
- The client-side identity source lives in `src/components/auth/DemoSessionProvider.tsx`. Its `apiFetch()` method attaches the selected demo user to every request, and `src/hooks/useDemoSession.ts` calls `/api/auth/session` to hydrate the active session into React.
- Session inspection for the UI happens in `src/app/api/auth/session/route.ts`, which calls `requireSession()` before returning the current and available demo users.

Role-based permissions:

- Permission policy is centralized in `src/lib/auth/permissions.ts`. The `rolePermissions` map declares what `ADMIN`, `ANALYST`, and `VIEWER` can do, and `assertPermission(session, permission)` is the single reusable gate used by services and some routes.
- Query config reads and writes are permission-checked in `src/services/queryConfigService.ts`. `listForSession()` and `getById()` require `queries:read`, `create()` requires `queries:create`, `update()` requires `queries:update`, and `transitionStatus()` requires `queries:transition-status`.
- Query execution is gated in `src/services/queryExecutionService.ts`. `executeAdHoc()` and `executeSaved()` both pass through `executeInternal()`, which calls `assertPermission(session, "queries:execute")` before validation or repository work starts.
- Dataset schema visibility is enforced in `src/app/api/datasets/orders/schema/route.ts`, which calls `assertPermission(session, "dataset-schema:read")` before returning `DatasetService.getOrdersSchema()`.

Ownership and data isolation:

- Saved-query ownership and visibility are enforced in `src/repositories/queryConfigRepository.ts`. The private helper `canReadConfig()` allows access only if the caller is an admin, the owner, or the config is `TEAM`/`PUBLIC`.
- Mutations are stricter than reads. `src/services/queryConfigService.ts` checks `existing.ownerId !== session.user.id` and allows bypass only for admins before `update()` or `transitionStatus()` continues.
- Execution history is also scoped. `src/repositories/queryExecutionRepository.ts` returns all rows only for admins; other roles see only records where `execution.actorId === session.user.id`.

Rejection points:

- Unknown (and empty) user headers are rejected in `src/lib/auth/session.ts` by `requireSession()`. Absent headers are not; they become `user_admin`.
- Role violations are rejected in `src/lib/auth/permissions.ts` by `assertPermission()`, which throws `AuthorizationError`.
- Cross-owner saved-query access is rejected in `src/repositories/queryConfigRepository.ts` by `findAccessibleById()` throwing `NotFoundError`. This is deliberate: it prevents callers from learning whether another user's private config exists.

Multi-tenancy note:

- Multi-tenancy is not implemented because the requirements did not require organization boundaries and the current product is realistic with per-user ownership only.
- To add tenant isolation later, the first changes would be:
  - Add `tenantId` to `User`, `QueryConfig`, and `QueryExecution` in `prisma/schema.prisma`.
  - Extend `DemoSession` in `src/types/auth.ts` to carry tenant context.
  - Replace `canReadConfig()` in `src/repositories/queryConfigRepository.ts` with a tenant-aware filter that always scopes reads by `tenantId` before applying `visibility`.
  - Scope `listForSession()` in `src/repositories/queryExecutionRepository.ts` (called by the service's `listExecutions()`) by `tenantId` as well as actor/role.
  - Add the tenant to the result-cache key in `src/services/queryExecutionService.ts:78`, which today is `role:hash`; otherwise two tenants' users with the same role would share cached rows.
  - Give the orders dataset a tenant column; today `OrderRecord` (`src/types/queryBuilder.ts:122-133`) has no owner or tenant field at all.

## Verified corrections

- **There is no authentication.** `requireSession()` trusts the `x-demo-user` header as the user id (`src/lib/auth/session.ts:22-23`). Nothing is signed or secret, so any HTTP client can be any demo user, including `user_admin`. The code says so itself (`session.ts:29-30`). Treat everything below as *authorization given a claimed identity*.
- **A missing header means admin (Reproduced).** `session.ts:22` falls back to `"user_admin"` with `??`. Running that logic: no header -> `user_admin`; `x-demo-user: ""` -> throws `Unknown demo user` (an empty string is not nullish); `x-demo-user: mallory` -> throws. The client also starts as `user_admin` before `localStorage` is read (`src/components/auth/DemoSessionProvider.tsx:24-32`). A safer default is to throw when the header is absent.
- **`TEAM` and `PUBLIC` are the same thing.** `canReadConfig()` returns true for either (`src/repositories/queryConfigRepository.ts:26`); there is no team membership anywhere.
- **The UI gates are mirrors, not the gate.** `canPersist` / `canExecute` (`src/hooks/useQueryWorkbench.ts:184-189`) and `canManageStatus` (`src/components/query-builder/SavedQueryList.tsx:29`) re-implement the server rules by role string. They agree with the server today, but they are a second copy of the policy that can drift.
- **Status does not restrict editing.** `update()` never checks `status` (`src/services/queryConfigService.ts:53-78`), so an owner can PATCH an `ARCHIVED` config.
- **The multi-tenancy note named the wrong function.** The history list lives in `QueryExecutionRepository.listForSession()` (`src/repositories/queryExecutionRepository.ts:19-31`); `listExecutions()` is the service wrapper (`src/services/queryExecutionService.ts:33-36`). Corrected above.

## Role matrix (verified against `src/lib/auth/permissions.ts:14-34` and the services)

| Action | Endpoint | ADMIN | ANALYST | VIEWER |
| --- | --- | --- | --- | --- |
| Read dataset schema | `GET /api/datasets/orders/schema` | yes | yes | yes |
| List saved queries | `GET /api/query-configs` | all | own + TEAM + PUBLIC | own + TEAM + PUBLIC (owns none) |
| Read one saved query | `GET /api/query-configs/:id` | any | own, TEAM, PUBLIC; else 404 | TEAM, PUBLIC; else 404 |
| Create saved query | `POST /api/query-configs` | yes | yes | 403 |
| Edit saved query | `PATCH /api/query-configs/:id` | any | own only (403 on others' TEAM/PUBLIC, 404 on others' PRIVATE) | 403 |
| Change status | `PATCH /api/query-configs/:id/status` | any | own only | 403 |
| Run ad-hoc query | `POST /api/query-executions` | yes | yes | 403 |
| Run saved query | `POST /api/query-configs/:id/execute` | any non-archived | any readable non-archived, **including other analysts' TEAM/PUBLIC configs** | 403 |
| Read execution history | `GET /api/query-executions` | all rows | own rows only | own rows (always empty: viewers cannot execute) |

Two consequences worth noticing. First, `ADMIN` and `ANALYST` hold the identical permission list (`permissions.ts:15-32`); the only differences come from the hard-coded `role === "ADMIN"` checks in `queryConfigRepository.ts:18`, `queryConfigService.ts:66,84` and `queryExecutionRepository.ts:20`, which sit outside the "central" policy map. Second, there is no row-level policy on orders at all: any analyst can query every order in every region.

## Goal / Check ladder

1. **Goal:** see that the header is the identity. **Check:** `curl -s localhost:3000/api/auth/session` (no header) returns `"id":"user_admin"` in `session.user`.
2. **Goal:** see the 401 path. **Check:** the same call with `-H "x-demo-user: nobody"` returns 401 and `AUTHENTICATION_REQUIRED`.
3. **Goal:** see the 403 path. **Check:** `POST /api/query-executions` as `user_viewer` with any valid definition returns 403 `FORBIDDEN` and adds no history row (`GET /api/query-executions` as admin shows the same count before and after).
4. **Goal:** see 404-not-403 for private data. **Check:** `GET /api/query-configs/cfg_nia_private` as `user_analyst_jules` returns 404; as `user_analyst_nia` it returns 200.
5. **Goal:** see the 403 for a visible-but-not-owned config. **Check:** `PATCH /api/query-configs/cfg_team_fulfillment` as `user_analyst_nia` with `{"name":"renamed"}` returns 403 with "Only the owner or an admin can update this query config."
6. **Goal:** fix the default-admin hole. **Check:** change `session.ts:22` to throw when the header is missing, then confirm step 1 returns 401 and the UI still works (the provider always sends the header, `DemoSessionProvider.tsx:44`).
