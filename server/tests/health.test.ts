import { afterEach, describe, expect, it } from 'vitest';
import type { Express } from 'express';
import type { AddressInfo } from 'node:net';
import { createApp } from '../app';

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

describe('GET /api/health', () => {
  const openServers: Array<{ close: () => Promise<void> }> = [];

  afterEach(async () => {
    await Promise.all(openServers.splice(0).map((server) => server.close()));
  });

  it('returns ready when PostgreSQL health check succeeds', async () => {
    const app = createApp({
      checkDatabase: async () => undefined,
    });
    const server = await openServer(app);
    openServers.push(server);

    const response = await fetch(`${server.url}/api/health`);

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      status: 'ok',
      database: 'ready',
    });
  });

  it('returns 503 when PostgreSQL health check fails', async () => {
    const app = createApp({
      checkDatabase: async () => {
        throw new Error('database unavailable');
      },
    });
    const server = await openServer(app);
    openServers.push(server);

    const response = await fetch(`${server.url}/api/health`);

    expect(response.status).toBe(503);
    await expect(response.json()).resolves.toEqual({
      status: 'error',
      database: 'unavailable',
    });
  });

  it('does not expose connection details in the health response', async () => {
    const previous = process.env.DATABASE_URL;
    process.env.DATABASE_URL = 'postgres://private-user:private-password@db/private';
    try {
      const app = createApp({
        checkDatabase: async () => {
          throw new Error(process.env.DATABASE_URL || 'failed');
        },
      });
      const server = await openServer(app);
      openServers.push(server);

      const response = await fetch(`${server.url}/api/health`);
      const body = await response.text();

      expect(body).not.toContain('private-user');
      expect(body).not.toContain('private-password');
      expect(body).not.toContain('postgres://');
    } finally {
      if (previous === undefined) delete process.env.DATABASE_URL;
      else process.env.DATABASE_URL = previous;
    }
  });
});
