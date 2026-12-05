import { createRequire } from 'node:module';
import type { Pool as PgPool, PoolConfig } from 'pg';

const require = createRequire(import.meta.url);
const { Pool } = require('pg') as typeof import('pg');

const DEFAULT_POOL_OPTIONS: Pick<
  PoolConfig,
  'max' | 'idleTimeoutMillis' | 'connectionTimeoutMillis' | 'application_name'
> = {
  max: 10,
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 5_000,
  application_name: 'crm-pb',
};

export interface DatabaseQueryExecutor {
  query: (statement: string) => Promise<unknown>;
}

/**
 * Creates a bounded PostgreSQL connection pool.
 * The caller owns the pool lifecycle and must close it during shutdown.
 */
export function createDatabasePool(connectionString: string): PgPool {
  const normalizedConnectionString = connectionString.trim();
  if (!normalizedConnectionString) {
    throw new Error('DATABASE_URL is required');
  }

  return new Pool({
    ...DEFAULT_POOL_OPTIONS,
    connectionString: normalizedConnectionString,
  });
}

/** Runs a lightweight query and lets connection errors reach the caller. */
export async function assertDatabaseReady(
  database: DatabaseQueryExecutor
): Promise<void> {
  await database.query('SELECT 1');
}
