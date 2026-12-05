import { randomUUID } from 'node:crypto';
import type { Pool } from 'pg';
import {
  createSession,
  findActiveSessionUser,
  findUserForLogin,
  revokeSession,
  type PublicUser,
} from './auth-repository';
import { hashPassword, verifyPassword } from './password';
import { createSessionToken, hashSessionToken } from './session';

const DEFAULT_SESSION_TTL_SECONDS = 12 * 60 * 60;
const MAX_SESSION_TTL_SECONDS = 30 * 24 * 60 * 60;
const DUMMY_PASSWORD = 'crm-pb-invalid-user-dummy-password';

export interface AuthServiceOptions {
  sessionTtlSeconds?: number;
}

export interface LoginResult {
  user: PublicUser;
  sessionToken: string;
  expiresAt: Date;
}

type Database = Pick<Pool, 'query'>;

export class AuthService {
  private readonly sessionTtlSeconds: number;
  private readonly dummyPasswordHash: Promise<string>;

  constructor(
    private readonly database: Database,
    options: AuthServiceOptions = {}
  ) {
    this.sessionTtlSeconds =
      options.sessionTtlSeconds ?? DEFAULT_SESSION_TTL_SECONDS;

    if (
      !Number.isSafeInteger(this.sessionTtlSeconds) ||
      this.sessionTtlSeconds < 60 ||
      this.sessionTtlSeconds > MAX_SESSION_TTL_SECONDS
    ) {
      throw new Error('Session TTL must be between 60 seconds and 30 days');
    }

    // Precompute a dummy hash so unknown usernames still perform one scrypt
    // verification, without storing or exposing a default account.
    this.dummyPasswordHash = hashPassword(DUMMY_PASSWORD);
  }

  async login(username: string, password: string): Promise<LoginResult | null> {
    const user = await findUserForLogin(this.database, username);
    const candidateHash = user
      ? user.passwordHash
      : await this.dummyPasswordHash;
    const passwordMatches = await verifyPassword(password, candidateHash);

    if (!user || !passwordMatches) return null;

    const sessionToken = createSessionToken();
    const expiresAt = new Date(
      Date.now() + this.sessionTtlSeconds * 1000
    );

    await createSession(this.database, {
      id: randomUUID(),
      userId: user.id,
      tokenHash: hashSessionToken(sessionToken),
      expiresAt,
    });

    return {
      user: {
        id: user.id,
        username: user.username,
        fullName: user.fullName,
        email: user.email,
        role: user.role,
      },
      sessionToken,
      expiresAt,
    };
  }

  async authenticate(sessionToken: string): Promise<PublicUser | null> {
    if (!/^[A-Za-z0-9_-]{43}$/.test(sessionToken)) return null;
    return findActiveSessionUser(
      this.database,
      hashSessionToken(sessionToken)
    );
  }

  async logout(sessionToken: string | null | undefined): Promise<void> {
    if (!sessionToken || !/^[A-Za-z0-9_-]{43}$/.test(sessionToken)) return;
    await revokeSession(this.database, hashSessionToken(sessionToken));
  }
}
