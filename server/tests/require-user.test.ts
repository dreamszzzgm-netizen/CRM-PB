import { createRequire } from 'node:module';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Express } from 'express';
import type { AddressInfo } from 'node:net';
import type { PublicUser } from '../auth/auth-repository';
import {
  requireRole,
  requireUser,
} from '../auth/require-user';

const require = createRequire(import.meta.url);
const express = require('express') as typeof import('express');
const token = 'A'.repeat(43);

const makeUser = (role: PublicUser['role']): PublicUser => ({
  id: `user-${role}`,
  username: `user.${role}`,
  fullName: 'Проверяемый пользователь',
  email: null,
  role,
});

const openServer = async (app: Express) => {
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

describe('server-side user and role middleware', () => {
  let closeServer: (() => Promise<void>) | undefined;

  afterEach(async () => {
    if (closeServer) await closeServer();
    closeServer = undefined;
  });

  it('rejects requests without an authenticated session', async () => {
    const auth = { authenticate: vi.fn().mockResolvedValue(null) };
    const app = express();
    app.get('/protected', requireUser(auth as never), (_req, res) => {
      res.status(200).end();
    });
    const server = await openServer(app);
    closeServer = server.close;

    const response = await fetch(`${server.url}/protected`);

    expect(response.status).toBe(401);
    expect(auth.authenticate).not.toHaveBeenCalled();
  });

  it('loads the user from the session and allows an authorized role', async () => {
    const auth = { authenticate: vi.fn().mockResolvedValue(makeUser('operator')) };
    const app = express();
    app.get(
      '/write',
      requireUser(auth as never),
      requireRole('operator', 'admin'),
      (req, res) => res.json({ userId: req.crmUser?.id })
    );
    const server = await openServer(app);
    closeServer = server.close;

    const response = await fetch(`${server.url}/write`, {
      headers: { cookie: `crm_pb_session=${token}` },
    });

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ userId: 'user-operator' });
    expect(auth.authenticate).toHaveBeenCalledWith(token);
  });

  it('forbids viewer from write routes even when the session is valid', async () => {
    const auth = { authenticate: vi.fn().mockResolvedValue(makeUser('viewer')) };
    const app = express();
    app.get(
      '/write',
      requireUser(auth as never),
      requireRole('operator', 'admin'),
      (_req, res) => res.status(200).end()
    );
    const server = await openServer(app);
    closeServer = server.close;

    const response = await fetch(`${server.url}/write`, {
      headers: { cookie: `crm_pb_session=${token}` },
    });

    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toEqual({ error: 'forbidden' });
  });

  it('does not turn authentication service failures into anonymous access', async () => {
    const auth = {
      authenticate: vi.fn().mockRejectedValue(new Error('database unavailable')),
    };
    const app = express();
    app.get('/protected', requireUser(auth as never), (_req, res) => {
      res.status(200).end();
    });
    const server = await openServer(app);
    closeServer = server.close;

    const response = await fetch(`${server.url}/protected`, {
      headers: { cookie: `crm_pb_session=${token}` },
    });

    expect(response.status).toBe(503);
    await expect(response.json()).resolves.toEqual({
      error: 'authentication_unavailable',
    });
  });
});
