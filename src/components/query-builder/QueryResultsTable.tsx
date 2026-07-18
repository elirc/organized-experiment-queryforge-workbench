"use client";

import { QueryExecutionResult } from "@/types/queryBuilder";

export function QueryResultsTable({ result }: { result: QueryExecutionResult | null }) {
  if (!result) {
    return (
      <div className="rounded-3xl border border-dashed border-ink/15 bg-white/65 p-6 text-sm text-ink/60">
        Execute a query to inspect compiled SQL, scan metrics, cache hits, and the returned rows.
      </div>
    );
  }

  return (
    <div className="space-y-4 rounded-[30px] border border-ink/10 bg-white/85 p-5 shadow-panel">
      <div className="grid gap-3 md:grid-cols-4">
        <Metric label="Rows Returned" value={String(result.execution.rowCount)} />
        <Metric label="Rows Scanned" value={String(result.execution.rowsScanned)} />
        <Metric label="Duration" value={`${result.execution.durationMs} ms`} />
        <Metric label="Cache" value={result.execution.cacheHit ? "HIT" : "MISS"} />
      </div>

      <div className="rounded-3xl bg-ink px-4 py-4 text-sm text-mist">
        <p className="text-xs font-semibold uppercase tracking-[0.24em] text-mist/65">Compiled SQL</p>
        <pre className="mt-3 overflow-x-auto whitespace-pre-wrap">{result.compiled.sql}</pre>
      </div>

      <div className="overflow-hidden rounded-3xl border border-ink/10">
        <table className="min-w-full divide-y divide-ink/10 text-sm">
          <thead className="bg-mist text-left text-ink/65">
            <tr>
              {result.records[0] ? (
                Object.keys(result.records[0]).map((column) => (
                  <th key={column} className="px-4 py-3 font-semibold">
                    {column}
                  </th>
                ))
              ) : (
                <th className="px-4 py-3 font-semibold">No records</th>
              )}
            </tr>
          </thead>
          <tbody className="divide-y divide-ink/10 bg-white">
            {result.records.map((record) => (
              <tr key={record.id}>
                {Object.entries(record).map(([column, value]) => (
                  <td key={column} className="px-4 py-3 text-ink/80">
                    {String(value)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-3xl bg-sand px-4 py-4">
      <p className="text-xs font-semibold uppercase tracking-[0.2em] text-ink/50">{label}</p>
      <p className="mt-2 text-2xl font-semibold text-ink">{value}</p>
    </div>
  );
}
