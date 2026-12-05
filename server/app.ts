import { createRequire } from 'node:module';
import type { Express } from 'express';
import type { AuthService } from './auth/auth-service';
import {
  clearSessionCookie,
  createSessionCookie,
  DEFAULT_SESSION_TTL_SECONDS,
  parseSessionCookie,
} from './auth/session';

const require = createRequire(import.meta.url);
const express = require('express') as typeof import('express');

export interface AppDependencies {
  checkDatabase: () => Promise<void>;
  authService?: Pick<AuthService, 'login' | 'authenticate' | 'logout'>;
  sessionCookieSecure?: boolean;
}

/**
 * Creates the HTTP application without opening a network listener.
 * Dependencies are injected so route behavior can be tested without a real database.
 */
export function createApp({
  checkDatabase,
  authService,
  sessionCookieSecure = process.env.NODE_ENV === 'production',
}: AppDependencies): Express {
  const app = express();

  app.disable('x-powered-by');
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', async (_request, response) => {
    try {
      await checkDatabase();
      response.status(200).json({
        status: 'ok',
        database: 'ready',
      });
    } catch {
      response.status(503).json({
        status: 'error',
        database: 'unavailable',
      });
    }
  });

  app.post('/api/auth/login', async (request, response) => {
    if (!authService) {
      response.status(503).json({ error: 'authentication_unavailable' });
      return;
    }

    const username = request.body?.username;
    const password = request.body?.password;
    if (
      typeof username !== 'string' ||
      username.trim().length < 1 ||
      username.trim().length > 128 ||
      typeof password !== 'string' ||
      password.length < 1 ||
      password.length > 256
    ) {
      response.status(400).json({ error: 'invalid_request' });
      return;
    }

    try {
      const result = await authService.login(username, password);
      if (!result) {
        response.status(401).json({ error: 'invalid_credentials' });
        return;
      }

      const remainingSeconds = Math.max(
        1,
        Math.floor((result.expiresAt.getTime() - Date.now()) / 1000)
      );
      const cookie = createSessionCookie(result.sessionToken, {
        secure: sessionCookieSecure,
        maxAgeSeconds: remainingSeconds || DEFAULT_SESSION_TTL_SECONDS,
      });

      response.setHeader('Set-Cookie', cookie);
      response.status(200).json({
        user: result.user,
        expiresAt: result.expiresAt.toISOString(),
      });
    } catch {
      response.status(503).json({ error: 'authentication_unavailable' });
    }
  });

  app.get('/api/auth/me', async (request, response) => {
    if (!authService) {
      response.status(503).json({ error: 'authentication_unavailable' });
      return;
    }

    const token = parseSessionCookie(request.headers.cookie);
    if (!token) {
      response.status(401).json({ error: 'unauthorized' });
      return;
    }

    try {
      const user = await authService.authenticate(token);
      if (!user) {
        response.setHeader(
          'Set-Cookie',
          clearSessionCookie(sessionCookieSecure)
        );
        response.status(401).json({ error: 'unauthorized' });
        return;
      }

      response.status(200).json({ user });
    } catch {
      response.status(503).json({ error: 'authentication_unavailable' });
    }
  });

  app.post('/api/auth/logout', async (request, response) => {
    if (!authService) {
      response.status(503).json({ error: 'authentication_unavailable' });
      return;
    }

    const token = parseSessionCookie(request.headers.cookie);
    try {
      if (token) {
        await authService.logout(token);
      }
      response.setHeader(
        'Set-Cookie',
        clearSessionCookie(sessionCookieSecure)
      );
      response.status(204).end();
    } catch {
      response.status(503).json({ error: 'authentication_unavailable' });
    }
  });

  return app;
}
