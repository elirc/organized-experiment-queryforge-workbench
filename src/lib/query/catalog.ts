/*
 * What this file does:
 * Defines the only dataset and fields the query engine is allowed to expose to the UI and compiler.
 * What calls it:
 * Validation, compilation, optimization, repositories, and the dataset schema API.
 * What it calls:
 * src/types/queryBuilder.ts for shared contracts.
 * One thing a junior engineer would likely get wrong:
 * Letting UI field names drift away from backend field names, which breaks validation and opens injection risk.
 */
import { DatasetFieldDefinition, OrdersDatasetSchema } from "@/types/queryBuilder";

export const ORDER_DATASET_FIELDS: DatasetFieldDefinition[] = [
  {
    key: "orderNumber",
    label: "Order Number",
    type: "string",
    operators: ["equals", "contains", "startsWith"],
    indexed: false,
    sortable: true,
    description: "Human-readable order identifier."
  },
  {
    key: "customerName",
    label: "Customer Name",
    type: "string",
    operators: ["equals", "contains", "startsWith"],
    indexed: false,
    sortable: true,
    description: "Display name for the customer."
  },
  {
    key: "customerRegion",
    label: "Customer Region",
    type: "enum",
    operators: ["equals", "notEquals", "in"],
    indexed: true,
    sortable: true,
    description: "Region used for segment and territory reporting."
  },
  {
    key: "status",
    label: "Status",
    type: "enum",
    operators: ["equals", "notEquals", "in"],
    indexed: true,
    sortable: true,
    description: "Current lifecycle stage for the order."
  },
  {
    key: "priority",
    label: "Priority",
    type: "enum",
    operators: ["equals", "notEquals", "in"],
    indexed: false,
    sortable: true,
    description: "Operational urgency assigned by the fulfillment team."
  },
  {
    key: "salesRepId",
    label: "Sales Rep",
    type: "string",
    operators: ["equals", "in"],
    indexed: true,
    sortable: true,
    description: "Owning sales representative."
  },
  {
    key: "totalCents",
    label: "Order Total",
    type: "number",
    operators: ["equals", "greaterThan", "greaterThanOrEqual", "lessThan", "lessThanOrEqual", "between"],
    indexed: false,
    sortable: true,
    description: "Gross order value in cents."
  },
  {
    key: "itemCount",
    label: "Item Count",
    type: "number",
    operators: ["equals", "greaterThan", "greaterThanOrEqual", "lessThan", "lessThanOrEqual", "between"],
    indexed: false,
    sortable: true,
    description: "Count of line items in the order."
  },
  {
    key: "createdAt",
    label: "Created At",
    type: "date",
    operators: ["equals", "greaterThan", "greaterThanOrEqual", "lessThan", "lessThanOrEqual", "between"],
    indexed: true,
    sortable: true,
    description: "Timestamp when the order was created."
  }
];

export const ORDERS_DATASET_SCHEMA: OrdersDatasetSchema = {
  datasetKey: "orders",
  title: "Orders Operations Dataset",
  description:
    "A denormalized operational view used to teach safe dynamic querying, saved query ownership, and performance instrumentation.",
  indexedFields: ORDER_DATASET_FIELDS.filter((field) => field.indexed).map((field) => field.key),
  defaultSort: [{ field: "createdAt", direction: "desc" }],
  fields: ORDER_DATASET_FIELDS
};

export function getDatasetField(fieldKey: string) {
  return ORDER_DATASET_FIELDS.find((field) => field.key === fieldKey);
}
