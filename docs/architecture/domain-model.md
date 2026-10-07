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
  Schema/model file: there is no orders model in `prisma/schema.prisma`; the only trace there is the free-text `datasetKey` column on `QueryConfig` and `QueryExecution` (lines 54 and 74). The executable learning dataset lives in `src/lib/query/catalog.ts` as `ORDERS_DATASET_SCHEMA` and in `src/lib/db/mockData.ts` as `createSeedOrders()`.
  Primary service owner: `src/services/datasetService.ts` via `getOrdersSchema()` and `src/services/queryExecutionService.ts` via `executeInternal()`.

Notes:

- The query definition itself is a structured AST, not a standalone entity table. Its contract lives in `src/types/queryBuilder.ts` as `QueryDefinition`, `FilterGroup`, and `FilterRule`.
- Query ownership is first-class today through `ownerId` and `visibility` in `QueryConfigRecord` (`src/types/queryBuilder.ts`) and enforced in `src/repositories/queryConfigRepository.ts`.

## Correction: the Prisma schema is not the runtime model

`prisma/schema.prisma` is never loaded: nothing under `src/` imports `@prisma/client`. The model the code actually uses is the TypeScript records in `src/types/queryBuilder.ts` and `src/types/auth.ts`, stored in arrays by `src/lib/db/mockDb.ts:20-26`. There is also no `orders` model in the schema; the orders dataset exists only as `OrderRecord` (`src/types/queryBuilder.ts:122-133`) and the 180 seed rows from `createSeedOrders()` (`src/lib/db/mockData.ts:89-115`). The two shapes differ:

| Concept | `prisma/schema.prisma` | Runtime record (`src/types/queryBuilder.ts`) | Consequence |
| --- | --- | --- | --- |
| Saved definition | `configJson Json` (line 55) | `definition: QueryDefinition` (line 69) | A port has to map the name and re-validate JSON read back from the DB |
| Description | `description String?` (line 51) | `description: string` (line 65) | Zod defaults it to `""` (`querySchemas.ts:90`), so the runtime never stores null |
| Owner display name | not stored | `ownerName` (line 72) | Denormalized copy; renaming a user would leave stale names |
| Actor display name | not stored | `actorName` (line 82) | Same |
| Parameters | `parametersJson Json` (line 77) | `parameters: Array<string \| number>` (line 86) | Name mismatch only |
| Dataset key | `datasetKey String` (lines 54, 74) | `DatasetKey = "orders"` (line 1) | The DB would accept any string; only code restricts it |

## Constraints in the schema and what they do (and do not) guarantee

| Constraint | Where | What it guarantees | What it does not |
| --- | --- | --- | --- |
| `User.email @unique` | line 39 | No duplicate emails | Nothing about the `x-demo-user` header, which uses `id` |
| `QueryConfig.status @default(DRAFT)` | line 52 | New rows start as drafts (the mock repository mirrors this at `queryConfigRepository.ts:60`) | Legal transitions; those exist only in `queryConfigService.ts:19-23` |
| `@@index([ownerId, status])` | line 64 | Fast "my configs by status" | `canReadConfig()` also needs `visibility`, which is not indexed |
| `@@index([queryHash])` | line 65 | Fast lookup by hash | Uniqueness: two configs may share a hash, and the 32-bit hash can collide across different queries (README finding F5) |
| `QueryExecution.queryConfigId String?` | lines 70-71 | Ad-hoc runs can have no config | No `onDelete` rule, so deleting a config with history would fail on the FK (there is no delete endpoint today) |
| `@@index([actorId, executedAt(sort: Desc)])` | line 86 | Matches the non-admin history query (`queryExecutionRepository.ts:28-30`) | The admin query (`:20-23`) has no actor filter and would scan |
| No `@@unique` on `QueryConfig.name` | lines 48-66 | Two saved queries can share a name | |
| No version / `updatedAt` check on update | `updatedAt @updatedAt` (line 62) only records time | | Two concurrent PATCHes would be last-write-wins once this runs on a real DB |

## Enum values and how often the code produces them

| Enum value | Produced by | In practice |
| --- | --- | --- |
| `QueryConfigStatus.DRAFT` | `queryConfigRepository.ts:60` on every create | Common |
| `ACTIVE`, `ARCHIVED` | `transitionStatus()` (`queryConfigService.ts:80-97`) | The UI offers only `DRAFT -> ACTIVE` and `ACTIVE -> ARCHIVED` (`src/components/query-builder/SavedQueryList.tsx:70-82`); `DRAFT -> ARCHIVED` is legal but reachable only by direct API call |
| `QueryVisibility.TEAM` vs `PUBLIC` | user choice | **Behave identically:** `canReadConfig()` treats both as readable by everyone (`queryConfigRepository.ts:26`). There is no team concept anywhere |
| `QueryExecutionStatus.RUNNING` | `createRunning()` (`queryExecutionRepository.ts:41`) | Always overwritten in the same synchronous call; never observable over HTTP |
| `SUCCEEDED` | `finalize()` on cache hit and miss (`queryExecutionService.ts:94,112`) | Every recorded run |
| `FAILED` | catch block (`queryExecutionService.ts:141`) | Requires `orderRepository.execute()` to throw; nothing in the validated path does, so effectively never |

## Fields written but never read

Found with `grep -rn` over `src/` (types and seed data excluded):

- `QueryConfig.queryHash` is written by `create()` / `update()` (`queryConfigService.ts:47,76`) but never read; execution recomputes the hash (`queryExecutionService.ts:74`). Seed configs store placeholder strings such as `"qry_nia_seed"` (`mockData.ts:130`) that are not real hashes, and nothing notices.
- `CompiledQueryPlan.estimatedCost` and `appliedIndexes` (`compileQuery.ts:87-88`) are returned to the client but no component renders them.
- `QueryExecutionRecord.errorMessage` and `parameters` are stored but `ExecutionHistoryTable.tsx` does not display them; `compiledSql` is also not shown in history (only the live `result.compiled.sql` is, `QueryResultsTable.tsx:25`).
- `OrdersDatasetSchema.indexedFields` and `defaultSort` (`catalog.ts:102-103`) are sent by the schema API but nothing on the client reads them.
- `touchLastExecutedAt()` also sets `updatedAt` (`queryConfigRepository.ts:128`), so "updated" in the list means "edited **or** run".

## Exercise

**Goal:** prove to yourself that `TEAM` visibility is not a team boundary.
**Check:** with the dev server running, sign in as `user_viewer` (a VIEWER with no relation to Jules) and call `GET /api/query-configs/cfg_team_fulfillment` with header `x-demo-user: user_viewer`. It returns 200 with the full definition, because `canReadConfig()` returns true for any `TEAM` config (`queryConfigRepository.ts:26`). Then write down what the schema would need (a `Team` model, membership, a `teamId` on `QueryConfig`) before `TEAM` could mean anything.
