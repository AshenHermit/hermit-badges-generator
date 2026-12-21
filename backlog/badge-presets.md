## Backlog Ready Spec

### Verdict
READY

### Source
Brief / issue / roadmap item:
> ### добавить пресеты
> - [ ] в манифесте добавить массив пресетов, это будут объекты с полями: name, slug, description, params.
>  Params это строка которая идет после знака? в ссылке /api/v1/generate?animation=idle&color=%2.
>  то есть та же ссылка что парсится в Parse URL модальном окне и открывает бейдж с настройками.
> - [ ] добавить на панель редактирования бейджа кнопку Presets, которая может открыть модальное окно с списком пресетов и через него можно загрузить пресет в панель.

Related issues: не найдено (`gh issue list --state all --limit 100` пустой вывод; поиск по `preset` в коде дал только `color-picker.tsx` preset colors и babel-пресеты в `pnpm-lock.yaml`).
Related code:
- `packages/profiles/src/types.ts` — `ProfileConfig` (`id`, `version`, `variables`, `resizeKernel?`, `animations?`, `captureSelector?`); поля `presets` нет.
- `packages/profiles/src/define-profile.ts` — `defineProfile()` → `validateConfig()`, `parseVersion()`, `ANIMATION_SLUG_PATTERN` (`/^[a-z0-9-]+$/`), ошибки `Invalid profile manifest: ...`.
- `packages/profiles/src/*/manifest.ts` — 6 манифестов (`mglaroute-badge`, `garrison-cat-badge`, `washing-machine-badge`, `crab-badge`, `dna-badge`, `berserk`), все через `defineProfile({...})`.
- `packages/profiles/src/index.ts` — `registry: Profile[]`, `profiles`, `getProfile(id)`, `renderProfile()`; реэкспорт типов.
- `backend/src/templates/profiles-registry.ts` — `toDefinition()` добавляет `assetDir` к `Profile`, остальные поля сохраняет.
- `backend/src/templates/templates.controller.ts` — `GET /api/v1/templates/:id` → `getParameters()` возвращает `{ id, version, animations?, parameters }`.
- `frontend/src/types/template.ts` — `TemplateMetadata` (`id`, `version?`, `parameters`, `animations?`).
- `frontend/src/lib/api.ts` — `listTemplates()`, `getTemplate(id)`.
- `frontend/src/lib/url-parser.ts` — `parseGenerateUrl()`, `validateParsedLink()` (обёртки над `@badges/badge-url`).
- `packages/badge-url/src/index.ts` — `parseGenerateUrl(raw)`, `ParsedBadgeLink`, `RESERVED = ['template','format','height','animation','_','_processor']`; принимает абсолютный URL и относительный `/api/v1/generate?...`.
- `frontend/src/components/parse-url-dialog.tsx` — эталон кастомного модального окна (`role="dialog"`, `aria-modal="true"`, Escape/backdrop, `X`, `Button`).
- `frontend/src/app/page.tsx` — `handleOpenParsed()` (строки 122–146): `validateParsedLink` → `pending`/`applyNonce`.
- `frontend/src/hooks/use-generator.ts` — `GeneratorApi.loadParsed(state)` батchem применляет `values`, `format`, `height`, `animation`, `processorConfig` и `appliedDraft`.
- `frontend/src/components/generator-panel.tsx` — панель редактирования: заголовок `template?.id`, `Tabs` (`Render`/`IFrame`), `Copy editor link`, поля параметров.
- Тесты: `packages/profiles/src/define-profile.test.ts`, `backend/src/templates/templates.controller.spec.ts`, `frontend/src/components/parse-url-dialog.test.tsx`, `frontend/src/components/generator-panel.test.tsx`, `frontend/src/hooks/use-generator.test.tsx`, `frontend/src/lib/url-parser.test.ts`.

### User Outcome
В манифесте каждого бейджа можно объявить именованные пресеты настроек. В панели редактирования кнопка `Presets` открывает список пресетов текущего бейджа; выбор пресета загружает его параметры в панель и обновляет превью так же, как открытие ссылки через `Parse URL`.

### Problem
Пресеты не существуют: повторяемые настройки бейджа приходится хранить и вставлять вручную через `Parse URL` или `?url=`.

### Scope
In:
- Опциональное поле `presets` в `ProfileConfig` и валидация в `defineProfile()`.
- Отдача `presets` в `GET /api/v1/templates/:id` и тип `TemplateMetadata.presets` во frontend.
- Новая кнопка `Presets` в `GeneratorPanel` и модальное окно со списком пресетов текущего шаблона.
- Загрузка выбранного пресета через существующий пайплайн `parseGenerateUrl` → `validateParsedLink` → `generator.loadParsed`.
- Юнит-тесты на валидацию манифеста, контроллер шаблонов, диалог и применение пресета.
- Минимум один демонстрационный пресет в `dna-badge/manifest.ts` (с `animation=idle`) для проверки end-to-end.

Out:
- Редактирование/создание/удаление пресетов из UI (только чтение из манифеста).
- Пресеты уровня приложения или общие для нескольких шаблонов; каждый пресет принадлежит одному манифесту.
- Серверный эндпоинт `/api/v1/presets`; пресеты приходят вместе с метаданными шаблона.
- Изменение формата `/api/v1/generate` или логики `parseGenerateUrl`/`validateParsedLink`.
- Сохранение пользовательских пресетов в `localStorage`.

Контракт `params` (решение по неоднозначности из запроса):
- `params` — строка query-параметров **без ведущего `?`**, например `"animation=idle&color=%2399C9CF"`.
- `template` в `params` допустим и игнорируется: при разборе пресета frontend собирает `/api/v1/generate?${preset.params}` и затем подставляет `template=<manifest.id>` вместо любого `template` из пресета (например, через `URLSearchParams.set('template', template.id)`), либо передаёт `parsed` напрямую в `validateParsedLink` с проверкой, что `parsed.template` равен `template.id`. Используется ровно тот же парсер, что и в `Parse URL`.
- Разрешены все параметры, которые принимает `parseGenerateUrl`: `template`, переменные шаблона, `animation`, `format`, `height`, `_processor`, `_` (cache-buster).
- `params` не должен начинаться с `?`, `/`, `http://`, `https://`, не должен содержать `#`, и должен содержать хотя бы один параметр; все ключи, кроме `template`, должны быть известны этому манифесту (базовые `variables` + `variables` всех `animations` + `format`, `height`, `animation`, `_processor`, `_`). Дубликаты ключей в `params` не допускаются (ограничение `parseGenerateUrl`).

### Proposed Implementation Direction
Likely files/modules:
- `packages/profiles/src/types.ts` — добавить `export interface ProfilePreset { name: string; slug: string; description: string; params: string; }` и `presets?: ProfilePreset[]` в `ProfileConfig`; реэкспортировать `ProfilePreset` из `packages/profiles/src/index.ts`.
- `packages/profiles/src/define-profile.ts` — `parsePresets(raw, baseVariableNames, animationVariableNames)` внутри `validateConfig()`: проверка массива, уникальности `slug` по `/^[a-z0-9-]+$/`, непустых `name`/`params`, строкового `description` (пустая строка допустима), допустимости ключей (кроме `template`, который игнорируется), отсутствия дубликатов ключей. Ошибки через `fail('presets[...] ...')`.
- `packages/profiles/src/dna-badge/manifest.ts` — добавить `presets: [...]` с демонстрационным пресетом (`slug: 'idle-glow'`, `description`, `params: 'animation=idle&color=...'`), не задевая существующие незакоммиченные правки `opacity`.
- `backend/src/templates/template-definition.ts` — реэкспорт `ProfilePreset` из `@badges/profiles`.
- `backend/src/templates/templates.controller.ts` — `toPreset()` и поле `presets: (definition.presets ?? []).map(toPreset)` в `getParameters()`.
- `frontend/src/types/template.ts` — `export interface Preset { name: string; slug: string; description: string; params: string; }`, `presets?: Preset[]` в `TemplateMetadata`.
- `frontend/src/components/presets-dialog.tsx` (новый) — по образцу `parse-url-dialog.tsx`: `role="dialog"`, `aria-modal="true"`, `aria-label="Presets"`, Escape/backdrop/`Close`, список пресетов (`name`, `slug`, `description`), кнопка загрузки на каждом пункте, пустое состояние «No presets available», отображение ошибок разбора.
- `frontend/src/components/generator-panel.tsx` — кнопка `Presets` (отключена, когда `!template`), состояние `presetsOpen`, рендер `PresetsDialog` с `presets={template?.presets ?? []}`.
- Тесты: `packages/profiles/src/define-profile.test.ts`, `backend/src/templates/templates.controller.spec.ts`, `frontend/src/components/presets-dialog.test.tsx` (новый), `frontend/src/components/generator-panel.test.tsx`.

Implementation notes:
- В `PresetsDialog` при выборе пресета: `const parsed = parseGenerateUrl(\`/api/v1/generate?${preset.params}\`)`; подменить `template` в `parsed` на `template.id` (игнорируя значение из пресета) и вызвать `validateParsedLink(parsed, template)`; при `parsed.errors.length` или `validated.errors.length` не применять и показать ошибки в диалоге; иначе вызвать `generator.loadParsed({ values: validated.values, format: parsed.format, height: parsed.height, animation: validated.animation, processorConfig: validated.processorConfig })` и закрыть диалог. Альтернатива: до разбора собрать URL через `URLSearchParams` с `set('template', template.id)` — арифметически эквивалентно, но не требует мутации `parsed`.
- `PresetsDialog` принимает `template: TemplateMetadata`, `generator: GeneratorApi` (или колбэк `onLoad: (preset) => string | null` для тестируемости без `useGenerator`), `open`, `onClose`.
- Порядок полей в `toPreset` ровно `{ name, slug, description, params }` — без утечки внутренних полей манифеста.
- `loadParsed` уже синхронизирует `appliedDraft`, поэтому дополнительного вызова `generator.apply()` не требуется; поведение совпадает с `Parse URL`.

Reuse existing code:
- `parseGenerateUrl` и `validateParsedLink` из `frontend/src/lib/url-parser.ts` (повторный парсер не писать).
- `GeneratorApi.loadParsed` из `frontend/src/hooks/use-generator.ts`.
- Паттерн модального окна из `frontend/src/components/parse-url-dialog.tsx` и UI-примитивы `Button`, `Label` из `frontend/src/components/ui/`.
- `ANIMATION_SLUG_PATTERN` / `fail()` из `define-profile.ts` для проверки `slug`.

### Acceptance Criteria
- [ ] `defineProfile()` принимает `presets` с полями `name`, `slug`, `description`, `params` и отклоняет невалидные определения (дубликат `slug`, пустые поля, ведущий `?`, дубликаты ключей, неизвестный ключ кроме `template`) с ошибкой `Invalid profile manifest: presets...`. `template` в `params` принимается и не вызывает ошибку.
- [ ] Пресет, содержащий `template=<другой шаблон>`, при загрузке применяется к текущему шаблону: `template` игнорируется, остальные параметры из `params` применяются.
- [ ] `GET /api/v1/templates/:id` возвращает `presets` массивом объектов `{ name, slug, description, params }` (пустой массив, если не объявлены).
- [ ] `TemplateMetadata` во frontend содержит `presets`.
- [ ] В `GeneratorPanel` есть кнопка `Presets`, открывающая модальное окно со списком пресетов текущего шаблона (`name`, `slug`, `description`); при отсутствии пресетов показывается пустое состояние.
- [ ] Выбор пресета загружает его в панель: `values`, `format`, `height`, `animation`, `processorConfig`; обновляются `previewUrl`/`linkUrl` и `iframeUrl`, `dirty === false`.
- [ ] Пресет с `animation=idle` (и любыми параметрами variables) применяется без ошибок; при невалидных `params` показывается ошибка, панель не изменяется.
- [ ] Закрытие по Escape, клику по фону и кнопке `Close` работает.
- [ ] `pnpm profiles:build`, `pnpm backend:test`, `pnpm frontend:test`, `pnpm frontend:check-types` проходят.

### Validation
Automated:
- `pnpm profiles:build`
- `pnpm --filter @badges/profiles test` (или `pnpm nx run profiles:test`, если таргет добавлен)
- `pnpm backend:test` (включая `templates.controller.spec.ts`)
- `pnpm frontend:test` (включая новый `presets-dialog.test.tsx` и `generator-panel.test.tsx`)
- `pnpm frontend:check-types`
Manual:
- Запустить `pnpm dev` (backend + profiles watch) и `pnpm frontend:dev`, открыть frontend.
- Выбрать `dna-badge`, нажать `Presets`, загрузить пресет с `animation=idle`: проверить, что слайдеры/цвета и анимация в панели обновились, превью и `generated-link` содержат параметры пресета.
- Проверить `curl -s http://localhost:3000/api/v1/templates/dna-badge` — в ответе есть `presets`.
- Проверить шаблон без пресетов: кнопка `Presets` открывает окно с пустым состоянием.

### Risks And Dependencies
- В рабочем дереве есть незакоммиченные правки `packages/profiles/src/dna-badge/manifest.ts`, `Badge.tsx`, `badge.css`, `scene.blend` и новые шрифты; при добавлении демонстрационного `presets` в `dna-badge/manifest.ts` нельзя перезаписать правку `opacity`.
- `params` не валидируется по значениям на этапе `defineProfile` (только по ключам); некорректные значения отбрасываются/вызывают ошибку уже в `validateParsedLink` при загрузке пресета, что показывает пользователю в диалоге.
- Presets привязаны к конкретному манифесту: смена `template` в панели требует обновления списка (список берётся из `selected` template).
- `backend` подхватывает новые поля манифеста только после `pnpm profiles:build` (или в WATCH-режиме).

### Open Questions
- Какие именно пресеты и с какими значениями добавить в готовые манифесты помимо демонстрационного `dna-badge`? Предположение: на первом этапе только один демонстрационный пресет, остальные манифесты получат `presets` по мере необходимости.

### GitHub Issue Body
```markdown
### добавить пресеты
- [ ] в манифесте добавить массив пресетов, это будут объекты с полями: name, slug, description, params.
 Params это строка которая идет после знака? в ссылке /api/v1/generate?animation=idle&color=%2.
 то есть та же ссылка что парсится в Parse URL модальном окне и открывает бейдж с настройками.
- [ ] добавить на панель редактирования бейджа кнопку Presets, которая может открыть модальное окно с списком пресетов и через него можно загрузить пресет в панель.
```
