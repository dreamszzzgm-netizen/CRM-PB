import { createRequire } from 'node:module';
import type { Express } from 'express';
import type { AuthService } from './auth/auth-service';
import type { IntakeService } from './services/intake-service';
import { requireRole, requireUser } from './auth/require-user';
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
  intakeService?: Pick<IntakeService, 'createBatch' | 'addFile' | 'getBatch'>;
  sessionCookieSecure?: boolean;
}

/**
 * Creates the HTTP application without opening a network listener.
 * Dependencies are injected so route behavior can be tested without a real database.
 */
export function createApp({
  checkDatabase,
  authService,
  intakeService,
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


  if (authService && intakeService) {
    const authenticated = requireUser(authService, { sessionCookieSecure });
    const intakeWriters = requireRole('admin', 'operator');

    app.post(
      '/api/intake/batches',
      authenticated,
      intakeWriters,
      async (request, response) => {
        try {
          const batch = await intakeService.createBatch(request.crmUser!.id);
          response.status(201).json(batch);
        } catch {
          response.status(503).json({ error: 'intake_unavailable' });
        }
      }
    );

    app.post(
      '/api/intake/batches/:batchId/files',
      authenticated,
      intakeWriters,
      express.raw({ type: () => true, limit: '25mb' }),
      async (request, response) => {
        const encodedName = request.headers['x-file-name'];
        if (
          typeof encodedName !== 'string' ||
          encodedName.length < 1 ||
          encodedName.length > 1024
        ) {
          response.status(400).json({ error: 'file_name_required' });
          return;
        }

        let originalName: string;
        try {
          originalName = decodeURIComponent(encodedName);
        } catch {
          response.status(400).json({ error: 'invalid_file_name' });
          return;
        }

        if (!Buffer.isBuffer(request.body) || request.body.length === 0) {
          response.status(400).json({ error: 'file_body_required' });
          return;
        }

        const mimeType =
          typeof request.headers['content-type'] === 'string'
            ? request.headers['content-type'].split(';')[0].trim()
            : 'application/octet-stream';

        try {
          const result = await intakeService.addFile(
            request.params.batchId,
            request.crmUser!.id,
            originalName,
            mimeType,
            request.body
          );
          response.status(201).json(result);
        } catch (error) {
          const message =
            error instanceof Error ? error.message : 'Unknown intake error';

          if (message === 'Intake batch not found or access denied') {
            response.status(404).json({ error: 'not_found' });
            return;
          }
          if (message === 'Intake batch is not accepting files') {
            response.status(409).json({ error: 'batch_not_accepting_files' });
            return;
          }
          if (
            message === 'Original file name is required' ||
            message === 'File is empty' ||
            message === 'File exceeds the maximum allowed size' ||
            message.startsWith('Unsupported file extension') ||
            message === 'File content does not match its extension' ||
            message === 'Invalid DOCX archive' ||
            message === 'DOCX archive does not contain word/document.xml' ||
            message === 'DOCX document.xml has an invalid Word document root'
          ) {
            response.status(400).json({ error: 'invalid_file' });
            return;
          }

          response.status(503).json({ error: 'intake_unavailable' });
        }
      }
    );

    app.get(
      '/api/intake/batches/:batchId',
      authenticated,
      async (request, response) => {
        try {
          const review = await intakeService.getBatch(
            request.params.batchId,
            request.crmUser!.id,
            request.crmUser!.role === 'admin'
          );
          response.status(200).json(review);
        } catch (error) {
          const message =
            error instanceof Error ? error.message : 'Unknown intake error';
          if (message === 'Intake batch not found or access denied') {
            response.status(404).json({ error: 'not_found' });
            return;
          }
          response.status(503).json({ error: 'intake_unavailable' });
        }
      }
    );
  }

  app.use((error: unknown, _request: unknown, response: { status: (code: number) => { json: (body: unknown) => void } }, _next: unknown) => {
    const typedError = error as { type?: string; status?: number };
    if (typedError?.type === 'entity.too.large' || typedError?.status === 413) {
      response.status(413).json({ error: 'payload_too_large' });
      return;
    }
    response.status(400).json({ error: 'invalid_request' });
  });

  return app;
}
