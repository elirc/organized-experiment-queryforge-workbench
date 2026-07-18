/*
 * What this file does:
 * Analyzes validated queries to pick cheap candidate filters, enforce sane limits, and expose optimization metadata.
 * What calls it:
 * Query compilation and repositories before executing dataset scans.
 * What it calls:
 * src/lib/query/catalog.ts and shared query types.
 * One thing a junior engineer would likely get wrong:
 * Reordering OR groups for "optimization," which can silently change the meaning of the user's query.
 */
import { getDatasetField } from "@/lib/query/catalog";
import { FilterGroup, FilterRule, QueryDefinition } from "@/types/queryBuilder";

export interface QueryAnalysis {
  indexedRules: FilterRule[];
  leadingIndexedRule: FilterRule | null;
  enforcedPageSize: number;
  estimatedCost: number;
}

function collectRules(group: FilterGroup, rules: FilterRule[] = []): FilterRule[] {
  for (const child of group.children) {
    if (child.kind === "group") {
      collectRules(child, rules);
    } else {
      rules.push(child);
    }
  }

  return rules;
}

function isIndexFriendly(rule: FilterRule) {
  const field = getDatasetField(rule.field);
  return Boolean(field?.indexed && ["equals", "in"].includes(rule.operator));
}

export function analyzeQueryDefinition(definition: QueryDefinition): QueryAnalysis {
  const rules = collectRules(definition.root);
  const indexedRules = rules.filter(isIndexFriendly);
  const leadingIndexedRule = indexedRules[0] ?? null;
  // ⚠️ SENIOR NOTE: This analysis is intentionally advisory. If you let optimization
  // rewrite logical group order, you can make a "faster" query return the wrong data.
  const enforcedPageSize = Math.min(Math.max(definition.pagination.pageSize, 1), 100);
  const estimatedCost = Math.max(1, rules.length * 20 - indexedRules.length * 8);

  return {
    indexedRules,
    leadingIndexedRule,
    enforcedPageSize,
    estimatedCost
  };
}
