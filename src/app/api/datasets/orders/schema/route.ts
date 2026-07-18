import { NextRequest } from "next/server";

/*
 * What this file does:
 * Exposes the backend-owned dataset schema so the UI only offers allowed fields and operators.
 * What calls it:
 * src/hooks/useQueryWorkbench.ts.
 * What it calls:
 * src/lib/auth/session.ts, src/lib/auth/permissions.ts, and src/services/datasetService.ts.
 * One thing a junior engineer would likely get wrong:
 * Returning schema metadata without an auth check because it "isn't real data."
 */
import { assertPermission } from "@/lib/auth/permissions";
import { requireSession } from "@/lib/auth/session";
import { jsonError, jsonOk } from "@/lib/http/responses";
import { DatasetService } from "@/services/datasetService";

const datasetService = new DatasetService();

export async function GET(request: NextRequest) {
  try {
    const session = requireSession(request);
    // ⚠️ SENIOR NOTE: Schema metadata can still become sensitive if fields later map
    // to restricted columns, so permission checks stay here even for "read-only" config.
    assertPermission(session, "dataset-schema:read");

    return jsonOk({
      schema: datasetService.getOrdersSchema()
    });
  } catch (error) {
    return jsonError(error);
  }
}
