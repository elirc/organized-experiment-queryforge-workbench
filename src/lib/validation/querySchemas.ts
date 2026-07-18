/*
 * What this file does:
 * Defines the structural Zod boundary for query definitions and API payloads before services run.
 * What calls it:
 * API route handlers parse request bodies with these schemas.
 * What it calls:
 * zod only.
 * One thing a junior engineer would likely get wrong:
 * Putting Zod parsing inside React components, which means invalid requests can still hit the server from other clients.
 */
import { z } from "zod";

const sortFieldSchema = z.enum([
  "orderNumber",
  "customerName",
  "customerRegion",
  "status",
  "priority",
  "salesRepId",
  "totalCents",
  "itemCount",
  "createdAt"
]);

const filterOperatorSchema = z.enum([
  "equals",
  "notEquals",
  "contains",
  "startsWith",
  "greaterThan",
  "greaterThanOrEqual",
  "lessThan",
  "lessThanOrEqual",
  "between",
  "in"
]);

export const filterRuleSchema = z.object({
  id: z.string().min(1),
  kind: z.literal("rule"),
  field: sortFieldSchema,
  operator: filterOperatorSchema,
  value: z.union([
    z.string(),
    z.number(),
    z.tuple([z.union([z.string(), z.number()]), z.union([z.string(), z.number()])]),
    z.array(z.union([z.string(), z.number()])).min(1)
  ])
});

export type FilterRuleInput = z.infer<typeof filterRuleSchema>;

export interface FilterGroupInput {
  id: string;
  kind: "group";
  operator: "AND" | "OR";
  children: Array<FilterGroupInput | FilterRuleInput>;
}

export const filterGroupSchema: z.ZodType<FilterGroupInput> = z.lazy(() =>
  z.object({
    id: z.string().min(1),
    kind: z.literal("group"),
    operator: z.enum(["AND", "OR"]),
    // ⚠️ SENIOR NOTE: Recursive schemas are easy to under-validate. If this ever becomes optional,
    // nested groups can degrade into empty queries that only fail much later.
    children: z.array(z.union([filterGroupSchema, filterRuleSchema])).min(1)
  })
);

export const queryDefinitionSchema = z.object({
  datasetKey: z.literal("orders"),
  root: filterGroupSchema,
  sort: z
    .array(
      z.object({
        field: sortFieldSchema,
        direction: z.enum(["asc", "desc"])
      })
    )
    .max(3),
  pagination: z.object({
    page: z.number().int().min(1),
    pageSize: z.number().int().min(1).max(100)
  })
});

export const createQueryConfigSchema = z.object({
  name: z.string().min(3).max(80),
  description: z.string().max(240).default(""),
  visibility: z.enum(["PRIVATE", "TEAM", "PUBLIC"]),
  definition: queryDefinitionSchema
});

export const updateQueryConfigSchema = z.object({
  name: z.string().min(3).max(80).optional(),
  description: z.string().max(240).optional(),
  visibility: z.enum(["PRIVATE", "TEAM", "PUBLIC"]).optional(),
  definition: queryDefinitionSchema.optional()
});

export const executeAdHocQuerySchema = z.object({
  definition: queryDefinitionSchema
});

export const transitionQueryStatusSchema = z.object({
  status: z.enum(["DRAFT", "ACTIVE", "ARCHIVED"])
});
