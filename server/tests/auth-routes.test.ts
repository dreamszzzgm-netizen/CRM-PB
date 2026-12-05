import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AddressInfo } from 'node:net';
import { createApp } from '../app';
import type { AuthService } from '../auth/auth-service';
import { SESSION_COOKIE_NAME } from '../auth/session';

const user = {
  id: 'user-1',
  username: 'test.operator',
  fullName: 'Тестовый оператор',
  email: 'operator@example.test',
  role: 'operator' as const,
};

const sessionToken = 'A'.repeat(43);
const expiresAt = new Date('2026-12-05T18:00:00.000Z');

const createAuthService = () => ({
  login: vi.fn().mockResolvedValue({
    user,
    sessionToken,
    expiresAt,
  }),
  authenticate: vi.fn().mockResolvedValue(user),
  logout: vi.fn().mockResolvedValue(undefined),
});

const openServer = async (authService: ReturnType<typeof createAuthService>) => {
  const app = createApp({
    checkDatabase: async () => undefined,
    authService,
    sessionCookieSecure: true,
  } as never);
  const server = app.listen(0, '127.0.0.1');
  await new Promise<void>((resolve, reject) => {
    server.once('listening', resolve);
    server.once('error', reject);
  });
  const address = server.address() as AddressInfo;
  return {
    url: `http://127.0.0.1:${address.port}`,
    close: () =>
      new Promise<void>((resolve, reject) => {
        server.close((error) => (error ? reject(error) : resolve()));
      }),
  };
};

describe('authentication HTTP routes', () => {
  let closeServer: (() => Promise<void>) | undefined;

  afterEach(async () => {
    if (closeServer) await closeServer();
    closeServer = undefined;
  });

  it('sets an HttpOnly session cookie and never returns the token in JSON', async () => {
    const auth = createAuthService();
    const server = await openServer(auth);
    closeServer = server.close;

    const response = await fetch(`${server.url}/api/auth/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        username: 'test.operator',
        password: 'Strong-Password-2026',
      }),
    });
    const body = await response.json();
    const cookie = response.headers.get('set-cookie') || '';

    expect(response.status).toBe(200);
    expect(body).toEqual({ user, expiresAt: expiresAt.toISOString() });
    expect(JSON.stringify(body)).not.toContain(sessionToken);
    expect(cookie).toContain(`${SESSION_COOKIE_NAME}=${sessionToken}`);
    expect(cookie).toContain('HttpOnly');
    expect(cookie).toContain('SameSite=Lax');
    expect(cookie).toContain('Secure');
    expect(auth.login).toHaveBeenCalledWith(
      'test.operator',
      'Strong-Password-2026'
    );
  });

  it('returns the same generic 401 response for invalid credentials', async () => {
    const auth = createAuthService();
    auth.login.mockResolvedValue(null);
    const server = await openServer(auth);
    closeServer = server.close;

    const response = await fetch(`${server.url}/api/auth/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ username: 'unknown', password: 'wrong' }),
    });

    expect(response.status).toBe(401);
    await expect(response.json()).resolves.toEqual({
      error: 'invalid_credentials',
    });
    expect(response.headers.get('set-cookie')).toBeNull();
  });

  it('returns the current user when a valid session cookie is supplied', async () => {
    const auth = createAuthService();
    const server = await openServer(auth);
    closeServer = server.close;

    const response = await fetch(`${server.url}/api/auth/me`, {
      headers: { cookie: `${SESSION_COOKIE_NAME}=${sessionToken}` },
    });

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ user });
    expect(auth.authenticate).toHaveBeenCalledWith(sessionToken);
  });

  it('returns 401 when the session cookie is missing or invalid', async () => {
    const auth = createAuthService();
    auth.authenticate.mockResolvedValue(null);
    const server = await openServer(auth);
    closeServer = server.close;

    const response = await fetch(`${server.url}/api/auth/me`);
    expect(response.status).toBe(401);
    await expect(response.json()).resolves.toEqual({ error: 'unauthorized' });
  });

  it('revokes the current session and expires the browser cookie on logout', async () => {
    const auth = createAuthService();
    const server = await openServer(auth);
    closeServer = server.close;

    const response = await fetch(`${server.url}/api/auth/logout`, {
      method: 'POST',
      headers: { cookie: `${SESSION_COOKIE_NAME}=${sessionToken}` },
    });

    expect(response.status).toBe(204);
    expect(auth.logout).toHaveBeenCalledWith(sessionToken);
    const cookie = response.headers.get('set-cookie') || '';
    expect(cookie).toContain('Max-Age=0');
    expect(cookie).toContain('HttpOnly');
    expect(cookie).toContain('Secure');
  });

  it('rejects malformed login payloads without calling the auth service', async () => {
    const auth = createAuthService();
    const server = await openServer(auth);
    closeServer = server.close;

    const response = await fetch(`${server.url}/api/auth/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ username: '', password: 12 }),
    });

    expect(response.status).toBe(400);
    expect(auth.login).not.toHaveBeenCalled();
  });
});
