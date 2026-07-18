import { z } from "zod";
import { NextRequest } from "next/server";

/*
 * What this file does:
 * Reads and updates a single saved query config.
 * What calls it:
 * src/hooks/useQueryWorkbench.ts when the user updates an already-saved query.
 * What it calls:
 * src/lib/auth/session.ts, src/lib/validation/querySchemas.ts, and src/services/queryConfigService.ts.
 * One thing a junior engineer would likely get wrong:
 * Loading by id without realizing the service and repository still need ownership scoping.
 */
import { ValidationBoundaryError } from "@/lib/http/errors";
import { requireSession } from "@/lib/auth/session";
import { jsonError, jsonOk } from "@/lib/http/responses";
import { updateQueryConfigSchema } from "@/lib/validation/querySchemas";
import { QueryConfigService } from "@/services/queryConfigService";

const queryConfigService = new QueryConfigService();

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ queryConfigId: string }> }
) {
  try {
    const session = requireSession(request);
    const { queryConfigId } = await context.params;

    return jsonOk({
      queryConfig: queryConfigService.getById(session, queryConfigId)
    });
  } catch (error) {
    return jsonError(error);
  }
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ queryConfigId: string }> }
) {
  try {
    const session = requireSession(request);
    const { queryConfigId } = await context.params;
    // ⚠️ SENIOR NOTE: Item routes are where "just patch it" shortcuts appear; the parse
    // call here keeps partial or mismatched update payloads out of the service layer.
    const body = updateQueryConfigSchema.parse(await request.json());

    return jsonOk({
      queryConfig: queryConfigService.update(session, queryConfigId, body)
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
