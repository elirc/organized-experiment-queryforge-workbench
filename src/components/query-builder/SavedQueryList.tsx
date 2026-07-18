"use client";

import { QueryConfigRecord } from "@/types/queryBuilder";

interface SavedQueryListProps {
  queryConfigs: QueryConfigRecord[];
  selectedConfigId: string | null;
  currentUserId: string;
  currentUserRole: "ADMIN" | "ANALYST" | "VIEWER";
  canExecute: boolean;
  onLoad: (config: QueryConfigRecord) => void;
  onExecute: (queryConfigId: string) => void;
  onTransition: (queryConfigId: string, status: QueryConfigRecord["status"]) => void;
}

export function SavedQueryList({
  queryConfigs,
  selectedConfigId,
  currentUserId,
  currentUserRole,
  canExecute,
  onLoad,
  onExecute,
  onTransition
}: SavedQueryListProps) {
  return (
    <div className="space-y-3">
      {queryConfigs.map((config) => {
        const canManageStatus = currentUserRole === "ADMIN" || config.ownerId === currentUserId;

        return (
          <div
            key={config.id}
            className={`rounded-3xl border p-4 ${
              selectedConfigId === config.id ? "border-signal bg-signal/5" : "border-ink/10 bg-white/80"
            }`}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-base font-semibold text-ink">{config.name}</p>
                <p className="mt-1 text-sm text-ink/60">{config.description}</p>
              </div>
              <span className="rounded-full bg-mist px-3 py-1 text-xs font-semibold text-ink/60">
                {config.status}
              </span>
            </div>

            <div className="mt-3 flex flex-wrap gap-2 text-xs text-ink/55">
              <span>Owner: {config.ownerName}</span>
              <span>Visibility: {config.visibility}</span>
              <span>Last run: {config.lastExecutedAt ?? "Never"}</span>
            </div>

            <div className="mt-4 flex flex-wrap gap-2">
              <button
                className="rounded-full border border-ink/10 px-3 py-2 text-sm font-medium text-ink"
                onClick={() => onLoad(config)}
                type="button"
              >
                Load
              </button>
              <button
                className="rounded-full bg-ink px-3 py-2 text-sm font-medium text-white disabled:opacity-50"
                disabled={!canExecute}
                onClick={() => onExecute(config.id)}
                type="button"
              >
                Run
              </button>
              {config.status === "DRAFT" && canManageStatus ? (
                <button
                  className="rounded-full border border-signal/20 px-3 py-2 text-sm font-medium text-signal"
                  onClick={() => onTransition(config.id, "ACTIVE")}
                  type="button"
                >
                  Activate
                </button>
              ) : null}
              {config.status === "ACTIVE" && canManageStatus ? (
                <button
                  className="rounded-full border border-ember/20 px-3 py-2 text-sm font-medium text-ember"
                  onClick={() => onTransition(config.id, "ARCHIVED")}
                  type="button"
                >
                  Archive
                </button>
              ) : null}
            </div>
          </div>
        );
      })}
    </div>
  );
}
