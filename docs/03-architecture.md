# 03. Архитектура системы

**Версия:** 0.4
**Статус:** Фактическая архитектура клиентской CRM с локальным серверным шлюзом, сверена 2026-12-09

## 1. Архитектурные принципы

1. **Явный владелец состояния:** общее состояние в `AppContext`, доменные функции — в `src/lib/`.
2. **Локальная эмуляция хранилища:** `storage.ts` инкапсулирует чтение/запись localStorage, аудит, массовые операции и обработку конфликтов вкладок.
3. **Не выдумывать данные:** юридически значимые поля остаются пустыми до подтверждённого ввода.
4. **Сохранять связи по ID:** при изменении сущностей не теряются `organizationId`, `opoLinks`, `expertiseId`.
5. **Лёгкий старт:** тяжёлые разделы загружаются через `React.lazy`, библиотеки разбиты на chunks.
6. **Локальность обработки файлов:** распознавание выполняется на локальном Express-шлюзе, без внешних API.
7. **Отказ без частичной записи:** массовые операции и восстановление бэкапа валидируются до записи.

## 2. Контекст системы (C4 Level 1)

```mermaid
flowchart LR
    User["Пользователь CRM"] --> SPA["CRM-PB SPA\nReact + Vite"]
    SPA --> LS["localStorage\npb_*"]
    SPA --> DOCX["DOCX / CSV / PDF / XLS\nфайлы на устройстве"]
    User --> XLS["Выписка реестра ЗЭПБ\nExcel"]
    XLS --> SPA
    SPA -->|"POST /api/intake/recognize"| API["Локальный Express\nserver.ts"]
    API --> OCR["Парсеры + Tesseract OCR"]
    API --> HEALTH["GET /api/health"]
```

Внешних сервисов в контуре распознавания нет. Серверный шлюз — локальный или доверенный внутренний компонент; при публикации наружу endpoint защищается `RECOGNIZE_AUTH_TOKEN` и reverse proxy с TLS.

## 3. Контейнеры (C4 Level 2)

```mermaid
flowchart TB
    subgraph Browser["Браузер пользователя"]
        SPA["React SPA"]
        CTX["AppContext"]
        LIB["src/lib/*\nstorage, reference-dictionaries, task-bulk,\nexpertise-bulk, spotlight-search, export-*"]
        UI["src/components/*\nviews, dialogs, Spotlight, bulk bars"]
        LS[("localStorage\npb_*")]
        SPA --> CTX --> UI
        CTX --> LIB --> LS
        UI --> LIB
    end
    subgraph Server["Локальный Node.js"]
        EXP["Express server.ts\nVite middleware в dev"]
        API["/api/health\n/api/intake/recognize"]
        OCR["PDF.js / парсеры / Tesseract"]
        DIST["dist/"]
        EXP --> API --> OCR
        EXP --> DIST
    end
    EXP --> SPA
    UI -->|"файл + base64Data"| API
```

## 4. Ключевой сценарий: заявление в реестр

```mermaid
sequenceDiagram
    actor U as Пользователь
    participant T as TaskDialog
    participant M as RegistryApplicationModal
    participant R as registry-application.ts
    participant C as AppContext
    participant S as storage.ts

    U->>T: Открыть задачу «Провести экспертизу»
    T->>M: Открыть заявление
    M->>R: buildRegistryApplicationValues()
    R-->>M: 26 значений + missing fields
    U->>M: Ввести недостающие данные вручную
    M->>R: buildRegistryExpertisePayload()
    M->>C: createOrUpdateOrg/Opo/Exp + один createOrUpdateTask
    C->>S: save* + logAudit()
    U->>M: Скачать заявление
    M->>R: buildRegistryApplicationTemplate()
    M->>R: generateDocxBlob() → download
```

### 4.1 Read-only схема проекта

Карточка проекта передаёт `Project` и задачи проекта в `ProjectWorkflowMap`; компонент вызывает `buildProjectWorkflow()` и `calculateProjectProgress()`. Граф не мутирует данные: этапы задают порядок групп, задачи — узлы, `Project.dependencies` — дуги, а `Task.status === 'waiting'` помечает целевую задачу и дугу как ожидающую. На desktop схема рисуется абсолютно позиционированными карточками и SVG-путями в горизонтально прокручиваемом canvas; на мобильных — вертикальным стеком. Переключатель «Схема / Список» оставляет существующий список как редактор этапов. Подробности — в ADR-0003.

### 4.2 Локальное распознавание документа

```mermaid
sequenceDiagram
    actor U as Пользователь
    participant V as DocumentIntakeView
    participant A as server.ts /api/intake/recognize
    participant P as Парсеры PDF/DOCX/XLSX
    participant O as Tesseract OCR

    U->>V: Выбрать файл
    V->>A: fileName, mimeType, base64Data, extractedText?
    A->>A: Проверить токен, rate limit, лимиты
    A->>P: Извлечь текстовый слой
    alt Скан/изображение и модели есть
        A->>O: Распознать страницы
        O-->>A: Текст по страницам
    else Модели отсутствуют
        A-->>V: 503 OCR_DATA_MISSING
    end
    A-->>V: recognized + extractedTextPreview + warnings
```

Сервер не сохраняет файлы и не пишет данные CRM: результат возвращается в ответе и используется в клиентском сценарии заполнения.

### 4.3 Согласованность localStorage

`subscribeStorage()` реагирует как на внутренние изменения, так и на событие браузера `storage`, поэтому вкладки одного профиля видят обновления. Массовые операции в `storage.ts` проверяют все целевые ID до записи и откатываются при ошибке; конфликтующая запись из другой вкладки бросает `StorageConflictError`. Восстановление бэкапа проходит валидацию конверта, типов коллекций, обязательных полей и связей до вызова `applyBackupData()`.

## 5. Технологический стек

| Слой | Выбор | Обоснование |
|------|-------|-------------|
| Фронтенд | React 19, TypeScript | Основной код репозитория |
| Сборка | Vite 6 | Dev-сервер и production build |
| Стили | Tailwind CSS 4, `@tailwindcss/vite` | Дизайн-токены в `src/index.css` |
| Шрифт | Manrope Variable | Корпоративный вид |
| UI primitives | Radix UI, Lucide React | Доступность и иконки |
| Графики / таблицы | Recharts, XLSX | Отчёты и экспорт |
| Файлы | jsPDF, jsPDF-AutoTable, JSZip, DOCX engine | Генерация документов |
| Пакетный менеджер | Bun | `bun.lock` — единственный lockfile |
| Сервер | Express + Vite middleware | Dev-сервер и раздача `dist/`, локальный API |
| Распознавание | PDF.js, `@napi-rs/canvas`, Tesseract.js | Локальный парсинг и OCR без внешних API |
| Сборка сервера | esbuild | `server.ts` → `server.js`, артефакт не коммитится |
| Тесты | Vitest + headless Chrome/CDP | Vitest для доменной логики и HTTP API, CDP для UI |

## 6. Компоненты и ответственность

| Компонент | Ответственность |
|-----------|------------------|
| `App.tsx` | Навигация по разделам, lazy-загрузка тяжёлых view |
| `AppContext.tsx` | Состояние, действия, уведомления, вызовы storage и API |
| `storage.ts` | CRUD, инициализация, миграции, аудит, массовые операции, конфликты вкладок, ключи `pb_*` |
| `server.ts` | Express-шлюз: `/api/health`, `/api/intake/recognize`, раздача `dist/` |
| `backup.ts` | Экспорт/импорт JSON с валидацией содержимого до записи |
| `reference-dictionaries.ts` | seed-словари, нормализация, автоправила для ОПО |
| `task-bulk.ts` / `expertise-bulk.ts` | Выбор строк и подготовка массовых операций |
| `spotlight-search.ts` | Балансировка результатов быстрого поиска по 4 категориям |
| `registry-application.ts` | 26 полей, маппинг, валидация, DOCX-шаблон, связи ОПО |
| `RegistryApplicationModal.tsx` | Форма заявления, ручной ввод, сохранение и скачивание |
| `docx-engine.ts` | Подстановка плейсхолдеров и генерация DOCX |
| `zepb-import.ts` | Разбор выписки реестра и отчёт об импорте |
| `task-progress.ts` | Единый расчёт прогресса чек-листа: `total`, `completed`, `percent`, `allDone` |
| `project-management.ts` | Доменные расчёты проектов: прогресс, статусы, сроки, этапы |
| `project-workflow.ts` | Построение task-level графа проекта из этапов и зависимостей |
| `ProjectWorkflowMap.tsx` | Read-only визуализация графа: desktop-canvas, mobile-stack, переходы в задачу |
| `TaskDetailPanel.tsx` | Модальная progress-карточка задачи с текущим статусом, приоритетом, командой и действиями |
| `SubTaskChecklist.tsx` | Таймлайн подзадач, прогресс-пилюля, фильтры и действия чек-листа |
| `ui-config.ts` | Конфигурация разделов, ролей и таблиц |

## 7. Решения и компромиссы

- Данные CRM остаются в localStorage: быстрое прототипирование, но нет синхронизации между устройствами и пользователями.
- Серверный шлюз сделан только для распознавания документов: файлы и персональные данные не уходят во внешние API (ADR-0004).
- localStorage не защищён серверной авторизацией CRM: роли в UI — только ограничения интерфейса. Bearer-токен защищает лишь `/api/intake/recognize`.
- DOCX генерируется на клиенте: нет серверной очереди и централизованных шаблонов.
- Task-level схема проекта read-only и строится на SVG/CSS без внешней graph-библиотеки: приоритет — обзор без риска случайного редактирования (ADR-0003).
- Массовые операции и восстановление бэкапа проверяются до записи: отказ без частично сохранённых данных.
- См. ADR в `07-adr/`.
