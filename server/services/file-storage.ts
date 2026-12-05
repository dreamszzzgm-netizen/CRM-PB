import { createHash, randomUUID } from 'node:crypto';
import {
  chmod,
  mkdir,
  readFile,
  rename,
  rm,
  writeFile,
} from 'node:fs/promises';
import { basename, dirname, resolve, sep } from 'node:path';

export interface PrivateFileStorageOptions {
  maxFileBytes?: number;
}

export interface IncomingStoredFile {
  originalName: string;
  mimeType?: string;
  buffer: Buffer;
}

export interface StoredFileMetadata {
  storageKey: string;
  sha256: string;
  sizeBytes: number;
  mimeType: string;
  extension: 'xlsx' | 'xls' | 'docx';
  createdNew: boolean;
}

const DEFAULT_MAX_FILE_BYTES = 25 * 1024 * 1024;
const STORAGE_KEY_PATTERN = /^([a-f0-9]{2})\/([a-f0-9]{64})$/;
const OLE_COMPOUND_FILE_HEADER = Buffer.from([
  0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1,
]);
const ZIP_HEADERS = [
  Buffer.from([0x50, 0x4b, 0x03, 0x04]),
  Buffer.from([0x50, 0x4b, 0x05, 0x06]),
  Buffer.from([0x50, 0x4b, 0x07, 0x08]),
];

function sha256(buffer: Buffer): string {
  return createHash('sha256').update(buffer).digest('hex');
}

function hasZipHeader(buffer: Buffer): boolean {
  return ZIP_HEADERS.some(
    (header) =>
      buffer.length >= header.length &&
      buffer.subarray(0, header.length).equals(header)
  );
}

function isInsidePublicDirectory(directory: string): boolean {
  const normalized = resolve(directory);
  return normalized
    .split(sep)
    .some((segment) => segment.toLocaleLowerCase() === 'public');
}

function extensionFor(originalName: string): 'xlsx' | 'xls' | 'docx' {
  const fileName = basename(originalName.replace(/\\/g, '/'));
  const extension = fileName.split('.').pop()?.toLowerCase() || '';
  if (extension !== 'xlsx' && extension !== 'xls' && extension !== 'docx') {
    throw new Error('Unsupported file extension; allowed: XLSX, XLS, DOCX');
  }
  return extension;
}

function validateFileSignature(
  extension: 'xlsx' | 'xls' | 'docx',
  buffer: Buffer
): void {
  const matches =
    extension === 'xls'
      ? buffer.length >= OLE_COMPOUND_FILE_HEADER.length &&
        buffer.subarray(0, OLE_COMPOUND_FILE_HEADER.length).equals(
          OLE_COMPOUND_FILE_HEADER
        )
      : hasZipHeader(buffer);

  if (!matches) {
    throw new Error('File content does not match its extension');
  }
}

/**
 * Content-addressed private storage for uploaded source documents.
 * Public URLs are deliberately not generated; files are read through API handlers.
 */
export class PrivateFileStorage {
  private readonly rootDirectory: string;
  private readonly maxFileBytes: number;

  constructor(
    rootDirectory: string,
    options: PrivateFileStorageOptions = {}
  ) {
    if (!rootDirectory.trim()) {
      throw new Error('Private file storage directory is required');
    }

    const normalizedRoot = resolve(rootDirectory);
    if (isInsidePublicDirectory(normalizedRoot)) {
      throw new Error('Private file storage cannot be located under public');
    }

    const maxFileBytes = options.maxFileBytes ?? DEFAULT_MAX_FILE_BYTES;
    if (
      !Number.isSafeInteger(maxFileBytes) ||
      maxFileBytes < 1 ||
      maxFileBytes > 100 * 1024 * 1024
    ) {
      throw new Error('Maximum file size must be between 1 byte and 100 MB');
    }

    this.rootDirectory = normalizedRoot;
    this.maxFileBytes = maxFileBytes;
  }

  async storeFile(input: IncomingStoredFile): Promise<StoredFileMetadata> {
    if (!input.buffer || input.buffer.length === 0) {
      throw new Error('File is empty');
    }
    if (input.buffer.length > this.maxFileBytes) {
      throw new Error('File exceeds the maximum allowed size');
    }

    const extension = extensionFor(input.originalName);
    validateFileSignature(extension, input.buffer);

    const digest = sha256(input.buffer);
    const storageKey = `${digest.slice(0, 2)}/${digest}`;
    const destination = this.resolveStoragePath(storageKey);
    const directory = dirname(destination);

    await mkdir(directory, { recursive: true, mode: 0o700 });
    await chmod(directory, 0o700).catch(() => undefined);

    let createdNew = false;
    try {
      const existing = await readFile(destination);
      if (sha256(existing) !== digest) {
        throw new Error('Existing file failed its SHA-256 integrity check');
      }
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
        throw error;
      }

      const temporaryPath = `${destination}.${randomUUID()}.tmp`;
      try {
        await writeFile(temporaryPath, input.buffer, {
          flag: 'wx',
          mode: 0o600,
        });
        try {
          await rename(temporaryPath, destination);
          createdNew = true;
        } catch (renameError) {
          // Concurrent uploads of identical content can race. The content hash
          // is the same, so verify the winning file and discard the temp file.
          const existing = await readFile(destination).catch(() => null);
          if (!existing || sha256(existing) !== digest) {
            throw renameError;
          }
        }
      } finally {
        await rm(temporaryPath, { force: true }).catch(() => undefined);
      }
    }

    return {
      storageKey,
      sha256: digest,
      sizeBytes: input.buffer.length,
      mimeType: input.mimeType?.trim() || 'application/octet-stream',
      extension,
      createdNew,
    };
  }

  resolveStoragePath(storageKey: string): string {
    const match = STORAGE_KEY_PATTERN.exec(storageKey);
    if (!match || match[1] !== match[2].slice(0, 2)) {
      throw new Error('Invalid storage key');
    }

    const destination = resolve(this.rootDirectory, match[1], match[2]);
    if (!destination.startsWith(`${this.rootDirectory}${sep}`)) {
      throw new Error('Invalid storage key');
    }
    return destination;
  }

  async deleteFile(storageKey: string): Promise<void> {
    await rm(this.resolveStoragePath(storageKey), { force: true });
  }

  async readFile(storageKey: string): Promise<Buffer> {
    const content = await readFile(this.resolveStoragePath(storageKey));
    const expectedHash = STORAGE_KEY_PATTERN.exec(storageKey)?.[2];
    if (!expectedHash || sha256(content) !== expectedHash) {
      throw new Error('Stored file failed its SHA-256 integrity check');
    }
    return content;
  }
}
