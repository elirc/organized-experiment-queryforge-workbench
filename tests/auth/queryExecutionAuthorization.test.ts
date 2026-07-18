import { describe, expect, it } from "vitest";

import { createMockDatabase } from "@/lib/db/mockDb";
import { OrderRepository } from "@/repositories/orderRepository";
import { QueryConfigRepository } from "@/repositories/queryConfigRepository";
import { QueryExecutionRepository } from "@/repositories/queryExecutionRepository";
import { QueryExecutionService } from "@/services/queryExecutionService";
import { QueryConfigService } from "@/services/queryConfigService";

describe("Query execution authorization", () => {
  it("rejects a viewer executing an ad-hoc query", () => {
    // This test matters because a read-only role accidentally gaining execute access
    // would let users run arbitrary workload against production datasets.
    const db = createMockDatabase();
    const viewerSession = db.sessions.find((session) => session.user.role === "VIEWER")!;
    const queryConfigRepository = new QueryConfigRepository(db);
    const service = new QueryExecutionService(
      new OrderRepository(db),
      new QueryExecutionRepository(db),
      queryConfigRepository,
      new QueryConfigService(queryConfigRepository)
    );

    const execution = () =>
      service.executeAdHoc(viewerSession, {
        datasetKey: "orders",
        root: {
          id: "root",
          kind: "group",
          operator: "AND",
          children: [
            {
              id: "rule_1",
              kind: "rule",
              field: "status",
              operator: "equals",
              value: "pending"
            }
          ]
        },
        sort: [{ field: "createdAt", direction: "desc" }],
        pagination: { page: 1, pageSize: 25 }
      });

    expect(execution).toThrowError(/cannot perform permission "queries:execute"/i);
  });
});
