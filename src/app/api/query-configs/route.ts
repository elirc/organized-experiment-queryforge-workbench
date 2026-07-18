import { z } from "zod";
import { NextRequest } from "next/server";

/*
 * What this file does:
 * Lists saved query configs and creates new ones at the main collection endpoint.
 * What calls it:
 * src/hooks/useQueryWorkbench.ts for both the list query and save mutation.
 * What it calls:
 * src/lib/auth/session.ts, src/lib/validation/querySchemas.ts, and src/services/queryConfigService.ts.
 * One thing a junior engineer would likely get wrong:
 * Forgetting that collection routes still need the same validation and permission boundaries as item routes.
 */
import { ValidationBoundaryError } from "@/lib/http/errors";
import { requireSession } from "@/lib/auth/session";
import { jsonError, jsonOk } from "@/lib/http/responses";
import { createQueryConfigSchema } from "@/lib/validation/querySchemas";
import { QueryConfigService } from "@/services/queryConfigService";

const queryConfigService = new QueryConfigService();

export async function GET(request: NextRequest) {
  try {
    const session = requireSession(request);
    return jsonOk({
      queryConfigs: queryConfigService.listForSession(session)
    });
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const session = requireSession(request);
    // ⚠️ SENIOR NOTE: Parse before service calls so malformed JSON shapes never get the
    // chance to create partial saved-query records or trigger business logic side effects.
    const body = createQueryConfigSchema.parse(await request.json());

    return jsonOk(
      {
        queryConfig: queryConfigService.create(session, body)
      },
      201
    );
  } catch (error) {
    if (error instanceof z.ZodError) {
      return jsonError(
        new ValidationBoundaryError("Request body failed schema validation.", error.flatten())
      );
    }

    return jsonError(error);
  }
}
