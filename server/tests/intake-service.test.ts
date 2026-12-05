import { randomUUID } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import * as XLSX from 'xlsx';
import {
  afterAll,
  beforeAll,
  describe,
  expect,
  it,
} from 'vitest';
import { createDatabasePool } from '../db/pool';
import { runMigrations } from '../db/migrate';
import { createUser } from '../auth/auth-repository';
import { PrivateFileStorage } from '../services/file-storage';
import { IntakeService } from '../services/intake-service';

const databaseUrl = process.env.TEST_DATABASE_URL;
const connectionString =
  databaseUrl ?? 'postgresql://skip:skip@127.0.0.1:5432/skip';
const schema = `crm_pb_intake_service_${randomUUID().replace(/-/g, '')}`;
const adminPool = createDatabasePool(connectionString);
const schemaUrl = new URL(connectionString);
schemaUrl.searchParams.set('options', `-c search_path=${schema}`);
const pool = createDatabasePool(schemaUrl.toString());
const describeWithDatabase = databaseUrl ? describe : describe.skip;

function createWorkbook(): Buffer {
  const workbook = XLSX.utils.book_new();
  const sheet = XLSX.utils.aoa_to_sheet([
    ['Наименование организации', 'ИНН организации'],
    ['ООО Север', '0012345678'],
  ]);
  XLSX.utils.book_append_sheet(workbook, sheet, 'Организация');
  return XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
}


function createNumericInnWorkbook(): Buffer {
  const workbook = XLSX.utils.book_new();
  const sheet = XLSX.utils.aoa_to_sheet([
    ['Наименование организации', 'ИНН организации'],
    ['ООО Север', 7707083893],
  ]);
  XLSX.utils.book_append_sheet(workbook, sheet, 'Организация');
  return XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
}

describeWithDatabase('intake service', () => {
  let storageDirectory: string;
  let service: IntakeService;
  let ownerId: string;
  let otherUserId: string;

  beforeAll(async () => {
    await adminPool.query(`CREATE SCHEMA "${schema}"`);
    await runMigrations(pool);
    storageDirectory = await mkdtemp(join(tmpdir(), 'crm-pb-intake-service-'));
    service = new IntakeService(pool, new PrivateFileStorage(storageDirectory));

    const owner = await createUser(pool, {
      id: randomUUID(),
      username: 'intake.owner',
      fullName: 'Владелец пакета',
      role: 'operator',
      passwordHash: 'scrypt-test-hash',
    });
    ownerId = owner.id;

    const other = await createUser(pool, {
      id: randomUUID(),
      username: 'intake.other',
      fullName: 'Другой пользователь',
      role: 'operator',
      passwordHash: 'scrypt-test-hash',
    });
    otherUserId = other.id;
  });

  afterAll(async () => {
    await pool.end();
    await adminPool.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
    await adminPool.end();
    await rm(storageDirectory, { recursive: true, force: true });
  });

  it('creates a batch and stores extracted fields without changing organizations', async () => {
    const batch = await service.createBatch(ownerId);
    const buffer = createWorkbook();

    const added = await service.addFile(
      batch.id,
      ownerId,
      'organization.xlsx',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      buffer
    );

    expect(added).toMatchObject({
      duplicate: false,
      extractedFields: 2,
    });

    const review = await service.getBatch(batch.id, ownerId);
    expect(review).toMatchObject({
      id: batch.id,
      status: 'review',
      files: [{ id: added.fileId, originalName: 'organization.xlsx' }],
    });
    expect(review.fields).toHaveLength(2);
    expect(review.fields).toContainEqual(
      expect.objectContaining({
        entityType: 'organization',
        fieldPath: 'inn',
        rawValue: '0012345678',
        recordGroup: 'Организация:2',
        sourceLocator: expect.objectContaining({
          kind: 'xlsx_cell',
          cellAddress: 'B2',
        }),
      })
    );

    const organizations = await pool.query('SELECT id FROM organizations');
    expect(organizations.rows).toHaveLength(0);
  });

  it('does not create duplicate file rows or extracted fields in the same batch', async () => {
    const batch = await service.createBatch(ownerId);
    const buffer = createWorkbook();

    const first = await service.addFile(
      batch.id,
      ownerId,
      'organization.xlsx',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      buffer
    );
    const second = await service.addFile(
      batch.id,
      ownerId,
      'organization-copy.xlsx',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      buffer
    );

    expect(first.duplicate).toBe(false);
    expect(second).toMatchObject({
      duplicate: true,
      fileId: first.fileId,
      extractedFields: 0,
    });

    const review = await service.getBatch(batch.id, ownerId);
    expect(review.files).toHaveLength(1);
    expect(review.fields).toHaveLength(2);
  });

  it('allows the same content-addressed file to be referenced in different batches', async () => {
    const firstBatch = await service.createBatch(ownerId);
    const secondBatch = await service.createBatch(ownerId);
    const buffer = createWorkbook();

    const first = await service.addFile(
      firstBatch.id,
      ownerId,
      'first.xlsx',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      buffer
    );
    const second = await service.addFile(
      secondBatch.id,
      ownerId,
      'second.xlsx',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      buffer
    );

    expect(first.duplicate).toBe(false);
    expect(second.duplicate).toBe(false);
    expect(second.storageKey).toBe(first.storageKey);
  });

  it('does not expose another user batch', async () => {
    const batch = await service.createBatch(ownerId);

    await expect(
      service.getBatch(batch.id, otherUserId)
    ).rejects.toThrow('Intake batch not found or access denied');
  });

  it('persists extraction warnings and sanitizes uploaded file names', async () => {
    const batch = await service.createBatch(ownerId);

    const added = await service.addFile(
      batch.id,
      ownerId,
      'C:\\private\\organization.xlsx',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      createNumericInnWorkbook()
    );

    const review = await service.getBatch(batch.id, ownerId);
    expect(review.files[0]?.originalName).toBe('organization.xlsx');
    expect(review.fields).toContainEqual(
      expect.objectContaining({
        fieldPath: 'inn',
        warnings: ['numeric_identifier_may_have_lost_leading_zeroes'],
      })
    );
    expect(added.extractedFields).toBe(2);
  });

  it('rejects a file whose contents cannot be parsed and leaves no partial batch file row', async () => {
    const batch = await service.createBatch(ownerId);
    const invalidWorkbook = Buffer.from('not an excel document');

    await expect(
      service.addFile(
        batch.id,
        ownerId,
        'invalid.xlsx',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        invalidWorkbook
      )
    ).rejects.toThrow();

    const review = await service.getBatch(batch.id, ownerId);
    expect(review.files).toHaveLength(0);
    expect(review.fields).toHaveLength(0);
  });
});
