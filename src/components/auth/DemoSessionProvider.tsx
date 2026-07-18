"use client";

/*
 * What this file does:
 * Stores the active demo user and exposes an API client that automatically forwards the selected identity to the backend.
 * What calls it:
 * src/components/providers/AppProviders.tsx wraps the app with this provider, and hooks consume it via useDemoSession().
 * What it calls:
 * Browser localStorage and the fetch API.
 * One thing a junior engineer would likely get wrong:
 * Letting each component invent its own auth header logic, which makes request behavior inconsistent and hard to audit.
 */
import { createContext, ReactNode, useEffect, useState } from "react";

interface DemoSessionContextValue {
  selectedUserId: string;
  setSelectedUserId: (userId: string) => void;
  apiFetch: <T>(input: string, init?: RequestInit) => Promise<T>;
}

export const DemoSessionContext = createContext<DemoSessionContextValue | null>(null);

export function DemoSessionProvider({ children }: { children: ReactNode }) {
  const [selectedUserId, setSelectedUserId] = useState("user_admin");

  useEffect(() => {
    const stored = window.localStorage.getItem("queryforge-demo-user");

    if (stored) {
      setSelectedUserId(stored);
    }
  }, []);

  function updateSelectedUserId(userId: string) {
    setSelectedUserId(userId);
    window.localStorage.setItem("queryforge-demo-user", userId);
  }

  async function apiFetch<T>(input: string, init?: RequestInit) {
    // ⚠️ SENIOR NOTE: Centralizing this request wrapper prevents auth headers and
    // error handling from drifting across hooks as the client surface area grows.
    const headers = new Headers(init?.headers);
    headers.set("Content-Type", "application/json");
    headers.set("x-demo-user", selectedUserId);

    const response = await fetch(input, {
      ...init,
      headers
    });
    const payload = await response.json();

    if (!response.ok) {
      throw new Error(payload?.error?.message ?? "Request failed");
    }

    return payload as T;
  }

  return (
    <DemoSessionContext.Provider
      value={{
        selectedUserId,
        setSelectedUserId: updateSelectedUserId,
        apiFetch
      }}
    >
      {children}
    </DemoSessionContext.Provider>
  );
}
