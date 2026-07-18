"use client";

/*
 * What this file does:
 * Exposes the active demo session and available demo users to the rest of the client app.
 * What calls it:
 * src/components/auth/DemoUserSwitcher.tsx and src/hooks/useQueryWorkbench.ts.
 * What it calls:
 * src/components/auth/DemoSessionProvider.tsx and /api/auth/session.
 * One thing a junior engineer would likely get wrong:
 * Reading auth state directly from localStorage in every component instead of flowing through one hook.
 */
import { useContext } from "react";

import { useQuery } from "@tanstack/react-query";

import { DemoSessionContext } from "@/components/auth/DemoSessionProvider";
import { DemoSession } from "@/types/auth";

interface SessionResponse {
  session: DemoSession;
  availableSessions: DemoSession[];
}

export function useDemoSession() {
  const context = useContext(DemoSessionContext);

  if (!context) {
    throw new Error("useDemoSession must be used within DemoSessionProvider.");
  }

  const sessionQuery = useQuery({
    queryKey: ["demo-session", context.selectedUserId],
    queryFn: () => context.apiFetch<SessionResponse>("/api/auth/session")
  });

  return {
    ...context,
    session: sessionQuery.data?.session ?? null,
    availableSessions: sessionQuery.data?.availableSessions ?? [],
    isLoadingSession: sessionQuery.isLoading
  };
}
