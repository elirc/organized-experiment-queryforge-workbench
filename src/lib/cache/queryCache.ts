/*
 * What this file does:
 * Stores short-lived query results by canonical query hash so frequent dashboard runs can skip repeated dataset scans.
 * What calls it:
 * src/services/queryExecutionService.ts before and after query execution.
 * What it calls:
 * Shared query result types only.
 * One thing a junior engineer would likely get wrong:
 * Caching by saved query id alone, which misses ad-hoc queries and can leak results across roles.
 */
import { CompiledQueryPlan, OrderRecord } from "@/types/queryBuilder";

export interface CachedQueryResult {
  records: OrderRecord[];
  totalCount: number;
  pageCount: number;
  page: number;
  pageSize: number;
  rowsScanned: number;
  compiled: CompiledQueryPlan;
}

interface CacheEntry {
  expiresAt: number;
  result: CachedQueryResult;
}

export class QueryResultCache {
  private readonly store = new Map<string, CacheEntry>();

  constructor(private readonly ttlMs = 60_000, private readonly maxEntries = 50) {}

  get(cacheKey: string) {
    const entry = this.store.get(cacheKey);

    if (!entry) {
      return null;
    }

    if (Date.now() > entry.expiresAt) {
      this.store.delete(cacheKey);
      return null;
    }

    return entry.result;
  }

  set(cacheKey: string, result: CachedQueryResult) {
    if (this.store.size >= this.maxEntries) {
      const oldestKey = this.store.keys().next().value;

      if (oldestKey) {
        this.store.delete(oldestKey);
      }
    }

    this.store.set(cacheKey, {
      expiresAt: Date.now() + this.ttlMs,
      result
    });
  }
}

export const queryResultCache = new QueryResultCache();
