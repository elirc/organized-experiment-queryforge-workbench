import { z } from "zod";
import { NextRequest } from "next/server";

/*
 * What this file does:
 * Lists execution history and runs ad-hoc query definitions.
 * What calls it:
 * src/hooks/useQueryWorkbench.ts for both the history query and ad-hoc execute mutation.
 * What it calls:
 * src/lib/auth/session.ts, src/lib/validation/querySchemas.ts, and src/services/queryExecutionService.ts.
 * One thing a junior engineer would likely get wrong:
 * Treating execution history as a UI concern instead of part of the operational audit trail.
 */
import { ValidationBoundaryError } from "@/lib/http/errors";
import { requireSession } from "@/lib/auth/session";
import { jsonError, jsonOk } from "@/lib/http/responses";
import { executeAdHocQuerySchema } from "@/lib/validation/querySchemas";
import { QueryExecutionService } from "@/services/queryExecutionService";

const queryExecutionService = new QueryExecutionService();

export async function GET(request: NextRequest) {
  try {
    const session = requireSession(request);
    return jsonOk({
      executions: queryExecutionService.listExecutions(session)
    });
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const session = requireSession(request);
    // ⚠️ SENIOR NOTE: Keeping this parse at the route boundary prevents malformed ad-hoc
    // executions from polluting the audit log with failures that were really contract bugs.
    const body = executeAdHocQuerySchema.parse(await request.json());

    return jsonOk({
      result: queryExecutionService.executeAdHoc(session, body.definition)
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return jsonError(
        new ValidationBoundaryError("Request body failed schema validation.", error.flatten())
      );
    }

    return jsonError(error);
  }
}
