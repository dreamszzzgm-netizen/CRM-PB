import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  createIntakeBatch,
  getCurrentServerUser,
  getIntakeBatch,
  loginToServer,
  logoutFromServer,
  uploadIntakeFile,
} from './data-intake';

const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
  vi.restoreAllMocks();
});

describe('data intake API client', () => {
  it('returns null when there is no active server session', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ error: 'unauthorized' }), {
        status: 401,
        headers: { 'content-type': 'application/json' },
      })
    );

    await expect(getCurrentServerUser()).resolves.toBeNull();
    expect(globalThis.fetch).toHaveBeenCalledWith(
      '/api/auth/me',
      expect.objectContaining({ credentials: 'same-origin' })
    );
  });

  it('logs in through the same-origin session cookie without exposing a token', async () => {
    const serverUser = {
      id: 'u1',
      username: 'operator',
      fullName: 'Оператор',
      email: null,
      role: 'operator',
    };
    globalThis.fetch = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ user: serverUser, expiresAt: '2026-12-05T18:00:00Z' }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      })
    );

    await expect(loginToServer('operator', 'Strong-Password-2026')).resolves.toEqual(serverUser);
    const [, options] = vi.mocked(globalThis.fetch).mock.calls[0] || [];
    expect(options).toMatchObject({
      method: 'POST',
      credentials: 'same-origin',
    });
    expect(String(options?.body)).toContain('operator');
    expect(String(options?.body)).toContain('Strong-Password-2026');
  });

  it('creates a new intake batch', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ id: 'batch-1', status: 'uploading' }), {
        status: 201,
        headers: { 'content-type': 'application/json' },
      })
    );

    await expect(createIntakeBatch()).resolves.toEqual({
      id: 'batch-1',
      status: 'uploading',
    });
    expect(globalThis.fetch).toHaveBeenCalledWith(
      '/api/intake/batches',
      expect.objectContaining({ method: 'POST' })
    );
  });

  it('uploads the binary file body with an encoded original file name', async () => {
    const blob = new Blob(['synthetic xlsx']) as File;
    Object.defineProperty(blob, 'name', { value: 'Организация.xlsx' });
    Object.defineProperty(blob, 'type', {
      value: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });

    globalThis.fetch = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          fileId: 'file-1',
          storageKey: 'aa/' + 'a'.repeat(64),
          duplicate: false,
          extractedFields: 2,
        }),
        {
          status: 201,
          headers: { 'content-type': 'application/json' },
        }
      )
    );

    await uploadIntakeFile('batch-1', blob);
    const [url, options] = vi.mocked(globalThis.fetch).mock.calls[0] || [];

    expect(url).toBe('/api/intake/batches/batch-1/files');
    expect(options?.method).toBe('POST');
    expect(options?.credentials).toBe('same-origin');
    expect(options?.headers).toEqual({
      'x-file-name': encodeURIComponent('Организация.xlsx'),
      'content-type': blob.type,
    });
    expect(options?.body).toBe(blob);
  });

  it('loads an intake review using the batch id', async () => {
    const review = {
      id: 'batch-1',
      status: 'review',
      createdAt: '2026-12-05T12:00:00.000Z',
      files: [],
      fields: [],
    };
    globalThis.fetch = vi.fn().mockResolvedValue(
      new Response(JSON.stringify(review), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      })
    );

    await expect(getIntakeBatch('batch-1')).resolves.toEqual(review);
    expect(globalThis.fetch).toHaveBeenCalledWith(
      '/api/intake/batches/batch-1',
      expect.objectContaining({ credentials: 'same-origin' })
    );
  });

  it('logs out and clears the server session', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(new Response(null, { status: 204 }));

    await expect(logoutFromServer()).resolves.toBeUndefined();
    expect(globalThis.fetch).toHaveBeenCalledWith(
      '/api/auth/logout',
      expect.objectContaining({ method: 'POST' })
    );
  });

  it('returns a readable API error without exposing a response body unexpectedly', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ error: 'forbidden' }), {
        status: 403,
        headers: { 'content-type': 'application/json' },
      })
    );

    await expect(createIntakeBatch()).rejects.toMatchObject({
      status: 403,
      code: 'forbidden',
    });
  });
});
