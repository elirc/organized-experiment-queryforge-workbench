/*
 * What this file does:
 * Coordinates safe query execution, cache checks, repository scans, and execution history persistence.
 * What calls it:
 * Execution API routes and tests.
 * What it calls:
 * Query validation, compilation, cache, repositories, and QueryConfigService.
 * One thing a junior engineer would likely get wrong:
 * Skipping execution persistence on cache hits, which removes visibility into how often queries actually run.
 */
import { assertPermission } from "@/lib/auth/permissions";
import { queryResultCache } from "@/lib/cache/queryCache";
import { compileQueryPlan } from "@/lib/query/compileQuery";
import { createQueryHash } from "@/lib/query/serializeQuery";
import { assertSafeQueryDefinition } from "@/lib/query/validateQuery";
import { ValidationBoundaryError } from "@/lib/http/errors";
import { OrderRepository } from "@/repositories/orderRepository";
import { QueryExecutionRepository } from "@/repositories/queryExecutionRepository";
import { QueryConfigRepository } from "@/repositories/queryConfigRepository";
import { DemoSession } from "@/types/auth";
import { QueryDefinition } from "@/types/queryBuilder";

import { QueryConfigService } from "@/services/queryConfigService";

export class QueryExecutionService {
  constructor(
    private readonly orderRepository = new OrderRepository(),
    private readonly queryExecutionRepository = new QueryExecutionRepository(),
    private readonly queryConfigRepository = new QueryConfigRepository(),
    private readonly queryConfigService = new QueryConfigService(this.queryConfigRepository)
  ) {}

  listExecutions(session: DemoSession) {
    assertPermission(session, "executions:read");
    return this.queryExecutionRepository.listForSession(session);
  }

  executeAdHoc(session: DemoSession, definition: QueryDefinition) {
    return this.executeInternal({
      session,
      definition,
      queryConfigId: null
    });
  }

  executeSaved(session: DemoSession, queryConfigId: string) {
    assertPermission(session, "queries:execute");
    const config = this.queryConfigRepository.findAccessibleById(session, queryConfigId);

    if (config.status === "ARCHIVED") {
      throw new ValidationBoundaryError(
        "Archived queries cannot be executed. Restore or duplicate the query instead."
      );
    }

    const result = this.executeInternal({
      session,
      definition: config.definition,
      queryConfigId: config.id
    });

    this.queryConfigService.touchLastExecutedAt(config.id);
    return result;
  }

  private executeInternal(input: {
    session: DemoSession;
    definition: QueryDefinition;
    queryConfigId: string | null;
  }) {
    assertPermission(input.session, "queries:execute");
    assertSafeQueryDefinition(input.definition);

    const queryHash = createQueryHash(input.definition);
    const compiled = compileQueryPlan(input.definition);
    // ⚠️ SENIOR NOTE: Role is part of the cache key to avoid reusing results across
    // authorization contexts if field-level or row-level visibility gets added later.
    const cacheKey = `${input.session.user.role}:${queryHash}`;
    const startedAt = Date.now();
    const runningExecution = this.queryExecutionRepository.createRunning({
      queryConfigId: input.queryConfigId,
      actorId: input.session.user.id,
      actorName: input.session.user.name,
      datasetKey: input.definition.datasetKey,
      queryHash,
      compiledSql: compiled.sql,
      parameters: compiled.parameters
    });
    const cachedResult = queryResultCache.get(cacheKey);

    if (cachedResult) {
      const durationMs = Date.now() - startedAt;
      const execution = this.queryExecutionRepository.finalize(runningExecution.id, {
        status: "SUCCEEDED",
        rowCount: cachedResult.totalCount,
        rowsScanned: cachedResult.rowsScanned,
        durationMs,
        cacheHit: true,
        errorMessage: null
      });

      return {
        ...cachedResult,
        execution
      };
    }

    try {
      const datasetResult = this.orderRepository.execute(input.definition);
      const durationMs = Date.now() - startedAt;
      const execution = this.queryExecutionRepository.finalize(runningExecution.id, {
        status: "SUCCEEDED",
        rowCount: datasetResult.totalCount,
        rowsScanned: datasetResult.rowsScanned,
        durationMs,
        cacheHit: false,
        errorMessage: null
      });
      const result = {
        records: datasetResult.records,
        totalCount: datasetResult.totalCount,
        pageCount: datasetResult.pageCount,
        page: datasetResult.page,
        pageSize: datasetResult.pageSize,
        execution,
        compiled
      };

      queryResultCache.set(cacheKey, {
        records: datasetResult.records,
        totalCount: datasetResult.totalCount,
        pageCount: datasetResult.pageCount,
        page: datasetResult.page,
        pageSize: datasetResult.pageSize,
        rowsScanned: datasetResult.rowsScanned,
        compiled
      });
      return result;
    } catch (error) {
      this.queryExecutionRepository.finalize(runningExecution.id, {
        status: "FAILED",
        rowCount: 0,
        rowsScanned: 0,
        durationMs: Date.now() - startedAt,
        cacheHit: false,
        errorMessage: error instanceof Error ? error.message : "Unknown execution failure"
      });
      throw error;
    }
  }
}
