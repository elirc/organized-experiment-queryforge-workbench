/*
 * What this file does:
 * Resolves a demo session from the request header so auth and RBAC can be exercised without external auth providers.
 * What calls it:
 * Every API route before business logic runs.
 * What it calls:
 * src/lib/db/mockDb.ts and src/lib/http/errors.ts.
 * One thing a junior engineer would likely get wrong:
 * Trusting arbitrary header values without checking they match a known user record.
 */
import { NextRequest } from "next/server";

import { getMockDatabase } from "@/lib/db/mockDb";
import { AuthenticationError } from "@/lib/http/errors";
import { DemoSession } from "@/types/auth";

export function getAvailableDemoSessions() {
  return getMockDatabase().sessions;
}

export function requireSession(request: NextRequest): DemoSession {
  const requestedUserId = request.headers.get("x-demo-user") ?? "user_admin";
  const session = getMockDatabase().sessions.find((candidate) => candidate.user.id === requestedUserId);

  if (!session) {
    throw new AuthenticationError("Unknown demo user. Supply a valid x-demo-user header.");
  }

  // ⚠️ SENIOR NOTE: Real auth would bind session data to signed cookies or tokens;
  // this header-based resolver exists only because the project forbids external installs.
  return session;
}
