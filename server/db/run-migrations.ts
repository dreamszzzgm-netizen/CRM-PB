import 'dotenv/config';
import { createDatabasePool } from './pool';
import { runMigrations } from './migrate';

const databaseUrl = process.env.DATABASE_URL?.trim();
if (!databaseUrl) {
  throw new Error('DATABASE_URL is required');
}

const pool = createDatabasePool(databaseUrl);

try {
  const applied = await runMigrations(pool);
  if (applied.length === 0) {
    console.info('CRM-PB database is up to date');
  } else {
    console.info(`Applied database migrations: ${applied.join(', ')}`);
  }
} catch (error) {
  console.error('Database migration failed', error);
  process.exitCode = 1;
} finally {
  await pool.end();
}
