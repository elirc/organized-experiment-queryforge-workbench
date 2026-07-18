/*
 * What this file does:
 * Centralizes JSON success/error responses for Next.js route handlers.
 * What calls it:
 * All API route files under src/app/api.
 * What it calls:
 * src/lib/http/errors.ts to normalize domain failures.
 * One thing a junior engineer would likely get wrong:
 * Returning inconsistent error shapes from different routes, which makes frontend handling brittle.
 */
import { NextResponse } from "next/server";

import { AppError } from "@/lib/http/errors";

export function jsonOk<T>(data: T, status = 200) {
  return NextResponse.json(data, { status });
}

export function jsonError(error: unknown) {
  if (error instanceof AppError) {
    return NextResponse.json(
      {
        error: {
          code: error.code,
          message: error.message,
          details: error.details ?? null
        }
      },
      { status: error.statusCode }
    );
  }

  // ⚠️ SENIOR NOTE: Never leak unexpected stack traces from route handlers;
  // operational details belong in logs, not API responses.
  return NextResponse.json(
    {
      error: {
        code: "INTERNAL_SERVER_ERROR",
        message: "Something went wrong while processing the request."
      }
    },
    { status: 500 }
  );
}
