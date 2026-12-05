import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Pool } from 'pg';

const DEFAULT_MIGRATIONS_DIRECTORY = fileURLToPath(
  new URL('./migrations/', import.meta.url)
);

const MIGRATION_FILE_PATTERN = /^\d+_[a-z0-9_-]+\.sql$/i;

/**
 * Applies ordered SQL migrations. Each migration and its ledger entry commit
 * in the same transaction, so a failed migration can be safely retried.
 */
export async function runMigrations(
  pool: Pick<Pool, 'connect'>,
  migrationsDirectory = DEFAULT_MIGRATIONS_DIRECTORY
): Promise<string[]> {
  const entries = await readdir(migrationsDirectory, { withFileTypes: true });
  const migrationFiles = entries
    .filter(
      (entry) => entry.isFile() && MIGRATION_FILE_PATTERN.test(entry.name)
    )
    .map((entry) => entry.name)
    .sort();

  const client = await pool.connect();
  const applied: string[] = [];

  try {
    await client.query(
      'CREATE TABLE IF NOT EXISTS schema_migrations (version TEXT PRIMARY KEY, applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW())'
    );

    for (const fileName of migrationFiles) {
      await client.query('BEGIN');
      try {
        const existing = await client.query(
          'SELECT 1 FROM schema_migrations WHERE version = $1',
          [fileName]
        );

        if ((existing.rowCount ?? 0) > 0) {
          await client.query('COMMIT');
          continue;
        }

        const sql = await readFile(join(migrationsDirectory, fileName), 'utf8');
        await client.query(sql);
        await client.query(
          'INSERT INTO schema_migrations (version) VALUES ($1)',
          [fileName]
        );
        await client.query('COMMIT');
        applied.push(fileName);
      } catch (error) {
        try {
          await client.query('ROLLBACK');
        } catch {
          // Preserve the migration error if the connection has also failed.
        }
        throw new Error('Failed to apply database migration "' + fileName + '"', {
          cause: error,
        });
      }
    }

    return applied;
  } finally {
    client.release();
  }
}
