import { z } from "zod";
import { NextRequest } from "next/server";

/*
 * What this file does:
 * Applies saved-query lifecycle transitions through a dedicated endpoint.
 * What calls it:
 * src/hooks/useQueryWorkbench.ts via the SavedQueryList status buttons.
 * What it calls:
 * src/lib/auth/session.ts, src/lib/validation/querySchemas.ts, and src/services/queryConfigService.ts.
 * One thing a junior engineer would likely get wrong:
 * Treating status changes like generic updates instead of a dedicated transition with its own rules.
 */
import { ValidationBoundaryError } from "@/lib/http/errors";
import { requireSession } from "@/lib/auth/session";
import { jsonError, jsonOk } from "@/lib/http/responses";
import { transitionQueryStatusSchema } from "@/lib/validation/querySchemas";
import { QueryConfigService } from "@/services/queryConfigService";

const queryConfigService = new QueryConfigService();

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ queryConfigId: string }> }
) {
  try {
    const session = requireSession(request);
    const { queryConfigId } = await context.params;
    // ⚠️ SENIOR NOTE: Dedicated transition schemas keep lifecycle endpoints from
    // turning into generic patch routes that silently allow illegal state changes.
    const body = transitionQueryStatusSchema.parse(await request.json());

    return jsonOk({
      queryConfig: queryConfigService.transitionStatus(session, queryConfigId, body.status)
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
