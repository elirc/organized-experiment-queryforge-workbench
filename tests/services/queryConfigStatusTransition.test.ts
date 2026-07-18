import { describe, expect, it } from "vitest";

import { createMockDatabase } from "@/lib/db/mockDb";
import { QueryConfigRepository } from "@/repositories/queryConfigRepository";
import { QueryConfigService } from "@/services/queryConfigService";

describe("Query config status transitions", () => {
  it("rejects archived queries being moved back to active", () => {
    // This test matters because invalid lifecycle transitions often slip through code review
    // when handlers patch raw status fields without routing through a dedicated service.
    const db = createMockDatabase();
    const adminSession = db.sessions.find((session) => session.user.role === "ADMIN")!;
    const service = new QueryConfigService(new QueryConfigRepository(db));

    const transition = () => service.transitionStatus(adminSession, "cfg_archived_snapshot", "ACTIVE");

    expect(transition).toThrowError(/cannot move query config from archived to active/i);
  });
});
