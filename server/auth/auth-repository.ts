import type { Pool } from 'pg';

export type UserRole = 'admin' | 'operator' | 'viewer';

export interface PublicUser {
  id: string;
  username: string;
  fullName: string;
  email: string | null;
  role: UserRole;
}

export interface LoginUser extends PublicUser {
  passwordHash: string;
}

export interface CreateUserInput {
  id: string;
  username: string;
  fullName: string;
  email?: string | null;
  role: UserRole;
  passwordHash: string;
}

export interface CreateSessionInput {
  id: string;
  userId: string;
  tokenHash: string;
  expiresAt: Date;
}

type Database = Pick<Pool, 'query'>;

const PUBLIC_USER_COLUMNS = `
  id,
  username,
  full_name AS "fullName",
  email,
  role
`;

export async function createUser(
  database: Database,
  input: CreateUserInput
): Promise<PublicUser> {
  const username = input.username.trim();
  const fullName = input.fullName.trim();

  if (!input.id.trim() || !username || !fullName || !input.passwordHash) {
    throw new Error('User id, username, full name and password hash are required');
  }

  const result = await database.query<PublicUser>(
    `INSERT INTO users
      (id, username, full_name, email, role, password_hash)
     VALUES ($1, $2, $3, $4, $5, $6)
     RETURNING ${PUBLIC_USER_COLUMNS}`,
    [
      input.id,
      username,
      fullName,
      input.email?.trim() || null,
      input.role,
      input.passwordHash,
    ]
  );

  const user = result.rows[0];
  if (!user) {
    throw new Error('User insert did not return a record');
  }
  return user;
}

export async function findUserForLogin(
  database: Database,
  username: string
): Promise<LoginUser | null> {
  const normalizedUsername = username.trim();
  if (!normalizedUsername) return null;

  const result = await database.query<LoginUser>(
    `SELECT
       ${PUBLIC_USER_COLUMNS},
       password_hash AS "passwordHash"
     FROM users
     WHERE LOWER(username) = LOWER($1)
       AND disabled_at IS NULL
     LIMIT 1`,
    [normalizedUsername]
  );

  return result.rows[0] ?? null;
}

export async function createSession(
  database: Database,
  input: CreateSessionInput
): Promise<void> {
  if (!/^[a-f0-9]{64}$/i.test(input.tokenHash)) {
    throw new Error('Session token hash must be a SHA-256 hex digest');
  }
  if (input.expiresAt.getTime() <= Date.now()) {
    throw new Error('Session expiry must be in the future');
  }

  await database.query(
    `INSERT INTO sessions (id, user_id, token_hash, expires_at)
     VALUES ($1, $2, $3, $4)`,
    [input.id, input.userId, input.tokenHash.toLowerCase(), input.expiresAt]
  );
}

export async function findActiveSessionUser(
  database: Database,
  tokenHash: string
): Promise<PublicUser | null> {
  if (!/^[a-f0-9]{64}$/i.test(tokenHash)) return null;

  const result = await database.query<PublicUser>(
    `SELECT
       u.id,
       u.username,
       u.full_name AS "fullName",
       u.email,
       u.role
     FROM sessions s
     INNER JOIN users u ON u.id = s.user_id
     WHERE s.token_hash = $1
       AND s.revoked_at IS NULL
       AND s.expires_at > NOW()
       AND u.disabled_at IS NULL
     LIMIT 1`,
    [tokenHash.toLowerCase()]
  );

  return result.rows[0] ?? null;
}

export async function revokeSession(
  database: Database,
  tokenHash: string
): Promise<void> {
  if (!/^[a-f0-9]{64}$/i.test(tokenHash)) return;

  await database.query(
    `UPDATE sessions
     SET revoked_at = COALESCE(revoked_at, NOW())
     WHERE token_hash = $1`,
    [tokenHash.toLowerCase()]
  );
}
