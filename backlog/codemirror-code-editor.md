## Backlog Ready Spec

### Verdict
READY

### Source
Brief / issue / roadmap item:
> ### codemirror code editor
> - [ ] в frontend для params processor code блока и expressions встроить codemirror code editor с автозаполнением - @uiw/react-codemirror @codemirror/autocomplete @codemirror/lang-javascript

Related issues: не найдено (GitHub CLI недоступен в окружении; в `backlog/` спецификаций нет).
Related code:
- `frontend/src/components/params-processor-panel.tsx` — `<Textarea id="processor-code">` для JS-кода процессора.
- `frontend/src/components/parameter-field.tsx` — `<Textarea id={inputId}>` для expression параметра.
- `frontend/src/components/generator-panel.tsx` — отдельный inline `<Textarea id="animation-expression">` для expression анимации (не использует `ParameterField`).
- `frontend/src/lib/params-evaluator.ts` — `declareNames(code)` извлекает `let|const|var` имена; `runCode` получает `datasources`; `evaluateExpression` получает переменные кода и `datasources`.
- `frontend/src/lib/processor-config.ts` — сериализация/десериализация `ProcessorConfig` (`code`, `expressionMode`, `expressions`) в `_processor`; лимиты: code ≤ 8 КБ, expression ≤ 2 КБ.
- `frontend/src/components/params-processor-panel.test.tsx`, `frontend/src/components/parameter-field.test.tsx` — тесты текущих textarea.
- `frontend/package.json`, `frontend/vitest.config.ts`, `frontend/vitest.setup.ts` — зависимости и jsdom-окружение тестов.

### User Outcome
Пользователь редактирует код params processor и expressions параметров/анимации в полноценном редакторе кода CodeMirror: с подсветкой JS-синтаксиса и автодополнением имён переменных. Введённые значения ведут себя как раньше: сразу сохраняются в `ProcessorConfig`, попадают в `_processor` URL после Apply и валидируются backend без изменений.

### Problem
Сейчас код и expressions редактируются простыми `<Textarea>` без подсветки синтаксиса и подсказок. Пользователь должен помнить имена переменных, объявленных в code-блоке, и имя `datasources`.

### Scope
In:
- Установить в `frontend` зависимости `@uiw/react-codemirror`, `@codemirror/autocomplete`, `@codemirror/lang-javascript`.
- Создать переиспользуемый клиентский компонент редактора кода (например, `frontend/src/components/code-editor.tsx`) на базе `@uiw/react-codemirror` с расширением `javascript()` из `@codemirror/lang-javascript`.
- Включить автодополнение (`autocompletion`) из `@codemirror/autocomplete`.
- Заменить textarea в трёх местах:
  1. `ParamsProcessorPanel`: поле `processor-code` (code-блок).
  2. `ParameterField`: expression-режим параметра (включая параметры шаблона и анимации, т.к. оба используют `ParameterField`).
  3. `GeneratorPanel`: inline expression анимации `animation-expression`.
- Автодополнение code-блока: `datasources` + все имена, объявленные в текущем `config.code` через `let`/`const`/`var` (переиспользовать `declareNames` из `@/lib/params-evaluator`, обновлять по мере ввода).
- Автодополнение expression-полей: `datasources` + все имена из текущего `config.code` (`declareNames(config.code)`), обновлять при изменении code.
- Сохранить текущие контракты: контролируемое значение, вызов `onChange` на каждое изменение текста, placeholder, отображение ошибки с `role="alert"`, `aria-invalid`, доступное имя поля (label/aria-label), пустое значение.
- Сохранить визуальное соответствие тёмной glass-панели (фон/рамка/шрифт) и высоту, достаточную для многострочного кода (code-блок ≥ текущего `min-h-32`).

Out:
- Изменение backend-исполнителя, sandbox, лимитов или формата `_processor`.
- Автодополнение свойств DOM/SVG (`root`, `getElementsByTagName`) и сигнатур методов — только имена верхнего уровня (`datasources` и объявленные переменные).
- Диагностика синтаксиса/линтер, автоформатирование, темы редактора, горячие клавиши сверх встроенных.
- Изменение других полей и логики вычисления выражений.

### Proposed Implementation Direction
Likely files/modules:
- `frontend/package.json`, `pnpm-lock.yaml` — новые зависимости.
- `frontend/src/components/code-editor.tsx` (новый) — обёртка над `@uiw/react-codemirror`: props `value`, `onChange(value: string)`, `placeholder?`, `ariaLabel`/`ariaLabelledBy`, `invalid?`, `className?`, `completions: string[]`; `"use client"`.
- `frontend/src/lib/code-editor.ts` (новый, опционально) — фабрика расширений/источник автодополнения, чтобы не дублировать логику между полями.
- `frontend/src/components/params-processor-panel.tsx` — замена `Textarea` для `processor-code`.
- `frontend/src/components/parameter-field.tsx` — замена `Textarea` в expression-ветке.
- `frontend/src/components/generator-panel.tsx` — замена inline `Textarea` анимации; передать `declareNames(config.code)` в expression-редакторы.
- `frontend/src/components/params-processor-panel.test.tsx`, `frontend/src/components/parameter-field.test.tsx`, при необходимости `frontend/src/components/generator-panel.test.tsx` (новый) и тест `code-editor.test.tsx`.

Implementation notes:
- Установка: `pnpm --filter frontend add @uiw/react-codemirror @codemirror/autocomplete @codemirror/lang-javascript`.
- Источник автодополнения: `autocompletion({ override: [completionSource] })`, где `completionSource(context)` возвращает `{ from, options }`; `from = context.matchBefore(/[A-Za-z_$][\w$]*/)?.from ?? context.pos` (или `context.pos` при явном вызове Ctrl+Space), `options = unique(completions).map(label => ({ label, type: "variable" }))`. Список замыкается на актуальные `completions`; при изменении `completions` расширения пересоздаются через `useMemo`, чтобы подсказки не устаревали.
- В code-блоке `completions = ["datasources", ...declareNames(value)]`; в expression-полях `completions = ["datasources", ...declareNames(config.code)]`.
- Не пересоздавать редактор и не терять позицию курсора при каждом вводе: стабильные `key`/props, контролируемое `value` без ремоунта; внешние обновления `value` (переключение шаблона/URL) отражаются в редакторе.
- Ошибки и `aria-invalid` остаются на существующих местах; для доступного имени редактора передать `aria-label`/`aria-labelledby` на contenteditable-область (например, через `EditorView.contentAttributes`), сохранив текущие имена (`processor-code`, `param-${name}`, `animation expression`).
- Не менять `lib/params-evaluator.ts` и `lib/processor-config.ts` по существу; `declareNames` уже экспортирован.

Reuse existing code:
- `declareNames` из `frontend/src/lib/params-evaluator.ts` для списка переменных.
- `ProcessorConfig` из `frontend/src/types/params-processor.ts` и `fieldProps` в `GeneratorPanel` для проброса expression-значений.
- `Textarea` в `params-processor-panel.tsx` и `parameter-field.tsx` заменяется только в целевых ветках.

### Acceptance Criteria
- [ ] В `frontend/package.json` присутствуют `@uiw/react-codemirror`, `@codemirror/autocomplete`, `@codemirror/lang-javascript`.
- [ ] Code-блок params processor рендерится через CodeMirror (не `<textarea>`), поддерживает ввод, placeholder, ошибку `errors.__code__`, и вызывает `onConfigChange({ ...config, code })` на изменение.
- [ ] Expression параметра в `ParameterField` (при `expressionMode=true`) и expression анимации в `GeneratorPanel` рендерятся через CodeMirror и вызывают соответствующий `onExpressionChange`/обновление `config.expressions`.
- [ ] В code-блоке автодополнение предлагает `datasources` и имена, объявленные в текущем коде (`let`/`const`/`var`), включая только что добавленные.
- [ ] В expression-полях автодополнение предлагает `datasources` и имена из `config.code`; список обновляется после изменения code-блока.
- [ ] Автодополнение вызывается вручную (Ctrl+Space) и появляется при вводе; выбор подсказки вставляет её в текст.
- [ ] Ввод текста в редакторах не сбрасывает курсор/фокус и не теряет символы; переключение expression-режима сохраняет ранее введённое выражение.
- [ ] Ошибки expression/code по-прежнему отображаются с `role="alert"`; поля имеют доступное имя.
- [ ] Существующие сценарии `use-generator`/`processor-config` (сериализация `_processor`, лимиты, Apply) не изменились.

### Validation
Automated:
- `pnpm --filter frontend check-types`
- `pnpm --filter frontend lint`
- `pnpm --filter frontend test`
- `pnpm --filter frontend build`

Manual:
- Запустить `pnpm --filter frontend dev`, открыть генератор, выбрать шаблон.
- В code-блоке ввести `let indicatorColor = "red";` → Ctrl+Space показывает `datasources`, `indicatorColor`; в expression параметра/анимации Ctrl+Space показывает `datasources`, `indicatorColor`.
- Изменить code (добавить/переименовать переменную) → список подсказок в expression обновился.
- Ввести expression с ошибкой → ошибка отображается; нажать Apply → URL содержит `_processor`, backend генерирует бейдж.
- Проверить тёмную тему/рамку/высоту редакторов и отсутствие горизонтального переполнения панели.

### Risks And Dependencies
- CodeMirror требует DOM API (`Range`, `getClientRects`), отсутствующих в jsdom: существующие тесты, делающие `fireEvent.change` на textarea, нужно адаптировать (мок `CodeEditor` на textarea в компонентных тестах либо `@testing-library/user-event` + полифилы в `vitest.setup.ts`); добавить отдельный тест автодополнения/`onChange`.
- `@uiw/react-codemirror` — клиентский компонент; при проблемах SSR в Next использовать динамический импорт с `ssr: false` внутри клиентского компонента.
- Рост клиентского бандла frontend за счёт CodeMirror.
- Поведение автодополнения в jsdom может отличаться; основной тест — на фабрику completion source (юнит) плюс smoke-тест рендера.

### Open Questions
- Нет блокирующих вопросов.

### GitHub Issue Body
```markdown
### codemirror code editor

В frontend для params processor code-блока и expressions встроить CodeMirror editor с автозаполнением.

Зависимости: `@uiw/react-codemirror`, `@codemirror/autocomplete`, `@codemirror/lang-javascript`.

Заменить `<Textarea>` на CodeMirror:
- `frontend/src/components/params-processor-panel.tsx` — code-блок (`processor-code`);
- `frontend/src/components/parameter-field.tsx` — expression параметра;
- `frontend/src/components/generator-panel.tsx` — expression анимации (`animation-expression`).

Автодополнение:
- code-блок: `datasources` + имена из `declareNames(value)`;
- expressions: `datasources` + имена из `declareNames(config.code)`.

Сохранить контролируемое значение, `onChange`, placeholder, ошибки (`role="alert"`), `aria-invalid`, доступные имена и сериализацию `_processor` без изменений.

Acceptance:
- [ ] CodeMirror с JS-подсветкой во всех трёх полях.
- [ ] Подсказки обновляются при изменении кода.
- [ ] `pnpm --filter frontend check-types`, `lint`, `test`, `build` проходят.
```
