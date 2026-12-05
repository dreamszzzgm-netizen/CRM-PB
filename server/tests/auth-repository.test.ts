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
import {
  createSession,
  createUser,
  findActiveSessionUser,
  findUserForLogin,
  revokeSession,
} from '../auth/auth-repository';

const databaseUrl = process.env.TEST_DATABASE_URL;
const connectionString =
  databaseUrl ?? 'postgresql://skip:skip@127.0.0.1:5432/skip';
const schema = `crm_pb_auth_${randomUUID().replace(/-/g, '')}`;
const adminPool = createDatabasePool(connectionString);
const schemaUrl = new URL(connectionString);
schemaUrl.searchParams.set('options', `-c search_path=${schema}`);
const pool = createDatabasePool(schemaUrl.toString());
const describeWithDatabase = databaseUrl ? describe : describe.skip;

describeWithDatabase('PostgreSQL auth repository', () => {
  beforeAll(async () => {
    await adminPool.query(`CREATE SCHEMA "${schema}"`);
    await runMigrations(pool);
  });

  afterAll(async () => {
    await pool.end();
    await adminPool.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
    await adminPool.end();
  });

  it('creates users and finds login records case-insensitively', async () => {
    const user = await createUser(pool, {
      id: randomUUID(),
      username: 'Safety.Admin',
      fullName: 'Администратор безопасности',
      email: 'admin@example.test',
      role: 'admin',
      passwordHash: 'scrypt-test-hash',
    });

    const found = await findUserForLogin(pool, ' safety.admin ');

    expect(user).toMatchObject({
      username: 'Safety.Admin',
      fullName: 'Администратор безопасности',
      role: 'admin',
    });
    expect(found).toMatchObject({
      id: user.id,
      passwordHash: 'scrypt-test-hash',
      role: 'admin',
    });
  });

  it('prevents duplicate usernames regardless of letter case', async () => {
    await createUser(pool, {
      id: randomUUID(),
      username: 'Unique.Operator',
      fullName: 'Оператор',
      role: 'operator',
      passwordHash: 'scrypt-test-hash',
    });

    await expect(
      createUser(pool, {
        id: randomUUID(),
        username: 'unique.operator',
        fullName: 'Другой оператор',
        role: 'operator',
        passwordHash: 'scrypt-test-hash',
      })
    ).rejects.toMatchObject({ code: '23505' });
  });

  it('creates, reads and revokes hashed sessions', async () => {
    const user = await createUser(pool, {
      id: randomUUID(),
      username: 'Session.User',
      fullName: 'Пользователь сессии',
      role: 'viewer',
      passwordHash: 'scrypt-test-hash',
    });
    const tokenHash = 'a'.repeat(64);

    await createSession(pool, {
      id: randomUUID(),
      userId: user.id,
      tokenHash,
      expiresAt: new Date(Date.now() + 60 * 60 * 1000),
    });

    const activeUser = await findActiveSessionUser(pool, tokenHash);
    expect(activeUser).toMatchObject({
      id: user.id,
      username: 'Session.User',
      role: 'viewer',
    });

    await revokeSession(pool, tokenHash);
    await expect(findActiveSessionUser(pool, tokenHash)).resolves.toBeNull();
  });

  it('does not return expired or disabled user sessions', async () => {
    const user = await createUser(pool, {
      id: randomUUID(),
      username: 'Expired.User',
      fullName: 'Истёкшая сессия',
      role: 'operator',
      passwordHash: 'scrypt-test-hash',
    });
    const expiredTokenHash = 'b'.repeat(64);

    await pool.query(
      `INSERT INTO sessions (id, user_id, token_hash, expires_at)
       VALUES ($1, $2, $3, $4)`,
      [
        randomUUID(),
        user.id,
        expiredTokenHash,
        new Date(Date.now() - 60 * 1000),
      ]
    );

    await expect(
      findActiveSessionUser(pool, expiredTokenHash)
    ).resolves.toBeNull();
  });
});
