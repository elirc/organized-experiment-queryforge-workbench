import { NextRequest } from "next/server";

/*
 * What this file does:
 * Executes a saved query config by id after ownership and lifecycle checks.
 * What calls it:
 * src/hooks/useQueryWorkbench.ts through the SavedQueryList Run action.
 * What it calls:
 * src/lib/auth/session.ts, src/services/queryExecutionService.ts, and src/lib/http/responses.ts.
 * One thing a junior engineer would likely get wrong:
 * Assuming execute-by-id is safe if the id exists, without re-checking query visibility or archived state.
 */
import { requireSession } from "@/lib/auth/session";
import { jsonError, jsonOk } from "@/lib/http/responses";
import { QueryExecutionService } from "@/services/queryExecutionService";

const queryExecutionService = new QueryExecutionService();

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ queryConfigId: string }> }
) {
  try {
    const session = requireSession(request);
    // ⚠️ SENIOR NOTE: Execute-by-id endpoints must still go through service-level ownership
    // and archived-state checks; route existence alone is never a safe authorization signal.
    const { queryConfigId } = await context.params;

    return jsonOk({
      result: queryExecutionService.executeSaved(session, queryConfigId)
    });
  } catch (error) {
    return jsonError(error);
  }
}
