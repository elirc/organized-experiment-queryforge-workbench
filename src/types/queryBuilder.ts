export type DatasetKey = "orders";
export type ScalarFieldType = "string" | "number" | "date" | "enum";
export type LogicalOperator = "AND" | "OR";
export type QueryConfigStatus = "DRAFT" | "ACTIVE" | "ARCHIVED";
export type QueryVisibility = "PRIVATE" | "TEAM" | "PUBLIC";
export type QueryExecutionStatus = "RUNNING" | "SUCCEEDED" | "FAILED";

export type FilterOperator =
  | "equals"
  | "notEquals"
  | "contains"
  | "startsWith"
  | "greaterThan"
  | "greaterThanOrEqual"
  | "lessThan"
  | "lessThanOrEqual"
  | "between"
  | "in";

export interface DatasetFieldDefinition {
  key: keyof OrderRecord;
  label: string;
  type: ScalarFieldType;
  operators: FilterOperator[];
  indexed: boolean;
  sortable: boolean;
  description: string;
}

export interface FilterRule {
  id: string;
  kind: "rule";
  field: keyof OrderRecord;
  operator: FilterOperator;
  value: string | number | [string | number, string | number] | Array<string | number>;
}

export interface FilterGroup {
  id: string;
  kind: "group";
  operator: LogicalOperator;
  children: Array<FilterGroup | FilterRule>;
}

export interface SortRule {
  field: keyof OrderRecord;
  direction: "asc" | "desc";
}

export interface PaginationInput {
  page: number;
  pageSize: number;
}

export interface QueryDefinition {
  datasetKey: DatasetKey;
  root: FilterGroup;
  sort: SortRule[];
  pagination: PaginationInput;
}

export interface QueryConfigRecord {
  id: string;
  name: string;
  description: string;
  status: QueryConfigStatus;
  visibility: QueryVisibility;
  datasetKey: DatasetKey;
  definition: QueryDefinition;
  queryHash: string;
  ownerId: string;
  ownerName: string;
  lastExecutedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface QueryExecutionRecord {
  id: string;
  queryConfigId: string | null;
  actorId: string;
  actorName: string;
  datasetKey: DatasetKey;
  queryHash: string;
  compiledSql: string;
  parameters: Array<string | number>;
  status: QueryExecutionStatus;
  rowCount: number;
  rowsScanned: number;
  durationMs: number;
  cacheHit: boolean;
  errorMessage: string | null;
  executedAt: string;
}

export interface CompiledQueryPlan {
  sql: string;
  parameters: Array<string | number>;
  appliedIndexes: Array<keyof OrderRecord>;
  estimatedCost: number;
}

export interface QueryExecutionResult {
  records: OrderRecord[];
  totalCount: number;
  pageCount: number;
  page: number;
  pageSize: number;
  execution: QueryExecutionRecord;
  compiled: CompiledQueryPlan;
}

export interface OrdersDatasetSchema {
  datasetKey: DatasetKey;
  title: string;
  description: string;
  indexedFields: Array<keyof OrderRecord>;
  defaultSort: SortRule[];
  fields: DatasetFieldDefinition[];
}

export interface OrderRecord {
  id: string;
  orderNumber: string;
  customerName: string;
  customerRegion: "NA" | "EMEA" | "APAC" | "LATAM";
  status: "pending" | "processing" | "shipped" | "cancelled";
  priority: "low" | "medium" | "high";
  salesRepId: string;
  totalCents: number;
  itemCount: number;
  createdAt: string;
}
