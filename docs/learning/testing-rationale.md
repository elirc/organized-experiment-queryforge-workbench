# Testing Rationale

`tests/auth/queryExecutionAuthorization.test.ts` — `rejects a viewer executing an ad-hoc query`

This test protects the `queries:execute` permission boundary in `src/services/queryExecutionService.ts`. In production, this catches the class of regression where a read-only role can suddenly trigger expensive workloads or discover data through side-channel execution behavior. A fuller production test suite would add route-level integration coverage for `src/app/api/query-executions/route.ts`, plus matrix tests over every role/permission combination.

`tests/validation/querySchemas.test.ts` — `rejects a malformed request payload at the Zod boundary`

This test protects `createQueryConfigSchema` in `src/lib/validation/querySchemas.ts`. In production, it catches contract drift between the client and server before malformed requests create partial state or obscure runtime errors inside services. A fuller production test suite would validate more bad payload families, including invalid nested groups, unsupported enum values, and route-level error payload shape.

`tests/services/queryConfigStatusTransition.test.ts` — `rejects archived queries being moved back to active`

This test protects the lifecycle rules in `src/services/queryConfigService.ts`, specifically `allowedStatusTransitions` and `transitionStatus()`. In production, this catches a subtle but expensive bug class where old or intentionally disabled configurations re-enter live workflows without review. A fuller production test suite would exercise every allowed and disallowed transition, including owner/admin differences and route-level responses from `src/app/api/query-configs/[queryConfigId]/status/route.ts`.

`tests/services/queryConfigIsolation.test.ts` — `prevents one analyst from reading another analyst's private query`

This test protects the ownership boundary in `src/repositories/queryConfigRepository.ts` and `src/services/queryConfigService.ts`. In production, it catches the exact category of leak that often later becomes a multi-tenant incident once organizations are added. A fuller production test suite would include list-level isolation checks, admin bypass cases, and execution-history scoping tests in `src/repositories/queryExecutionRepository.ts`.
