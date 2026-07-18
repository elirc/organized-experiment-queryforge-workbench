# Domain Model

```mermaid
erDiagram
  User ||--o{ QueryConfig : owns
  User ||--o{ QueryExecution : runs
  QueryConfig ||--o{ QueryExecution : source_for

  User {
    string id
    string email
    string name
    enum role
  }

  QueryConfig {
    string id
    string name
    enum status
    enum visibility
    string datasetKey
    json configJson
    string queryHash
    string ownerId
  }

  QueryExecution {
    string id
    string queryConfigId
    string actorId
    string datasetKey
    string queryHash
    string compiledSql
    int rowCount
    int rowsScanned
    int durationMs
    boolean cacheHit
    enum status
  }
```

Entities and ownership:

- `User`
  Schema/model file: `prisma/schema.prisma` in the `model User` block.
  Primary service owner: auth is resolved in `src/lib/auth/session.ts` via `requireSession()`, and permissions are mapped in `src/lib/auth/permissions.ts` via `assertPermission()`.

- `QueryConfig`
  Schema/model file: `prisma/schema.prisma` in the `model QueryConfig` block.
  Primary service owner: `src/services/queryConfigService.ts` via `create()`, `update()`, `getById()`, `listForSession()`, and `transitionStatus()`.

- `QueryExecution`
  Schema/model file: `prisma/schema.prisma` in the `model QueryExecution` block.
  Primary service owner: `src/services/queryExecutionService.ts` via `executeAdHoc()`, `executeSaved()`, and `listExecutions()`.

- `Orders dataset view`
  Schema/model file: the production-facing abstraction is `datasetKey = "orders"` in `prisma/schema.prisma`, while the executable learning dataset lives in `src/lib/query/catalog.ts` as `ORDERS_DATASET_SCHEMA` and in `src/lib/db/mockData.ts` as `createSeedOrders()`.
  Primary service owner: `src/services/datasetService.ts` via `getOrdersSchema()` and `src/services/queryExecutionService.ts` via `executeInternal()`.

Notes:

- The query definition itself is a structured AST, not a standalone entity table. Its contract lives in `src/types/queryBuilder.ts` as `QueryDefinition`, `FilterGroup`, and `FilterRule`.
- Query ownership is first-class today through `ownerId` and `visibility` in `QueryConfigRecord` (`src/types/queryBuilder.ts`) and enforced in `src/repositories/queryConfigRepository.ts`.
