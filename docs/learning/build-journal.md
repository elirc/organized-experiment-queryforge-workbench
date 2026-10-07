# Build Journal

## Stage 1 — Project framing
Built: The product summary, stack choice, ownership model, and the structured-query approach.
Decision: Use a constrained query AST rather than freeform SQL.
Why: It makes validation, caching, docs, and permission-aware field exposure reviewable.

## Stage 2 — Persistence and domain shape
Built: `prisma/schema.prisma`, `src/types/queryBuilder.ts`, `src/lib/db/mockData.ts`, and `src/lib/db/mockDb.ts`.
Decision: Model the production Postgres/Prisma schema now, but run against mock repositories for a no-install learning setup.
Why: The codebase still teaches realistic schema thinking without requiring local infrastructure.

## Stage 3 — Auth, permissions, and request boundaries
Built: `src/lib/auth/session.ts`, `src/lib/auth/permissions.ts`, `src/lib/http/errors.ts`, `src/lib/http/responses.ts`, and the route handlers in `src/app/api/**/route.ts`.
Decision: Keep authorization explicit in services instead of hiding it in UI or repositories alone.
Why: Routes and services stay reviewable, and non-HTTP callers still hit the same rules.

## Stage 4 — Query engine and execution path
Built: `src/lib/query/catalog.ts`, `src/lib/query/validateQuery.ts`, `src/lib/query/compileQuery.ts`, `src/lib/query/optimizeQuery.ts`, `src/repositories/orderRepository.ts`, and `src/services/queryExecutionService.ts`.
Decision: Compile to a parameterized SQL-like string for telemetry, while executing against a mock dataset using the same AST.
Why: The project teaches safe query translation and execution without needing a live SQL engine.

## Stage 5 — Saved-query workflows and UI
Built: `src/services/queryConfigService.ts`, `src/hooks/useQueryWorkbench.ts`, `src/components/query-builder/QueryWorkbench.tsx`, and related builder panels.
Decision: Keep mutation/network logic in hooks and keep components focused on composition and event wiring.
Why: It preserves traceable request flow and avoids business logic hiding in JSX handlers.

## Stage 6 — Tests and documentation
Built: focused tests in `tests/**` plus architecture and learning docs in `docs/**`.
Decision: Write only tests that guard the most expensive production failure classes.
Why: The project stays lean while still teaching how seniors choose high-signal tests.

## Major Decisions

### Decision 1 — Query input format
Why it matters: This choice controls safety, validation complexity, caching strategy, and how easy the system is to extend.
Options:
- Freeform SQL text.
  Pros: Powerful and familiar to advanced users.
  Cons: Hard to validate safely, difficult to expose in a junior-friendly UI, and easy to misuse.
- SQL-like expression strings.
  Pros: More structured than raw SQL.
  Cons: Still requires parsing and still leaves room for unsafe syntax drift.
- Structured AST with nested groups and rules.
  Pros: Easy to validate, easy to cache, easy to document, and maps cleanly to AND/OR UI builders.
  Cons: More upfront typing and helper code.
Choice: Structured AST in `src/types/queryBuilder.ts`, validated by `src/lib/validation/querySchemas.ts` and `src/lib/query/validateQuery.ts`.
Why this beat the alternatives: It gives the strongest safety and teaching story while still feeling like a production internal tool.
What junior/mid/senior engineers notice:
- Junior: "This is more boilerplate than sending strings."
- Mid-level: "The AST makes UI-state and backend validation line up."
- Senior: "The AST is the only option here that scales safely into caching, permissions, and future field-level policy."

### Decision 2 — Real schema with mock execution
Why it matters: The project needed realistic database design without installing dependencies or local infrastructure.
Options:
- Pure mock app with no database schema.
  Pros: Fastest to scaffold.
  Cons: Teaches weak data modeling and hides real persistence concerns.
- Full Prisma + real Postgres runtime.
  Pros: Closest to production.
  Cons: Violates the no-install constraint and adds environment friction.
- Prisma schema plus mock repositories.
  Pros: Preserves production-style modeling while keeping the project runnable as a learning artifact.
  Cons: Repository code must bridge the gap between intended persistence and mock execution.
Choice: `prisma/schema.prisma` plus `src/lib/db/mockDb.ts` and repository classes.
Why this beat the alternatives: It preserves the strongest schema and architecture lessons without breaking the project constraint.
What junior/mid/senior engineers notice:
- Junior: "Why have Prisma if we are not executing against it?"
- Mid-level: "The interfaces and models still teach the right persistence boundaries."
- Senior: "This is the smallest compromise that keeps the architecture honest."

### Decision 3 — Ownership isolation instead of multi-tenancy
Why it matters: Data isolation rules shape repository contracts and future extensibility.
Options:
- Ignore isolation entirely.
  Pros: Fewer checks.
  Cons: Unrealistic and unsafe.
- Add full tenant-aware architecture immediately.
  Pros: Strong future story.
  Cons: Adds conceptual overhead the requirements did not justify.
- Implement explicit ownership + role-aware visibility now, and document the tenant upgrade path.
  Pros: Realistic for this app and keeps the current system teachable.
  Cons: Tenant columns still need to be added later.
Choice: Ownership/visibility rules in `src/repositories/queryConfigRepository.ts` and the multi-tenant upgrade note in `docs/architecture/auth-and-permissions.md`.
Why this beat the alternatives: It keeps isolation real without forcing an unnecessary organization model into a smaller learning product.
What junior/mid/senior engineers notice:
- Junior: "Private vs team vs public already covers a lot."
- Mid-level: "The repository method shapes already hint at future tenant scoping."
- Senior: "Good boundary design now avoids a rewrite when tenant context arrives later."

### Decision 4 — Service-first business logic
Why it matters: Where business rules live determines whether the system stays reviewable as APIs grow.
Options:
- Route-heavy handlers.
  Pros: Fewer files.
  Cons: Hard to test, duplicate-prone, and mixes HTTP concerns with domain rules.
- Repository-heavy business logic.
  Pros: Centralized persistence.
  Cons: Blurs data access with policy and lifecycle rules.
- Service layer between routes and repositories.
  Pros: Clear request boundary, testable rules, reusable domain workflow.
  Cons: Slightly more upfront structure.
Choice: `src/services/queryConfigService.ts` and `src/services/queryExecutionService.ts` own the domain workflow.
Why this beat the alternatives: It keeps routes slim, repositories focused, and tests targeted.
What junior/mid/senior engineers notice:
- Junior: "This feels like more indirection."
- Mid-level: "The extra layer is where the reusable rules actually belong."
- Senior: "This is what keeps the codebase readable after the third or fourth product surface."

## PR Slices

### Slice 1 — Domain contracts and persistence scaffolding
Purpose in one sentence: Define the production-shaped data model and the mock persistence layer the rest of the app builds on.
Novel logic files:
- `prisma/schema.prisma`
- `src/types/queryBuilder.ts`
- `src/lib/db/mockData.ts`
- `src/lib/db/mockDb.ts`
Reviewer focus:
- `prisma/schema.prisma`: verify the `QueryConfig` and `QueryExecution` indexes roughly match the lookup patterns; look around the model definitions.
- `src/lib/db/mockData.ts`: verify the seed data actually exercises pagination, multiple roles, and ownership; look around `createSeedOrders()` and `createSeedQueryConfigs()`.
- `src/lib/db/mockDb.ts`: verify the database factory clones seed state instead of reusing shared arrays; look around `createMockDatabase()`.
What a junior reviewer might approve too quickly: A tiny seed dataset that never exposes performance or isolation edge cases.

### Slice 2 — Auth, RBAC, and API boundary
Purpose in one sentence: Add the explicit request boundary so every route resolves auth, validates input, and returns stable errors.
Novel logic files:
- `src/lib/auth/session.ts`
- `src/lib/auth/permissions.ts`
- `src/lib/http/errors.ts`
- `src/lib/http/responses.ts`
- `src/app/api/query-configs/route.ts`
- `src/app/api/query-executions/route.ts`
Reviewer focus:
- `src/lib/auth/session.ts`: verify `requireSession()` rejects unknown users instead of defaulting silently; look around the header lookup. (Review result: unknown ids are rejected, but a missing header defaults silently to `user_admin` at `session.ts:22`. See the retrospective below.)
- `src/lib/auth/permissions.ts`: verify `VIEWER` never gets `queries:execute`; look around `rolePermissions`.
- `src/app/api/query-configs/route.ts`: verify `.parse()` runs before `QueryConfigService.create()`; look around `POST()`.
What a junior reviewer might approve too quickly: A route that calls the service before validating request shape.

### Slice 3 — Query engine and execution telemetry
Purpose in one sentence: Turn the structured AST into a safe execution path with metrics, cache behavior, and index-aware filtering.
Novel logic files:
- `src/lib/query/catalog.ts`
- `src/lib/query/validateQuery.ts`
- `src/lib/query/compileQuery.ts`
- `src/lib/query/optimizeQuery.ts`
- `src/lib/cache/queryCache.ts`
- `src/repositories/orderRepository.ts`
- `src/services/queryExecutionService.ts`
Reviewer focus:
- `src/lib/query/validateQuery.ts`: verify unsupported operators and oversized pages are rejected; look around `assertSafeQueryDefinition()`.
- `src/repositories/orderRepository.ts`: verify filtering happens before pagination and `rowsScanned` reflects candidate size; look around `execute()`.
- `src/services/queryExecutionService.ts`: verify cache hits still create/finalize execution rows; look around `executeInternal()`.
What a junior reviewer might approve too quickly: Caching that skips execution logging because it "didn't really run."

### Slice 4 — Saved-query lifecycle and ownership rules
Purpose in one sentence: Add saved-query CRUD, visibility scoping, and lifecycle transitions.
Novel logic files:
- `src/repositories/queryConfigRepository.ts`
- `src/services/queryConfigService.ts`
- `src/app/api/query-configs/[queryConfigId]/route.ts`
- `src/app/api/query-configs/[queryConfigId]/status/route.ts`
- `src/app/api/query-configs/[queryConfigId]/execute/route.ts`
Reviewer focus:
- `src/repositories/queryConfigRepository.ts`: verify private configs do not leak through `findAccessibleById()`; look around `canReadConfig()`.
- `src/services/queryConfigService.ts`: verify only owner/admin can update or transition a config; look around `update()` and `transitionStatus()`.
- `src/app/api/query-configs/[queryConfigId]/status/route.ts`: verify the route parses `transitionQueryStatusSchema` before calling the service.
What a junior reviewer might approve too quickly: Returning `Forbidden` instead of `NotFound` for private configs, which leaks record existence.

### Slice 5 — Client orchestration, docs, and tests
Purpose in one sentence: Expose the backend through a learning-oriented UI and lock in the highest-risk behaviors with tests and flow docs.
Novel logic files:
- `src/hooks/useQueryWorkbench.ts`
- `src/components/query-builder/QueryWorkbench.tsx`
- `src/components/query-builder/FilterGroupEditor.tsx`
- `tests/auth/queryExecutionAuthorization.test.ts`
- `tests/services/queryConfigStatusTransition.test.ts`
- `tests/services/queryConfigIsolation.test.ts`
- `tests/validation/querySchemas.test.ts`
Reviewer focus:
- `src/hooks/useQueryWorkbench.ts`: verify query invalidation keys match the mutated resources; look around the mutation `onSuccess` handlers.
- `src/components/query-builder/FilterGroupEditor.tsx`: verify nested rule edits stay immutable; look around the change handlers.
- `tests/services/queryConfigIsolation.test.ts`: verify the test is checking a truly private config, not a shared one.
What a junior reviewer might approve too quickly: UI-only permission hiding without server-side enforcement tests.

## Retrospective: journal claims vs code

Each claim made above was checked against the source in a later review.

| Journal claim | What the code does | Verdict |
| --- | --- | --- |
| Stage 2: "Model the production Postgres/Prisma schema now" | The schema exists but is never loaded; field names differ from runtime records (`configJson` vs `definition`, `parametersJson` vs `parameters`) and two denormalized names exist only at runtime (see `docs/architecture/domain-model.md`) | Partly |
| Stage 4: "Compile to a parameterized SQL-like string for telemetry, while executing against a mock dataset using the same AST" | True, but the two interpretations differ: `contains` wildcards, string-vs-number equality (Reproduced) | Partly |
| Decision 1: the AST "gives the strongest safety" | Holds for values and field names. Sort direction is only Zod-checked (Reproduced C4) | Mostly |
| Decision 3: "keeps isolation real" | Real for saved-query metadata; `TEAM` is not a boundary (`queryConfigRepository.ts:26`) and order rows have no isolation at all | Partly |
| Slice 1 reviewer focus: seed data "exercises pagination, multiple roles, and ownership" | Pagination and ownership yes; but region and status are perfectly correlated (`mockData.ts:98,100`), which hides the OR-narrowing bug, and the seeded `rowCount: 23` is wrong (actual 45) | Partly |
| Slice 2 reviewer focus: `requireSession()` "rejects unknown users instead of defaulting silently" | Rejects unknown and empty ids, but **defaults silently to `user_admin` when the header is missing** (`session.ts:22`, Reproduced) | Wrong as stated |
| Slice 3 reviewer focus: "`rowsScanned` reflects candidate size" | True; and that candidate set is exactly what is wrong under OR (finding F1) | True, with a caveat |
| Slice 3 reviewer focus: "cache hits still create/finalize execution rows" | True (`queryExecutionService.ts:80-105`) | True |
| Slice 4: "Returning `Forbidden` instead of `NotFound` for private configs leaks record existence" | Implemented for reads (`queryConfigRepository.ts:39-41`); writes to visible-but-not-owned configs return 403, which is fine | True |
| Stage 6: tests "guard the most expensive production failure classes" | Four negative-path tests; none covers result correctness, which is where the most expensive bug (F1) lives | Partly |

The pattern is consistent: the policy layer (who may do what) matches the journal well; the execution layer (whether the answer is right) was under-tested, and that is where every Reproduced bug sits.
