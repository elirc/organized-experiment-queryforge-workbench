# Guided Reading Path

## Step 1 — src/app/queries/page.tsx
**Why read this:** It is the narrow entry point for the main product surface.
**What to look for:** The page does almost no work itself and delegates to `QueryWorkbench`.
**What to trace:** It renders `src/components/query-builder/QueryWorkbench.tsx`, which then pulls in `src/hooks/useQueryWorkbench.ts`.
**What a junior would likely miss:** Thin pages are a feature here, not a lack of abstraction.

## Step 2 — src/components/query-builder/QueryWorkbench.tsx
**Why read this:** It shows how the screen is composed without hiding the important flows.
**What to look for:** Which actions are local UI state updates versus which ones call hook methods that cross the network.
**What to trace:** It calls `useQueryWorkbench()` in `src/hooks/useQueryWorkbench.ts` and renders `FilterGroupEditor.tsx`, `SavedQueryList.tsx`, `ExecutionHistoryTable.tsx`, and `QueryResultsTable.tsx`.
**What a junior would likely miss:** The component does not own permission rules; it only reflects them.

## Step 3 — src/hooks/useQueryWorkbench.ts
**Why read this:** This is the client-side orchestration layer for the entire workbench.
**What to look for:** The separation between React Query fetch/mutation flow and the immutable query-tree helpers.
**What to trace:** It calls `useDemoSession()` in `src/hooks/useDemoSession.ts`, `createDefaultDefinition()` in `src/lib/query/treeEditor.ts`, and the API routes under `src/app/api/...`.
**What a junior would likely miss:** Client hooks should coordinate requests, not decide business policy.

## Step 4 — src/components/auth/DemoSessionProvider.tsx
**Why read this:** It shows where identity gets attached to client requests.
**What to look for:** The `apiFetch()` function and how it guarantees a consistent `x-demo-user` header.
**What to trace:** It is wrapped by `src/components/providers/AppProviders.tsx` and consumed by `src/hooks/useDemoSession.ts`.
**What a junior would likely miss:** Repeating auth header logic in multiple hooks would create hidden divergence fast.

## Step 5 — src/lib/auth/session.ts
**Why read this:** This is the server auth entry point.
**What to look for:** `requireSession()` as the first server-side trust boundary.
**What to trace:** It is called by every API route in `src/app/api/**/route.ts` and reads session data from `src/lib/db/mockDb.ts`.
**What a junior would likely miss:** Even demo auth should validate user identity instead of trusting a raw header blindly. This one checks the header names a known user, but a missing header falls back to `user_admin` (line 22).

## Step 6 — src/lib/auth/permissions.ts
**Why read this:** It centralizes RBAC instead of scattering role checks.
**What to look for:** The `rolePermissions` map and `assertPermission()` as a reusable guard.
**What to trace:** `src/services/queryConfigService.ts`, `src/services/queryExecutionService.ts`, and `src/app/api/datasets/orders/schema/route.ts` all call it.
**What a junior would likely miss:** Central policy maps are easier to review than ad-hoc `if role === ...` checks.

## Step 7 — src/lib/validation/querySchemas.ts
**Why read this:** This is the structural validation boundary for every write and execute route.
**What to look for:** The recursive `filterGroupSchema` and the route payload schemas built around it.
**What to trace:** `src/app/api/query-configs/route.ts`, `src/app/api/query-configs/[queryConfigId]/route.ts`, `src/app/api/query-configs/[queryConfigId]/status/route.ts`, and `src/app/api/query-executions/route.ts` parse request bodies here.
**What a junior would likely miss:** Shape validation is necessary but not sufficient; semantic validation happens later.

## Step 8 — src/lib/query/validateQuery.ts
**Why read this:** It is the semantic safety layer for the dynamic query engine.
**What to look for:** How `assertSafeQueryDefinition()` checks fields, operators, sortability, and page-size limits after Zod parsing.
**What to trace:** It is called by `src/services/queryConfigService.ts` and `src/services/queryExecutionService.ts`, and it depends on `src/lib/query/catalog.ts`.
**What a junior would likely miss:** Safe query systems need both structural validation and business-level validation.

## Step 9 — src/services/queryConfigService.ts
**Why read this:** It owns saved-query behavior and lifecycle rules.
**What to look for:** `create()`, `update()`, and `transitionStatus()` as examples of service-layer ownership.
**What to trace:** It is called by the query-config API routes and uses `QueryConfigRepository` plus `assertSafeQueryDefinition()` and `createQueryHash()`.
**What a junior would likely miss:** Lifecycle transition rules belong in a service, not a route handler or repository.

## Step 10 — src/services/queryExecutionService.ts
**Why read this:** It is the most important backend flow in the app.
**What to look for:** The order of operations in `executeInternal()`: permission check, semantic validation, hash, compile, running audit row, cache lookup, repository execution (on a miss), finalize. (Corrected: the `RUNNING` row at line 80 is written before the cache lookup at line 89.)
**What to trace:** It is called by `src/app/api/query-executions/route.ts` and `src/app/api/query-configs/[queryConfigId]/execute/route.ts`, and it calls `compileQueryPlan()`, `queryResultCache`, `QueryExecutionRepository`, and `OrderRepository`.
**What a junior would likely miss:** Cache hits still need execution history for observability and auditability.

## Step 11 — src/repositories/queryConfigRepository.ts
**Why read this:** It demonstrates how ownership scoping belongs at the data-access boundary too.
**What to look for:** `canReadConfig()` and `findAccessibleById()` preventing cross-user leakage.
**What to trace:** It is called by `QueryConfigService` and `QueryExecutionService`; it reads and writes state from `src/lib/db/mockDb.ts`.
**What a junior would likely miss:** Returning `NotFound` for inaccessible records is often safer than returning `Forbidden`.

## Step 12 — src/repositories/orderRepository.ts
**Why read this:** It is where query definitions become actual dataset filtering, sorting, and pagination.
**What to look for:** The index-aware narrowing in `getIndexedCandidates()` and the fact that filtering happens before pagination.
**What to trace:** It is called only by `QueryExecutionService.executeInternal()` and uses `analyzeQueryDefinition()` plus `matchesGroup()`.
**What a junior would likely miss:** Pagination can mask expensive scans if you measure only returned rows instead of scanned candidates.

## Goal / Check ladder

Work through these after the twelve steps. Each has a check you can do by reading or by running a small script; none needs a database.

1. **Goal:** know where state lives. **Check:** find every place that creates or replaces the mock DB. Answer: `createMockDatabase()` and `resetDefaultMockDatabase()` in `src/lib/db/mockDb.ts:28-53`; `resetDefaultMockDatabase()` has no caller under `src/` or `tests/`.
2. **Goal:** know what identity a request has. **Check:** state what `requireSession()` returns for no header, an empty header, and `user_viewer`. Answer: `user_admin`, 401, the viewer (`src/lib/auth/session.ts:22-27`).
3. **Goal:** separate the two validation layers. **Check:** name one input Zod rejects that `assertSafeQueryDefinition()` would accept (a sort direction of `"sideways"`: `querySchemas.ts:78` vs `validateQuery.ts:82-88`), and one the reverse (operator `contains` on `totalCents`: allowed by the Zod enum, rejected at `validateQuery.ts:22-26`).
4. **Goal:** read `executeInternal()` in the right order. **Check:** without looking, list the eight steps from permission check to `finalize()`; compare with the table in `docs/architecture/request-lifecycle.md`. The `RUNNING` row (line 80) comes before the cache lookup (line 89).
5. **Goal:** understand why the SQL string is safe *and* why it is not proof of anything. **Check:** explain which parts of `compileQuery.ts` output come from user input (values: parameters only; field names: whitelisted; direction: Zod-checked only) and why none of it is executed.
6. **Goal:** find the optimizer bug yourself. **Check:** in `optimizeQuery.ts:21-41`, ask "does `collectRules()` know whether it is inside an OR?" Then predict the result of `status = pending OR customerRegion = EMEA` on the seed data (correct: 90; the code returns 45).
7. **Goal:** understand the cache key. **Check:** explain why the key includes `role` (`queryExecutionService.ts:76-78`), and what two different queries would need to share an entry (a 32-bit hash collision; see README F5).
8. **Goal:** connect UI gates to server gates. **Check:** for each of `canPersist`, `canExecute` (`useQueryWorkbench.ts:184-189`) and `canManageStatus` (`SavedQueryList.tsx:29`), name the server check it mirrors. If you change one server rule, which client line must change too?
9. **Goal:** write the first missing test. **Check:** implement "OR-group correctness" from `testing-rationale.md` and watch it fail before you fix `collectRules()`.
