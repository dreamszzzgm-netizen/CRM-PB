# 05. API-контракт

**Версия:** 0.3\
**Статус:** Актуально для ветки `test`, 2026-12-09

## 1. Общие правила

Проект содержит два контура:

1. **Локальный HTTP API** Express-сервера `server.ts` — только распознавание документов и диагностика. Он не хранит данные CRM.
2. **Внутренние контракты клиента** — функции `src/lib/storage.ts`, `AppContext` и доменных модулей.

Формат дат внутри модели: ISO `YYYY-MM-DD`; для показа — `DD.MM.YYYY`. ИНН и регистрационные номера — строки, ведущие нули сохраняются. Ошибки HTTP возвращаются JSON `{ code?, error }`; пользовательские ошибки клиентских операций — через `addToast()`.

## 2. `GET /api/health`

Ответ (`Cache-Control: no-store`):

```json
{
  "ok": true,
  "recognitionConfigured": true,
  "recognitionEngine": "local",
  "ocrLanguages": ["rus", "eng"],
  "ocrReady": false,
  "ocrDataDir": "/path/to/tesseract-data",
  "authRequired": false,
  "externalServicesUsed": false,
  "supportedFormats": ["pdf", "docx", "xlsx", "xls", "jpg", "jpeg", "png", "webp"],
  "upcomingConnectors": ["zip_archives", "external_api"],
  "limits": { "maxFileBytes": 20971520, "maxPdfPages": 100, "maxOcrPages": 8 }
}
```

`ocrReady: false` означает отсутствие языковых моделей, а не неработоспособность сервера. Текстовые форматы продолжают обрабатываться.

## 3. `POST /api/intake/recognize`

Авторизация: если задан `RECOGNIZE_AUTH_TOKEN`, требуется заголовок `Authorization: Bearer <токен>`. При пустом значении авторизация отключена — endpoint пригоден только для локальной/доверенной сети.

Тело запроса:

```ts
interface RecognizeRequest {
  fileName: string;
  mimeType?: string;
  base64Data?: string;   // обязательно, если нет extractedText
  extractedText?: string; // уже извлечённый клиентом текст
}
```

Поддерживаемые расширения: `pdf`, `docx`, `xlsx`, `xls`, `jpg`, `jpeg`, `png`, `webp`. ZIP отклоняется кодом `ARCHIVE_STAGE_2`: пакетная обработка архивов запланирована отдельно.

Успешный ответ:

```ts
interface RecognizeResponse {
  fileName: string;
  format: string;          // PDF, DOCX, XLSX ...
  parser: 'local-ocr' | 'local-text';
  truncated: boolean;
  warnings: string[];
  extractedTextPreview: string; // до 4000 символов
  recognized: {
    // структурированные поля, заполненные локальным распознаванием
  };
}
```

Сервер не сохраняет файл и не пишет данные CRM. Клиент сам решает, какие распознанные значения подставить в формы.

### 3.1 Ошибки

| Статус | Код | Условие |
|--------|-----|---------|
| 400 | `ARCHIVE_STAGE_2` | ZIP-архив или неподдерживаемый формат |
| 400 | `INVALID_JSON` | Некорректный JSON в теле запроса |
| 400 | — | Отсутствуют данные файла, некорректное тело |
| 401 | `UNAUTHORIZED` | Неверный или отсутствующий Bearer-токен |
| 413 | `PAYLOAD_TOO_LARGE` | Превышен лимит тела/файла/распакованного объёма |
| 422 | — | На изображении не найден читаемый текст |
| 429 | `RATE_LIMITED` | Превышен лимит частоты; заголовок `Retry-After` |
| 503 | `OCR_DATA_MISSING` | Нет моделей `rus/eng.traineddata`; заголовок `Retry-After: 5` |
| 504 | `RECOGNITION_TIMEOUT` | Превышено время обработки |
| 500 | — | Внутренняя ошибка распознавания |

### 3.2 Лимиты по умолчанию

| Параметр | Значение |
|----------|----------|
| Файл | 20 МБ |
| Извлечённый текст | 180 000 символов |
| PDF | 100 страниц, до 8 страниц OCR |
| DOCX | 64 XML-файла, 20 МБ распакованного объёма |
| Таблицы | 20 листов, 2500 строк, 60 колонок, 30 МБ распакованного объёма |
| Очередь | 2 параллельные задачи, длина очереди 8 |
| Rate limit | 30 запросов в минуту с IP |
| Таймаут | 45 секунд |

Значения переопределяются опциями `createApp()` в `server.ts` и тестируются в `server.test.ts`.

## 4. Внутренние контракты `AppContext`

| Действие | Вход | Возврат | Эффект |
|----------|------|---------|--------|
| `createOrUpdateOrg` | `Partial<Organization> & { name, inn }` | `Organization` | Сохранение организации и аудит |
| `createOrUpdateOpo` | `Partial<HazardObject> & { organizationId, name }` | `HazardObject` | Сохранение ОПО |
| `createOrUpdateExp` | `Partial<Expertise> & { organizationId, name }` | `Expertise` | Сохранение экспертизы |
| `createOrUpdateTask` | `Partial<Task> & { title, organizationId }` | `Task \| null` | `null` при заблокированном закрытии |
| `updateReferenceDictionaries` | `CrmReferenceDictionaries`, опционально заголовок тоста | `CrmReferenceDictionaries` | Нормализация, запись, аудит; недоступно `viewer` |
| `addReferenceDictionaryItem` | ключ словаря, значение, опции для ОПО | `{ dictionaries, added, value }` | Дедупликация и обновление правил автозаполнения |
| `addToast` | `{ type, title, message? }` | `void` | Уведомление в UI |

Массовые операции доступны как функции `storage.ts`: `bulkUpdateTasksStatus`, `bulkUpdateTasksAssignee`, `bulkDeleteTasks`, `bulkUpdateExpertisesStatus`, `bulkDeleteExpertisesAndRegistry`. Все они проверяют права, отсекают нецелевые ID и откатываются при ошибке записи.

## 5. Контракт заявления в реестр

```ts
interface RegistryApplicationInput {
  task?: Partial<Task>;
  expertise?: Partial<Expertise>;
  organization?: Partial<Organization>;
  opo?: Partial<HazardObject>;
  participants?: ExpertiseParticipant[];
  nomenclature?: NomenclatureItem;
}

type RegistryApplicationValues = Record<RegistryApplicationFieldKey, string>;
```

Функции:

- `buildRegistryApplicationValues(input)` — собирает 26 значений;
- `getMissingRegistryApplicationFields(values)` — возвращает незаполненные поля;
- `canCloseExpertiseTask(values)` — разрешение закрытия задачи;
- `buildRegistryExpertisePayload(...)` — создаёт карточку экспертизы из ручного ввода;
- `upsertPrimaryOpoLink(...)` — делает выбранное ОПО первой связью задачи;
- `buildRegistryApplicationTemplate()` — DOCX-шаблон с плейсхолдерами.

## 6. Резервная копия и ошибки хранения

`createBackup()` / `serializeBackup()` формируют конверт:

```json
{
  "app": "crm-pb",
  "schemaVersion": 1,
  "exportedAt": "2026-12-09T00:00:00.000Z",
  "data": { "pb_users_v1": [], "pb_reference_dictionaries_v1": {} }
}
```

`restoreBackup()` проверяет версию схемы, структуру, обязательные поля коллекций и ссылки до записи. Неизвестные ключи и значение `null` не записываются. Ошибки записи localStorage бросают `StorageWriteError`, конфликт вкладок — `StorageConflictError`.

## 7. Ограничения

- HTTP API не является полноценным backend CRM: нет аутентификации пользователей, серверного хранения, CORS-конфигурации для внешних клиентов и версионирования контракта.
- Токен защищает только распознавание; клиентские роли не переносятся на сервер.
- ZIP и внешние API-коннекторы находятся в списке `upcomingConnectors` и не реализованы.
- При появлении полноценного backend этот документ должен быть заменён отдельным OpenAPI-контрактом.
