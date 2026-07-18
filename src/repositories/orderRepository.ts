/*
 * What this file does:
 * Executes validated query definitions against the orders dataset with simple index-aware narrowing, sorting, and pagination.
 * What calls it:
 * src/services/queryExecutionService.ts after auth, validation, and compilation have passed.
 * What it calls:
 * src/lib/db/mockDb.ts, src/lib/query/optimizeQuery.ts, and src/lib/query/queryMatcher.ts.
 * One thing a junior engineer would likely get wrong:
 * Applying pagination before filtering, which returns inconsistent data and hides the true query cost.
 */
import { getMockDatabase, MockDatabase } from "@/lib/db/mockDb";
import { analyzeQueryDefinition } from "@/lib/query/optimizeQuery";
import { matchesGroup } from "@/lib/query/queryMatcher";
import { OrderRecord, QueryDefinition } from "@/types/queryBuilder";

function compareValues(left: string | number, right: string | number) {
  if (left === right) {
    return 0;
  }

  return left > right ? 1 : -1;
}

export class OrderRepository {
  private readonly statusIndex = new Map<string, OrderRecord[]>();
  private readonly salesRepIndex = new Map<string, OrderRecord[]>();
  private readonly regionIndex = new Map<string, OrderRecord[]>();

  constructor(private readonly db: MockDatabase = getMockDatabase()) {
    for (const order of this.db.orders) {
      this.pushToIndex(this.statusIndex, order.status, order);
      this.pushToIndex(this.salesRepIndex, order.salesRepId, order);
      this.pushToIndex(this.regionIndex, order.customerRegion, order);
    }
  }

  private pushToIndex(index: Map<string, OrderRecord[]>, key: string, record: OrderRecord) {
    const current = index.get(key) ?? [];
    current.push(record);
    index.set(key, current);
  }

  private getIndexedCandidates(definition: QueryDefinition) {
    const analysis = analyzeQueryDefinition(definition);
    const rule = analysis.leadingIndexedRule;

    if (!rule) {
      return { candidates: this.db.orders, rowsScanned: this.db.orders.length };
    }

    if (rule.operator === "equals") {
      const lookupValue = String(rule.value);

      if (rule.field === "status") {
        const candidates = this.statusIndex.get(lookupValue) ?? [];
        return { candidates, rowsScanned: candidates.length };
      }

      if (rule.field === "salesRepId") {
        const candidates = this.salesRepIndex.get(lookupValue) ?? [];
        return { candidates, rowsScanned: candidates.length };
      }

      if (rule.field === "customerRegion") {
        const candidates = this.regionIndex.get(lookupValue) ?? [];
        return { candidates, rowsScanned: candidates.length };
      }
    }

    return { candidates: this.db.orders, rowsScanned: this.db.orders.length };
  }

  execute(definition: QueryDefinition) {
    const analysis = analyzeQueryDefinition(definition);
    const { candidates, rowsScanned } = this.getIndexedCandidates(definition);
    const filtered = candidates.filter((record) => matchesGroup(record, definition.root));

    const sorted = [...filtered].sort((left, right) => {
      for (const rule of definition.sort) {
        const comparison = compareValues(
          left[rule.field] as string | number,
          right[rule.field] as string | number
        );

        if (comparison !== 0) {
          return rule.direction === "asc" ? comparison : comparison * -1;
        }
      }

      return right.createdAt.localeCompare(left.createdAt);
    });

    const page = definition.pagination.page;
    const pageSize = analysis.enforcedPageSize;
    const start = (page - 1) * pageSize;
    const paginated = sorted.slice(start, start + pageSize);

    // ⚠️ SENIOR NOTE: rowsScanned reflects the candidate set, not the page size;
    // measuring the wrong number hides when pagination is masking expensive scans.
    return {
      records: paginated,
      totalCount: filtered.length,
      pageCount: Math.max(1, Math.ceil(filtered.length / pageSize)),
      page,
      pageSize,
      rowsScanned
    };
  }
}
