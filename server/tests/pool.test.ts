import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  assertDatabaseReady,
  createDatabasePool,
} from '../db/pool';

describe('PostgreSQL pool', () => {
  const pools: Array<{ end: () => Promise<void> }> = [];

  afterEach(async () => {
    await Promise.all(pools.splice(0).map((pool) => pool.end()));
  });

  it('rejects an empty connection string', () => {
    expect(() => createDatabasePool('  ')).toThrow('DATABASE_URL is required');
  });

  it('creates a bounded pool using the supplied connection string', () => {
    const pool = createDatabasePool(
      'postgresql://crm_user:secret@127.0.0.1:5432/crm_pb'
    );
    pools.push(pool);

    expect(pool.options.connectionString).toBe(
      'postgresql://crm_user:secret@127.0.0.1:5432/crm_pb'
    );
    expect(pool.options.max).toBe(10);
    expect(pool.options.connectionTimeoutMillis).toBe(5000);
  });

  it('checks database readiness with a lightweight query', async () => {
    const query = vi.fn().mockResolvedValue({ rows: [{ '?column?': 1 }] });

    await assertDatabaseReady({ query } as never);

    expect(query).toHaveBeenCalledOnce();
    expect(query).toHaveBeenCalledWith('SELECT 1');
  });

  it('propagates a database connectivity error', async () => {
    const query = vi.fn().mockRejectedValue(new Error('connection refused'));

    await expect(assertDatabaseReady({ query } as never)).rejects.toThrow(
      'connection refused'
    );
  });
});
