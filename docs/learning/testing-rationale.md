# Testing Rationale

`tests/auth/queryExecutionAuthorization.test.ts` — `rejects a viewer executing an ad-hoc query`

This test protects the `queries:execute` permission boundary in `src/services/queryExecutionService.ts`. In production, this catches the class of regression where a read-only role can suddenly trigger expensive workloads or discover data through side-channel execution behavior. A fuller production test suite would add route-level integration coverage for `src/app/api/query-executions/route.ts`, plus matrix tests over every role/permission combination.

`tests/validation/querySchemas.test.ts` — `rejects a malformed request payload at the Zod boundary`

This test protects `createQueryConfigSchema` in `src/lib/validation/querySchemas.ts`. In production, it catches contract drift between the client and server before malformed requests create partial state or obscure runtime errors inside services. A fuller production test suite would validate more bad payload families, including invalid nested groups, unsupported enum values, and route-level error payload shape.

`tests/services/queryConfigStatusTransition.test.ts` — `rejects archived queries being moved back to active`

This test protects the lifecycle rules in `src/services/queryConfigService.ts`, specifically `allowedStatusTransitions` and `transitionStatus()`. In production, this catches a subtle but expensive bug class where old or intentionally disabled configurations re-enter live workflows without review. A fuller production test suite would exercise every allowed and disallowed transition, including owner/admin differences and route-level responses from `src/app/api/query-configs/[queryConfigId]/status/route.ts`.

`tests/services/queryConfigIsolation.test.ts` — `prevents one analyst from reading another analyst's private query`

This test protects the ownership boundary in `src/repositories/queryConfigRepository.ts` and `src/services/queryConfigService.ts`. In production, it catches the exact category of leak that often later becomes a multi-tenant incident once organizations are added. A fuller production test suite would include list-level isolation checks, admin bypass cases, and execution-history scoping tests in `src/repositories/queryExecutionRepository.ts`.

## Test inventory (counted)

| File | `describe` | `it` | Layer exercised | Assertion |
| --- | --- | --- | --- | --- |
| `tests/auth/queryExecutionAuthorization.test.ts` | 1 | 1 | `QueryExecutionService` with an isolated DB | throws `/cannot perform permission "queries:execute"/i` |
| `tests/validation/querySchemas.test.ts` | 1 | 1 | `createQueryConfigSchema.safeParse` | `success === false` |
| `tests/services/queryConfigStatusTransition.test.ts` | 1 | 1 | `QueryConfigService.transitionStatus` | throws `/cannot move query config from archived to active/i` |
| `tests/services/queryConfigIsolation.test.ts` | 1 | 1 | `QueryConfigService.getById` | throws `/query config was not found for this user/i` |

Total: 4 files, 4 tests, 4 assertions. All four are negative-path tests. No test exercises `compileQueryPlan()`, `OrderRepository.execute()`, `queryMatcher`, `createQueryHash()`, the cache, any route handler, or any React code. The suite runs with `vitest run` and needs the `@/` alias from `vitest.config.ts:7-9`, so it cannot be run with plain `node`; it was **not** run for this revision (no installs were allowed).

Two details in the existing tests are worth knowing. `querySchemas.test.ts:10-23` fails for three reasons at once (`name` too short, empty `children`, string `pageSize`), so it would still pass if any two of those checks were removed. `queryExecutionAuthorization.test.ts` asserts the throw but not that no history row was written; given finding F7 that is the right behavior today, but it is not pinned.

## A dependency-free Check ladder (actually run)

The pure functions were copied into a scratch `lib.mjs` with TypeScript annotations removed and no other changes to logic: `validateQuery.ts:15-93`, `optimizeQuery.ts:21-53`, `compileQuery.ts:14-90`, `queryMatcher.ts:13-56`, `serializeQuery.ts:13-58`, `createSeedOrders()` (`mockData.ts:89-115`), `OrderRepository` (`orderRepository.ts:16-108`) and `QueryResultCache` (`queryCache.ts:28-62`). `ValidationBoundaryError` was replaced by a minimal stand-in that keeps the message, and `OrderRepository` takes `{ orders }` instead of the mock DB. The catalog was reduced to each field's `key`, `type`, `operators`, `indexed` and `sortable`. Checks were written as `node:test` cases and run with `node --test` on Node 22.16. Every output below is quoted from that run.

| # | Goal | Check (input) | Real output |
| --- | --- | --- | --- |
| C1 | Baseline compile | `status equals pending` | `SELECT * FROM "orders_view" WHERE "status" = $1 ORDER BY "createdAt" DESC LIMIT 25 OFFSET 0`, parameters `["pending"]`, `appliedIndexes ["status"]`, `estimatedCost 12` |
| C2 | OR + index narrowing | `status = pending OR customerRegion = EMEA` | repository `totalCount 45 rowsScanned 45`; brute force `90` |
| C2b | Nested OR | `AND(OR(customerRegion = APAC, totalCents > 200000))` | repository `45`; brute force `97` |
| C3 | Seed distribution | count region/status pairs | `NA/pending 45, EMEA/processing 45, APAC/shipped 45, LATAM/cancelled 45` (no other pairs); the seeded Nia query returns `totalCount 45, rowsScanned 45`, 25 rows on page 1 |
| C4 | Service validator vs sort direction | `direction: "desc; drop table orders_view --"` | validator does not throw; SQL `... ORDER BY "createdAt" DESC; DROP TABLE ORDERS_VIEW -- LIMIT 25 OFFSET 0` |
| C5 | Pagination types | `page 1.5, pageSize 2.5`; then `page NaN` | `LIMIT 2.5 OFFSET 1.25`; `LIMIT 10 OFFSET NaN` and 0 records |
| C6 | Value types | `totalCents equals "50000"` vs `50000`; `status equals "nonsense"` | `0` vs `1`; parameters `["50000"]`; `0` |
| C7 | `contains "%"` | compile and execute | parameters `["%%%"]`; mock `totalCount 0` |
| C8 | Hash canonicality | swap two AND children; change only ids | `qry_2250ae65` vs `qry_ccd8cf85` (same 15 rows); different ids -> same `qry_2250ae65` |
| C9 | Hash collisions | random 8-char `customerName contains` values | collision after 44,057 values: `"71h5uclm"` and `"gmgnu9sp"` -> `qry_52ea9c2d`; cache returned the first query's entry for the second |
| C10 | Cache eviction | `maxEntries 2`: set a, set b, set b again | `a` evicted (`null`), `b = 3`; a recently read key is also evicted (FIFO) |
| C11 | Edge cases | `between [200000, 100000]`; `status in [pending] AND customerRegion = NA` | `0` rows; `rowsScanned 180` (the leading rule is `in`, which has no index path) with `totalCount 45` |
| S1 | Session default | `requireSession` logic with `Headers` | no header -> `user_admin`; `""` -> throws; `mallory` -> throws; `user_admin` -> `user_admin` |
| D1 | Deep nesting | groups nested 1,000 / 10,000 / 100,000 deep | 1,000 passes all three functions; 10,000 and 100,000 throw `RangeError` in validate, compile and match |

C9 used `crypto.randomInt`, so a re-run finds a different pair after a different count; the specific pair above was then re-checked deterministically and collides every time. A first attempt with 400,000 sequential values (`"c0"`, `"c1"`, ...) found no collision; sequential inputs are a poor test of a hash.

## Tests worth adding (in priority order)

1. **OR-group correctness:** for a handful of definitions, assert `OrderRepository.execute(d).totalCount` equals a brute-force `orders.filter(r => matchesGroup(r, d.root)).length`. This fails today (C2, C2b) and guards any future optimizer.
2. **Missing-header default:** `requireSession()` with no header should throw 401. Fails today (S1).
3. **Validator completeness:** `assertSafeQueryDefinition()` should reject a bad sort direction, non-integer or `NaN` pagination, value types that do not match the field type, and enum values outside the field's domain (C4-C6).
4. **Cache key:** two different definitions must not share a cache entry; use the C9 pair as a fixture.
5. **Audit coverage:** decide whether denied and invalid executions should be recorded; then pin the decision either way.
6. **Route mapping:** a malformed JSON body returns 400, not 500.
7. **Role matrix:** one table-driven test over the matrix in `auth-and-permissions.md`, including "analyst can run another analyst's TEAM config".
8. **Seed sanity:** the seeded execution row's `rowCount` matches what the query actually returns (fails today: 23 vs 45).
