import { randomUUID } from 'node:crypto';
import {
  afterAll,
  beforeAll,
  describe,
  expect,
  it,
} from 'vitest';
import { createDatabasePool } from '../db/pool';
import { runMigrations } from '../db/migrate';
import { verifyPassword } from '../auth/password';
import { bootstrapInitialAdmin } from '../auth/bootstrap-admin';

const databaseUrl = process.env.TEST_DATABASE_URL;
const connectionString =
  databaseUrl ?? 'postgresql://skip:skip@127.0.0.1:5432/skip';
const schema = `crm_pb_admin_bootstrap_${randomUUID().replace(/-/g, '')}`;
const adminPool = createDatabasePool(connectionString);
const schemaUrl = new URL(connectionString);
schemaUrl.searchParams.set('options', `-c search_path=${schema}`);
const pool = createDatabasePool(schemaUrl.toString());
const describeWithDatabase = databaseUrl ? describe : describe.skip;

describeWithDatabase('initial administrator bootstrap', () => {
  beforeAll(async () => {
    await adminPool.query(`CREATE SCHEMA "${schema}"`);
    await runMigrations(pool);
  });

  afterAll(async () => {
    await pool.end();
    await adminPool.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
    await adminPool.end();
  });

  it('creates an admin with a password hash and never exposes the password', async () => {
    const password = 'First-CRM-Admin-Password-2026';
    const result = await bootstrapInitialAdmin(pool, {
      username: 'crm.admin',
      fullName: 'Первый администратор CRM',
      email: 'admin@example.test',
      password,
    });

    expect(result).toMatchObject({
      username: 'crm.admin',
      fullName: 'Первый администратор CRM',
      role: 'admin',
    });
    expect(result).not.toHaveProperty('password');
    expect(result).not.toHaveProperty('passwordHash');

    const stored = await pool.query<{ password_hash: string }>(
      'SELECT password_hash FROM users WHERE id = $1',
      [result.id]
    );
    expect(stored.rows[0]?.password_hash).toMatch(/^scrypt\$/);
    await expect(
      verifyPassword(password, stored.rows[0]!.password_hash)
    ).resolves.toBe(true);
  });

  it('refuses to create a second initial administrator', async () => {
    await expect(
      bootstrapInitialAdmin(pool, {
        username: 'second.admin',
        fullName: 'Второй администратор',
        password: 'Second-CRM-Admin-Password-2026',
      })
    ).rejects.toThrow('An active administrator already exists');

    const result = await pool.query<{ count: string }>(
      "SELECT COUNT(*)::text AS count FROM users WHERE role = 'admin' AND disabled_at IS NULL"
    );
    expect(result.rows[0]?.count).toBe('1');
  });

  it('rejects weak or incomplete bootstrap credentials', async () => {
    await expect(
      bootstrapInitialAdmin(pool, {
        username: '',
        fullName: 'Администратор',
        password: 'short',
      })
    ).rejects.toThrow();
  });
});
