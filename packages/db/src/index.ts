import { getEnv } from '@ecommerce/config';
import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import * as schema from './schema/index';

export * from './schema/index';
export { and, asc, count, desc, eq, gt, gte, inArray, isNull, lt, lte, ne, or, sql } from 'drizzle-orm';

export type Database = ReturnType<typeof createDb>;

/**
 * Creates a Drizzle PostgreSQL client instance.
 */
export function createDb(connectionString?: string) {
  const url = connectionString ?? getEnv().DATABASE_URL;
  const client = postgres(url, {
    max: 10,
  });
  return drizzle(client, { schema });
}

let singletonDb: Database | null = null;

/**
 * Returns a shared database instance for server-side request handlers.
 */
export function getDb(): Database {
  if (!singletonDb) {
    singletonDb = createDb();
  }
  return singletonDb;
}
