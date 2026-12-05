import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AddressInfo } from 'node:net';
import { createApp } from '../app';
import { SESSION_COOKIE_NAME } from '../auth/session';
import type { PublicUser } from '../auth/auth-repository';

const token = 'B'.repeat(43);
const operator: PublicUser = {
  id: 'user-operator',
  username: 'operator',
  fullName: 'Оператор',
  email: null,
  role: 'operator',
};
const viewer: PublicUser = { ...operator, id: 'user-viewer', role: 'viewer' };
const admin: PublicUser = { ...operator, id: 'user-admin', role: 'admin' };

function createServices(user: PublicUser) {
  return {
    auth: {
      login: vi.fn(),
      authenticate: vi.fn().mockResolvedValue(user),
      logout: vi.fn(),
    },
    intake: {
      createBatch: vi.fn().mockResolvedValue({
        id: 'batch-1',
        status: 'uploading',
      }),
      addFile: vi.fn().mockResolvedValue({
        fileId: 'file-1',
        storageKey: 'aa/' + 'a'.repeat(64),
        duplicate: false,
        extractedFields: 2,
      }),
      getBatch: vi.fn().mockResolvedValue({
        id: 'batch-1',
        status: 'review',
        createdAt: '2026-12-05T12:00:00.000Z',
        files: [],
        fields: [],
      }),
    },
  };
}

async function openServer(services: ReturnType<typeof createServices>) {
  const app = createApp({
    checkDatabase: async () => undefined,
    authService: services.auth,
    intakeService: services.intake,
    sessionCookieSecure: false,
  });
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
}

describe('data intake HTTP routes', () => {
  let closeServer: (() => Promise<void>) | undefined;

  afterEach(async () => {
    if (closeServer) await closeServer();
    closeServer = undefined;
  });

  it('creates an intake batch for an authenticated operator', async () => {
    const services = createServices(operator);
    const server = await openServer(services);
    closeServer = server.close;

    const response = await fetch(`${server.url}/api/intake/batches`, {
      method: 'POST',
      headers: { cookie: `${SESSION_COOKIE_NAME}=${token}` },
    });

    expect(response.status).toBe(201);
    await expect(response.json()).resolves.toEqual({
      id: 'batch-1',
      status: 'uploading',
    });
    expect(services.intake.createBatch).toHaveBeenCalledWith(operator.id);
  });

  it('does not allow a viewer to create a batch', async () => {
    const services = createServices(viewer);
    const server = await openServer(services);
    closeServer = server.close;

    const response = await fetch(`${server.url}/api/intake/batches`, {
      method: 'POST',
      headers: { cookie: `${SESSION_COOKIE_NAME}=${token}` },
    });

    expect(response.status).toBe(403);
    expect(services.intake.createBatch).not.toHaveBeenCalled();
  });

  it('requires an authenticated session before creating a batch', async () => {
    const services = createServices(operator);
    services.auth.authenticate.mockResolvedValue(null);
    const server = await openServer(services);
    closeServer = server.close;

    const response = await fetch(`${server.url}/api/intake/batches`, {
      method: 'POST',
    });

    expect(response.status).toBe(401);
    expect(services.intake.createBatch).not.toHaveBeenCalled();
  });

  it('uploads a raw file and passes its decoded name and bytes to the service', async () => {
    const services = createServices(operator);
    const server = await openServer(services);
    closeServer = server.close;
    const bytes = Buffer.from('synthetic-xlsx');

    const response = await fetch(
      `${server.url}/api/intake/batches/batch-1/files`,
      {
        method: 'POST',
        headers: {
          cookie: `${SESSION_COOKIE_NAME}=${token}`,
          'content-type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          'x-file-name': encodeURIComponent('Организация.xlsx'),
        },
        body: bytes,
      }
    );

    expect(response.status).toBe(201);
    await expect(response.json()).resolves.toMatchObject({
      fileId: 'file-1',
      duplicate: false,
      extractedFields: 2,
    });
    expect(services.intake.addFile).toHaveBeenCalledWith(
      'batch-1',
      operator.id,
      'Организация.xlsx',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      expect.any(Buffer)
    );
    const received = services.intake.addFile.mock.calls[0]?.[4] as Buffer;
    expect(received.equals(bytes)).toBe(true);
  });

  it('rejects an upload when the file name header is missing', async () => {
    const services = createServices(operator);
    const server = await openServer(services);
    closeServer = server.close;

    const response = await fetch(
      `${server.url}/api/intake/batches/batch-1/files`,
      {
        method: 'POST',
        headers: {
          cookie: `${SESSION_COOKIE_NAME}=${token}`,
          'content-type': 'application/octet-stream',
        },
        body: Buffer.from('file'),
      }
    );

    expect(response.status).toBe(400);
    expect(services.intake.addFile).not.toHaveBeenCalled();
  });

  it('returns the authenticated user batch and allows an admin to request another user batch', async () => {
    const services = createServices(admin);
    const server = await openServer(services);
    closeServer = server.close;

    const response = await fetch(
      `${server.url}/api/intake/batches/batch-1`,
      {
        headers: { cookie: `${SESSION_COOKIE_NAME}=${token}` },
      }
    );

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({
      id: 'batch-1',
      status: 'review',
    });
    expect(services.intake.getBatch).toHaveBeenCalledWith(
      'batch-1',
      admin.id,
      true
    );
  });

  it('maps an inaccessible batch to 404 without leaking its owner', async () => {
    const services = createServices(operator);
    services.intake.getBatch.mockRejectedValue(
      new Error('Intake batch not found or access denied')
    );
    const server = await openServer(services);
    closeServer = server.close;

    const response = await fetch(
      `${server.url}/api/intake/batches/private-batch`,
      {
        headers: { cookie: `${SESSION_COOKIE_NAME}=${token}` },
      }
    );

    expect(response.status).toBe(404);
    await expect(response.json()).resolves.toEqual({ error: 'not_found' });
  });
});
