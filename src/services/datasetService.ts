/*
 * What this file does:
 * Exposes dataset metadata to the UI so the builder only offers fields/operators the backend supports.
 * What calls it:
 * src/app/api/datasets/orders/schema/route.ts.
 * What it calls:
 * src/lib/query/catalog.ts.
 * One thing a junior engineer would likely get wrong:
 * Duplicating schema metadata in the frontend, which guarantees drift from the backend validation rules.
 */
import { ORDERS_DATASET_SCHEMA } from "@/lib/query/catalog";

export class DatasetService {
  getOrdersSchema() {
    return ORDERS_DATASET_SCHEMA;
  }
}
