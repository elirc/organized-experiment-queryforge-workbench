import { describe, expect, it } from "vitest";

import { createQueryConfigSchema } from "@/lib/validation/querySchemas";

describe("Query config schema validation", () => {
  it("rejects a malformed request payload at the Zod boundary", () => {
    // This test matters because request shape regressions should fail before
    // business logic runs, instead of creating partial records or noisy runtime errors.
    const result = createQueryConfigSchema.safeParse({
      name: "no",
      description: "Bad payload",
      visibility: "PRIVATE",
      definition: {
        datasetKey: "orders",
        root: {
          id: "group_root",
          kind: "group",
          operator: "AND",
          children: []
        },
        sort: [{ field: "createdAt", direction: "desc" }],
        pagination: { page: 1, pageSize: "huge" }
      }
    });

    expect(result.success).toBe(false);
  });
});
