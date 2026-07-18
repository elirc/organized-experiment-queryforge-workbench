"use client";

import { useDemoSession } from "@/hooks/useDemoSession";

export function DemoUserSwitcher() {
  const { selectedUserId, setSelectedUserId, availableSessions, session } = useDemoSession();

  return (
    <div className="rounded-3xl border border-ink/10 bg-white/85 p-4 shadow-panel backdrop-blur">
      <p className="text-xs font-semibold uppercase tracking-[0.28em] text-ink/50">Demo Auth</p>
      <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-lg font-semibold text-ink">{session?.user.name ?? "Loading user..."}</p>
          <p className="text-sm text-ink/60">{session?.user.role ?? "Resolving session"}</p>
        </div>
        <select
          className="rounded-2xl border border-ink/15 bg-mist px-4 py-3 text-sm font-medium text-ink outline-none"
          value={selectedUserId}
          onChange={(event) => setSelectedUserId(event.target.value)}
        >
          {availableSessions.map((availableSession) => (
            <option key={availableSession.user.id} value={availableSession.user.id}>
              {availableSession.user.name} ({availableSession.user.role})
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}
