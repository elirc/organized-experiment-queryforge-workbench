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
10. `src/repositories/queryExecutionRepository.ts` — `createRunning()` inserts a `RUNNING` execution row (`queryExecutionService.ts:80-88`).
11. `src/lib/cache/queryCache.ts` — `queryResultCache.get(cacheKey)` checks for reusable results (`queryExecutionService.ts:89`); on a hit the row is finalized with `cacheHit: true` and step 12 is skipped. (Corrected order: the row is created before the lookup, not after.)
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
1. `src/components/query-builder/SavedQueryList.tsx` — a status action calls `onTransition(config.id, nextStatus)`. (Note: the list never renders an `ARCHIVED -> ACTIVE` button, `SavedQueryList.tsx:70-82`, so this rejection is only reachable by calling the API directly; see "Failure flows" below.)
2. `src/components/query-builder/QueryWorkbench.tsx` — the callback delegates to `transitionStatus(queryConfigId, status)`.
3. `src/hooks/useQueryWorkbench.ts` — `transitionStatus()` triggers `transitionStatusMutation.mutateAsync(...)`.
4. `src/components/auth/DemoSessionProvider.tsx` — `apiFetch()` sends `PATCH /api/query-configs/[queryConfigId]/status`.
5. `src/app/api/query-configs/[queryConfigId]/status/route.ts` — `PATCH()` resolves the session and parses `transitionQueryStatusSchema`.
6. `src/services/queryConfigService.ts` — `transitionStatus()` loads the config and checks `allowedStatusTransitions`.
7. `src/lib/http/errors.ts` — `ValidationBoundaryError` is created when the transition is invalid.
8. `src/lib/http/responses.ts` — `jsonError()` returns a stable error payload.
9. Returns `400` with `{ error }`.

## Failure flows

### Flow: Malformed JSON body
1. A client sends `POST /api/query-executions` with a body that is not JSON.
2. `src/app/api/query-executions/route.ts:38` — `await request.json()` throws `SyntaxError` before Zod runs.
3. `route.ts:44` — not a `ZodError`, so it falls to `jsonError(error)` (`:50`).
4. `src/lib/http/responses.ts:35-42` — not an `AppError`: returns **500** `INTERNAL_SERVER_ERROR`. No history row is written. (Traced; the same shape applies to the other three body-parsing routes.)

### Flow: Semantic rejection after Zod passes
1. Body: `totalCents` with operator `contains`. Zod accepts it (field and operator are both in the enums, `querySchemas.ts:13-36`).
2. `queryExecutionService.ts:71` — permission passes for an analyst.
3. `src/lib/query/validateQuery.ts:22-26` — `contains` is not in `totalCents`'s operator list: `ValidationBoundaryError`.
4. 400 `VALIDATION_FAILED`, message `Operator "contains" is not allowed for field "totalCents".` No history row (the `RUNNING` row is created only at `queryExecutionService.ts:80`).

### Flow: Running an archived saved query
1. `SavedQueryList.tsx:63-64` — the Run button is enabled for any role with `canExecute`, archived or not.
2. `queryExecutionService.ts:47-48` — permission and visibility pass (`cfg_archived_snapshot` is PUBLIC).
3. `queryExecutionService.ts:50-54` — `ValidationBoundaryError("Archived queries cannot be executed...")`.
4. 400; `lastError` is set by `useQueryWorkbench.ts:145-147`. No history row, `lastExecutedAt` unchanged.

### Flow: The archived-to-active rejection is API-only
The existing trace above starts from a SavedQueryList status button, but the list only renders `DRAFT -> ACTIVE` and `ACTIVE -> ARCHIVED` buttons (`SavedQueryList.tsx:70-82`). The `ARCHIVED -> ACTIVE` request in that trace can only be sent directly, for example `PATCH /api/query-configs/cfg_archived_snapshot/status` with `{"status":"ACTIVE"}`. Steps 5-9 of that trace are accurate.

## Debugging scenarios: symptom -> line

| Symptom | Where to look | Why |
| --- | --- | --- |
| An `OR` query returns fewer rows than expected, and "Rows Scanned" is small | `src/lib/query/optimizeQuery.ts:21-41`, `src/repositories/orderRepository.ts:43-71` | Index narrowing uses a rule from inside the OR (README finding F1, Reproduced) |
| A number filter like `totalCents = 50000` returns 0 rows from an API client but works in the UI | `src/lib/query/queryMatcher.ts:16`; `FilterGroupEditor.tsx:16-22` | The UI converts number inputs with `Number()`; a raw API client may send the string `"50000"`, which Zod accepts and strict `===` never matches (Reproduced) |
| "Rows Returned" shows 45 but the table has 25 rows | `QueryResultsTable.tsx:17`; `queryExecutionService.ts:95,113` | `rowCount` is `totalCount` across all pages, not the page length |
| Every action in a fresh browser happens as Avery Admin | `DemoSessionProvider.tsx:24-32`; `session.ts:22` | Both client and server default to `user_admin` |
| Switching operator to `between` makes Run fail with "requires a 2-value range" | `FilterGroupEditor.tsx:136-139`, `:101-104` | The operator change keeps the old scalar value; the range inputs render empty (`["", ""]`) while the rule still holds the scalar, until one of them is edited |
| History shows a `SUCCEEDED` run with a duration of 0 ms and `Cache: HIT`, but different rows than expected | `queryCache.ts`; `serializeQuery.ts:47-58` | Possible hash collision (Reproduced, very unlikely at 50 entries); or a stale entry if data ever becomes mutable |
| All saved queries vanished | `src/lib/db/mockDb.ts:45` | The server restarted; state is in memory |
| The seeded history row says 23 rows but re-running gives 45 | `src/lib/db/mockData.ts:201-202` | The seed value is hand-written and wrong (Reproduced: 45) |
| The SQL shown for a `contains "%"` filter would match everything, but 0 rows came back | `compileQuery.ts:38` vs `queryMatcher.ts:20` | The SQL string and the in-memory matcher implement `contains` differently |
