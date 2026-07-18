/*
 * What this file does:
 * Produces a canonical serialized form of a query definition for hashing and cache key generation.
 * What calls it:
 * Query config and execution services before persisting or caching query work.
 * What it calls:
 * src/types/queryBuilder.ts contracts only.
 * One thing a junior engineer would likely get wrong:
 * Hashing the raw object directly, which makes semantically identical queries miss the cache because key order differs.
 */
import { FilterGroup, FilterRule, QueryDefinition } from "@/types/queryBuilder";

function normalizeRule(rule: FilterRule) {
  return {
    kind: rule.kind,
    field: rule.field,
    operator: rule.operator,
    value: Array.isArray(rule.value) ? [...rule.value] : rule.value
  };
}

function normalizeGroup(group: FilterGroup): Record<string, unknown> {
  return {
    kind: group.kind,
    operator: group.operator,
    children: group.children.map((child) =>
      child.kind === "group" ? normalizeGroup(child) : normalizeRule(child)
    )
  };
}

export function serializeQueryDefinition(definition: QueryDefinition) {
  return JSON.stringify({
    datasetKey: definition.datasetKey,
    root: normalizeGroup(definition.root),
    sort: definition.sort.map((sortRule) => ({
      field: sortRule.field,
      direction: sortRule.direction
    })),
    pagination: {
      page: definition.pagination.page,
      pageSize: definition.pagination.pageSize
    }
  });
}

export function createQueryHash(definition: QueryDefinition) {
  const input = serializeQueryDefinition(definition);
  let hash = 5381;

  for (let index = 0; index < input.length; index += 1) {
    // ⚠️ SENIOR NOTE: The exact hash function matters less than keeping the serialized
    // query canonical; unstable serialization destroys cache hit rates and audit grouping.
    hash = (hash * 33) ^ input.charCodeAt(index);
  }

  return `qry_${(hash >>> 0).toString(16)}`;
}
