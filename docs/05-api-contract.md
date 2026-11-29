# 05. API-контракт

**Версия:** 0.2  
**Статус:** Внешнего API нет; описаны внутренние контракты модулей

## 1. Общие правила

В репозитории нет серверного приложения, REST/gRPC-эндпоинтов и OpenAPI-спецификации. Все операции выполняются в браузере через внутренние функции `src/lib/storage.ts` и действия `AppContext`.

- Формат дат внутри модели: ISO `YYYY-MM-DD`; для документа форматируется в `DD.MM.YYYY`.
- ИНН и регистрационные номера — строки.
- Ошибки пользователю показываются через `addToast()`, а не через HTTP-коды.
- Идемпотентность обеспечивается обновлением по `id` в CRUD-функциях.

## 2. Внутренние контракты `AppContext`

| Действие | Вход | Возврат | Эффект |
|----------|------|---------|--------|
| `createOrUpdateOrg` | `Partial<Organization> & { name, inn }` | `Organization` | Сохранение организации и аудит |
| `createOrUpdateOpo` | `Partial<HazardObject> & { organizationId, name }` | `HazardObject` | Сохранение ОПО |
| `createOrUpdateExp` | `Partial<Expertise> & { organizationId, name }` | `Expertise` | Сохранение экспертизы |
| `createOrUpdateTask` | `Partial<Task> & { title, organizationId }` | `Task \| null` | Сохранение задачи; `null` при заблокированном закрытии |
| `addToast` | `{ type, title, message? }` | `void` | Уведомление в UI |

## 3. Контракт заявления в реестр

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

## 4. Формат «ошибки»

```json
{
  "type": "error",
  "title": "Связь с задачей не сохранена",
  "message": "Проверьте статус и данные задачи"
}
```

Для незаполненных полей используется отдельный визуальный отчёт со списком:
`{ section, label, key, source }`.

## 5. Ограничения

- Нет rate limit, CORS, таймаутов и версионирования — внешний API отсутствует.
- Если появится backend, этот документ должен быть заменён полноценным OpenAPI-контрактом, а внутренние функции останутся клиентской прослойкой.
