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
Where to look: `src/repositories/queryExecutionRepository.ts` — `createRunning()` and `finalize()` persist every query run, including failures and cache hits.
Also see: `src/services/queryExecutionService.ts` for how those records are created on both cache-hit and cache-miss paths.
Risk if wrong: Production incidents become hard to reconstruct and performance regressions become anecdotal instead of measurable.

## Query optimization
Where to look: `src/lib/query/optimizeQuery.ts` — `analyzeQueryDefinition()` identifies index-friendly rules and enforces a safe page-size cap.
Also see: `src/repositories/orderRepository.ts` where `getIndexedCandidates()` uses the analysis to shrink the scan set.
Risk if wrong: Queries remain logically correct but become needlessly expensive as data volume grows.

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
