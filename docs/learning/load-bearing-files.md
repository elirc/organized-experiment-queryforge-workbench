# Load-Bearing Files

## src/services/queryExecutionService.ts
- What it does: Owns the full query execution workflow, including permission checks, semantic validation, compilation, caching, repository scans, and execution history persistence.
- What calls it: `src/app/api/query-executions/route.ts` calls `executeAdHoc()` and `listExecutions()`. `src/app/api/query-configs/[queryConfigId]/execute/route.ts` calls `executeSaved()`.
- What it calls: `src/lib/auth/permissions.ts`, `src/lib/query/validateQuery.ts`, `src/lib/query/compileQuery.ts`, `src/lib/cache/queryCache.ts`, `src/repositories/orderRepository.ts`, `src/repositories/queryExecutionRepository.ts`, and `src/services/queryConfigService.ts`.
- What would break or become insecure if this file were wrong: Viewers could execute queries, cached results could leak or become invisible to telemetry, and failed scans could disappear from audit history.
- What a junior engineer would likely miswrite here: They would often cache after execution but forget to persist the cache-hit execution row.

## src/services/queryConfigService.ts
- What it does: Owns saved-query creation, update policy, owner/admin mutation rules, and lifecycle transitions.
- What calls it: `src/app/api/query-configs/route.ts`, `src/app/api/query-configs/[queryConfigId]/route.ts`, and `src/app/api/query-configs/[queryConfigId]/status/route.ts`.
- What it calls: `src/lib/auth/permissions.ts`, `src/lib/query/validateQuery.ts`, `src/lib/query/serializeQuery.ts`, and `src/repositories/queryConfigRepository.ts`.
- What would break or become insecure if this file were wrong: Analysts could update one another's saved queries or archived queries could silently re-enter circulation.
- What a junior engineer would likely miswrite here: They would patch raw status fields directly instead of enforcing `allowedStatusTransitions`.

## src/repositories/queryConfigRepository.ts
- What it does: Reads and writes saved query configs while enforcing owner/visibility scoping.
- What calls it: `src/services/queryConfigService.ts` and `src/services/queryExecutionService.ts`.
- What it calls: `src/lib/db/mockDb.ts`.
- What would break or become insecure if this file were wrong: Private query configs could leak across users, which is the closest analogue to a future cross-tenant leak.
- What a junior engineer would likely miswrite here: They would write a simple `findById(id)` and forget that read-scope belongs in the repository contract.

## src/repositories/orderRepository.ts
- What it does: Executes the actual dataset filter, sort, and paginate steps against the orders dataset.
- What calls it: `src/services/queryExecutionService.ts`.
- What it calls: `src/lib/query/optimizeQuery.ts`, `src/lib/query/queryMatcher.ts`, and `src/lib/db/mockDb.ts`.
- What would break or become insecure if this file were wrong: Returned results would drift from compiled plans, scan counts would lie, and performance work would be based on bad measurements.
- What a junior engineer would likely miswrite here: They would paginate before filtering or would ignore indexed narrowing entirely.

## src/lib/validation/querySchemas.ts
- What it does: Defines the recursive Zod schemas for filter groups and route payloads.
- What calls it: The API route handlers under `src/app/api`.
- What it calls: `zod`.
- What would break or become insecure if this file were wrong: Malformed requests could bypass the first validation boundary and explode later in services.
- What a junior engineer would likely miswrite here: Recursive schemas are often flattened incorrectly, which silently removes nested group support.

## src/lib/query/validateQuery.ts
- What it does: Enforces semantic query safety after the Zod layer.
- What calls it: `src/services/queryConfigService.ts` and `src/services/queryExecutionService.ts`.
- What it calls: `src/lib/query/catalog.ts` and `src/lib/http/errors.ts`.
- What would break or become insecure if this file were wrong: Unsupported fields/operators or oversized pages could reach execution.
- What a junior engineer would likely miswrite here: They would assume allowed field names from the UI are automatically safe on the server.

## src/lib/auth/session.ts
- What it does: Resolves the active server session from the request header.
- What calls it: All route handlers in `src/app/api/**/route.ts`.
- What it calls: `src/lib/db/mockDb.ts` and `src/lib/http/errors.ts`.
- What would break or become insecure if this file were wrong: Every API boundary would be trusting unverified caller identity.
- What a junior engineer would likely miswrite here: They would treat any supplied user id as authenticated.

## src/hooks/useQueryWorkbench.ts
- What it does: Coordinates client data loading, request mutations, result state, and draft state.
- What calls it: `src/components/query-builder/QueryWorkbench.tsx`.
- What it calls: `src/hooks/useDemoSession.ts`, React Query, and `src/lib/query/treeEditor.ts`.
- What would break or become insecure if this file were wrong: The UI would drift out of sync with server state, or worse, components would start duplicating network logic inconsistently.
- What a junior engineer would likely miswrite here: They would let presentation components own mutation details and invalidate the wrong query keys.

## Senior review notes (verified)

What a reviewer would raise on each load-bearing file today, with evidence. "Reproduced" items were run with Node (see `testing-rationale.md`).

| File | Note | Evidence | Severity |
| --- | --- | --- | --- |
| `src/repositories/orderRepository.ts` | Index narrowing drops rows when the chosen rule is inside an `OR` (Reproduced: 45 vs 90) | `:43-71`, `:76`; rule chosen at `optimizeQuery.ts:41` | High: wrong results |
| `src/repositories/orderRepository.ts` | `in` is treated as index-friendly by the analyzer but has no index path, so it forces a full scan while `appliedIndexes` claims an index | `:51`; `optimizeQuery.ts:35`; `compileQuery.ts:87` | Low |
| `src/lib/auth/session.ts` | Missing header resolves to the admin (Reproduced) | `:22` | High in any real deployment |
| `src/lib/query/validateQuery.ts` | No check on sort direction, integer pagination, value-vs-field type, enum domain, or tree depth (Reproduced C4-C6, D1) | `:65-93` | Medium: Zod covers some of it on HTTP only |
| `src/lib/query/compileQuery.ts` | Raw interpolation of `direction` (`:71`); no `LIKE` escaping (`:38,41`); the string is never executed so its correctness is untested | `:64-90` | Medium once it is executed |
| `src/services/queryExecutionService.ts` | Denied and invalid requests are not audited; `FAILED` unreachable in practice | `:71-72` before `:80` | Medium for an audit claim |
| `src/services/queryExecutionService.ts` | Cache key `role:hash` relies on a 32-bit hash (Reproduced collision) | `:78`; `serializeQuery.ts:47-58` | Low today, easy fix |
| `src/services/queryConfigService.ts` | `update()` ignores status, so archived configs remain editable | `:53-78` | Low |
| `src/repositories/queryConfigRepository.ts` | `update`/`updateStatus`/`touchLastExecutedAt` find by id without scoping; safe only because the service checked first | `:80,112,124` | Medium: easy to misuse |
| `src/repositories/queryConfigRepository.ts` | `TEAM` == `PUBLIC` | `:26` | Low, but misleading in the UI |
| `src/lib/validation/querySchemas.ts` | Field enum is a hand-written copy of the catalog keys; nothing ties them together | `:13-23` vs `catalog.ts:13-95` | Low: drift risk |
| `src/hooks/useQueryWorkbench.ts` | Client role checks duplicate server policy | `:184-189` | Low |

The "What a junior engineer would likely miswrite here" line for `src/lib/auth/session.ts` above ("treat any supplied user id as authenticated") describes the current code: any *known* id in the header is accepted with no proof. That is by design for the demo (`session.ts:29-30`), but it should be read as a description of the code, not of a mistake it avoids.
