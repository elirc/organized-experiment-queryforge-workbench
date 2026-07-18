import { NextRequest } from "next/server";

/*
 * What this file does:
 * Returns the active demo session and the list of available demo identities for the client workbench.
 * What calls it:
 * src/hooks/useDemoSession.ts via DemoSessionProvider.apiFetch().
 * What it calls:
 * src/lib/auth/session.ts and src/lib/http/responses.ts.
 * One thing a junior engineer would likely get wrong:
 * Treating this route as optional "UI data" even though it exercises the same auth boundary as the rest of the API.
 */
import { jsonError, jsonOk } from "@/lib/http/responses";
import { getAvailableDemoSessions, requireSession } from "@/lib/auth/session";

export async function GET(request: NextRequest) {
  try {
    // ⚠️ SENIOR NOTE: Even this lightweight session endpoint should resolve auth the same
    // way as protected routes, or the client will learn a different auth model than the server uses.
    const session = requireSession(request);

    return jsonOk({
      session,
      availableSessions: getAvailableDemoSessions()
    });
  } catch (error) {
    return jsonError(error);
  }
}
