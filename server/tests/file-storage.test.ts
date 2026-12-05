import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, sep } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { PrivateFileStorage } from '../services/file-storage';

const ZIP_HEADER = Buffer.from([0x50, 0x4b, 0x03, 0x04]);
const XLS_HEADER = Buffer.from([
  0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1,
]);

describe('private file storage', () => {
  const directories: string[] = [];

  afterEach(async () => {
    await Promise.all(
      directories.splice(0).map((directory) =>
        rm(directory, { recursive: true, force: true })
      )
    );
  });

  async function createStorage(maxFileBytes?: number) {
    const directory = await mkdtemp(join(tmpdir(), 'crm-pb-private-'));
    directories.push(directory);
    return {
      directory,
      storage: new PrivateFileStorage(directory, { maxFileBytes }),
    };
  }

  it('stores a DOCX outside public and returns its SHA-256 metadata', async () => {
    const { directory, storage } = await createStorage();
    const buffer = Buffer.concat([ZIP_HEADER, Buffer.from('synthetic docx')]);

    const saved = await storage.storeFile({
      originalName: 'equipment-passport.docx',
      mimeType:
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      buffer,
    });

    expect(saved.sha256).toMatch(/^[a-f0-9]{64}$/);
    expect(saved.sizeBytes).toBe(buffer.length);
    expect(saved.extension).toBe('docx');
    expect(saved.createdNew).toBe(true);
    expect(saved.storageKey).toMatch(new RegExp('^[a-f0-9]{2}/[a-f0-9]{64}$'));
    expect(storage.resolveStoragePath(saved.storageKey)).toContain(directory);
    expect(storage.resolveStoragePath(saved.storageKey).split(sep)).not.toContain(
      'public'
    );
    await expect(storage.readFile(saved.storageKey)).resolves.toEqual(buffer);
  });

  it('deduplicates identical content independently of the original filename', async () => {
    const { storage } = await createStorage();
    const buffer = Buffer.concat([XLS_HEADER, Buffer.from('synthetic xls')]);

    const first = await storage.storeFile({
      originalName: 'register.xls',
      mimeType: 'application/vnd.ms-excel',
      buffer,
    });
    const second = await storage.storeFile({
      originalName: 'register-copy.xls',
      mimeType: 'application/vnd.ms-excel',
      buffer,
    });

    expect(second.storageKey).toBe(first.storageKey);
    expect(second.sha256).toBe(first.sha256);
    expect(first.createdNew).toBe(true);
    expect(second.createdNew).toBe(false);
  });

  it('rejects formats outside the intake allowlist', async () => {
    const { storage } = await createStorage();
    await expect(
      storage.storeFile({
        originalName: 'payload.exe',
        mimeType: 'application/octet-stream',
        buffer: ZIP_HEADER,
      })
    ).rejects.toThrow('Unsupported file extension');
  });

  it('rejects an extension and file signature mismatch', async () => {
    const { storage } = await createStorage();
    await expect(
      storage.storeFile({
        originalName: 'not-a-workbook.xlsx',
        mimeType:
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        buffer: Buffer.from('not a zip file'),
      })
    ).rejects.toThrow('File content does not match its extension');
  });

  it('enforces the configured maximum file size', async () => {
    const { storage } = await createStorage(8);
    await expect(
      storage.storeFile({
        originalName: 'too-large.docx',
        mimeType:
          'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        buffer: Buffer.concat([ZIP_HEADER, Buffer.alloc(16)]),
      })
    ).rejects.toThrow('File exceeds the maximum allowed size');
  });

  it('does not allow a public directory as the storage root', async () => {
    const { directory } = await createStorage();
    expect(
      () =>
        new PrivateFileStorage(join(directory, 'public'), {
          maxFileBytes: 1024,
        })
    ).toThrow('Private file storage cannot be located under public');
  });

  it('rejects attempts to resolve a path traversal storage key', async () => {
    const { storage } = await createStorage();
    expect(() => storage.resolveStoragePath('../../etc/passwd')).toThrow(
      'Invalid storage key'
    );
    await expect(storage.readFile('../../etc/passwd')).rejects.toThrow(
      'Invalid storage key'
    );
  });
});
