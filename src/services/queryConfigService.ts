/*
 * What this file does:
 * Owns saved query business rules: validation, hashing, ownership checks, and lifecycle transitions.
 * What calls it:
 * Query config API routes and tests.
 * What it calls:
 * QueryConfigRepository, permission helpers, and query validation helpers.
 * One thing a junior engineer would likely get wrong:
 * Letting repositories decide mutation permissions, which mixes persistence concerns with business policy.
 */
import { assertPermission } from "@/lib/auth/permissions";
import { AuthorizationError, ValidationBoundaryError } from "@/lib/http/errors";
import { createQueryHash } from "@/lib/query/serializeQuery";
import { assertSafeQueryDefinition } from "@/lib/query/validateQuery";
import { QueryConfigRepository } from "@/repositories/queryConfigRepository";
import { DemoSession } from "@/types/auth";
import { QueryConfigStatus, QueryDefinition, QueryVisibility } from "@/types/queryBuilder";

const allowedStatusTransitions: Record<QueryConfigStatus, QueryConfigStatus[]> = {
  DRAFT: ["ACTIVE", "ARCHIVED"],
  ACTIVE: ["ARCHIVED"],
  ARCHIVED: []
};

export class QueryConfigService {
  constructor(private readonly queryConfigRepository = new QueryConfigRepository()) {}

  listForSession(session: DemoSession) {
    assertPermission(session, "queries:read");
    return this.queryConfigRepository.listForSession(session);
  }

  getById(session: DemoSession, queryConfigId: string) {
    assertPermission(session, "queries:read");
    return this.queryConfigRepository.findAccessibleById(session, queryConfigId);
  }

  create(
    session: DemoSession,
    input: { name: string; description: string; visibility: QueryVisibility; definition: QueryDefinition }
  ) {
    assertPermission(session, "queries:create");
    assertSafeQueryDefinition(input.definition);

    return this.queryConfigRepository.create({
      ...input,
      queryHash: createQueryHash(input.definition),
      ownerId: session.user.id,
      ownerName: session.user.name
    });
  }

  update(
    session: DemoSession,
    queryConfigId: string,
    input: {
      name?: string;
      description?: string;
      visibility?: QueryVisibility;
      definition?: QueryDefinition;
    }
  ) {
    assertPermission(session, "queries:update");
    const existing = this.queryConfigRepository.findAccessibleById(session, queryConfigId);

    if (session.user.role !== "ADMIN" && existing.ownerId !== session.user.id) {
      throw new AuthorizationError("Only the owner or an admin can update this query config.");
    }

    if (input.definition) {
      assertSafeQueryDefinition(input.definition);
    }

    return this.queryConfigRepository.update(queryConfigId, {
      ...input,
      queryHash: input.definition ? createQueryHash(input.definition) : undefined
    });
  }

  transitionStatus(session: DemoSession, queryConfigId: string, nextStatus: QueryConfigStatus) {
    assertPermission(session, "queries:transition-status");
    const existing = this.queryConfigRepository.findAccessibleById(session, queryConfigId);

    if (session.user.role !== "ADMIN" && existing.ownerId !== session.user.id) {
      throw new AuthorizationError("Only the owner or an admin can transition query status.");
    }

    if (!allowedStatusTransitions[existing.status].includes(nextStatus)) {
      throw new ValidationBoundaryError(
        `Cannot move query config from ${existing.status} to ${nextStatus}.`
      );
    }

    // ⚠️ SENIOR NOTE: Lifecycle rules live here rather than the route because
    // non-HTTP callers like tests or jobs must be forced through the same transition policy.
    return this.queryConfigRepository.updateStatus(queryConfigId, nextStatus);
  }

  touchLastExecutedAt(queryConfigId: string) {
    this.queryConfigRepository.touchLastExecutedAt(queryConfigId);
  }
}
