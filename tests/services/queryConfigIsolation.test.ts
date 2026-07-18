import { describe, expect, it } from "vitest";

import { createMockDatabase } from "@/lib/db/mockDb";
import { QueryConfigRepository } from "@/repositories/queryConfigRepository";
import { QueryConfigService } from "@/services/queryConfigService";

describe("Query config ownership isolation", () => {
  it("prevents one analyst from reading another analyst's private query", () => {
    // This test matters because cross-owner query leakage is the exact class of bug
    // that later becomes a cross-tenant leak when products add organizations.
    const db = createMockDatabase();
    db.queryConfigs.push({
      id: "cfg_jules_private",
      name: "Jules Private Backlog",
      description: "Visible only to Jules.",
      status: "ACTIVE",
      visibility: "PRIVATE",
      datasetKey: "orders",
      definition: {
        datasetKey: "orders",
        root: {
          id: "group_private",
          kind: "group",
          operator: "AND",
          children: [
            {
              id: "rule_private",
              kind: "rule",
              field: "customerRegion",
              operator: "equals",
              value: "EMEA"
            }
          ]
        },
        sort: [{ field: "createdAt", direction: "desc" }],
        pagination: { page: 1, pageSize: 25 }
      },
      queryHash: "qry_private_jules",
      ownerId: "user_analyst_jules",
      ownerName: "Jules Analyst",
      lastExecutedAt: null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    });

    const niaSession = db.sessions.find((session) => session.user.id === "user_analyst_nia")!;
    const service = new QueryConfigService(new QueryConfigRepository(db));
    const readAttempt = () => service.getById(niaSession, "cfg_jules_private");

    expect(readAttempt).toThrowError(/query config was not found for this user/i);
  });
});
