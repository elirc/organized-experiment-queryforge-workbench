/*
 * What this file does:
 * Persists execution history and scopes read access to the caller's visible execution records.
 * What calls it:
 * src/services/queryExecutionService.ts and execution history API routes.
 * What it calls:
 * src/lib/db/mockDb.ts and src/lib/http/errors.ts.
 * One thing a junior engineer would likely get wrong:
 * Recording only successful runs, which removes the forensic trail for failed or rejected executions.
 */
import { getMockDatabase, MockDatabase } from "@/lib/db/mockDb";
import { NotFoundError } from "@/lib/http/errors";
import { DemoSession } from "@/types/auth";
import { QueryExecutionRecord } from "@/types/queryBuilder";

export class QueryExecutionRepository {
  constructor(private readonly db: MockDatabase = getMockDatabase()) {}

  listForSession(session: DemoSession) {
    if (session.user.role === "ADMIN") {
      return [...this.db.queryExecutions].sort((left, right) =>
        right.executedAt.localeCompare(left.executedAt)
      );
    }

    // ⚠️ SENIOR NOTE: Execution history can leak sensitive operational behavior even
    // when query results themselves are safe, so non-admin reads stay actor-scoped.
    return this.db.queryExecutions
      .filter((execution) => execution.actorId === session.user.id)
      .sort((left, right) => right.executedAt.localeCompare(left.executedAt));
  }

  createRunning(
    input: Omit<
      QueryExecutionRecord,
      "status" | "rowCount" | "durationMs" | "rowsScanned" | "cacheHit" | "errorMessage" | "executedAt" | "id"
    >
  ) {
    const record: QueryExecutionRecord = {
      id: this.db.nextId("exec"),
      status: "RUNNING",
      rowCount: 0,
      rowsScanned: 0,
      durationMs: 0,
      cacheHit: false,
      errorMessage: null,
      executedAt: new Date().toISOString(),
      ...input
    };

    this.db.queryExecutions.unshift(record);
    return record;
  }

  finalize(
    id: string,
    input: Pick<
      QueryExecutionRecord,
      "status" | "rowCount" | "rowsScanned" | "durationMs" | "cacheHit" | "errorMessage"
    >
  ) {
    const record = this.db.queryExecutions.find((candidate) => candidate.id === id);

    if (!record) {
      throw new NotFoundError("Query execution not found.");
    }

    Object.assign(record, input);
    return record;
  }
}
