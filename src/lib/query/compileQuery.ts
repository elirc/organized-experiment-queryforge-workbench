/*
 * What this file does:
 * Translates the validated query AST into a parameterized SQL-like string for observability and audit trails.
 * What calls it:
 * Query execution services before persisting execution records or cache entries.
 * What it calls:
 * src/lib/query/optimizeQuery.ts and shared query types.
 * One thing a junior engineer would likely get wrong:
 * Interpolating raw values into SQL strings instead of keeping parameters separate for safety and explainability.
 */
import { analyzeQueryDefinition } from "@/lib/query/optimizeQuery";
import { CompiledQueryPlan, FilterGroup, FilterRule, QueryDefinition } from "@/types/queryBuilder";

function compileRule(rule: FilterRule, parameters: Array<string | number>) {
  if (rule.operator === "between" && Array.isArray(rule.value)) {
    parameters.push(rule.value[0], rule.value[1]);
    return `"${rule.field}" BETWEEN $${parameters.length - 1} AND $${parameters.length}`;
  }

  if (rule.operator === "in" && Array.isArray(rule.value)) {
    const placeholders = rule.value.map((value) => {
      parameters.push(value);
      return `$${parameters.length}`;
    });

    return `"${rule.field}" IN (${placeholders.join(", ")})`;
  }

  parameters.push(rule.value as string | number);
  const placeholder = `$${parameters.length}`;

  switch (rule.operator) {
    case "equals":
      return `"${rule.field}" = ${placeholder}`;
    case "notEquals":
      return `"${rule.field}" != ${placeholder}`;
    case "contains":
      parameters[parameters.length - 1] = `%${String(rule.value)}%`;
      return `"${rule.field}" ILIKE ${placeholder}`;
    case "startsWith":
      parameters[parameters.length - 1] = `${String(rule.value)}%`;
      return `"${rule.field}" ILIKE ${placeholder}`;
    case "greaterThan":
      return `"${rule.field}" > ${placeholder}`;
    case "greaterThanOrEqual":
      return `"${rule.field}" >= ${placeholder}`;
    case "lessThan":
      return `"${rule.field}" < ${placeholder}`;
    case "lessThanOrEqual":
      return `"${rule.field}" <= ${placeholder}`;
    default:
      return `"${rule.field}" = ${placeholder}`;
  }
}

function compileGroup(group: FilterGroup, parameters: Array<string | number>): string {
  const compiledChildren = group.children.map((child) =>
    child.kind === "group" ? `(${compileGroup(child, parameters)})` : compileRule(child, parameters)
  );

  return compiledChildren.join(` ${group.operator} `);
}

export function compileQueryPlan(definition: QueryDefinition): CompiledQueryPlan {
  const parameters: Array<string | number> = [];
  const analysis = analyzeQueryDefinition(definition);
  const whereClause = compileGroup(definition.root, parameters);
  const sortClause =
    definition.sort.length > 0
      ? definition.sort
          .map((rule) => `"${rule.field}" ${rule.direction.toUpperCase()}`)
          .join(", ")
      : `"createdAt" DESC`;
  const offset = (definition.pagination.page - 1) * analysis.enforcedPageSize;

  return {
    // ⚠️ SENIOR NOTE: This SQL string is for observability and audit trails. The real
    // safety property is that values stay separated in `parameters` instead of being interpolated.
    sql: [
      'SELECT * FROM "orders_view"',
      `WHERE ${whereClause}`,
      `ORDER BY ${sortClause}`,
      `LIMIT ${analysis.enforcedPageSize}`,
      `OFFSET ${offset}`
    ].join(" "),
    parameters,
    appliedIndexes: analysis.indexedRules.map((rule) => rule.field),
    estimatedCost: analysis.estimatedCost
  };
}
