"use client";

/*
 * What this file does:
 * Composes the query builder UI, saved query panel, and execution observability views on top of useQueryWorkbench().
 * What calls it:
 * src/app/queries/page.tsx.
 * What it calls:
 * useQueryWorkbench plus presentation components for auth, filter editing, results, and history.
 * One thing a junior engineer would likely get wrong:
 * Letting button handlers mutate nested query state inline instead of routing edits through the hook and tree helpers.
 */
import { DemoUserSwitcher } from "@/components/auth/DemoUserSwitcher";
import { ExecutionHistoryTable } from "@/components/query-builder/ExecutionHistoryTable";
import { FilterGroupEditor } from "@/components/query-builder/FilterGroupEditor";
import { QueryResultsTable } from "@/components/query-builder/QueryResultsTable";
import { SavedQueryList } from "@/components/query-builder/SavedQueryList";
import { useQueryWorkbench } from "@/hooks/useQueryWorkbench";
import {
  addGroupToGroup,
  addRuleToGroup,
  removeNode,
  setSortRule,
  updateGroupOperator,
  updateRuleInTree
} from "@/lib/query/treeEditor";

export function QueryWorkbench() {
  const {
    session,
    schema,
    queryConfigs,
    executions,
    selectedConfigId,
    draftName,
    draftDescription,
    draftVisibility,
    definition,
    lastResult,
    lastError,
    canPersist,
    canExecute,
    isLoading,
    isSaving,
    isExecuting,
    setDraftName,
    setDraftDescription,
    setDraftVisibility,
    setDefinition,
    loadConfig,
    resetDraft,
    saveDraft,
    executeDraft,
    executeSaved,
    transitionStatus
  } = useQueryWorkbench();

  if (isLoading || !schema) {
    return (
      <div className="mx-auto max-w-7xl px-6 py-12">
        <div className="rounded-3xl border border-ink/10 bg-white/80 p-10 text-center text-ink/60">
          Loading query workbench...
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-6 py-10">
      <div className="grid gap-8">
        <section className="rounded-[36px] bg-[radial-gradient(circle_at_top_left,_rgba(15,118,110,0.18),_transparent_32%),linear-gradient(135deg,_#11203b,_#20456a)] p-8 text-white shadow-panel">
          <div className="grid gap-6 lg:grid-cols-[1.3fr_0.9fr]">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.32em] text-white/65">
                QueryForge Workbench
              </p>
              <h1 className="mt-4 max-w-2xl text-4xl font-semibold tracking-tight">
                Build nested operational queries without handing users raw SQL.
              </h1>
              <p className="mt-4 max-w-2xl text-base leading-7 text-white/78">
                This workbench uses a structured query AST, backend validation, role-based access,
                indexed filtering hints, cached results, and execution telemetry so you can study
                real service-layer design instead of thin CRUD wiring.
              </p>
            </div>
            <DemoUserSwitcher />
          </div>
        </section>

        {lastError ? (
          <div className="rounded-3xl border border-ember/20 bg-ember/5 px-5 py-4 text-sm text-ember">
            {lastError}
          </div>
        ) : null}

        <div className="grid gap-8 xl:grid-cols-[1.35fr_0.95fr]">
          <section className="space-y-5">
            <div className="rounded-[32px] border border-ink/10 bg-white/85 p-6 shadow-panel">
              <div className="grid gap-4 md:grid-cols-2">
                <label className="space-y-2">
                  <span className="text-sm font-semibold text-ink">Query Name</span>
                  <input
                    className="w-full rounded-2xl border border-ink/10 bg-mist px-4 py-3 text-sm text-ink outline-none"
                    onChange={(event) => setDraftName(event.target.value)}
                    value={draftName}
                  />
                </label>
                <label className="space-y-2">
                  <span className="text-sm font-semibold text-ink">Visibility</span>
                  <select
                    className="w-full rounded-2xl border border-ink/10 bg-mist px-4 py-3 text-sm text-ink outline-none"
                    onChange={(event) => setDraftVisibility(event.target.value as typeof draftVisibility)}
                    value={draftVisibility}
                  >
                    <option value="PRIVATE">PRIVATE</option>
                    <option value="TEAM">TEAM</option>
                    <option value="PUBLIC">PUBLIC</option>
                  </select>
                </label>
              </div>

              <label className="mt-4 block space-y-2">
                <span className="text-sm font-semibold text-ink">Description</span>
                <textarea
                  className="min-h-28 w-full rounded-2xl border border-ink/10 bg-mist px-4 py-3 text-sm text-ink outline-none"
                  onChange={(event) => setDraftDescription(event.target.value)}
                  value={draftDescription}
                />
              </label>

              <div className="mt-5 grid gap-4 md:grid-cols-3">
                <label className="space-y-2">
                  <span className="text-sm font-semibold text-ink">Sort Field</span>
                  <select
                    className="w-full rounded-2xl border border-ink/10 bg-mist px-4 py-3 text-sm text-ink"
                    onChange={(event) =>
                      setDefinition({
                        ...definition,
                        sort: setSortRule(definition.sort, {
                          field: event.target.value as (typeof definition.sort)[number]["field"],
                          direction: definition.sort[0]?.direction ?? "desc"
                        })
                      })
                    }
                    value={definition.sort[0]?.field}
                  >
                    {schema.fields.map((field) => (
                      <option key={field.key} value={field.key}>
                        {field.label}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="space-y-2">
                  <span className="text-sm font-semibold text-ink">Sort Direction</span>
                  <select
                    className="w-full rounded-2xl border border-ink/10 bg-mist px-4 py-3 text-sm text-ink"
                    onChange={(event) =>
                      setDefinition({
                        ...definition,
                        sort: setSortRule(definition.sort, {
                          field: definition.sort[0]?.field ?? "createdAt",
                          direction: event.target.value as "asc" | "desc"
                        })
                      })
                    }
                    value={definition.sort[0]?.direction}
                  >
                    <option value="desc">Descending</option>
                    <option value="asc">Ascending</option>
                  </select>
                </label>
                <label className="space-y-2">
                  <span className="text-sm font-semibold text-ink">Page Size</span>
                  <input
                    className="w-full rounded-2xl border border-ink/10 bg-mist px-4 py-3 text-sm text-ink"
                    min={1}
                    max={100}
                    onChange={(event) =>
                      setDefinition({
                        ...definition,
                        pagination: {
                          ...definition.pagination,
                          pageSize: Number(event.target.value)
                        }
                      })
                    }
                    type="number"
                    value={definition.pagination.pageSize}
                  />
                </label>
              </div>

              <div className="mt-6 flex flex-wrap gap-3">
                <button
                  className="rounded-full bg-ink px-5 py-3 text-sm font-semibold text-white disabled:opacity-50"
                  disabled={!canExecute || isExecuting}
                  onClick={() => void executeDraft()}
                  type="button"
                >
                  {isExecuting ? "Executing..." : "Run Ad-Hoc"}
                </button>
                <button
                  className="rounded-full bg-signal px-5 py-3 text-sm font-semibold text-white disabled:opacity-50"
                  disabled={!canPersist || isSaving}
                  onClick={() => void saveDraft()}
                  type="button"
                >
                  {isSaving ? "Saving..." : selectedConfigId ? "Update Saved Query" : "Save Query"}
                </button>
                <button
                  className="rounded-full border border-ink/10 px-5 py-3 text-sm font-semibold text-ink"
                  onClick={resetDraft}
                  type="button"
                >
                  Reset Draft
                </button>
              </div>
            </div>

            <FilterGroupEditor
              fields={schema.fields}
              group={definition.root}
              isRoot
              onAddGroup={(groupId) =>
                setDefinition({ ...definition, root: addGroupToGroup(definition.root, groupId) })
              }
              onAddRule={(groupId) =>
                setDefinition({ ...definition, root: addRuleToGroup(definition.root, groupId) })
              }
              onChangeOperator={(groupId, operator) =>
                setDefinition({
                  ...definition,
                  root: updateGroupOperator(definition.root, groupId, operator)
                })
              }
              onChangeRule={(ruleId, updater) =>
                setDefinition({
                  ...definition,
                  root: updateRuleInTree(definition.root, ruleId, updater)
                })
              }
              onRemoveNode={(nodeId) =>
                setDefinition({ ...definition, root: removeNode(definition.root, nodeId) })
              }
            />

            <QueryResultsTable result={lastResult} />
          </section>

          <aside className="space-y-6">
            <section className="rounded-[32px] border border-ink/10 bg-white/85 p-5 shadow-panel">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.24em] text-ink/50">
                    Saved Queries
                  </p>
                  <p className="mt-2 text-sm text-ink/60">
                    {session?.user.role === "VIEWER"
                      ? "Viewer mode can inspect saved queries but cannot execute or save."
                      : "Load a query back into the builder or run it directly."}
                  </p>
                </div>
              </div>
              <div className="mt-4">
                <SavedQueryList
                  canExecute={canExecute}
                  currentUserId={session?.user.id ?? ""}
                  currentUserRole={session?.user.role ?? "VIEWER"}
                  onExecute={(queryConfigId) => void executeSaved(queryConfigId)}
                  onLoad={loadConfig}
                  onTransition={(queryConfigId, status) => void transitionStatus(queryConfigId, status)}
                  queryConfigs={queryConfigs}
                  selectedConfigId={selectedConfigId}
                />
              </div>
            </section>

            <section className="rounded-[32px] border border-ink/10 bg-white/85 p-5 shadow-panel">
              <p className="text-xs font-semibold uppercase tracking-[0.24em] text-ink/50">
                Execution History
              </p>
              <p className="mt-2 text-sm text-ink/60">
                Every run records actor, cache state, scan size, and latency so performance changes
                are observable instead of anecdotal.
              </p>
              <div className="mt-4">
                <ExecutionHistoryTable executions={executions} />
              </div>
            </section>
          </aside>
        </div>
      </div>
    </div>
  );
}
