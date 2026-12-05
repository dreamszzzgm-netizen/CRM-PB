# FR-026 Intelligent Data Intake Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Встроить в CRM-PB серверный центр ввода данных, который извлекает сведения из файлов, показывает источники/конфликты и записывает только подтверждённые данные в общую PostgreSQL.

**Architecture:** Сначала создаётся серверный фундамент (Express, PostgreSQL, сессии, файловое хранилище и миграции), затем единый контракт извлечённых полей и очередь проверки. Первый сквозной сценарий покрывает загрузку XLSX/XLS/DOCX, извлечение организации/контактов/ОПО, проверку совпадений и подтверждённую запись в PostgreSQL. React получает данные через API; перенос остальных сущностей выполняется инкрементально, без одновременного переписывания CRM.

**Tech Stack:** React 19, TypeScript, Vite 6, Express 4, Bun, PostgreSQL, `pg`, Vitest, существующие `xlsx` и `jszip`.

**Spec:** `docs/superpowers/specs/2026-12-05-fr-026-intelligent-data-intake-design.md`

## Global Constraints

- Секреты, пароли и пользовательские документы не коммитятся в Git.
- PostgreSQL — источник истины для сущностей, переведённых на сервер; localStorage не объявляется общей БД.
- Исходные файлы хранятся вне публичного каталога; не сохранять бинарные данные в Base64 в localStorage.
- ИНН, КПП, ОГРН и регистрационные номера хранятся строками с сохранением ведущих нулей.
- Нельзя автоматически перезаписывать конфликтующие данные или сливать неоднозначные записи.
- Каждое извлечённое поле содержит источник и локатор; подтверждение и исправления журналируются.
- Существующий импорт ЗЭПБ и FR-021–FR-025 сохраняют текущее поведение.
- Миграции и импорт резервной копии должны быть повторяемыми и не очищать исходное localStorage.
- Новые зависимости добавляются только с обновлением `bun.lock`.
- Серверные endpoint'ы проверяют личность и роль пользователя на сервере; UI-проверки не считаются защитой.

## Review Focus

1. Повторная загрузка одного и того же файла при разных именах — SHA-256 должен предотвратить повторное хранение/создание сущностей.
2. XLSX с числовой ячейкой ИНН, из которой Excel уже удалил ведущие нули — система должна предупредить о потере исходного форматирования, а не пытаться угадать.
3. Документ содержит два разных ИНН/несколько организаций — результат нельзя автоматически записать в одну карточку.
4. Два сотрудника подтверждают/редактируют одну запись одновременно — устаревшая версия должна вызвать конфликт, а не перезаписать чужое изменение.
5. DOCX содержит таблицы, разорванные/повторяющиеся подписи и пустые поля — источник/локатор сохраняется, неподтверждённые значения остаются предложениями.

---

## Work Package A — серверный фундамент

### Task 1: CI и проверяемое окружение

**Files:**
- Create: `.github/workflows/ci.yml`
- Modify: `package.json`
- Modify: `README.md`

**Interfaces:**
- CI выполняет `bun install --frozen-lockfile`, `bun run test`, `bun run lint`, `bun run build`.
- PostgreSQL integration job поднимает сервис PostgreSQL и передаёт `DATABASE_URL`.

- [ ] **Step 1: Add CI workflow**
  - Проверять ветки PR и push.
  - Использовать Bun и PostgreSQL service.
  - Не публиковать env secrets в логах.

- [ ] **Step 2: Add server scripts without changing current Vite scripts**
  - `server:dev`, `server:start`, `db:migrate`, `db:admin:create`.

- [ ] **Step 3: Verify CI on the untouched application**
  - Expected: existing 166 Vitest tests, TypeScript and Vite build pass.
  - Сохранить реальные результаты workflow.

### Task 2: Express app factory and PostgreSQL pool

**Files:**
- Create: `server/app.ts`
- Create: `server/index.ts`
- Create: `server/db/pool.ts`
- Create: `server/routes/health.ts`
- Create: `server/tests/health.test.ts`
- Modify: `package.json`, `bun.lock`, `.env.example`

**Interfaces:**
- `createApp(deps: AppDependencies): Express`
- `createPool(config: DatabaseConfig): Pool`
- `GET /api/health` returns service/database readiness without exposing credentials or connection details.

- [ ] **Step 1: Write failing health tests**
  - `health_returns_ok_when_database_is_ready`
  - `health_returns_503_when_database_is_unavailable`
  - `health_does_not_expose_database_url`

- [ ] **Step 2: Run the tests and verify RED**

- [ ] **Step 3: Implement app factory, injected dependencies and pool**
  - Do not open the listener when the app module is imported.
  - Configure JSON/body limits and centralized error handling.

- [ ] **Step 4: Run health tests and verify GREEN**

### Task 3: SQL migrations and repositories for first migrated entities

**Files:**
- Create: `server/db/migrations/001_core_intake.sql`
- Create: `server/db/migrations/002_intake_provenance.sql`
- Create: `server/db/migrate.ts`
- Create: `server/repositories/organization-repository.ts`
- Create: `server/repositories/hazard-object-repository.ts`
- Create: `server/tests/repositories.test.ts`

**Interfaces:**
- `runMigrations(pool: Pool): Promise<void>`
- `OrganizationRepository.list/create/update/findByInn`
- `HazardObjectRepository.list/create/update/findByRegNumber`

**Schema:**
- `organizations`, `org_contacts`, `hazard_objects`
- `intake_batches`, `intake_files`, `intake_fields`, `intake_decisions`
- `audit_events`, migration ledger.
- Domain payloads must preserve existing TypeScript fields; searchable identifiers use dedicated TEXT columns.
- Foreign keys and unique indexes enforce organization/ОПО relationships and deduplication.

- [ ] **Step 1: Write integration tests against PostgreSQL**
  - migration is repeatable;
  - duplicate organization INN is rejected;
  - duplicate OPO registration number in the same organization is rejected;
  - leading zero identifiers round-trip unchanged;
  - transaction rolls back all writes on error.

- [ ] **Step 2: Run tests against empty PostgreSQL and verify RED**

- [ ] **Step 3: Implement SQL migrations and repositories**
  - Use parameterized SQL only.
  - Wrap multi-entity writes in one database transaction.

- [ ] **Step 4: Run migration/repository tests and verify GREEN**

### Task 4: Authentication and server-side roles

**Files:**
- Create: `server/auth/password.ts`
- Create: `server/auth/session.ts`
- Create: `server/middleware/require-user.ts`
- Create: `server/routes/auth.ts`
- Create: `server/cli/create-admin.ts`
- Create: `server/tests/auth.test.ts`
- Modify: `server/db/migrations/001_core_intake.sql`

**Interfaces:**
- `verifyCredentials(username, password)`
- `createSession(userId)`
- `requireUser` and `requireRole(...roles)`
- Login/logout/current-user API endpoints.
- Admin account is created only by CLI; no default password or public registration.

- [ ] **Step 1: Write failing tests**
  - invalid password rejected;
  - session cookie is HttpOnly/Secure/SameSite;
  - expired/revoked session rejected;
  - viewer cannot write;
  - unauthenticated request cannot upload or confirm data;
  - password hash is never returned by API.

- [ ] **Step 2: Verify RED**

- [ ] **Step 3: Implement password/session handling and middleware**
  - Use Node crypto scrypt with random salt and timing-safe comparison, or another reviewed password-hashing implementation.
  - Store only a hash of an opaque random session token.
  - Enforce role checks in every write endpoint.

- [ ] **Step 4: Run auth tests and verify GREEN**

### Task 5: Secure file storage and intake batch lifecycle

**Files:**
- Create: `server/services/file-storage.ts`
- Create: `server/services/intake-service.ts`
- Create: `server/routes/intake.ts`
- Create: `server/tests/file-storage.test.ts`
- Create: `server/tests/intake-service.test.ts`
- Modify: `.env.example`, `package.json`

**Interfaces:**
- `storeFile(input): Promise<StoredFile>`
- `createBatch(userId, files): Promise<IntakeBatch>`
- `getBatchForUser(batchId, user): Promise<IntakeBatch>`
- `completeBatch(batchId, result): Promise<void>`

- [ ] **Step 1: Write failing tests**
  - file stored outside static/public directory;
  - hash and size are correct;
  - path traversal and disallowed extensions rejected;
  - max file size enforced;
  - same content hash is deduplicated within the defined scope;
  - viewer can read permitted data but cannot upload/confirm;
  - partial upload failure leaves no falsely completed batch.

- [ ] **Step 2: Verify RED**

- [ ] **Step 3: Implement private storage and transactional batch service**

- [ ] **Step 4: Run file/intake tests and verify GREEN**

## Work Package B — извлечение и проверка данных

### Task 6: Common extraction contract and normalization

**Files:**
- Create: `src/lib/data-intake/types.ts`
- Create: `src/lib/data-intake/normalize.ts`
- Create: `src/lib/data-intake/match.ts`
- Create: `src/lib/data-intake/normalize.test.ts`
- Create: `src/lib/data-intake/match.test.ts`

**Interfaces:**
- `ExtractedField`: `entityType`, `entityId?`, `fieldPath`, `rawValue`, `normalizedValue?`, `sourceFileId`, `sourceLocator`, `extractionMethod`, `status`.
- `matchOrganizationByInn`, `matchHazardObjectByRegNumber`, `compareFieldValues`.

- [ ] **Step 1: Write failing tests**
  - INN is normalized as string and leading zeros are preserved;
  - only valid 10/12-digit INN passes checksum;
  - invalid/missing data is not fabricated;
  - exact identifier match beats fuzzy name match;
  - ambiguous match returns review-required, not auto-merge;
  - same value is unchanged; different value is conflict.

- [ ] **Step 2: Verify RED**

- [ ] **Step 3: Implement pure domain functions**

- [ ] **Step 4: Verify GREEN**

### Task 7: XLSX/XLS and DOCX extraction adapters

**Files:**
- Create: `server/extractors/xlsx-extractor.ts`
- Create: `server/extractors/docx-extractor.ts`
- Create: `server/extractors/field-catalog.ts`
- Create: `server/tests/xlsx-extractor.test.ts`
- Create: `server/tests/docx-extractor.test.ts`

**Interfaces:**
- `extractWorkbook(buffer, fileId): Promise<ExtractedField[]>`
- `extractDocx(buffer, fileId): Promise<ExtractedField[]>`
- All fields include sheet/row/column or paragraph/table locators.

- [ ] **Step 1: Add small synthetic fixture files**
  - Fixtures must contain synthetic—not customer—data.
  - Include numeric INN cells, text INN with leading zeros, multiple sheets, merged headers, DOCX tables and repeated labels.

- [ ] **Step 2: Write failing parser tests and verify RED**

- [ ] **Step 3: Implement adapters with existing `xlsx` and `jszip` packages**
  - Do not introduce an AI dependency.
  - Preserve raw text and source location.

- [ ] **Step 4: Run parser tests and verify GREEN**

### Task 8: Conflict review and confirmation transaction

**Files:**
- Create: `server/services/review-service.ts`
- Create: `server/tests/review-service.test.ts`
- Modify: `server/repositories/organization-repository.ts`, `server/repositories/hazard-object-repository.ts`

**Interfaces:**
- `buildReview(batchId): Promise<ReviewSummary>`
- `confirmFields(batchId, decisions, expectedVersions, userId): Promise<ConfirmationResult>`
- `rejectFields(batchId, fieldIds, userId): Promise<void>`

- [ ] **Step 1: Write failing tests**
  - new record created only after confirmation;
  - existing value never silently overwritten;
  - rejecting a field leaves current entity unchanged;
  - optimistic concurrency conflict blocks stale confirmation;
  - all accepted changes and audit events commit atomically;
  - duplicate batch confirmation is idempotent.

- [ ] **Step 2: Verify RED**

- [ ] **Step 3: Implement review and confirmation service**

- [ ] **Step 4: Run review tests and verify GREEN**

## Work Package C — UI and incremental migration

### Task 9: API client and Data Intake screen

**Files:**
- Create: `src/lib/api/client.ts`
- Create: `src/lib/api/data-intake.ts`
- Create: `src/components/data-intake/DataIntakeView.tsx`
- Create: `src/components/data-intake/DataIntakeReview.tsx`
- Modify: `src/App.tsx`, `src/types/index.ts`, `src/lib/ui-config.ts`, `src/components/layout/Header.tsx` (as required)

- [ ] **Step 1: Write component/API tests**
  - loading/error/empty states;
  - selected file status and upload progress;
  - source locator shown beside each extracted value;
  - conflict requires explicit decision;
  - viewer cannot see confirm actions;
  - keyboard and mobile layout works.

- [ ] **Step 2: Verify RED**

- [ ] **Step 3: Implement API client and UI**
  - Keep transport and mapping out of JSX.
  - Display the original file and exact source locator next to each candidate.

- [ ] **Step 4: Verify GREEN**

### Task 10: Switch first domain entities to API and migrate existing data

**Files:**
- Modify: `src/context/AppContext.tsx`
- Modify: `src/lib/storage.ts` (compatibility/migration only)
- Modify: `src/components/organizations/OrganizationsView.tsx`
- Modify: `src/components/organizations/OrganizationDetailModal.tsx`
- Create: `src/lib/legacy-data-migration.ts`
- Create: `src/lib/legacy-data-migration.test.ts`
- Modify: documentation files for architecture, data model, API, deployment and requirements.

- [ ] **Step 1: Write failing tests**
  - local backup import preview counts organizations/contacts/OPO;
  - records with invalid identifiers are reported, not dropped;
  - retry is idempotent;
  - rollback preserves pre-import DB state on error;
  - existing localStorage is untouched after upload;
  - organization IDs and references remain stable.

- [ ] **Step 2: Verify RED**

- [ ] **Step 3: Implement explicit migration workflow and API-backed reads/writes for first entities**

- [ ] **Step 4: Run tests and verify GREEN**

### Task 11: End-to-end verification and release evidence

**Files:**
- Modify: `docs/CURRENT_STATUS.md`
- Modify: `docs/02-requirements.md`
- Modify: `docs/03-architecture.md`
- Modify: `docs/04-data-model.md`
- Modify: `docs/05-api-contract.md`
- Modify: `docs/06-deployment-ops.md`
- Modify: `docs/08-risk-quality.md`
- Modify: `README.md`, `AGENTS.md`

- [ ] **Step 1: Verify full suite**
  - `bun run test`
  - `bun run lint`
  - `bun run build`
  - `git diff --check)

- [ ] **Step 2: Browser smoke**
  - Two separate user sessions share organizations and OPO.
  - One user uploads synthetic XLSX/DOCX; another can open the same review batch according to permissions.
  - Confirm creates records once; concurrent stale confirmation returns a conflict.
  - ZЭПБ import and existing project/task scenarios remain functional.

- [ ] **Step 3: Inspect migrations, file permissions, logs and backup/restore**

- [ ] **Step 4: Update CURRENT_STATUS and provide a report with actual command output, limitations and migration instructions**

---

## Scope boundary for first release

First release includes server foundation, PostgreSQL, authentication, secure file storage, provenance, XLSX/XLS and DOCX extraction, review/confirmation for organizations, contacts and OPO, and a safe migration of those entities.

PDF text extraction, scanned PDF/OCR, technical-device passports, expertise ingestion, external registries and AI-assisted extraction are separate follow-up increments. They must reuse the same extraction/provenance/review contracts rather than create parallel import systems.
