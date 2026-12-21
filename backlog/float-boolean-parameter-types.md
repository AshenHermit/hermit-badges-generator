## Backlog Ready Spec

### Verdict
READY WITH RISKS

### Source
Brief / issue / roadmap item:
> ### новые типы параметров в manifest и редактор
> - [ ] тип float с возможностью отобразить как поле ввода и как ползунок (manifest можно указать min и max и step) ( для фронтенда использовать https://animate-ui.com/docs/primitives/radix-ui/slider)
> - [ ] тип boolean, с отображением во фронтенде как https://animate-ui.com/docs/primitives/radix-ui/switch
> ! не забыть про expressions

Related issues: GitHub CLI недоступен (`gh` в окружении не запускается); поиск по `backlog/` показал только `badge-manifest-version.md` и `codemirror-code-editor.md` — темы не совпадают. Duplicates и partial implementation в коде не найдены (grep по `float`, `boolean`, `step`, `slider` в `packages/profiles/src`, `backend/src`, `frontend/src` — только существующие `boolean` как служебные флаги, не как тип параметра).

Related code:
- `packages/profiles/src/types.ts` — `TemplateVariableType = 'string' | 'color' | 'integer' | 'select'`; `TemplateVariable` уже имеет `min?`, `max?`, но нет `step?` и нет `ui?` (режим отображения).
- `packages/profiles/src/define-profile.ts` — `TYPES` (строка 57), `parseVariable()` (строки 182–280): whitelist типов, валидация `min`/`max` только для `integer`, проверка дефолтов; `ProfileConfig.version` уже валидируется.
- `backend/src/templates/template-definition.ts` — `normalizeInteger()` (строки 95–110) и `normalizeColor()`; `normalizeFloat`/`normalizeBoolean` отсутствуют.
- `backend/src/templates/template-params.service.ts` — `resolve()` со switch по `type` (строки 39–51); обрабатывает строки запроса и дефолты, reject не-строковых raw-значений.
- `backend/src/templates/templates.controller.ts` — `toParameter()` (строки 9–22) прокидывает `min`, `max` и др. в API; нужно добавить `step`, `ui`.
- `frontend/src/types/template.ts` — `ParameterType = 'string' | 'color' | 'integer' | 'select'`; `TemplateParameter` не имеет `min`, `max`, `step`, `ui` (хотя backend уже отдаёт `min`/`max`).
- `frontend/src/components/parameter-field.tsx` — `{...}` выбор контрола по `parameter.type`: `select`, `color`, `Input` (number только для `integer`), есть expression Switch + CodeEditor (строки 44–113).
- `frontend/src/components/ui/switch.tsx` — текущий Switch на нативном `<button role="switch">`, НЕ animate-ui.
- `frontend/src/components/ui/tabs.tsx` — пример интеграции `import { Tabs as TabsPrimitive } from '@animate-ui/react/primitives/radix-ui'`; dependency `@animate-ui/react ^2.4.6` уже в `frontend/package.json`.
- `frontend/src/lib/params-evaluator.ts` — `evaluateExpression()` всегда возвращает `String(result)`; `evaluateParameters()` при ошибке expression делает fallback на literal и кладёт ошибку в `errors[name]`.
- `frontend/src/lib/api.ts` — `defaultValues()` (строки 34–53): для `select` берёт `default ?? options[0]`, для остальных `String(default)` / sample name / `""`.
- `frontend/src/lib/url-parser.ts` — `validateParsedLink()` (строки 40–79).merge'ит `shared.values`, дефолты и processor config; `_processor` уже сохраняет `expressionMode`/`expressions` в URL.
- `frontend/src/components/generator-panel.tsx` — `fieldProps(name)` (строки 120–135) прокидывает expression-mode props в каждый `ParameterField`; `evaluateParameters` вызывается на `{ ...generator.values, animation: generator.animation }`.
- Тесты: `packages/profiles/src/define-profile.test.ts`, `backend/src/templates/template-params.service.spec.ts`, `frontend/src/components/parameter-field.test.tsx`, `frontend/src/lib/params-evaluator.test.ts`, `frontend/src/lib/api.test.ts`, `frontend/src/lib/url-parser.test.ts` — все затрагиваются.

### User Outcome
Автор бейджа может объявлять в manifest числовые параметры с плавающей точкой (`float`, с `min`/`max`/`step` и выбором «поле ввода» или «ползунок») и логические параметры (`boolean`, переключатель). В редакторе оба типа редактируются нативными контролами, но по-прежнему могут быть переключены в expression-режим и вычислены из кода/datasources. Значения доезжают до backend, валидируются и попадают в сгенерированный badge URL без потери типа.

### Problem
Сейчас поддерживаются только `string`, `color`, `integer`, `select`. Дробные числа приходится моделировать как `string` (без валидации диапазона и шага), а булевы флаги — как `select` с двумя опциями. UI ползунка и переключателя нет; `min`/`max` backend отдаёт, но frontend-тип `TemplateParameter` их не описывает и `ParameterField` не использует. Expressions работают для всех типов через строковый fallback, но для новых типов поведение (особенно boolean) не зафиксировано.

### Scope
In:
- Добавить `float` и `boolean` в `TemplateVariableType` (packages) и `ParameterType` (frontend).
- Manifest (`defineProfile`) принимает для `float`: `min?`, `max?`, `step?` (числа, `Number.isFinite`, `step > 0`, `min <= max`); для `boolean`: `default` как `boolean` (или строка `'true'/'false'` — решение ниже), `min`/`max`/`step`/`options` запрещены.
- Manifest-опция `ui` (или эквивалент) для `float`: `'input' | 'slider'`; по умолчанию `'input'` (или `'slider'` при указанных `min`/`max` — решение ниже).
- Backend: `normalizeFloat()` (faces `Number`, finite, `min`/`max`, `step` по желанию) и `normalizeBoolean()` (строки `'true'/'false'`, регистронезависимо, пустая строка — только если есть дефолт), подключить в switch `TemplateParamsService.resolve()`.
- Backend API `GET /api/v1/templates/:id` отдаёт `step` и `ui` в `toParameter()` (и уже отдаваемые `min`/`max`).
- Frontend: `TemplateParameter` получает `min?`, `max?`, `step?`, `ui?`; `ParameterField` рендерит `float` как `<Input type="number">` или animate-ui Slider, `boolean` как animate-ui Switch (вместо 현재ющего button-based `ui/switch.tsx`, либо обновить обёртку под animate-ui).
- Expressions: каждый `ParameterField` сохраняет expression Switch + CodeEditor для `float`/`boolean`; `evaluateExpression` возвращает строку, которая затем нормализуется backend-ом (см. Risks). Expression для boolean может вернуть `true`/`false`/`1`/`0` — поведение фиксируется в acceptance criteria.
- Тесты на валидацию manifest, backend normalize, frontend render и expression flow.

Out:
- Изменение формата URL/протокола `_processor` (он уже хранит `expressionMode`/`expressions` как Record<string,string>).
- Изменение существующих типов `string`/`color`/`integer`/`select` и их текущей нормализации.
- Создание GitHub issue (CLI недоступен); spec остаётся локальным файлом.
- Миграция существующих манифестов под новые типы (новые типы опциональны).

### Proposed Implementation Direction
Likely files/modules:
- `packages/profiles/src/types.ts`, `packages/profiles/src/define-profile.ts`
- `backend/src/templates/template-definition.ts`, `template-params.service.ts`, `templates.controller.ts`
- `frontend/src/types/template.ts`, `frontend/src/components/parameter-field.tsx`, `frontend/src/components/ui/switch.tsx`, новый `frontend/src/components/ui/slider.tsx`
- `frontend/src/lib/api.ts`, `frontend/src/lib/params-evaluator.ts` (если нужна типизация expression-результата)
- Тесты: `define-profile.test.ts`, `template-params.service.spec.ts`, `parameter-field.test.tsx`, `params-evaluator.test.ts`, `api.test.ts`

Implementation notes:
- Animate UI slider/switch уже в зависимостях; docs: `https://animate-ui.com/docs/primitives/radix-ui/slider` и `.../switch`. Импорт: `import { Slider } from '@animate-ui/react/primitives/radix-ui'`,结构与 `Tabs` в `frontend/src/components/ui/tabs.tsx`. Каждая часть Slider принимает props Radix (`Root`, `Track`, `Range`, `Thumb`), Animate UI добавляет `transition`. Switch: `Switch.Root` + `Switch.Thumb`, `checked`/`onCheckedChange`.
- Пример из docs (apps): `Slider.Root defaultValue={[50]} max={100} step={1}`. Для контролируемого режима использовать `value={[Number(value)]}` и `onValueChange={([v]) => onChange(String(v))}`.
- `ParameterField` — клиентский компонент (уже `"use client"`); Slider из animate-ui тоже client-safe.
- Court expression values: `evaluateExpression` возвращает `String(result)`; backend `normalizeFloat` должен принимать строку вида `0.42`, `normalizeBoolean` — `'true'/'false'`, плюс, по желанию, `'1'/'0'`. TypeScript `boolean` default в манифесте нужно нормализовать к строке при отдаче в API (`default: String(variable.default)`), либо явно разрешить `boolean` в `TemplateParameter.default`.
- `ui` по умолчанию: safest — `'input'` при отсутствии `ui`, `'slider'` только если явно задано; это исключает неожиданный UI для уже существующих манифестов (новый тип всё равно новый).
Reuse existing code:
- Переиспользовать `normalizeInteger` как шаблон для `normalizeFloat`.
- Переиспользовать `Label` + expression Switch из `parameter-field.tsx` без изменений стоимости.
- Переиспользовать паттерн обёртки animate-ui из `frontend/src/components/ui/tabs.tsx`.

### Acceptance Criteria
- [ ] `defineProfile()` принимает `type: 'float'` с `min`, `max`, `step` и `type: 'boolean'` без ошибок.
- [ ] `defineProfile()` отклоняет `float` с `step <= 0`, нечисловыми `min`/`max`/`step`, `min > max`; отклоняет `boolean` с `options`, `min`, `max`, `step` или не-boolean default.
- [ ] `TemplateParamsService.resolve()` корректно нормализует `float` (в т.ч. дробные, отрицательные, boundary `min`/`max`) и `boolean` (`true`/`false`,大小写/Space вариации по решению), rejecting невалидные значения с понятной ошибкой `field: reason`.
- [ ] `GET /api/v1/templates/:id` возвращает для новых параметров `type`, `default`, `min`, `max`, `step`, `ui` (где применимо).
- [ ] Frontend `ParameterField` для `float` с `ui: 'input'` (>= без `ui`) рендерит `<input type="number">` с `step`/`min`/`max`; для `ui: 'slider'` — animate-ui Slider с одним thumb,那些 же атрибутами.
- [ ] Frontend `ParameterField` для `boolean` рендерит animate-ui Switch, `checked` соответствует значению, `onChange` получает `'true'`/`'false'`.
- [ ] Для `float` и `boolean` доступен expression Switch; включение заменяет контрол на CodeEditor, ошибка expression отображается, выключение возвращает последнее literal-значение (fallback как сейчас).
- [ ] Expression, возвращающий число/строку для `float` и `true`/`false`/`1`/`0` для `boolean`, проходит валидацию backend и попадает в URL генерации; невалидный результат показывает ошибку и не ломает страницу.
- [ ] `defaultValues()` в `frontend/src/lib/api.ts` создаёт корректные starter values для `float` (default или `min`/`0`) и `boolean` (default или `'false'`).
- [ ] `npm/pnpm test` и `check-types` в `frontend/`, `backend/`, `packages/profiles` проходят;新增ные unit-тесты покрывают все ветки.

### Validation
Automated:
- `pnpm --filter @badges/profiles test` (или `pnpm --filter @badges/profiles exec vitest run`) — validate manifest tests.
- `pnpm --filter backend test` — backend normalize + controller tests (уточнить точный script в `backend/package.json` при реализации).
- `pnpm --filter frontend test` — parameter-field / params-evaluator / api / url-parser tests.
- `pnpm --filter frontend check-types` — проверка `TemplateParameter` и animate-ui props.
Manual:
- Запустить `pnpm dev` (frontend :3001 + backend), открыть редактор, выбрать тестовый manifest с `float` (input и slider), `boolean`.
- Проверить переключение expression mode, ввод `datasources.value` / `1.5` / `true`, генерацию URL и картинки; убедиться, что backend не возвращает 400.
- Скопировать сгенерированный URL в поле импорта редактора — значения и processor config восстанавливаются.

### Risks And Dependencies
- **Нет GitHub CLI**: `gh issue list` недоступен, дубликаты проверены только поиском по файловой системе. Перед созданием issue нужно будет сделать это вручную на GitHub.
- **Формат значения boolean**: backend получает только строки query-параметров; frontend хранит `ParameterValues = Record<string,string>`. Нужно явно зафиксировать `'true'/'false'` как канонический вид (и решить, принимать ли `1`/`0`/`True`/`FALSE`).
- **Expression result typing**: `evaluateExpression` возвращает `string` через `String(result)`. Для float это ок, для boolean `'true'/'false'` ок, но `false` → `'false'`;需要注意 `null`/`undefined` → `''` (уже в коде) —这不 должен валидироваться как `false`.
- **Animate UI Switch vs текущий `frontend/src/components/ui/switch.tsx`**: текущий компонент — нативный button, не animate-ui. Требуется либо заменить его, либо добавить новый (`ui/animate-switch.tsx`) и использовать только в `ParameterField`, чтобы не сломать другие использования Switch (expression toggle).
- **Step validation**: Radix Slider округляет значение к шагу; backend должен либо применять ту же логику, либо явно отклонять значения не на сетке (иначе frontend/backend расходятся).
- **Рабочее дерево грязное**: в репозитории уже много uncommitted изменений (в т.ч. `version` в manifest). Спецификация assumes, что они будут закоммичены/учтены до реализации; merge-конфликты в `types.ts` / `define-profile.ts` возможны.

### Open Questions
- Должен ли `ui` быть обязательным для `float`, или Default `'input'` (предложение: Default `'input'`, `'slider'` только при явном `ui: 'slider'`)?
- Принимать ли для `boolean` значения `1`/`0` и регистронезависимые `True`/`False`, или только канонические `'true'`/`'false'`?
- Нужно ли требовать `step` для `float` в slider-режиме (иначе Radix default `1` — плохо для дробных)?
- Должен ли backend проверять кратность `step` для `float` (и как округлять), или достаточно `min`/`max` + finite?
- Заменять ли существующий `ui/switch.tsx` на animate-ui везде (expression toggle тоже станет анимированным) или только для `boolean`-полей?

### GitHub Issue Body
```markdown
## Добавить типы параметров `float` и `boolean` в manifest и редактор

Поддержать в manifest два новых типа параметров:
- `float` — дробное число, с `min`/`max`/`step` и режимом отображения `input` или `slider` (frontend: animate-ui Slider).
- `boolean` — логический флаг, frontend: animate-ui Switch.

Оба типа должны работать с expressions (expression Switch + CodeEditor уже есть в `ParameterField`).

### Acceptance criteria
- [ ] `defineProfile()` валидирует `float` (`min`/`max`/`step`, `step > 0`) и `boolean` (default, без `options`/`min`/`max`/`step`).
- [ ] Backend.normalize корректно обрабатывает оба типа и отдаёт метаданные в `GET /api/v1/templates/:id`.
- [ ] Frontend рендерит `float` как input/slider, `boolean` как switch; expression mode доступен для обоих.
- [ ] Expression-результаты проходят backend-валидацию и попадают в URL генерации.
- [ ] Тесты и `check-types` проходят.

Спецификация: `backlog/float-boolean-parameter-types.md`.
```
