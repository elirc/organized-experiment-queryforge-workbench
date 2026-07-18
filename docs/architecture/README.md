# Architecture Overview

QueryForge Workbench is a backend-first Next.js app for building safe dynamic queries over a constrained `orders` dataset. The UI sends a structured query definition, the API validates it with Zod, services apply auth and lifecycle rules, repositories execute against a mock-backed dataset, and execution metrics are persisted for observability.

Top-level folders and how they relate:

- `src/app` holds the app router entrypoints. UI entry pages live in `src/app/page.tsx` and `src/app/queries/page.tsx`, while API boundaries live in files like `src/app/api/query-configs/route.ts` and `src/app/api/query-executions/route.ts`.
- `src/components` holds presentation and provider code. `src/components/query-builder/QueryWorkbench.tsx` composes the screen, and `src/components/auth/DemoSessionProvider.tsx` injects the active demo identity into every request.
- `src/hooks` holds client orchestration. `src/hooks/useDemoSession.ts` resolves the active session and `src/hooks/useQueryWorkbench.ts` owns data fetching and mutation flow for the workbench.
- `src/lib` holds shared infrastructure and policies. Auth is centralized in `src/lib/auth/session.ts` and `src/lib/auth/permissions.ts`, query metadata and compilation live in `src/lib/query/catalog.ts`, `src/lib/query/validateQuery.ts`, and `src/lib/query/compileQuery.ts`, and mock persistence starts in `src/lib/db/mockDb.ts`.
- `src/services` holds business logic. `src/services/queryConfigService.ts` owns saved-query rules and status transitions, while `src/services/queryExecutionService.ts` owns compilation, caching, repository execution, and execution history persistence.
- `src/repositories` holds data access boundaries. `src/repositories/queryConfigRepository.ts` scopes query config reads by owner/visibility, `src/repositories/orderRepository.ts` runs filter/sort/pagination against the orders dataset, and `src/repositories/queryExecutionRepository.ts` records audit-style execution history.
- `prisma` holds the intended production schema. `prisma/schema.prisma` models the PostgreSQL/Prisma shape even though the learning build runs against mock repositories.
- `tests` holds focused behavioral tests for auth, validation, lifecycle transitions, and ownership isolation. Examples: `tests/auth/queryExecutionAuthorization.test.ts` and `tests/services/queryConfigIsolation.test.ts`.
- `docs` holds the code-anchored learning material. The most flow-oriented files are `docs/architecture/request-lifecycle.md` and `docs/learning/flow-traces.md`.
