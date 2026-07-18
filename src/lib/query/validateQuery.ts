/*
 * What this file does:
 * Applies semantic query validation after Zod shape validation so only whitelisted fields/operators/values reach execution.
 * What calls it:
 * Query config and execution services before compiling or saving query definitions.
 * What it calls:
 * src/lib/query/catalog.ts and src/lib/http/errors.ts.
 * One thing a junior engineer would likely get wrong:
 * Assuming a valid JSON shape is also a valid business query, which leaves unsupported operators and unsafe page sizes unchecked.
 */
import { getDatasetField } from "@/lib/query/catalog";
import { ValidationBoundaryError } from "@/lib/http/errors";
import { FilterGroup, FilterRule, QueryDefinition } from "@/types/queryBuilder";

function assertRuleIsSupported(rule: FilterRule) {
  const field = getDatasetField(rule.field);

  if (!field) {
    throw new ValidationBoundaryError(`Field "${rule.field}" is not queryable.`);
  }

  if (!field.operators.includes(rule.operator)) {
    throw new ValidationBoundaryError(
      `Operator "${rule.operator}" is not allowed for field "${rule.field}".`
    );
  }

  const isArrayValue = Array.isArray(rule.value);

  if (rule.operator === "between") {
    if (!isArrayValue || rule.value.length !== 2) {
      throw new ValidationBoundaryError(`Field "${rule.field}" requires a 2-value range.`);
    }

    return;
  }

  if (rule.operator === "in") {
    if (!isArrayValue || rule.value.length === 0) {
      throw new ValidationBoundaryError(`Field "${rule.field}" requires at least one value.`);
    }

    return;
  }

  if (isArrayValue) {
    throw new ValidationBoundaryError(`Operator "${rule.operator}" only accepts a single value.`);
  }
}

function assertGroup(group: FilterGroup) {
  if (group.children.length === 0) {
    throw new ValidationBoundaryError("Every group must include at least one rule.");
  }

  for (const child of group.children) {
    if (child.kind === "group") {
      assertGroup(child);
    } else {
      assertRuleIsSupported(child);
    }
  }
}

export function assertSafeQueryDefinition(definition: QueryDefinition) {
  if (definition.datasetKey !== "orders") {
    throw new ValidationBoundaryError(`Dataset "${definition.datasetKey}" is not available.`);
  }

  if (definition.pagination.page < 1) {
    throw new ValidationBoundaryError("Pagination page must be at least 1.");
  }

  if (definition.pagination.pageSize > 100) {
    throw new ValidationBoundaryError("Page size cannot exceed 100 records.");
  }

  if (definition.sort.length > 3) {
    throw new ValidationBoundaryError("At most three sort rules are allowed.");
  }

  for (const sortRule of definition.sort) {
    const field = getDatasetField(sortRule.field);

    if (!field?.sortable) {
      throw new ValidationBoundaryError(`Field "${sortRule.field}" is not sortable.`);
    }
  }

  // ⚠️ SENIOR NOTE: The root group is the last line of defense against empty queries
  // accidentally becoming "return the whole table" operations at an unbounded page size.
  assertGroup(definition.root);
}
