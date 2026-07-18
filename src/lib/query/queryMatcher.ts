/*
 * What this file does:
 * Evaluates query AST nodes against in-memory order records so the mock execution path behaves like a real repository filter.
 * What calls it:
 * src/repositories/orderRepository.ts during dataset scans.
 * What it calls:
 * Shared query types only.
 * One thing a junior engineer would likely get wrong:
 * Mixing AST evaluation with repository pagination logic, which makes both harder to test.
 */
import { FilterGroup, FilterRule, OrderRecord } from "@/types/queryBuilder";

function comparePrimitive(left: string | number, operator: FilterRule["operator"], right: unknown) {
  switch (operator) {
    case "equals":
      return left === right;
    case "notEquals":
      return left !== right;
    case "contains":
      return String(left).toLowerCase().includes(String(right).toLowerCase());
    case "startsWith":
      return String(left).toLowerCase().startsWith(String(right).toLowerCase());
    case "greaterThan":
      return left > (right as string | number);
    case "greaterThanOrEqual":
      return left >= (right as string | number);
    case "lessThan":
      return left < (right as string | number);
    case "lessThanOrEqual":
      return left <= (right as string | number);
    default:
      return false;
  }
}

export function matchesRule(record: OrderRecord, rule: FilterRule) {
  const fieldValue = record[rule.field];

  if (rule.operator === "between" && Array.isArray(rule.value)) {
    return fieldValue >= rule.value[0] && fieldValue <= rule.value[1];
  }

  if (rule.operator === "in" && Array.isArray(rule.value)) {
    return rule.value.includes(String(fieldValue));
  }

  return comparePrimitive(fieldValue as string | number, rule.operator, rule.value);
}

export function matchesGroup(record: OrderRecord, group: FilterGroup): boolean {
  const matches = group.children.map((child) =>
    child.kind === "group" ? matchesGroup(record, child) : matchesRule(record, child)
  );

  return group.operator === "AND" ? matches.every(Boolean) : matches.some(Boolean);
}
