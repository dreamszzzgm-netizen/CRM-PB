-- Core CRM-PB server schema.
-- Identifiers and regulatory numbers are TEXT to preserve leading zeroes.

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  username TEXT NOT NULL,
  full_name TEXT NOT NULL,
  email TEXT,
  role TEXT NOT NULL CHECK (role IN ('admin', 'operator', 'viewer')),
  password_hash TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  disabled_at TIMESTAMPTZ
);

CREATE UNIQUE INDEX IF NOT EXISTS users_username_lower_uq
  ON users (LOWER(username));

CREATE TABLE IF NOT EXISTS organizations (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  short_name TEXT,
  inn TEXT,
  kpp TEXT,
  ogrn TEXT,
  ogrnip TEXT,
  org_type TEXT,
  legal_form TEXT,
  legal_address TEXT,
  actual_address TEXT,
  director TEXT,
  director_position TEXT,
  phone TEXT,
  responsible_phone TEXT,
  email TEXT,
  additional_email TEXT,
  version INTEGER NOT NULL DEFAULT 1 CHECK (version > 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS organizations_inn_uq
  ON organizations (inn)
  WHERE inn IS NOT NULL AND inn <> '';

CREATE INDEX IF NOT EXISTS organizations_name_idx
  ON organizations (LOWER(name));

CREATE TABLE IF NOT EXISTS org_contacts (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL,
  position TEXT,
  phone TEXT,
  email TEXT,
  contact_type TEXT,
  version INTEGER NOT NULL DEFAULT 1 CHECK (version > 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS org_contacts_organization_idx
  ON org_contacts (organization_id);

CREATE TABLE IF NOT EXISTS hazard_objects (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE RESTRICT,
  name TEXT NOT NULL,
  reg_number TEXT,
  address TEXT,
  hazard_class TEXT CHECK (
    hazard_class IS NULL OR hazard_class IN ('I', 'II', 'III', 'IV')
  ),
  factory_number TEXT,
  version INTEGER NOT NULL DEFAULT 1 CHECK (version > 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS hazard_objects_organization_reg_number_uq
  ON hazard_objects (organization_id, reg_number)
  WHERE reg_number IS NOT NULL AND reg_number <> '';

CREATE INDEX IF NOT EXISTS hazard_objects_organization_idx
  ON hazard_objects (organization_id);

CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  revoked_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS sessions_user_active_idx
  ON sessions (user_id, expires_at)
  WHERE revoked_at IS NULL;

CREATE TABLE IF NOT EXISTS audit_events (
  id TEXT PRIMARY KEY,
  user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT,
  action TEXT NOT NULL,
  changes JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS audit_events_entity_idx
  ON audit_events (entity_type, entity_id, created_at DESC);

CREATE TABLE IF NOT EXISTS intake_batches (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  status TEXT NOT NULL CHECK (
    status IN (
      'uploading',
      'processing',
      'review',
      'confirmed',
      'partially_confirmed',
      'failed'
    )
  ),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS intake_batches_user_created_idx
  ON intake_batches (user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS intake_files (
  id TEXT PRIMARY KEY,
  batch_id TEXT NOT NULL REFERENCES intake_batches(id) ON DELETE CASCADE,
  storage_key TEXT NOT NULL UNIQUE,
  original_name TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  size_bytes BIGINT NOT NULL CHECK (size_bytes > 0),
  sha256 TEXT NOT NULL CHECK (sha256 ~ '^[a-f0-9]{64}$'),
  uploaded_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (batch_id, sha256)
);

CREATE INDEX IF NOT EXISTS intake_files_batch_idx
  ON intake_files (batch_id);

CREATE TABLE IF NOT EXISTS intake_fields (
  id TEXT PRIMARY KEY,
  batch_id TEXT NOT NULL REFERENCES intake_batches(id) ON DELETE CASCADE,
  file_id TEXT NOT NULL REFERENCES intake_files(id) ON DELETE CASCADE,
  entity_type TEXT NOT NULL CHECK (
    entity_type IN ('organization', 'org_contact', 'hazard_object')
  ),
  entity_id TEXT,
  field_path TEXT NOT NULL,
  raw_value TEXT,
  proposed_value TEXT,
  normalized_value TEXT,
  source_locator JSONB NOT NULL,
  extraction_method TEXT NOT NULL,
  confidence NUMERIC(4, 3) CHECK (
    confidence IS NULL OR (confidence >= 0 AND confidence <= 1)
  ),
  status TEXT NOT NULL DEFAULT 'candidate' CHECK (
    status IN ('candidate', 'accepted', 'rejected', 'conflict', 'error')
  ),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS intake_fields_batch_status_idx
  ON intake_fields (batch_id, status);

CREATE INDEX IF NOT EXISTS intake_fields_entity_idx
  ON intake_fields (entity_type, entity_id, field_path);

CREATE TABLE IF NOT EXISTS intake_decisions (
  id TEXT PRIMARY KEY,
  batch_id TEXT NOT NULL REFERENCES intake_batches(id) ON DELETE CASCADE,
  field_id TEXT NOT NULL REFERENCES intake_fields(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  decision TEXT NOT NULL CHECK (decision IN ('accept', 'edit', 'reject')),
  previous_value TEXT,
  confirmed_value TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS intake_decisions_field_created_idx
  ON intake_decisions (field_id, created_at DESC);

CREATE TABLE IF NOT EXISTS schema_migrations (
  version TEXT PRIMARY KEY,
  applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
