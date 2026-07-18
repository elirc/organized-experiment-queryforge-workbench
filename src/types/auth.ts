export type UserRole = "ADMIN" | "ANALYST" | "VIEWER";

export type Permission =
  | "queries:read"
  | "queries:create"
  | "queries:update"
  | "queries:transition-status"
  | "queries:execute"
  | "executions:read"
  | "dataset-schema:read";

export interface SessionUser {
  id: string;
  email: string;
  name: string;
  role: UserRole;
}

export interface DemoSession {
  user: SessionUser;
}
