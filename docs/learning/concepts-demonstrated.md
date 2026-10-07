# Concepts Demonstrated

## Service layer
Where to look: `src/services/queryExecutionService.ts` — `executeInternal()` owns permission checks, validation, compilation, caching, and persistence for a query run.
Also see: `src/services/queryConfigService.ts` for saved-query creation and lifecycle rules.
Risk if wrong: Routes become fat, duplicated, and inconsistent, and non-HTTP callers bypass core policy.

## Repository pattern
Where to look: `src/repositories/queryConfigRepository.ts` — `findAccessibleById()` and `listForSession()` keep data-access and ownership scoping in one place.
Also see: `src/repositories/orderRepository.ts` for execution-facing data access.
Risk if wrong: Ownership filters get copied inconsistently and private data leaks through seemingly harmless helper methods.

## Zod validation boundary
Where to look: `src/lib/validation/querySchemas.ts` — `filterGroupSchema`, `createQueryConfigSchema`, and `executeAdHocQuerySchema` define the request shapes the server accepts.
Also see: `src/app/api/query-configs/route.ts` for where `.parse()` is invoked before service code.
Risk if wrong: Malformed payloads escape into services and fail unpredictably deeper in the stack.

## Auth/session flow
Where to look: `src/lib/auth/session.ts` — `requireSession()` is the first trusted boundary on the server.
Also see: `src/components/auth/DemoSessionProvider.tsx` for the client-side request identity source.
Risk if wrong: Every downstream permission and ownership check would be operating on forged identity.

## Role-based access control
Where to look: `src/lib/auth/permissions.ts` — `rolePermissions` and `assertPermission()` define and enforce role capabilities.
Also see: `src/services/queryExecutionService.ts` where `assertPermission(session, "queries:execute")` guards execution.
Risk if wrong: Read-only users can mutate state or trigger expensive backend work.

## Status transitions
Where to look: `src/services/queryConfigService.ts` — `allowedStatusTransitions` and `transitionStatus()` enforce the saved-query lifecycle.
Also see: `tests/services/queryConfigStatusTransition.test.ts` for the invalid archived-to-active case.
Risk if wrong: Archived or invalid records can re-enter operational flows without review.

## Audit logging
Where to look: `src/repositories/queryExecutionRepository.ts` — `createRunning()` and `finalize()` record every query run that passes the permission and validation checks, including cache hits. Correction: requests rejected with 403 or 400 are never recorded (they fail before `createRunning()`), the `FAILED` path only runs if the in-memory scan throws, and the records live in process memory.
Also see: `src/services/queryExecutionService.ts` for how those records are created on both cache-hit and cache-miss paths.
Risk if wrong: Production incidents become hard to reconstruct and performance regressions become anecdotal instead of measurable.

## Query optimization
Where to look: `src/lib/query/optimizeQuery.ts` — `analyzeQueryDefinition()` identifies index-friendly rules and enforces a safe page-size cap.
Also see: `src/repositories/orderRepository.ts` where `getIndexedCandidates()` uses the analysis to shrink the scan set.
Risk if wrong: Queries remain logically correct but become needlessly expensive as data volume grows. (Verified caveat: the current narrowing is not semantics-preserving. When the chosen indexed rule sits inside an `OR` group it drops matching rows; see "Query optimization" below.)

## Safe query compilation
Where to look: `src/lib/query/compileQuery.ts` — `compileQueryPlan()` builds a parameterized SQL-like string from the AST.
Also see: `src/lib/query/validateQuery.ts` for the semantic guardrails that run before compilation.
Risk if wrong: Observability becomes misleading and unsafe freeform query text can creep into execution paths.

## Caching common queries
Where to look: `src/lib/cache/queryCache.ts` — `QueryResultCache.get()` and `.set()` store canonical query results by role-aware cache key.
Also see: `src/services/queryExecutionService.ts` for cache-hit behavior and execution record finalization.
Risk if wrong: Either repeated dashboard queries stay slow, or cached results leak across authorization boundaries.

## Ownership isolation
Where to look: `src/repositories/queryConfigRepository.ts` — `canReadConfig()` scopes saved-query reads by admin role, owner, and visibility.
Also see: `tests/services/queryConfigIsolation.test.ts` for the regression test.
Risk if wrong: One user's private query configuration becomes visible to another user.

## Multi-tenancy readiness
Where to look: `docs/architecture/auth-and-permissions.md` — the “Multi-tenancy note” section explains how `tenantId` would be added to the existing ownership model.
Also see: `prisma/schema.prisma` for the models that would gain tenant columns.
Risk if wrong: A future move to organizations would force invasive repository rewrites instead of a scoped evolution.

## Mechanism / limit / Check for each concept

Each entry says how the concept is actually implemented, where it stops, and one thing you can do to confirm it. "Reproduced" results come from the Node scripts described in `testing-rationale.md`.

### Service layer
- **Mechanism:** routes call one service method each; services call `assertPermission()` first (`src/services/queryConfigService.ts:29,34,42,63,81`; `src/services/queryExecutionService.ts:34,47,71`).
- **Limit:** services are constructed at module scope in each route file (for example `src/app/api/query-executions/route.ts:20`), each with its own default repositories, all sharing the one mock DB singleton. There is no dependency-injection container; tests inject by constructor (`tests/auth/queryExecutionAuthorization.test.ts:16-22`).
- **Check:** find a route that contains business logic. (There is none; the only logic in routes is the `ZodError` -> 400 mapping.)

### Repository pattern
- **Mechanism:** each repository wraps one array of the mock DB and takes the DB as an optional constructor argument (`src/repositories/queryConfigRepository.ts:30`).
- **Limit:** `update()`, `updateStatus()` and `touchLastExecutedAt()` look rows up by id with **no** read scoping (`queryConfigRepository.ts:80,112,124`); they rely on the service having called `findAccessibleById()` first. A new caller that skips the service bypasses ownership.
- **Check:** list every repository method that finds by id and mark which ones apply `canReadConfig()`. You should get one (`findAccessibleById`, line 36-44).

### Zod validation boundary
- **Mechanism:** recursive `filterGroupSchema` with `.min(1)` children (`src/lib/validation/querySchemas.ts:60-69`), enum field names (`:13-23,41`), integer pagination 1..100 (`:82-85`).
- **Limit:** the value union (`:43-48`) does not relate to the field's type, so `totalCents equals "50000"` is accepted; there is no depth or node-count limit on the recursive tree; `GET` routes have no Zod at all (they take no body).
- **Check (Reproduced):** a group nested 1,000 levels deep passed the copied validator, compiler and matcher; at 10,000 levels all three threw `RangeError` (stack overflow). A `RangeError` is not an `AppError`, so if a payload that deep reaches the service it becomes a 500. Whether Zod's recursive parse (`querySchemas.ts:60-69`) overflows first was not tested here (Zod is not installed in the scratch run). A `maxDepth` check in `assertGroup()` is the fix.

### Auth/session flow
- **Mechanism:** header -> known demo user (`src/lib/auth/session.ts:21-31`).
- **Limit:** no secret, and a missing header is the admin (`session.ts:22`, Reproduced).
- **Check:** see the Goal/Check ladder in `docs/architecture/auth-and-permissions.md`.

### Role-based access control
- **Mechanism:** `rolePermissions` map plus `assertPermission()` (`src/lib/auth/permissions.ts:14-48`).
- **Limit:** ADMIN and ANALYST have identical permission lists; the real admin powers live in four `role === "ADMIN"` comparisons outside the map (see the role matrix in `auth-and-permissions.md`).
- **Check:** delete `"queries:update"` from `ANALYST` and confirm an analyst PATCH now returns 403.

### Status transitions
- **Mechanism:** `allowedStatusTransitions` table (`queryConfigService.ts:19-23`) checked in `transitionStatus()` (`:88-92`).
- **Limit:** status gates only *execution* of `ARCHIVED` (`queryExecutionService.ts:50`); it does not gate editing, and `DRAFT` configs execute normally.
- **Check:** PATCH an archived config's name as its owner (`user_admin` owns `cfg_archived_snapshot`, `src/lib/db/mockData.ts:179`). It succeeds.

### Audit logging
- **Mechanism:** a `RUNNING` row before the cache lookup, finalized on both hit and miss (`queryExecutionService.ts:80-118`).
- **Limit:** permission and validation failures happen first (`:71-72`) and are never recorded; `FAILED` is effectively unreachable; rows are in memory only.
- **Check:** count history rows (as admin), make a viewer call `POST /api/query-executions`, count again. The count does not change.

### Query optimization
- **Mechanism:** pick the first indexed `equals`/`in` rule anywhere in the tree (`src/lib/query/optimizeQuery.ts:38-41`) and narrow candidates to that index bucket (`src/repositories/orderRepository.ts:43-71`).
- **Limit:** this is only valid when the rule is on an all-`AND` path from the root. Inside an `OR` it drops rows (Reproduced: 45 instead of 90, and 45 instead of 97). `in` rules are counted as index-friendly but never use an index (`orderRepository.ts:51` handles only `equals`), so `status in [pending] AND customerRegion = NA` scanned all 180 rows. The "Risk if wrong" line above ("logically correct but needlessly expensive") understates it: as written, the optimization makes some queries logically wrong.
- **Check:** make `collectRules()` stop descending into `OR` groups, then re-run the OR case; it should return 90.

### Safe query compilation
- **Mechanism:** values go into a `parameters` array with `$n` placeholders; field names are quoted identifiers from a whitelist (`src/lib/query/compileQuery.ts:14-62`).
- **Limit:** the string is never executed, so its safety is untested against a real driver; sort direction is interpolated raw and only Zod checks it (Reproduced: the service validator let `desc; drop table orders_view --` through into the string); `contains`/`startsWith` do not escape `%` and `_` (Reproduced: `%` became `"%%%"`).
- **Check:** add an `assertSortDirection()` to `validateQuery.ts` and confirm the injected direction now throws.

### Caching common queries
- **Mechanism:** `Map` with TTL 60 s and 50 entries (`src/lib/cache/queryCache.ts:31`), key `role:hash` (`queryExecutionService.ts:78`).
- **Limit:** 32-bit hash (Reproduced collision: `"71h5uclm"` / `"gmgnu9sp"` -> `qry_52ea9c2d`); child order changes the hash; FIFO not LRU; per-process, so multiple server instances each hold their own cache. Because orders never change, staleness is not an issue today; it would be the first issue once data is writable.
- **Check:** run the same ad-hoc query twice within 60 s and confirm the second shows `Cache: HIT` (`QueryResultsTable.tsx:20`).

### Ownership isolation
- **Mechanism:** `canReadConfig()` (`queryConfigRepository.ts:16-27`) used by both list and get.
- **Limit:** applies to saved-query metadata only. Order rows have no owner; any analyst can read any order through an ad-hoc query.
- **Check:** as `user_analyst_jules`, list configs and confirm `cfg_nia_private` is absent.

### Multi-tenancy readiness
- **Mechanism:** none in code; a written plan in `auth-and-permissions.md`.
- **Limit:** the plan would also need tenant scoping on the orders dataset and on the cache key (today `role:hash`), or one tenant's cached rows would be served to another tenant with the same role.
- **Check:** add `tenantId` to the plan's list of places and see whether `queryExecutionService.ts:78` is on it.
