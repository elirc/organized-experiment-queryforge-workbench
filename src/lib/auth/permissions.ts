/*
 * What this file does:
 * Maps roles to permissions and exposes central authorization helpers for services and routes.
 * What calls it:
 * API routes and services before reading or mutating query configs or execution history.
 * What it calls:
 * src/lib/http/errors.ts and src/types/auth.ts.
 * One thing a junior engineer would likely get wrong:
 * Scattering role string comparisons across files instead of routing all authorization through one policy map.
 */
import { AuthorizationError } from "@/lib/http/errors";
import { DemoSession, Permission, UserRole } from "@/types/auth";

const rolePermissions: Record<UserRole, Permission[]> = {
  ADMIN: [
    "queries:read",
    "queries:create",
    "queries:update",
    "queries:transition-status",
    "queries:execute",
    "executions:read",
    "dataset-schema:read"
  ],
  ANALYST: [
    "queries:read",
    "queries:create",
    "queries:update",
    "queries:transition-status",
    "queries:execute",
    "executions:read",
    "dataset-schema:read"
  ],
  VIEWER: ["queries:read", "executions:read", "dataset-schema:read"]
};

export function hasPermission(session: DemoSession, permission: Permission) {
  return rolePermissions[session.user.role].includes(permission);
}

export function assertPermission(session: DemoSession, permission: Permission) {
  // ⚠️ SENIOR NOTE: Permission checks belong on the server even if the UI hides buttons;
  // otherwise direct API calls or new clients can bypass frontend-only restrictions.
  if (!hasPermission(session, permission)) {
    throw new AuthorizationError(
      `Role "${session.user.role}" cannot perform permission "${permission}".`
    );
  }
}
