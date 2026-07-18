# Flow Traces

## Flow: Save a new query config
1. `src/components/query-builder/QueryWorkbench.tsx` — the Save button calls `saveDraft()`.
2. `src/hooks/useQueryWorkbench.ts` — `saveDraft()` triggers `saveMutation.mutateAsync()`.
3. `src/components/auth/DemoSessionProvider.tsx` — `apiFetch()` sends `POST /api/query-configs` with the `x-demo-user` header.
4. `src/app/api/query-configs/route.ts` — `POST()` calls `requireSession(request)` and `createQueryConfigSchema.parse(await request.json())`.
5. `src/lib/auth/session.ts` — `requireSession()` resolves the user record.
6. `src/lib/validation/querySchemas.ts` — `createQueryConfigSchema.parse()` enforces payload shape.
7. `src/services/queryConfigService.ts` — `create()` checks `queries:create`, calls `assertSafeQueryDefinition()`, and calculates `createQueryHash()`.
8. `src/lib/query/validateQuery.ts` — `assertSafeQueryDefinition()` enforces semantic safety.
9. `src/lib/query/serializeQuery.ts` — `createQueryHash()` creates a canonical query hash.
10. `src/repositories/queryConfigRepository.ts` — `create()` persists the new saved query.
11. Returns `201` with `{ queryConfig }`.

## Flow: Execute an ad-hoc query
1. `src/components/query-builder/QueryWorkbench.tsx` — the Run Ad-Hoc button calls `executeDraft()`.
2. `src/hooks/useQueryWorkbench.ts` — `executeDraft()` triggers `executeAdHocMutation.mutateAsync()`.
3. `src/components/auth/DemoSessionProvider.tsx` — `apiFetch()` sends `POST /api/query-executions`.
4. `src/app/api/query-executions/route.ts` — `POST()` calls `requireSession()` and `executeAdHocQuerySchema.parse()`.
5. `src/services/queryExecutionService.ts` — `executeAdHoc()` forwards to `executeInternal()`.
6. `src/lib/auth/permissions.ts` — `assertPermission(session, "queries:execute")` enforces RBAC.
7. `src/lib/query/validateQuery.ts` — `assertSafeQueryDefinition()` validates the semantic query boundary.
8. `src/lib/query/serializeQuery.ts` — `createQueryHash()` creates the cache/audit key.
9. `src/lib/query/compileQuery.ts` — `compileQueryPlan()` creates the parameterized SQL-like string.
10. `src/lib/cache/queryCache.ts` — `queryResultCache.get(cacheKey)` checks for reusable results.
11. `src/repositories/queryExecutionRepository.ts` — `createRunning()` inserts a `RUNNING` execution row.
12. `src/repositories/orderRepository.ts` — `execute()` narrows candidates, filters, sorts, paginates, and returns scan metrics.
13. `src/repositories/queryExecutionRepository.ts` — `finalize()` records the successful execution metrics.
14. Returns `200` with `{ result }`.

## Flow: Execute a saved query
1. `src/components/query-builder/SavedQueryList.tsx` — the Run button calls `onExecute(config.id)`.
2. `src/components/query-builder/QueryWorkbench.tsx` — `onExecute` delegates to `executeSaved(queryConfigId)`.
3. `src/hooks/useQueryWorkbench.ts` — `executeSaved()` triggers `executeSavedMutation.mutateAsync(queryConfigId)`.
4. `src/components/auth/DemoSessionProvider.tsx` — `apiFetch()` sends `POST /api/query-configs/[queryConfigId]/execute`.
5. `src/app/api/query-configs/[queryConfigId]/execute/route.ts` — `POST()` resolves the session and forwards to `QueryExecutionService.executeSaved()`.
6. `src/services/queryExecutionService.ts` — `executeSaved()` loads the config with `queryConfigRepository.findAccessibleById()` and rejects archived configs before calling `executeInternal()`.
7. `src/repositories/queryConfigRepository.ts` — `findAccessibleById()` enforces owner/visibility scope on the saved query itself.
8. `src/services/queryExecutionService.ts` — `executeInternal()` runs the same compile/cache/repository flow as ad-hoc execution.
9. `src/services/queryConfigService.ts` — `touchLastExecutedAt()` updates the saved query metadata after success.
10. `src/repositories/queryConfigRepository.ts` — `touchLastExecutedAt()` persists the latest execution timestamp.
11. Returns `200` with `{ result }`.

## Flow: Reject a viewer at the permission boundary
1. `src/components/query-builder/QueryWorkbench.tsx` — a viewer can still attempt the Run action if they bypass UI affordances.
2. `src/hooks/useQueryWorkbench.ts` — `executeDraft()` still sends the request because UI checks are advisory only.
3. `src/app/api/query-executions/route.ts` — `POST()` resolves the session and parses the request.
4. `src/services/queryExecutionService.ts` — `executeAdHoc()` enters `executeInternal()`.
5. `src/lib/auth/permissions.ts` — `assertPermission()` throws for `VIEWER`.
6. `src/lib/http/responses.ts` — `jsonError()` serializes the `AuthorizationError`.
7. Returns `403` with `{ error }`.

## Flow: Reject an invalid archived-to-active status transition
1. `src/components/query-builder/SavedQueryList.tsx` — a status action calls `onTransition(config.id, nextStatus)`.
2. `src/components/query-builder/QueryWorkbench.tsx` — the callback delegates to `transitionStatus(queryConfigId, status)`.
3. `src/hooks/useQueryWorkbench.ts` — `transitionStatus()` triggers `transitionStatusMutation.mutateAsync(...)`.
4. `src/components/auth/DemoSessionProvider.tsx` — `apiFetch()` sends `PATCH /api/query-configs/[queryConfigId]/status`.
5. `src/app/api/query-configs/[queryConfigId]/status/route.ts` — `PATCH()` resolves the session and parses `transitionQueryStatusSchema`.
6. `src/services/queryConfigService.ts` — `transitionStatus()` loads the config and checks `allowedStatusTransitions`.
7. `src/lib/http/errors.ts` — `ValidationBoundaryError` is created when the transition is invalid.
8. `src/lib/http/responses.ts` — `jsonError()` returns a stable error payload.
9. Returns `400` with `{ error }`.
