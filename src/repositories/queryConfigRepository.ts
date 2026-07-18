/*
 * What this file does:
 * Encapsulates saved query persistence, visibility scoping, and update operations.
 * What calls it:
 * src/services/queryConfigService.ts and src/services/queryExecutionService.ts.
 * What it calls:
 * src/lib/db/mockDb.ts and shared query/auth types.
 * One thing a junior engineer would likely get wrong:
 * Fetching by id without ownership/visibility scoping, which is how cross-user data leaks happen.
 */
import { getMockDatabase, MockDatabase } from "@/lib/db/mockDb";
import { NotFoundError } from "@/lib/http/errors";
import { DemoSession } from "@/types/auth";
import { QueryConfigRecord, QueryConfigStatus, QueryDefinition, QueryVisibility } from "@/types/queryBuilder";

function canReadConfig(session: DemoSession, config: QueryConfigRecord) {
  // ⚠️ SENIOR NOTE: Read-scope rules live here so every fetch path uses the same isolation logic.
  if (session.user.role === "ADMIN") {
    return true;
  }

  if (config.ownerId === session.user.id) {
    return true;
  }

  return config.visibility === "TEAM" || config.visibility === "PUBLIC";
}

export class QueryConfigRepository {
  constructor(private readonly db: MockDatabase = getMockDatabase()) {}

  listForSession(session: DemoSession) {
    return this.db.queryConfigs.filter((config) => canReadConfig(session, config));
  }

  findAccessibleById(session: DemoSession, id: string) {
    const config = this.db.queryConfigs.find((candidate) => candidate.id === id);

    if (!config || !canReadConfig(session, config)) {
      throw new NotFoundError("Query config was not found for this user.");
    }

    return config;
  }

  create(input: {
    name: string;
    description: string;
    visibility: QueryVisibility;
    definition: QueryDefinition;
    queryHash: string;
    ownerId: string;
    ownerName: string;
  }) {
    const now = new Date().toISOString();
    const record: QueryConfigRecord = {
      id: this.db.nextId("cfg"),
      name: input.name,
      description: input.description,
      status: "DRAFT",
      visibility: input.visibility,
      datasetKey: input.definition.datasetKey,
      definition: structuredClone(input.definition),
      queryHash: input.queryHash,
      ownerId: input.ownerId,
      ownerName: input.ownerName,
      lastExecutedAt: null,
      createdAt: now,
      updatedAt: now
    };

    this.db.queryConfigs.unshift(record);
    return record;
  }

  update(
    id: string,
    input: Partial<Pick<QueryConfigRecord, "name" | "description" | "visibility" | "definition" | "queryHash">>
  ) {
    const config = this.db.queryConfigs.find((candidate) => candidate.id === id);

    if (!config) {
      throw new NotFoundError("Query config not found.");
    }

    if (input.name !== undefined) {
      config.name = input.name;
    }

    if (input.description !== undefined) {
      config.description = input.description;
    }

    if (input.visibility !== undefined) {
      config.visibility = input.visibility;
    }

    if (input.definition !== undefined) {
      config.definition = structuredClone(input.definition);
      config.datasetKey = input.definition.datasetKey;
    }

    if (input.queryHash !== undefined) {
      config.queryHash = input.queryHash;
    }

    config.updatedAt = new Date().toISOString();
    return config;
  }

  updateStatus(id: string, status: QueryConfigStatus) {
    const config = this.db.queryConfigs.find((candidate) => candidate.id === id);

    if (!config) {
      throw new NotFoundError("Query config not found.");
    }

    config.status = status;
    config.updatedAt = new Date().toISOString();
    return config;
  }

  touchLastExecutedAt(id: string) {
    const config = this.db.queryConfigs.find((candidate) => candidate.id === id);

    if (config) {
      config.lastExecutedAt = new Date().toISOString();
      config.updatedAt = config.lastExecutedAt;
    }
  }
}
