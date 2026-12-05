import { randomUUID } from 'node:crypto';
import type { Pool } from 'pg';
import { createUser, type PublicUser } from './auth-repository';
import { hashPassword } from './password';

export interface InitialAdminInput {
  username: string;
  fullName: string;
  email?: string;
  password: string;
}

type DatabasePool = Pick<Pool, 'connect'>;

export async function bootstrapInitialAdmin(
  pool: DatabasePool,
  input: InitialAdminInput
): Promise<PublicUser> {
  const username = input.username.trim();
  const fullName = input.fullName.trim();
  const email = input.email?.trim() || undefined;

  if (username.length < 3 || username.length > 64) {
    throw new Error('Administrator username must contain 3 to 64 characters');
  }
  if (!/^[a-zA-Z0-9._@+-]+$/.test(username)) {
    throw new Error('Administrator username contains unsupported characters');
  }
  if (fullName.length < 2 || fullName.length > 120) {
    throw new Error('Administrator full name must contain 2 to 120 characters');
  }
  if (email && (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) {
    throw new Error('Administrator email address is invalid');
  }

  // Validate password policy before opening a transaction.
  const passwordHash = await hashPassword(input.password);

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [
      'crm-pb-initial-administrator-bootstrap',
    ]);

    const existing = await client.query<{ count: string }>(
      `SELECT COUNT(*)::text AS count
       FROM users
       WHERE role = 'admin'
         AND disabled_at IS NULL`
    );

    if (Number(existing.rows[0]?.count ?? 0) > 0) {
      throw new Error('An active administrator already exists');
    }

    const user = await createUser(client, {
      id: randomUUID(),
      username,
      fullName,
      email,
      role: 'admin',
      passwordHash,
    });

    await client.query('COMMIT');
    return user;
  } catch (error) {
    try {
      await client.query('ROLLBACK');
    } catch {
      // Preserve the original creation error.
    }
    throw error;
  } finally {
    client.release();
  }
}
