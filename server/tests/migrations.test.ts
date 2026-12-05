import { randomUUID } from 'node:crypto';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  afterAll,
  beforeAll,
  describe,
  expect,
  it,
} from 'vitest';
import {
  createDatabasePool,
} from '../db/pool';
import { runMigrations } from '../db/migrate';

const databaseUrl = process.env.TEST_DATABASE_URL;
const describeWithDatabase = databaseUrl ? describe : describe.skip;

describeWithDatabase('PostgreSQL migrations', () => {
  const schema = `crm_pb_it_${randomUUID().replace(/-/g, '')}`;
  const adminPool = createDatabasePool(databaseUrl!);
  const schemaUrl = new URL(databaseUrl!);
  schemaUrl.searchParams.set('options', `-c search_path=${schema}`);
  const pool = createDatabasePool(schemaUrl.toString());

  beforeAll(async () => {
    await adminPool.query(`CREATE SCHEMA "${schema}"`);
  });

  afterAll(async () => {
    await pool.end();
    await adminPool.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
    await adminPool.end();
  });

  it('applies each migration once and is safe to repeat', async () => {
    const firstRun = await runMigrations(pool);
    const secondRun = await runMigrations(pool);

    expect(firstRun).toEqual([
      '001_core.sql',
      '002_intake_indexes.sql',
      '003_intake_field_warnings.sql',
    ]);
    expect(secondRun).toEqual([]);
  });

  it('creates the initial user, organization, OPO and intake tables', async () => {
    await runMigrations(pool);
    const result = await pool.query<{ table_name: string }>(
      `SELECT table_name
       FROM information_schema.tables
       WHERE table_schema = $1`,
      [schema]
    );

    const tableNames = result.rows.map((row) => row.table_name);
    expect(tableNames).toEqual(
      expect.arrayContaining([
        'users',
        'sessions',
        'organizations',
        'org_contacts',
        'hazard_objects',
        'audit_events',
        'intake_batches',
        'intake_files',
        'intake_fields',
        'intake_decisions',
        'schema_migrations',
      ])
    );
  });

  it('stores INN as text and preserves leading zeros', async () => {
    await runMigrations(pool);
    await pool.query(
      'INSERT INTO organizations (id, name, inn) VALUES ($1, $2, $3)',
      ['org-leading-zero', 'Тестовая организация', '0012345678']
    );

    const result = await pool.query<{ inn: string }>(
      'SELECT inn FROM organizations WHERE id = $1',
      ['org-leading-zero']
    );

    expect(result.rows[0]?.inn).toBe('0012345678');
  });

  it('enforces unique organization INN and OPO registration number within an organization', async () => {
    await runMigrations(pool);
    await pool.query(
      'INSERT INTO organizations (id, name, inn) VALUES ($1, $2, $3), ($4, $5, $6)',
      [
        'org-a',
        'Организация А',
        '7707083893',
        'org-b',
        'Организация Б',
        '7707083894',
      ]
    );

    await expect(
      pool.query(
        'INSERT INTO organizations (id, name, inn) VALUES ($1, $2, $3)',
        ['org-duplicate', 'Дубликат', '7707083893']
      )
    ).rejects.toMatchObject({ code: '23505' });

    await pool.query(
      `INSERT INTO hazard_objects
        (id, organization_id, name, reg_number, hazard_class)
       VALUES ($1, $2, $3, $4, $5), ($6, $7, $8, $9, $10)`,
      [
        'opo-a',
        'org-a',
        'ОПО А',
        'А12-34567',
        'III',
        'opo-b',
        'org-b',
        'ОПО Б',
        'А12-34567',
        'III',
      ]
    );

    await expect(
      pool.query(
        `INSERT INTO hazard_objects
          (id, organization_id, name, reg_number, hazard_class)
         VALUES ($1, $2, $3, $4, $5)`,
        ['opo-a-duplicate', 'org-a', 'Дубликат ОПО', 'А12-34567', 'III']
      )
    ).rejects.toMatchObject({ code: '23505' });
  });

  it('rolls a failed migration back without recording it as applied', async () => {
    await runMigrations(pool);
    const directory = await mkdtemp(join(tmpdir(), 'crm-pb-migrations-'));

    try {
      await writeFile(
        join(directory, '900_probe.sql'),
        'CREATE TABLE migration_probe (id TEXT PRIMARY KEY);',
        'utf8'
      );
      await writeFile(
        join(directory, '901_broken.sql'),
        'CREATE TABLE rollback_probe (id TEXT); THIS IS NOT VALID SQL;',
        'utf8'
      );

      await expect(runMigrations(pool, directory)).rejects.toThrow();

      const probe = await pool.query<{ table_name: string | null }>(
        'SELECT to_regclass($1)::text AS table_name',
        ['migration_probe']
      );
      const rollback = await pool.query<{ table_name: string | null }>(
        'SELECT to_regclass($1)::text AS table_name',
        ['rollback_probe']
      );
      const versions = await pool.query<{ version: string }>(
        'SELECT version FROM schema_migrations ORDER BY version'
      );

      expect(probe.rows[0]?.table_name).toContain('migration_probe');
      expect(rollback.rows[0]?.table_name).toBeNull();
      expect(versions.rows).toEqual(
        expect.arrayContaining([{ version: '900_probe.sql' }])
      );
      expect(versions.rows).not.toContainEqual({ version: '901_broken.sql' });
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });
});
