# 03. Архитектура системы

**Версия:** 0.3
**Статус:** Фактическая архитектура клиентского приложения, сверена 2026-12-05

## 1. Архитектурные принципы

1. **Явный владелец состояния:** общее состояние в `AppContext`, доменные функции — в `src/lib/`.
2. **Локальная эмуляция хранилища:** `storage.ts` инкапсулирует чтение/запись localStorage и аудит.
3. **Не выдумывать данные:** юридически значимые поля остаются пустыми до подтверждённого ввода.
4. **Сохранять связи по ID:** при изменении сущностей не теряются `organizationId`, `opoLinks`, `expertiseId`.
5. **Лёгкий старт:** тяжёлые разделы загружаются через `React.lazy`, библиотеки разбиты на chunks.

## 2. Контекст системы (C4 Level 1)

```mermaid
flowchart LR
    User["Пользователь CRM"] --> SPA["CRM-PB SPA\nReact + Vite"]
    SPA --> LS["localStorage\npb_*"]
    SPA --> DOCX["DOCX / CSV / PDF / XLS\nфайлы на устройстве"]
    User --> XLS["Выписка реестра ЗЭПБ\nExcel"]
    XLS --> SPA
```

Внешних систем и серверных сервисов на текущем этапе нет.

## 3. Контейнеры (C4 Level 2)

```mermaid
flowchart TB
    subgraph Browser["Браузер пользователя"]
        SPA["React SPA"]
        CTX["AppContext"]
        LIB["src/lib/*\nstorage, registry-application, docx-engine, export-*"]
        UI["src/components/*\nviews, dialogs, ui"]
        LS[("localStorage\npb_*")]
        SPA --> CTX --> UI
        CTX --> LIB --> LS
        UI --> LIB
    end
    Static["Статический хостинг / Vite dev server"] --> SPA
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
| Тесты | Vitest + Playwright | Vitest для доменной логики, браузерные сценарии для UI |

## 6. Компоненты и ответственность

| Компонент | Ответственность |
|-----------|------------------|
| `App.tsx` | Навигация по разделам, lazy-загрузка тяжёлых view |
| `AppContext.tsx` | Состояние, действия, уведомления, вызовы storage |
| `storage.ts` | CRUD, инициализация, миграции, аудит, ключи `pb_*` |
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

- Нет backend: быстрое прототипирование, но данные не синхронизируются между устройствами.
- localStorage не защищён серверной авторизацией: роли в UI — только ограничения интерфейса.
- DOCX генерируется на клиенте: нет серверной очереди и централизованных шаблонов.
- Task-level схема проекта read-only и строится на SVG/CSS без внешней graph-библиотеки: приоритет — обзор без риска случайного редактирования (ADR-0003).
- См. ADR в `07-adr/`.
