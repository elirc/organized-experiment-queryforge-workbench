# Request Lifecycle

Request: Create a saved query as an analyst
1. `src/app/api/query-configs/route.ts` — `POST()` resolves the session with `requireSession(request)` and parses the body with `createQueryConfigSchema.parse()`.
2. `src/lib/auth/session.ts` — `requireSession()` validates the `x-demo-user` header against the known demo users.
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
8. `src/lib/cache/queryCache.ts` — `queryResultCache.get(cacheKey)` attempts a short-lived result lookup.
9. `src/repositories/queryExecutionRepository.ts` — `createRunning()` inserts a `RUNNING` execution audit row.
10. `src/repositories/orderRepository.ts` — `execute()` applies indexed candidate narrowing, AST evaluation, sorting, and pagination.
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
