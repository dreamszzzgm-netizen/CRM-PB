-- Allow the same content-addressed file to be referenced by multiple intake batches.
ALTER TABLE intake_files
  DROP CONSTRAINT IF EXISTS intake_files_storage_key_key;

CREATE INDEX IF NOT EXISTS intake_files_storage_key_idx
  ON intake_files (storage_key);

-- Group fields extracted from the same source row/table record.
ALTER TABLE intake_fields
  ADD COLUMN IF NOT EXISTS record_group TEXT NOT NULL DEFAULT '';

CREATE INDEX IF NOT EXISTS intake_fields_batch_record_group_idx
  ON intake_fields (batch_id, record_group, entity_type);
