# 04. Модель данных

**Версия:** 0.2  
**Статус:** Фактическая модель на ветке `test`

## 1. Обзор хранилищ

| Хранилище | Тип | Назначение |
|-----------|-----|------------|
| `localStorage` с префиксом `pb_` | Браузерное хранилище | Все доменные данные, настройки, аудит |
| Память React | `AppContext` | Рабочее состояние приложения |
| Файлы на устройстве | DOCX/CSV/PDF/XLS | Результаты экспорта |

Серверной БД, кэша и очереди нет.

## 2. ER-диаграмма (фактические связи)

```mermaid
erDiagram
    ORGANIZATION ||--o{ ORG_CONTACT : имеет
    ORGANIZATION ||--o{ HAZARD_OBJECT : содержит
    ORGANIZATION ||--o{ EXPERTISE : заказывает
    ORGANIZATION ||--o{ TASK : имеет
    TASK ||--o| EXPERTISE : expertiseId
    TASK ||--o{ TASK_OPO_LINK : связывает
    TASK_OPO_LINK }o--|| HAZARD_OBJECT : opoId
    EXPERTISE ||--o{ EXPERTISE_PARTICIPANT : participants
    NOMENCLATURE ||--o{ EXPERTISE : номер
    DOCX_TEMPLATE ||--o{ TASK : шаблон документа
    ORGANIZATION ||--o{ AUDIT_LOG : события
```

## 3. Ключевые сущности

| Сущность | Поля | Ограничения |
|----------|------|-------------|
| `Organization` | `id`, `name`, `shortName`, `inn`, `director`, `phone`, `responsiblePhone`, `email`, `additionalEmail`, `legalAddress` | ИНН — строка, ведущие нули сохраняются |
| `HazardObject` | `id`, `organizationId`, `name`, `regNumber`, `factoryNumber`, `hazardClass` | Связь с организацией по `organizationId` |
| `Expertise` | `id`, `organizationId`, `name`, `type`, `date`, `term`, `endDate`, `conclusionNumber`, `verdict`, `expertiseObject`, `objectPurpose`, `expertOrgInn`, `regionalOffice`, `attachedDocuments`, `participants` | Дополнительные поля используются заявлением в реестр |
| `ExpertiseParticipant` | `id`, `fullName`, `role`, `certificateType`, `certificateNumber` | Сертификат берётся от первого редактируемого участника |
| `Task` | `id`, `organizationId`, `title`, `taskType`, `status`, `expertiseId`, `opoLinks`, `checklist`, `attachments` | Для `expertiza_pb` закрытие зависит от полноты заявления |
| `TaskOpoLink` | `id`, `taskId`, `opoId`, `opoName`, `isManual` | Выбранное ОПО хранится первым в списке |
| `NomenclatureItem` | `id`, `index`, `prefix`, `docType`, `taskType`, `nextSequence` | Номер собирается только из полной пары `prefix` + `index` |
| `DocxTemplate` | `id`, `name`, `bodyTemplate`, `placeholders`, `scope`, `taskTypes` | Шаблон заявления строится динамически из 26 полей |
| `AuditLog` | `id`, `createdAt`, `userId`, `action`, `entityType`, `entityId`, `details` | Пишется через `logAudit()` |

## 4. Жизненный цикл данных

- **Источник истины:** localStorage конкретного браузера.
- **Согласованность:** в рамках одного SPA через `subscribeStorage()` и `refreshData()`.
- **Инициализация:** `initStorage()` заполняет пустое хранилище начальными данными.
- **Миграции:** версионированные ключи `pb_*`; старые записи сохраняются.
- **Удаление:** мягкое архивирование там, где предусмотрено; физическое удаление — только по явному действию.
- **PII:** реальные персональные данные заказчиков не коммитятся; демоданные отделены от пользовательского ввода.

## 5. Аудит

Примеры действий: `created`, `updated`, `updated_registry_application`, `linked_expertise_to_task`, `generated_registry_application`, `blocked_task_close`. Журнал хранится в `pb_audit_logs_v1` и используется для проверки пользовательских сценариев.

## 6. События и интеграции

Внешних событий и интеграций нет. Импорт ЗЭПБ — локальная операция чтения Excel с формированием отчёта, а не обмен с реестром.
