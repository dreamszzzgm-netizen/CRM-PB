import { randomUUID } from 'node:crypto';
import type { Pool } from 'pg';
import { extractDocxFields } from '../extractors/docx';
import { extractXlsxFields } from '../extractors/xlsx';
import type { ExtractedField } from '../extractors/types';
import type { PrivateFileStorage, StoredFileMetadata } from './file-storage';

type Database = Pick<Pool, 'query' | 'connect'>;

export interface IntakeBatchCreated {
  id: string;
  status: 'uploading';
}

export interface IntakeFileAdded {
  fileId: string;
  storageKey: string;
  duplicate: boolean;
  extractedFields: number;
}

export interface IntakeReviewFile {
  id: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  sha256: string;
  uploadedAt: string;
}

export interface IntakeReviewField {
  id: string;
  fileId: string;
  sourceFileName: string;
  entityType: ExtractedField['entityType'];
  recordGroup: string;
  fieldPath: string;
  rawValue: string;
  proposedValue: string | null;
  normalizedValue: string | null;
  sourceLocator: ExtractedField['sourceLocator'];
  extractionMethod: ExtractedField['extractionMethod'];
  status: string;
  warnings: string[];
}

export interface IntakeBatchReview {
  id: string;
  status: string;
  createdAt: string;
  files: IntakeReviewFile[];
  fields: IntakeReviewField[];
}

export class IntakeService {
  constructor(
    private readonly database: Database,
    private readonly fileStorage: PrivateFileStorage
  ) {}

  async createBatch(userId: string): Promise<IntakeBatchCreated> {
    if (!userId.trim()) {
      throw new Error('Authenticated user id is required');
    }

    const id = randomUUID();
    await this.database.query(
      `INSERT INTO intake_batches (id, user_id, status)
       VALUES ($1, $2, 'uploading')`,
      [id, userId]
    );

    return { id, status: 'uploading' };
  }

  async addFile(
    batchId: string,
    userId: string,
    originalName: string,
    mimeType: string,
    buffer: Buffer
  ): Promise<IntakeFileAdded> {
    const batch = await this.database.query<{
      user_id: string;
      status: string;
    }>(
      'SELECT user_id, status FROM intake_batches WHERE id = $1',
      [batchId]
    );
    const batchRow = batch.rows[0];
    if (!batchRow || batchRow.user_id !== userId) {
      throw new Error('Intake batch not found or access denied');
    }
    if (!['uploading', 'review'].includes(batchRow.status)) {
      throw new Error('Intake batch is not accepting files');
    }

    const safeOriginalName = originalName
      .replace(/\\\\/g, '/')
      .split('/')
      .pop()
      ?.replace(/[\\u0000-\\u001f\\u007f]/g, '')
      .trim()
      .slice(0, 255);
    if (!safeOriginalName) {
      throw new Error('Original file name is required');
    }

    const safeMimeType =
      /^[a-zA-Z0-9.+-]+\\/[a-zA-Z0-9.+-]+$/.test(mimeType) &&
      mimeType.length <= 127
        ? mimeType
        : 'application/octet-stream';

    const fileId = randomUUID();
    const stored = await this.fileStorage.storeFile({
      originalName: safeOriginalName,
      mimeType: safeMimeType,
      buffer,
    });

    let extracted: ExtractedField[];
    try {
      extracted =
        stored.extension === 'docx'
          ? await extractDocxFields(buffer, fileId)
          : await extractXlsxFields(buffer, fileId);
    } catch (error) {
      if (stored.createdNew) {
        await this.deleteFileIfUnreferenced(stored);
      }
      throw error;
    }

    const client = await this.database.connect();
    let committed = false;
    let duplicateResult: IntakeFileAdded | null = null;

    try {
      await client.query('BEGIN');
      // Serialize writes for identical content so rollback cleanup cannot
      // remove a file another batch has just referenced.
      await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [
        stored.sha256,
      ]);

      const duplicate = await client.query<{ id: string }>(
        `SELECT id
         FROM intake_files
         WHERE batch_id = $1 AND sha256 = $2
         LIMIT 1`,
        [batchId, stored.sha256]
      );

      if (duplicate.rows[0]) {
        await client.query('COMMIT');
        committed = true;
        duplicateResult = {
          fileId: duplicate.rows[0].id,
          storageKey: stored.storageKey,
          duplicate: true,
          extractedFields: 0,
        };
      } else {
        await client.query(
          `INSERT INTO intake_files
            (id, batch_id, storage_key, original_name, mime_type, size_bytes, sha256)
           VALUES ($1, $2, $3, $4, $5, $6, $7)`,
          [
            fileId,
            batchId,
            stored.storageKey,
            safeOriginalName,
            safeMimeType,
            stored.sizeBytes,
            stored.sha256,
          ]
        );

        await this.insertExtractedFields(
          client,
          batchId,
          fileId,
          extracted
        );

        await client.query(
          `UPDATE intake_batches
           SET status = 'review', updated_at = NOW()
           WHERE id = $1`,
          [batchId]
        );

        await client.query('COMMIT');
        committed = true;
      }
    } catch (error) {
      try {
        await client.query('ROLLBACK');
      } catch {
        // Preserve the original database error.
      }
      throw error;
    } finally {
      client.release();
      if (!committed && stored.createdNew) {
        await this.deleteFileIfUnreferenced(stored);
      }
    }

    return (
      duplicateResult || {
        fileId,
        storageKey: stored.storageKey,
        duplicate: false,
        extractedFields: extracted.length,
      }
    );
  }

  async getBatch(
    batchId: string,
    userId: string,
    isAdmin = false
  ): Promise<IntakeBatchReview> {
    const batch = await this.database.query<{
      id: string;
      status: string;
      createdAt: Date;
    }>(
      `SELECT id, status, created_at AS "createdAt"
       FROM intake_batches
       WHERE id = $1 AND ($3::boolean OR user_id = $2)
       LIMIT 1`,
      [batchId, userId, isAdmin]
    );
    const batchRow = batch.rows[0];
    if (!batchRow) {
      throw new Error('Intake batch not found or access denied');
    }

    const files = await this.database.query<{
      id: string;
      originalName: string;
      mimeType: string;
      sizeBytes: string | number;
      sha256: string;
      uploadedAt: Date;
    }>(
      `SELECT
         id,
         original_name AS "originalName",
         mime_type AS "mimeType",
         size_bytes AS "sizeBytes",
         sha256,
         uploaded_at AS "uploadedAt"
       FROM intake_files
       WHERE batch_id = $1
       ORDER BY uploaded_at, id`,
      [batchId]
    );

    const fields = await this.database.query<IntakeReviewField>(
      `SELECT
         fields.id,
         fields.file_id AS "fileId",
         files.original_name AS "sourceFileName",
         fields.entity_type AS "entityType",
         fields.record_group AS "recordGroup",
         fields.field_path AS "fieldPath",
         fields.raw_value AS "rawValue",
         fields.proposed_value AS "proposedValue",
         fields.normalized_value AS "normalizedValue",
         fields.source_locator AS "sourceLocator",
         fields.extraction_method AS "extractionMethod",
         fields.status,
         fields.warnings
       FROM intake_fields fields
       INNER JOIN intake_files files ON files.id = fields.file_id
       WHERE fields.batch_id = $1
       ORDER BY files.uploaded_at, fields.created_at, fields.id`,
      [batchId]
    );

    return {
      id: batchRow.id,
      status: batchRow.status,
      createdAt: batchRow.createdAt.toISOString(),
      files: files.rows.map((file) => ({
        ...file,
        sizeBytes: Number(file.sizeBytes),
        uploadedAt: file.uploadedAt.toISOString(),
      })),
      fields: fields.rows.map((field) => ({
        ...field,
        warnings: Array.isArray(field.warnings) ? field.warnings : [],
      })),
    };
  }

  private async insertExtractedFields(
    client: Awaited<ReturnType<Database['connect']>>,
    batchId: string,
    fileId: string,
    fields: ExtractedField[]
  ): Promise<void> {
    const columnsPerRow = 13;
    const chunkSize = 400;

    for (let offset = 0; offset < fields.length; offset += chunkSize) {
      const chunk = fields.slice(offset, offset + chunkSize);
      const values: unknown[] = [];
      const tuples = chunk.map((field, index) => {
        const start = index * columnsPerRow;
        values.push(
          randomUUID(),
          batchId,
          fileId,
          field.entityType,
          field.fieldPath,
          field.recordGroup,
          field.rawValue,
          field.normalizedValue ?? field.rawValue,
          field.normalizedValue,
          JSON.stringify(field.sourceLocator),
          field.extractionMethod,
          'candidate',
          JSON.stringify(field.warnings)
        );

        const placeholders = Array.from(
          { length: columnsPerRow },
          (_, column) => {
            const parameter = '
        return `(${placeholders.join(', ')})`;
      });

      await client.query(
        `INSERT INTO intake_fields
          (id, batch_id, file_id, entity_type, field_path, record_group,
           raw_value, proposed_value, normalized_value, source_locator,
           extraction_method, status, warnings)
         VALUES ${tuples.join(', ')}`,
        values
      );
    }
  }

  private async deleteFileIfUnreferenced(
    stored: StoredFileMetadata
  ): Promise<void> {
    const client = await this.database.connect();
    try {
      await client.query('BEGIN');
      await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [
        stored.sha256,
      ]);
      const references = await client.query<{ count: string }>(
        'SELECT COUNT(*)::text AS count FROM intake_files WHERE storage_key = $1',
        [stored.storageKey]
      );
      if (references.rows[0]?.count === '0') {
        await this.fileStorage.deleteFile(stored.storageKey);
      }
      await client.query('COMMIT');
    } catch {
      try {
        await client.query('ROLLBACK');
      } catch {
        // Cleanup is best effort; the original request failure is already known.
      }
    } finally {
      client.release();
    }
  }
}
 + String(start + column + 1);
            return column === 9 || column === 12
              ? parameter + '::jsonb'
              : parameter;
          }
        );
        return `(${placeholders.join(', ')})`;
      });

      await client.query(
        `INSERT INTO intake_fields
          (id, batch_id, file_id, entity_type, field_path, record_group,
           raw_value, proposed_value, normalized_value, source_locator,
           extraction_method, status, warnings)
         VALUES ${tuples.join(', ')}`,
        values
      );
    }
  }

  private async deleteFileIfUnreferenced(
    stored: StoredFileMetadata
  ): Promise<void> {
    const client = await this.database.connect();
    try {
      await client.query('BEGIN');
      await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [
        stored.sha256,
      ]);
      const references = await client.query<{ count: string }>(
        'SELECT COUNT(*)::text AS count FROM intake_files WHERE storage_key = $1',
        [stored.storageKey]
      );
      if (references.rows[0]?.count === '0') {
        await this.fileStorage.deleteFile(stored.storageKey);
      }
      await client.query('COMMIT');
    } catch {
      try {
        await client.query('ROLLBACK');
      } catch {
        // Cleanup is best effort; the original request failure is already known.
      }
    } finally {
      client.release();
    }
  }
}
