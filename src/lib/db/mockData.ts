/*
 * What this file does:
 * Seeds users, saved queries, execution history, and a denormalized orders dataset for the learning app.
 * What calls it:
 * src/lib/db/mockDb.ts to create isolated in-memory database instances for the app and tests.
 * What it calls:
 * src/types/queryBuilder.ts for dataset contracts.
 * One thing a junior engineer would likely get wrong:
 * Hard-coding too little data, which hides pagination, indexing, and ownership edge cases from the rest of the system.
 */
import {
  OrderRecord,
  QueryConfigRecord,
  QueryDefinition,
  QueryExecutionRecord
} from "@/types/queryBuilder";
import { DemoSession } from "@/types/auth";

const baseTime = new Date("2026-04-01T08:00:00.000Z").getTime();

function timestampFor(index: number) {
  return new Date(baseTime + index * 86_400_000).toISOString();
}

function createSeedQueryDefinition(ownerRegion: OrderRecord["customerRegion"]): QueryDefinition {
  return {
    datasetKey: "orders",
    root: {
      id: "group_root",
      kind: "group",
      operator: "AND",
      children: [
        {
          id: "rule_region",
          kind: "rule",
          field: "customerRegion",
          operator: "equals",
          value: ownerRegion
        },
        {
          id: "rule_status",
          kind: "rule",
          field: "status",
          operator: "in",
          value: ["pending", "processing"]
        }
      ]
    },
    sort: [{ field: "createdAt", direction: "desc" }],
    pagination: { page: 1, pageSize: 25 }
  };
}

export const seedSessions: DemoSession[] = [
  {
    user: {
      id: "user_admin",
      email: "ops-admin@queryforge.dev",
      name: "Avery Admin",
      role: "ADMIN"
    }
  },
  {
    user: {
      id: "user_analyst_nia",
      email: "nia@queryforge.dev",
      name: "Nia Analyst",
      role: "ANALYST"
    }
  },
  {
    user: {
      id: "user_analyst_jules",
      email: "jules@queryforge.dev",
      name: "Jules Analyst",
      role: "ANALYST"
    }
  },
  {
    user: {
      id: "user_viewer",
      email: "val@queryforge.dev",
      name: "Val Viewer",
      role: "VIEWER"
    }
  }
];

export function createSeedOrders(): OrderRecord[] {
  const regions: OrderRecord["customerRegion"][] = ["NA", "EMEA", "APAC", "LATAM"];
  const priorities: OrderRecord["priority"][] = ["low", "medium", "high"];
  const statuses: OrderRecord["status"][] = ["pending", "processing", "shipped", "cancelled"];
  const reps = ["rep_001", "rep_002", "rep_003"];

  // ⚠️ SENIOR NOTE: Seed data that is too uniform or too small gives a false sense
  // of correctness because pagination, ownership, and scan-cost behavior never get stressed.
  return Array.from({ length: 180 }, (_, index) => {
    const region = regions[index % regions.length];
    const priority = priorities[index % priorities.length];
    const status = statuses[index % statuses.length];

    return {
      id: `order_${index + 1}`,
      orderNumber: `ORD-${(index + 1).toString().padStart(4, "0")}`,
      customerName: `${region} Customer ${index + 1}`,
      customerRegion: region,
      status,
      priority,
      salesRepId: reps[index % reps.length],
      totalCents: 50_000 + index * 1_375,
      itemCount: 1 + (index % 12),
      createdAt: timestampFor(index)
    };
  });
}

export function createSeedQueryConfigs(): QueryConfigRecord[] {
  const niaDefinition = createSeedQueryDefinition("NA");
  const julesDefinition = createSeedQueryDefinition("EMEA");

  return [
    {
      id: "cfg_nia_private",
      name: "North America Pending Orders",
      description: "Private workbench query for follow-up queues.",
      status: "ACTIVE",
      visibility: "PRIVATE",
      datasetKey: "orders",
      definition: niaDefinition,
      queryHash: "qry_nia_seed",
      ownerId: "user_analyst_nia",
      ownerName: "Nia Analyst",
      lastExecutedAt: timestampFor(10),
      createdAt: timestampFor(0),
      updatedAt: timestampFor(8)
    },
    {
      id: "cfg_team_fulfillment",
      name: "EMEA Active Fulfillment",
      description: "Shared query for the EMEA ops team.",
      status: "ACTIVE",
      visibility: "TEAM",
      datasetKey: "orders",
      definition: julesDefinition,
      queryHash: "qry_jules_seed",
      ownerId: "user_analyst_jules",
      ownerName: "Jules Analyst",
      lastExecutedAt: timestampFor(12),
      createdAt: timestampFor(2),
      updatedAt: timestampFor(12)
    },
    {
      id: "cfg_archived_snapshot",
      name: "Archived High Value Snapshot",
      description: "Old query intentionally archived to demo lifecycle rules.",
      status: "ARCHIVED",
      visibility: "PUBLIC",
      datasetKey: "orders",
      definition: {
        datasetKey: "orders",
        root: {
          id: "group_archived",
          kind: "group",
          operator: "AND",
          children: [
            {
              id: "rule_total",
              kind: "rule",
              field: "totalCents",
              operator: "greaterThan",
              value: 175000
            }
          ]
        },
        sort: [{ field: "totalCents", direction: "desc" }],
        pagination: { page: 1, pageSize: 20 }
      },
      queryHash: "qry_archived_seed",
      ownerId: "user_admin",
      ownerName: "Avery Admin",
      lastExecutedAt: null,
      createdAt: timestampFor(1),
      updatedAt: timestampFor(15)
    }
  ];
}

export function createSeedExecutions(): QueryExecutionRecord[] {
  return [
    {
      id: "exec_1",
      queryConfigId: "cfg_nia_private",
      actorId: "user_analyst_nia",
      actorName: "Nia Analyst",
      datasetKey: "orders",
      queryHash: "qry_nia_seed",
      compiledSql:
        'SELECT * FROM "orders_view" WHERE "customerRegion" = $1 AND "status" IN ($2, $3) ORDER BY "createdAt" DESC LIMIT 25 OFFSET 0',
      parameters: ["NA", "pending", "processing"],
      status: "SUCCEEDED",
      rowCount: 23,
      rowsScanned: 45,
      durationMs: 18,
      cacheHit: false,
      errorMessage: null,
      executedAt: timestampFor(11)
    }
  ];
}
