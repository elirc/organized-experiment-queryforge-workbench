"use client";

import { QueryExecutionRecord } from "@/types/queryBuilder";

export function ExecutionHistoryTable({ executions }: { executions: QueryExecutionRecord[] }) {
  return (
    <div className="overflow-hidden rounded-3xl border border-ink/10 bg-white/85">
      <table className="min-w-full divide-y divide-ink/10 text-sm">
        <thead className="bg-mist text-left text-ink/65">
          <tr>
            <th className="px-4 py-3 font-semibold">Actor</th>
            <th className="px-4 py-3 font-semibold">Status</th>
            <th className="px-4 py-3 font-semibold">Rows</th>
            <th className="px-4 py-3 font-semibold">Scanned</th>
            <th className="px-4 py-3 font-semibold">Duration</th>
            <th className="px-4 py-3 font-semibold">Executed At</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-ink/10 bg-white">
          {executions.map((execution) => (
            <tr key={execution.id}>
              <td className="px-4 py-3">{execution.actorName}</td>
              <td className="px-4 py-3">{execution.status}</td>
              <td className="px-4 py-3">{execution.rowCount}</td>
              <td className="px-4 py-3">{execution.rowsScanned}</td>
              <td className="px-4 py-3">{execution.durationMs} ms</td>
              <td className="px-4 py-3">{execution.executedAt}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
