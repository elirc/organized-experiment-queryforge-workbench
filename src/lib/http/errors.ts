/*
 * What this file does:
 * Defines typed application errors so routes can translate domain failures into stable HTTP responses.
 * What calls it:
 * Route handlers, auth helpers, validation helpers, and services throw these errors when rejecting work.
 * What it calls:
 * No project files; this is a shared primitive.
 * One thing a junior engineer would likely get wrong:
 * Throwing raw Error objects from services, which forces route handlers to guess at the correct HTTP status.
 */
export class AppError extends Error {
  constructor(
    public readonly statusCode: number,
    public readonly code: string,
    message: string,
    public readonly details?: unknown
  ) {
    super(message);
    this.name = "AppError";
  }
}

export class AuthenticationError extends AppError {
  constructor(message = "Authentication required") {
    super(401, "AUTHENTICATION_REQUIRED", message);
  }
}

export class AuthorizationError extends AppError {
  constructor(message = "You do not have permission to perform this action") {
    super(403, "FORBIDDEN", message);
  }
}

export class NotFoundError extends AppError {
  constructor(message = "Resource not found") {
    super(404, "NOT_FOUND", message);
  }
}

export class ValidationBoundaryError extends AppError {
  constructor(message: string, details?: unknown) {
    super(400, "VALIDATION_FAILED", message, details);
  }
}
