# Request Lifecycle

Request: Create a saved query as an analyst
1. `src/app/api/query-configs/route.ts` — `POST()` resolves the session with `requireSession(request)` and parses the body with `createQueryConfigSchema.parse()`.
2. `src/lib/auth/session.ts` — `requireSession()` validates the `x-demo-user` header against the known demo users. If the header is missing it does not reject: it resolves to `user_admin` (`session.ts:22`).
3. `src/lib/validation/querySchemas.ts` — `createQueryConfigSchema` ensures the request has `name`, `visibility`, and a structurally valid `definition`.
4. `src/services/queryConfigService.ts` — `create()` checks `queries:create`, calls `assertSafeQueryDefinition()`, hashes the query with `createQueryHash()`, and assigns ownership from `session.user`.
5. `src/lib/query/validateQuery.ts` — `assertSafeQueryDefinition()` rejects unsupported fields, operators, sort columns, and oversized pages.
6. `src/repositories/queryConfigRepository.ts` — `create()` persists the saved query in the mock database with `status = "DRAFT"`.
7. Returns `201` with `{ queryConfig }`.

Request: Execute an ad-hoc query from the workbench
1. `src/app/api/query-executions/route.ts` — `POST()` resolves the session and parses the body with `executeAdHocQuerySchema.parse()`.
2. `src/lib/auth/session.ts` — `requireSession()` attaches the caller identity.
3. `src/lib/validation/querySchemas.ts` — `executeAdHocQuerySchema` ensures the payload shape is valid before service code runs.
4. `src/services/queryExecutionService.ts` — `executeAdHoc()` forwards to `executeInternal()`.
5. `src/lib/auth/permissions.ts` — `assertPermission(session, "queries:execute")` rejects viewers before any query compilation or scanning.
6. `src/lib/query/validateQuery.ts` — `assertSafeQueryDefinition()` enforces field/operator/page-size safety.
7. `src/lib/query/compileQuery.ts` — `compileQueryPlan()` produces the parameterized SQL-like string recorded in history.
8. `src/repositories/queryExecutionRepository.ts` — `createRunning()` inserts a `RUNNING` execution audit row. (Corrected order: this happens before the cache lookup, at `queryExecutionService.ts:80`.)
9. `src/lib/cache/queryCache.ts` — `queryResultCache.get(cacheKey)` attempts a short-lived result lookup (`queryExecutionService.ts:89`). On a hit, step 11 runs with `cacheHit: true` and step 10 is skipped.
10. `src/repositories/orderRepository.ts` — `execute()` applies indexed candidate narrowing, AST evaluation, sorting, and pagination. The narrowing step can drop rows for queries with `OR` groups (README finding F1).
11. `src/repositories/queryExecutionRepository.ts` — `finalize()` records `SUCCEEDED`, row count, scan count, duration, and cache status.
12. Returns `200` with `{ result }`.

Request: Reject a viewer trying to execute a query
1. `src/app/api/query-executions/route.ts` — `POST()` accepts the request and resolves the session.
2. `src/services/queryExecutionService.ts` — `executeAdHoc()` calls `executeInternal()`.
3. `src/lib/auth/permissions.ts` — `assertPermission(session, "queries:execute")` throws `AuthorizationError` for role `VIEWER`.
4. `src/lib/http/responses.ts` — `jsonError()` converts that domain error into the HTTP payload.
5. Returns `403` with `{ error: { code: "FORBIDDEN", ... } }`.

Request: Reject an invalid archived-to-active status transition
1. `src/app/api/query-configs/[queryConfigId]/status/route.ts` — `PATCH()` resolves the session and parses the body with `transitionQueryStatusSchema`.
2. `src/services/queryConfigService.ts` — `transitionStatus()` checks permission, loads the config, and compares the requested status against `allowedStatusTransitions`.
3. `src/lib/http/errors.ts` — `ValidationBoundaryError` is raised when `ARCHIVED` is asked to move to `ACTIVE`.
4. `src/lib/http/responses.ts` — `jsonError()` serializes the rejection.
5. Returns `400` with `{ error: { code: "VALIDATION_FAILED", ... } }`.

## Line-numbered trace: `QueryExecutionService.executeInternal()`

All line numbers are in `src/services/queryExecutionService.ts` unless stated. The order matters; earlier versions of this doc put the cache lookup before the `RUNNING` row, which is backwards.

| Step | Line(s) | What happens | State written |
| --- | --- | --- | --- |
| 1 | 71 | `assertPermission(session, "queries:execute")` | none |
| 2 | 72 | `assertSafeQueryDefinition()` (`src/lib/query/validateQuery.ts:65-93`) | none |
| 3 | 74 | `createQueryHash()` (`src/lib/query/serializeQuery.ts:47-58`) | none |
| 4 | 75 | `compileQueryPlan()` (`src/lib/query/compileQuery.ts:64-90`) | none |
| 5 | 78 | `cacheKey = role + ":" + queryHash` | none |
| 6 | 80-88 | `createRunning()` unshifts a `RUNNING` row (`src/repositories/queryExecutionRepository.ts:33-53`) | history row #1 |
| 7 | 89 | `queryResultCache.get(cacheKey)` | expired entry deleted (`queryCache.ts:40-42`) |
| 8a (hit) | 91-106 | `finalize()` with `cacheHit: true`, return cached rows plus the new execution | row #1 -> `SUCCEEDED` |
| 8b (miss) | 109 | `orderRepository.execute()` | none |
| 9b | 111-118 | `finalize()` with `cacheHit: false` | row #1 -> `SUCCEEDED` |
| 10b | 129-137 | `queryResultCache.set()` (may evict the oldest key, `queryCache.ts:49-55`) | cache entry |
| catch | 139-149 | only around steps 8b-10b: `finalize(FAILED)` then rethrow | row #1 -> `FAILED` |

`executeSaved()` adds three things around this: a permission check (line 47), `findAccessibleById()` (line 48, a 404 for invisible configs) and the `ARCHIVED` guard (lines 50-54) before the call, then `touchLastExecutedAt()` (line 62) after it.

### Transaction boundaries

There are none, and in the mock none are needed: after `await request.json()` in the route, every service and repository call is synchronous, so Node.js runs the whole of `executeInternal()` without interleaving another request. If the repositories are ported to Prisma, each repository call becomes an `await`, and the following gaps open up:

| Gap | What a failure there leaves behind (after a Prisma port) | Today (mock) |
| --- | --- | --- |
| Between step 6 and step 8/9 | A `RUNNING` row that is never finalized if the process dies; nothing sweeps them | Impossible; same tick |
| Between step 9b and step 10b | A `SUCCEEDED` row with no cache entry (harmless) | Impossible |
| Between `executeInternal()` returning and `touchLastExecutedAt()` (line 62) | A successful run whose config still shows the old `lastExecutedAt` | Impossible |
| `findAccessibleById()` then `update()` in `QueryConfigService.update()` (`queryConfigService.ts:64,74`) | Lost update: two PATCHes both read, both write, last one wins; no version column (see domain-model) | Impossible |
| `findAccessibleById()` then `updateStatus()` in `transitionStatus()` (`queryConfigService.ts:82,96`) | Two concurrent transitions both validated against the old status (for example `DRAFT -> ACTIVE` and `DRAFT -> ARCHIVED`) | Impossible |

What is lost today is simpler: everything. The mock database is a module-level object (`src/lib/db/mockDb.ts:45`), so a server restart or hot reload that re-evaluates the module discards all saved queries and history.

## Real HTTP status codes

From `src/lib/http/errors.ts:23-45` and `src/lib/http/responses.ts:19-43`:

| Situation | Thrown by | Status / `code` |
| --- | --- | --- |
| Success, create | `POST /api/query-configs` (`src/app/api/query-configs/route.ts:40-45`) | 201 |
| Success, everything else | `jsonOk()` default | 200 |
| Unknown `x-demo-user` | `requireSession()` (`src/lib/auth/session.ts:25-27`) | 401 `AUTHENTICATION_REQUIRED` |
| **Missing** `x-demo-user` | nothing: resolves to `user_admin` (`session.ts:22`) | 200 as admin |
| Role lacks permission | `assertPermission()` (`src/lib/auth/permissions.ts:43-47`) | 403 `FORBIDDEN` |
| Non-owner analyst edits a readable (TEAM/PUBLIC) config | `queryConfigService.ts:66-68` | 403 `FORBIDDEN` |
| Config missing or PRIVATE to someone else | `findAccessibleById()` (`queryConfigRepository.ts:39-41`) | 404 `NOT_FOUND` |
| Zod shape failure | route `catch` (e.g. `query-executions/route.ts:44-48`) | 400 `VALIDATION_FAILED`, `details` = `error.flatten()` |
| Semantic failure (unknown field, bad operator, archived execute, illegal transition) | `ValidationBoundaryError` | 400 `VALIDATION_FAILED` |
| Malformed JSON body | `request.json()` throws `SyntaxError` | **500** `INTERNAL_SERVER_ERROR` (should be 400) |
| Anything else | `jsonError()` fallback (`responses.ts:35-42`) | 500, no stack trace leaked |

Note the asymmetry for non-owners: a PRIVATE config you cannot see is a 404, but a TEAM config you can see and try to edit is a 403. That is consistent with "do not reveal existence"; the TEAM config's existence is already visible.
