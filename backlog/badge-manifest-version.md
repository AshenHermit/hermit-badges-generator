## Backlog Ready Spec

### Verdict
READY WITH RISKS

### Source
Brief / issue / roadmap item:
> ### версия бейджа в manifest
> - [ ] сделать чтобы у бейджей в manifest было поле версии
> - [ ] сделать чтобы версия бейджа участвовала в ревалидации кеша генерации изображения в бэкенде

Related issues: не найдено (GitHub CLI в окружении недоступен; `backlog/codemirror-code-editor.md` — единственная существующая спецификация, тема не совпадает).
Related code:
- `packages/profiles/src/types.ts` — `ProfileConfig` (`id`, `variables`, `resizeKernel?`, `animations?`, `captureSelector?`); поля `version` нет.
- `packages/profiles/src/define-profile.ts` — `defineProfile()` валидирует конфиг через `validateConfig()`; ошибкиhave вид `Invalid profile manifest: ...`.
- `packages/profiles/src/*/manifest.ts` — 5 манифестов (`mglaroute-badge`, `garrison-cat-badge`, `washing-machine-badge`, `crab-badge`, `berserk`), все через `defineProfile({...})`.
- `backend/src/templates/profiles-registry.ts` — адаптер `Profile` → `TemplateDefinition`, версию не передаёт.
- `backend/src/templates/template-definition.ts` — `TemplateDefinition = Profile & { assetDir: string }`.
- `backend/src/generation/generation.service.ts` — `generateParsed()` строит ключ: `CacheKeyFactory.create(ENDPOINT, { template, format, height, animation, ...query.variables, _ds: fingerprint })` (строки 114–119).
- `backend/src/cache/cache-key.factory.ts` — SHA-256 над endpoint + отсортированными параметрами.
- `backend/src/templates/templates.controller.ts` — `GET /api/v1/templates/:id` отдаёт `{ id, animations?, parameters }`, версию не отдаёт.
- `frontend/src/types/template.ts` — `TemplateMetadata`; `frontend/src/lib/api.ts` — `getTemplate()`.
- `backend/src/generation/generation.service.spec.ts`, `backend/src/cache/cache.spec.ts`, `backend/src/templates/templates.controller.spec.ts`, `backend/test/generate.e2e-spec.ts` — существующие тесты.

### User Outcome
Каждый профиль бейджа явно объявляет версию. Повышение версии в манифесте инвалидирует закэшированные изображения этого бейджа в бэкенде без ручного отключения кеша (`CACHE_DISABLED`) и без изменения запроса клиентом.

### Problem
Ключ кеша генерации зависит только от параметров запроса, template id, формата, высоты, анимации и datasource fingerprint. Изменения кода или ассетов бейджа при тех же параметрах запроса не меняют ключ, поэтому старый PNG/WebP/GIF продолжает отдаваться из memory/Redis-кэша. `FRESH_TEMPLATE` — грубый глобальный bypass, а не версионирование конкретного бейджа.

### Scope
In:
- Добавить обязательное поле `version` в `ProfileConfig` и, через него, в `Profile`.
- Валидировать `version` в `defineProfile()` (вызов `validateConfig()`): строка формата `major.minor.patch`, например `1.0.0`, компоненты — nonnegative integer без leading zero (`^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$`).
- Заполнить `version: '1.0.0'` во всех 5 существующих манифестах.
- Передавать версию из профиля в `TemplateDefinition` через `profiles-registry.ts`.
- Включить версию в ключ кеша генерации как `_v: query.definition.version` рядом с `_ds`. Значение берётся изdefinition, полученного `parseGenerateParams()`; пользовательский ввод не участвует.
- Отдавать `version` в ответе `GET /api/v1/templates/:id` и добавить `version?: string` в `TemplateMetadata` фронтенда (необязательное поле для обратной совместимости).
- Обновить unit-тесты профилей и бэкенда, добавить e2e-проверку смены ключа при смене версии.
- Обновить README: описать поле `version` и его роль в инвалидации кеша.

Out:
- Автоматический bump версии по diff/CI — версию задаёт автор вручную.
- Инвалидацию браузерного/CDN-кеша (`ETag`, `Cache-Control`) — только серверный ключ генерации.
- Изменение публичного query API — версия не становится параметром запроса; клиент не может переопределить её через `_v` или `version`.
- Per-animation version — версия одна на бейдж.
- Хеширование исходников/ассетов вместо явной версии.

### Proposed Implementation Direction
Likely files/modules:
- `packages/profiles/src/types.ts`, `packages/profiles/src/define-profile.ts`, 5 × `packages/profiles/src/*/manifest.ts`, `packages/profiles/src/define-profile.test.ts`.
- `backend/src/templates/profiles-registry.ts`, `backend/src/templates/template-definition.ts`, `backend/src/templates/templates.controller.ts` и `.spec.ts`.
- `backend/src/generation/generation.service.ts` и `.spec.ts`; `backend/src/generation/query-parser.ts` менять не нужно: `GenerateParams.definition` уже несёт версию.
- `backend/src/cache/cache-key.factory.ts` — изменение сигнатуры не требуется; `backend/src/cache/cache.spec.ts`.
- `backend/test/generate.e2e-spec.ts`, `backend/test/helpers/create-app.ts` — если понадобится подмена версии в e2e.
- `frontend/src/types/template.ts`, `frontend/src/lib/api.ts`, `README.md`.

Implementation notes:
- `CacheKeyFactory.create()` сортирует ключи, поэтому позиция `_v` не важна; добавить его в объект параметров рядом с `_ds`.
- Брать версию строго из `query.definition.version`, а не из `rawQuery`, чтобы пользовательский ввод не влиял на ключ.
- Ошибка валидации: `Invalid profile manifest: version: ...`, в стиле существующих сообщений `define-profile.ts`.
- Для e2e-проверки проще подменить `manifests.get()` в unit-тесте `GenerationService` и сравнить ключи/вызовы `cache.get` при двух версиях; отдельный smoke e2e — опционально.
- Режимы `WATCH`/`FRESH_TEMPLATE` оставить как есть: они глобально обходят кеш и не заменяют версионирование.

Reuse existing code:
- `CacheKeyFactory.create()` и соглашение служебных полей `_ds`, `_processor`, `_` в ключе.
- Адаптер `Profile` → `TemplateDefinition` в `profiles-registry.ts`.
- `toParameter()`/`getParameters()` в `templates.controller.ts` как образец для включения нового поля.
- Стиль тестов `generation.service.spec.ts`: моки `CacheKeyFactory.create`, cache, `templateService`, `rendererRegistry`.

### Acceptance Criteria
- [ ] `ProfileConfig` содержит обязательное `version: string`; все 5 манифестов задают `version: '1.0.0'`.
- [ ] `defineProfile()` отклоняет невалидную версию (пустая, `1`, `1.2.3.4`, `01.2.3`, отрицательное число, не-строка) сообщением `Invalid profile manifest: version: ...`.
- [ ] `GET /api/v1/templates/:id` возвращает `version` для каждого бейджа.
- [ ] Ключ кеша генерации содержит `_v=<version>`; смена версии манифеста меняет ключ при тех же query-параметрах.
- [ ] Два запроса с одинаковыми параметрами и версией дают один ключ и попадают в существующую запись кэша.
- [ ] Пользовательские query-параметры `version`/`_v` не влияют на ключ и не принимаются как переменные бейджа (необъявлённые параметры уже отклоняются как unknown).
- [ ] `frontend/src/types/template.ts` знает о `version`; сборка фронтенда проходит.
- [ ] Unit-тесты бэкенда и профилей проходят; `pnpm nx run-many --target=test` (или эквивалент) зелёный.

### Validation
Automated:
- `pnpm --filter @badges/profiles test` — unit-тесты `define-profile.test.ts`.
- `pnpm --filter backend test` — `generation.service.spec.ts`, `cache.spec.ts`, `templates.controller.spec.ts`.
- `pnpm --filter backend test:e2e` — e2e generate/cache (при необходимости сузить до generation smoke).
- `pnpm --filter frontend test` и `pnpm --filter frontend build` — тип `TemplateMetadata`.
- Точные команды уточнить по `package.json`/`project.json` перед запуском.

Manual:
- Запустить `pnpm dev`, сгенерировать бейдж, изменить `version` в манифесте, пересобрать профили и повторить запрос: изображение должно перегенерироваться (cache miss, новый ключ), хотя query-параметры не менялись.
- Проверить `GET /api/v1/templates/<id>`: в ответе присутствует `version`.

### Risks And Dependencies
- Формат версии (semver-строка против целого числа) влияет на все манифесты и контракт API — решение нужно до начала работ.
- Обязательное поле — breaking change для внешних потребителей манифестов; в репозитории все манифесты внутренние, но стоит проверить `.d.ts` и документацию.
- В WATCH-режиме версия в бандле обновится только после `pnpm --filter @badges/profiles build`; ручная проверка должна это учитывать.
- Старые записи Redis без `_v` останутся до TTL; новые запросы пойдут по новому ключу — это ожидаемо.
- Datasource fingerprint `_ds` уже инвалидирует кеш при изменении внешних данных; версия решает только локальные изменения бейджа.

### Open Questions
- Формат `version`: строка `major.minor.patch` (`1.0.0`) или монотонное целое? Рекомендуется semver-строка для читаемости.
- Обязательность: сделать `version` обязательным во всех манифестах (рекомендуется) или опциональным с дефолтом `'0.0.0'`?
- Нужно ли отдавать версию в `GET /api/v1/templates/:id` или достаточно внутреннего ключа? Рекомендуется отдавать.
- Нужен ли e2e-тест с реальной пересборкой манифеста или достаточно unit-уровня с моком `manifests.get()`? Рекомендуется unit плюс один smoke e2e.

### GitHub Issue Body
Title: `badge manifest version drives image cache revalidation`

```markdown
## Goal
Add an explicit version to every badge manifest and make that version part of the backend image-generation cache key so bumping a badge version invalidates cached images without disabling the cache globally.

## Scope
- Add `version` to `ProfileConfig` and validate it in `defineProfile()`.
- Set `version: '1.0.0'` in all existing badge manifests.
- Propagate version through `profiles-registry.ts` → `TemplateDefinition`.
- Include `_v: definition.version` in the cache key built in `GenerationService.generateParsed()`.
- Expose `version` in `GET /api/v1/templates/:id` and `TemplateMetadata`.
- Update unit/e2e tests and README.

## Acceptance criteria
- [ ] Every manifest declares a valid version.
- [ ] Invalid versions are rejected at profile definition time.
- [ ] Cache key changes when manifest version changes, with identical query params.
- [ ] User query params cannot override the version.
- [ ] Template metadata includes version.
- [ ] Test suite passes.
```
