# 04. Модель данных

**Версия:** 0.5

**Статус:** Фактическая модель на ветке `test`, по состоянию на 2026-12-10; добавлены наполняемые справочники, правила согласованности записи и создание организаций из ЗЭПБ без привязки к экспертизе

## 1. Обзор хранилищ

| Хранилище | Тип | Назначение |
|-----------|-----|------------|
| `localStorage` с префиксом `pb_` | Браузерное хранилище | Все доменные данные, настройки, аудит, версии и вложения |
| Память React | `AppContext` | Рабочее состояние приложения и действия с хранилищем |
| Файлы на устройстве | DOCX/CSV/PDF/XLS/`.eml` | Результаты экспорта и черновики писем |

Серверной БД, кэша и очереди нет. Локальный Express-шлюз обрабатывает файлы распознавания и не хранит данные CRM. Роли — клиентские ограничения, а не граница безопасности сервера.

### 1.1 Ключи `localStorage`

| Ключ | Содержимое |
|------|------------|
| `pb_users_v1` | Пользователи и роли |
| `pb_current_user_v1` | Активный пользователь |
| `pb_organizations_v1` | Организации-заказчики |
| `pb_org_contacts_v1` | Контакты организаций (мягкое удаление) |
| `pb_hazard_objects_v1` | Опасные производственные объекты (ОПО) |
| `pb_documents_v1` | Документы организаций |
| `pb_expertises_v1` | Карточки экспертиз ПБ |
| `pb_zepb_registry_v1` | Импортированные записи реестра ЗЭПБ |
| `pb_tasks_v1` | Задачи, подзадачи, вложения, проектные поля |
| `pb_projects_v1` | Проекты, этапы и зависимости |
| `pb_project_templates_v1` | Шаблоны проектов |
| `pb_comments_v1` | Комментарии к задачам |
| `pb_history_v1` | Ключ объявлен, но не используется как основное хранилище истории |
| `pb_numbering_v1` | Счётчики номеров |
| `pb_audit_logs_v1` | Журнал аудита (ограничен 200 записями) |
| `pb_settings_v1` | Настройки уведомлений/SMTP |
| `pb_import_reports_v1` | Отчёты импорта ЗЭПБ |
| `pb_ui_config_v1` | Доступ разделов и конфигурация колонок |
| `pb_npa_docs_v1`, `pb_npa_dictionaries_v1` | НПА и справочники |
| `pb_nomenclature_items_v1` | Номенклатура дел |
| `pb_docx_templates_v1` | Шаблоны DOCX |
| `pb_calendar_events_v1` | События календаря |
| `pb_calendar_task_colors_v1` | Цвета типов задач в календаре |
| `pb_email_templates_v1` | Шаблоны e-mail, версии и вложения |
| `pb_document_library_v1` | Библиотека документов (PDF/DOCX как `dataUrl`) |
| `pb_expert_org_profile_v1` | Профиль экспертной организации для DOCX |
| `pb_expert_org_employees_v1` | Сотрудники экспертной организации |
| `pb_notifications_v1` | Уведомления пользователя |
| `pb_intake_history_v1` | История загрузки документов на распознавание |
| `pb_reference_dictionaries_v1` | Наполняемые справочники ЭПБ/ОПО и правила автозаполнения |

Не все ключи создаются сразу: часть инициализируется в `initStorage()`, остальные — лениво через `getStored()`. Дополнительно используются миграционные флаги `pb_migration_checklist_epb_v1` и `pb_migration_checklist_other_v1`.

## 2. ER-диаграмма (фактические связи)

```mermaid
erDiagram
    ORGANIZATION ||--o{ ORG_CONTACT : имеет
    ORGANIZATION ||--o{ HAZARD_OBJECT : содержит
    ORGANIZATION ||--o{ ORGANIZATION_DOCUMENT : содержит
    ORGANIZATION ||--o{ EXPERTISE : заказывает
    ORGANIZATION ||--o{ TASK : имеет
    ORGANIZATION ||--o{ PROJECT : инициирует
    USER ||--o{ AUDIT_LOG : действия
    HAZARD_OBJECT ||--o{ TASK_OPO_LINK : участвует
    TASK ||--o{ TASK_OPO_LINK : связывает
    TASK ||--o{ TASK_CHECKLIST_ITEM : подзадачи
    TASK ||--o| EXPERTISE : expertiseId
    EXPERTISE ||--o{ EXPERTISE_PARTICIPANT : participants
    PROJECT ||--o{ PROJECT_STAGE : содержит
    PROJECT ||--o{ PROJECT_DEPENDENCY : определяет
    PROJECT_TEMPLATE ||--o| PROJECT : шаблон
    PROJECT ||--o{ TASK : планирует
    TASK ||--o{ CALENDAR_EVENT : события
    PROJECT ||--o{ CALENDAR_EVENT : события
    EMAIL_TEMPLATE ||--o{ EMAIL_TEMPLATE_VERSION : история
    DOCUMENT_LIBRARY_ITEM ||--o{ EMAIL_TEMPLATE : libraryDocumentIds
    NOMENCLATURE_ITEM ||--o{ EXPERTISE : номер
    DOCX_TEMPLATE ||--o{ TASK : шаблон
```

## 3. Ключевые сущности

### 3.1 Организации, экспертизы и реестр

| Сущность | Поля | Ограничения |
|----------|------|-------------|
| `Organization` | `id`, `name`, `shortName`, `inn`, `kpp`, `orgType`, `legalForm`, `director`, `phone`, `email`, `legalAddress` | ИНН — строка, ведущие нули сохраняются. `shortName` доступен только для юридического лица, включая старые записи без `orgType`; для ИП и филиала скрыт и очищается при сохранении |
| `HazardObject` | `id`, `organizationId`, `name`, `regNumber`, `factoryNumber`, `hazardClass` | Связь с организацией по `organizationId`; регистрационные номера не переписываются догадками |
| `Expertise` | `id`, `organizationId`, `hazardObjectId?`, `name`, `type`, `date`, `term`, `endDate`, `expertName`, `conclusionNumber?`, `regNumber?`, `regDate?`, `verdict?`, `expertiseObject?`, `participants?` | `type` — один из пяти актуальных значений ТУ/ЗС/ТП/ДК/ДЛ; старые значения не мигрируются и помечаются «устаревший тип». Источник истины срока — `endDate`, `term` выводится из дат. Номер и дата регистрации не генерируются при создании карточки |
| `ExpertiseParticipant` | `id`, `fullName`, `role`, `certificateType?`, `certificateNumber?` | Сертификат берётся от первого редактируемого участника |
| `ZepbRegistryRecord` | `regNumber`, `regDate`, `erulNumber`, `applicant`, `applicantInnIp`, `applicantInnOrg`, `termUntil`, `zepbName`, `expertiseObject`, `expertOrgName`, `expertOrgInn`, `conclusionVerdict`, `conclusionNumber`, `signingDate`, `exclusionDate`, `registryStatus?`, `tempNumber?`, `importBatchId?` | Регистрационный номер — ключ дедупликации; ИНН сохраняются как строки, включая ведущие нули. `termUntil = 9999-01-01` означает «Бессрочно». Привязки к экспертизе нет: по решению пользователя из записи создаётся только карточка `Organization` через предпросмотр с проверкой ИНН; ОПО не создаются |
| `NomenclatureItem` | `id`, `index`, `title`, `prefix`, `docType`, `taskType?`, `nextSequence`, `retentionPeriod`, `status`, `history` | `status` — `active` или `archived`. Номер собирается только из полной пары `prefix` + `index`; архивные позиции не используются |
| `DocxTemplate` | `id`, `name`, `bodyTemplate`, `placeholders`, `scope`, `taskTypes` | Шаблон заявления строится динамически из 26 полей |
| `AuditLog` | `id`, `createdAt`, `userId`, `username`, `action`, `entityType`, `entityId`, `details`, `changes?` | Пишется через `logAudit()`, журнал ограничен 200 записями |

### 3.2 Задачи и проекты

| Сущность | Поля | Ограничения |
|----------|------|-------------|
| `Task` | `id`, `organizationId`, `title`, `description`, `assigneeId`, `assigneeIds`, `headExecutorId?`, `authorId`, `deadline`, `priority`, `status`, `taskType`, `expertiseId?`, `checklist?`, `opoLinks?`, `attachments?`, `projectId?`, `projectStageId?`, `dependsOnTaskIds?`, `predecessorId?`, `projectTemplateId?`, `nomenclatureId?` | Для `expertiza_pb` закрытие зависит от полноты заявления. `predecessorId` и `projectTemplateId` — легаси-поля, сохраняются для обратной совместимости; фактические зависимости — `dependsOnTaskIds`. Задача проекта со зависимостями создаётся в статусе `waiting` |
| `TaskChecklistItem` | `id`, `taskId`, `text`, `isChecked`, `checkedAt?`, `sortOrder`, `assigneeId?`, `dueDate?` | Хранится внутри `Task.checklist`, отдельного ключа нет. Пустой текст отклоняется; `sortOrder` пересчитывается при сортировке и удалении |
| `TaskOpoLink` | `id`, `taskId`, `opoId?`, `opoName?`, `isManual?`, `manualText?` | Выбранное ОПО хранится первым в списке |
| `TaskComment`, `TaskHistoryItem`, `TaskAttachment` | `id`, `taskId`, автор/текст/время; для вложения — `name`, `size`, `type`, `dataUrl?`, `uploadedAt` | Комментарии и история связаны с задачей по `taskId`; вложения — `dataUrl` в localStorage |
| `Project` | `id`, `number`, `name`, `description`, `organizationId`, `hazardObjectId?`, `taskType?`, `templateId?`, `templateName?`, `managerId`, `assigneeIds`, `startDate`, `plannedEndDate`, `actualEndDate?`, `status`, `pauseReason?`, `cancelReason?`, `creationKey?`, `stages[]`, `dependencies[]` | Номер `ПР-YYYY-000N` продолжает последовательность года. `creationKey` защищает от повторного создания при двойной отправке. Статусы: `new`, `in_progress`, `paused`, `completed`, `cancelled`; физического удаления нет — роль удаления выполняет `cancelled` |
| `ProjectStage` | `id`, `projectId`, `title`, `order`, `isMandatory`, `taskIds[]`, `plannedStartDate?`, `plannedEndDate?`, `status`, `completedAt?` | Статусы: `pending`, `ready`, `active`, `completed`, `skipped`. Опциональный этап можно пропустить; обязательный — нельзя |
| `ProjectDependency` | `id`, `projectId`, `taskId`, `dependsOnTaskId`, `type` | Поддерживается только `finish_to_start`; одна задача может иметь несколько предшественников |
| `ProjectTemplate` / `ProjectTemplateTask` | `id`, `name`, `description`, `tasks[]`; в задаче шаблона — `title`, `taskType`, `priority`, `daysToDeadline`, `predecessorIndexes?`, `isMandatory?` | Сроки считаются смещением от даты старта проекта, а не цепочкой завершений. `predecessorIndex?` — легаси-поле. Опциональные задачи можно исключить при создании проекта |

Смена статуса задачи пересчитывает ожидания зависимых задач, статусы этапов и проекта. Перевод проекта в `paused`/`cancelled` требует причины; `completed` блокируется, если есть незакрытые задачи обязательных этапов. Проект в `paused`/`cancelled` больше не пересчитывается автоматически.

### 3.3 Календарь, письма и библиотека документов

| Сущность | Поля | Ограничения |
|----------|------|-------------|
| `CalendarEventItem` | `id`, `title`, `date`, `time?`, `eventType`, `description?`, `taskId?`, `organizationId?`, `createdById`, `createdByName` | Дата в формате `YYYY-MM-DD`, время `HH:mm`. Типы: `meeting`, `visit`, `inspection`, `deadline`, `reminder`, `other`. При привязке к задаче `organizationId` наследуется от задачи; отвязка его не сохраняет |
| `TaskTypeCalendarColors` | `Record<TaskType, CalendarColorKey>` | Десять ключей цвета (`blue`, `purple`, `amber`, `emerald`, `cyan`, `indigo`, `orange`, `rose`, `teal`, `slate`); некорректные значения нормализуются в значения по умолчанию |
| `EmailTemplate` | `id`, `name`, `category`, `subject`, `body`, `description?`, `attachments?`, `libraryDocumentIds?`, `isDefault?`, `version?`, `versions?` | Категории: `documents_request`, `visit_notice`, `draft_ready`, `rtn_registered`, `renewal_reminder`, `general`. Изменение сохраняет снимок предыдущего состояния в `versions` |
| `EmailTemplateVersion` | `id`, `version`, `name`, `category`, `subject`, `body`, `comment?`, `restoredFromVersion?`, `savedAt`, `savedBy`, `attachments?`, `libraryDocumentIds?` | История ограничена 25 версиями; no-op-сохранение версию не создаёт; восстановление создаёт новую версию и сохраняет прежние |
| `EmailTemplateAttachment`, `DocumentLibraryItem` | вложение: `id`, `name`, `size`, `type`, `dataUrl?`; документ библиотеки: `id`, `name`, `category`, `fileName`, `fileSize`, `fileType`, `dataUrl?`, `authorName` | Вложения шаблона до 2 МБ, дополнительные вложения `.eml` до 10 МБ. Библиотека принимает только PDF/DOCX до 2 МБ на файл; файлы хранятся как `dataUrl`. Удаление документа удаляет его `id` из `libraryDocumentIds` всех шаблонов |

Плейсхолдеры писем разрешаются из CRM-сущностей: организации, контакты, ОПО, экспертизы, задачи и действия пользователя. Незаполненные значения не выдумываются: они либо остаются для ручного ввода, либо показываются как «не присвоен»/«—».

### 3.4 Наполняемые справочники

| Сущность | Поля | Ограничения |
|----------|------|-------------|
| `CrmReferenceDictionaries` | `expertiseNamesTu`, `expertiseNamesZs`, `expertiseNamesTp`, `expertiseNamesDk`, `expertiseNamesDl`, `opoFullNames`, `opoTypicalNames`, `opoSectionCodes`, `oktmoCodes`, `siteNames`, `expertisePurposes`, `opoAutoFillRules` | 11 словарей и отдельный список правил; значения нормализуются по пробелам/регистру, дубликаты не добавляются. Хранится в `pb_reference_dictionaries_v1`, seeding — из `INITIAL_REFERENCE_DICTIONARIES` |
| `OpoAutoFillRule` | `id`, `fullName`, `typicalName`, `industryCode` | Связывает полное наименование ОПО с типовым наименованием и кодом раздела; правило обновляется при повторном добавлении того же `fullName`. Изменения доступны не-`viewer` и пишутся в аудит |

Справочники не заменяют юридически значимые реквизиты: это подсказки ввода и источник автоподстановки. Новые значения, введённые пользователем, сохраняются в словарь только явным действием.

## 4. Жизненный цикл данных

- **Источник истины:** localStorage конкретного браузера и профиля.
- **Согласованность:** в рамках одного SPA и между вкладками одного профиля через `subscribeStorage()` и браузерное событие `storage`.
- **Инициализация:** `initStorage()` заполняет пустое хранилище начальными данными; часть ключей создаётся лениво.
- **Миграции:** версионированные ключи `pb_*`; старые записи сохраняются. Чек-листы ЭПБ и других задач мигрируются под отдельными флагами.
- **Версионирование:** история шаблонов e-mail хранится внутри сущности; при переполнении старые версии отбрасываются, текущая сохраняется.
- **Удаление:** мягкое архивирование и статусы `cancelled` вместо физического удаления там, где это предусмотрено; каскадная чистка ссылок на документы библиотеки.
- **Резервная копия:** локальный экспорт/импорт JSON со всеми ключами `STORAGE_KEYS`, версией схемы и валидацией конверта, коллекций, обязательных полей и связей до записи (FR-014, FR-031).
- **Транзакции:** серверной транзакции нет; массовые операции в `storage.ts` проверяют все цели до записи и откатываются при ошибке. Конфликт другой вкладки бросает `StorageConflictError`.
- **PII:** реальные персональные данные заказчиков не коммитятся; демоданные отделены от пользовательского ввода.

## 5. Аудит

Журнал хранится в `pb_audit_logs_v1` и пишется через `logAudit()`. Примеры действий: `created`, `updated`, `updated_registry_application`, `linked_expertise_to_task`, `generated_registry_application`, `blocked_task_close`, `status_auto_changed`, `tasks_unblocked`, `stage_activated`, `email_draft_downloaded`. Журнал используется для проверки пользовательских сценариев и ограничен 200 записями.

## 6. События и интеграции

Внешних сервисов нет. Импорт ЗЭПБ — локальная операция чтения Excel с отчётом о новых, обновлённых, дубликатах и ошибках. Письма не отправляются: формируются `mailto:`, копирование в буфер и черновик `.eml`. Экспорт DOCX/CSV/PDF/XLS и резервной копии выполняется в файлы на устройстве пользователя.

Локальный HTTP-контур: `POST /api/intake/recognize` принимает файл в `base64Data`, возвращает распознанный текст и не сохраняет его в хранилище CRM. История загрузки пишется в `pb_intake_history_v1` клиентским кодом. Диагностика готовности сервера — `GET /api/health` (без данных CRM).


## 7. Известные ограничения модели

- Все файлы и вложения хранятся как `dataUrl` в localStorage: лимит 2 МБ на файл не снимает общий лимит браузера.
- `localStorage` не транзакционен и не синхронизируется между пользователями и устройствами; синхронизация вкладок одного профиля не заменяет серверное хранилище.
- Запись может завершиться ошибкой из-за лимита браузера или конфликта вкладок: пользователь видит `StorageWriteError` / `StorageConflictError`, а массовая операция не оставляет частичные изменения.
- Сервер распознавания не является источником истины для данных CRM и не хранит загруженные файлы.
- Роли закрывают действия в UI и функциях хранилища, но не обеспечивают серверную изоляцию данных.
- Удалённые поля привязки ЗЭПБ к экспертизе (`linkedExpertiseId`, `linkedAt`, `linkedByUserId`) в старых записях localStorage игнорируются: интерфейс и операции с реестром их не используют.
- Создание организации из ЗЭПБ не создаёт `HazardObject`: ОПО добавляется отдельно через обычный сценарий карточки организации.
- Даты вида `YYYY-MM-DD` в сводной полосе организаций разбираются как локальная полночь; в карточках организаций остаётся прежний разбор через UTC — на границе «сегодня» возможно расхождение показателей.
- Прогресс и статусы проектов пересчитываются на клиенте при операциях с задачами; при большом объёме данных это линейный проход по задачам.
