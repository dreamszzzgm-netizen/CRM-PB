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
import { hashPassword } from '../auth/password';
import { hashSessionToken } from '../auth/session';
import { createUser } from '../auth/auth-repository';
import { AuthService } from '../auth/auth-service';

const databaseUrl = process.env.TEST_DATABASE_URL;
const connectionString =
  databaseUrl ?? 'postgresql://skip:skip@127.0.0.1:5432/skip';
const schema = `crm_pb_auth_service_${randomUUID().replace(/-/g, '')}`;
const adminPool = createDatabasePool(connectionString);
const schemaUrl = new URL(connectionString);
schemaUrl.searchParams.set('options', `-c search_path=${schema}`);
const pool = createDatabasePool(schemaUrl.toString());
const describeWithDatabase = databaseUrl ? describe : describe.skip;

describeWithDatabase('authentication service', () => {
  const auth = new AuthService(pool, { sessionTtlSeconds: 3600 });

  beforeAll(async () => {
    await adminPool.query(`CREATE SCHEMA "${schema}"`);
    await runMigrations(pool);
  });

  afterAll(async () => {
    await pool.end();
    await adminPool.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
    await adminPool.end();
  });

  it('authenticates a user and stores only the session token hash', async () => {
    const password = 'Valid-CRM-Password-2026';
    const user = await createUser(pool, {
      id: randomUUID(),
      username: 'Login.User',
      fullName: 'Пользователь входа',
      role: 'operator',
      passwordHash: await hashPassword(password),
    });

    const result = await auth.login('login.user', password);

    expect(result?.user).toMatchObject({
      id: user.id,
      username: user.username,
      role: 'operator',
    });
    expect(result?.sessionToken).toMatch(/^[A-Za-z0-9_-]{43}$/);

    const stored = await pool.query<{ token_hash: string }>(
      'SELECT token_hash FROM sessions WHERE user_id = $1',
      [user.id]
    );
    expect(stored.rows).toEqual([
      { token_hash: hashSessionToken(result!.sessionToken) },
    ]);
  });

  it('returns the same unauthenticated result for a wrong password and unknown login', async () => {
    await createUser(pool, {
      id: randomUUID(),
      username: 'Known.User',
      fullName: 'Известный пользователь',
      role: 'viewer',
      passwordHash: await hashPassword('Known-CRM-Password-2026'),
    });

    await expect(
      auth.login('known.user', 'Wrong-CRM-Password-2026')
    ).resolves.toBeNull();
    await expect(
      auth.login('missing.user', 'Wrong-CRM-Password-2026')
    ).resolves.toBeNull();
  });

  it('authenticates a live session and revokes it on logout', async () => {
    const user = await createUser(pool, {
      id: randomUUID(),
      username: 'Session.Login',
      fullName: 'Сессионный пользователь',
      role: 'admin',
      passwordHash: await hashPassword('Session-CRM-Password-2026'),
    });
    const login = await auth.login(
      'Session.Login',
      'Session-CRM-Password-2026'
    );

    expect(login).not.toBeNull();
    await expect(auth.authenticate(login!.sessionToken)).resolves.toMatchObject({
      id: user.id,
      role: 'admin',
    });

    await auth.logout(login!.sessionToken);
    await expect(auth.authenticate(login!.sessionToken)).resolves.toBeNull();
  });
});
