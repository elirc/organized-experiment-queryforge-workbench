/*
 * What this file does:
 * Creates isolated in-memory database instances so app code and tests can share repository logic without a real database.
 * What calls it:
 * Repositories access the default singleton, while tests call createMockDatabase() for isolated state.
 * What it calls:
 * src/lib/db/mockData.ts for seed records.
 * One thing a junior engineer would likely get wrong:
 * Mutating exported seed arrays directly, which makes tests order-dependent and bugs harder to reproduce.
 */
import {
  createSeedExecutions,
  createSeedOrders,
  createSeedQueryConfigs,
  seedSessions
} from "@/lib/db/mockData";
import { DemoSession } from "@/types/auth";
import { OrderRecord, QueryConfigRecord, QueryExecutionRecord } from "@/types/queryBuilder";

export interface MockDatabase {
  sessions: DemoSession[];
  orders: OrderRecord[];
  queryConfigs: QueryConfigRecord[];
  queryExecutions: QueryExecutionRecord[];
  nextId(prefix: string): string;
}

export function createMockDatabase(): MockDatabase {
  let counter = 100;

  return {
    // ⚠️ SENIOR NOTE: Cloning here keeps tests isolated. Shared singleton seed arrays
    // are a classic source of flickering tests and misleading debugging sessions.
    sessions: structuredClone(seedSessions),
    orders: createSeedOrders(),
    queryConfigs: createSeedQueryConfigs(),
    queryExecutions: createSeedExecutions(),
    nextId(prefix: string) {
      counter += 1;
      return `${prefix}_${counter}`;
    }
  };
}

let defaultMockDatabase = createMockDatabase();

export function getMockDatabase() {
  return defaultMockDatabase;
}

export function resetDefaultMockDatabase() {
  defaultMockDatabase = createMockDatabase();
}
