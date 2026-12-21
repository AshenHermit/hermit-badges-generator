# Animation variables design

> Status: awaiting approval. Plan is `writing-plans` after approval.
>
> **2026-12-21 update:** `animation` now also affects `format=webp`: timed profiles produce animated WebP via ffmpeg `libwebp_anim`, while `png` and untimed profiles stay static. See `backlog/animated-webp-render.md`. The body below is historical; statements that animation affects only GIF are obsolete.

## Intent

Позволить автору шаблона объявлять переменные внутри профиля анимации. При выбранном профиле эти переменные появляются в панели генерации отдельной секцией после общих параметров, отделённые разделителем, и участвуют в рендере так же, как обычные плейсхолдеры.

Пользователь уточнил: переменные профиля — «такие же плейсхолдеры»; active **всегда** при выбранном профиле, а не только при `format=gif`.

## Goals

- `AnimationProfile` получает `variables?: TemplateVariable[]` с тем же контрактом, что и базовые `variables`.
-Backend резолвит базовые + переменные выбранного профиля в единый `ResolvedValues`; подстановка в HTML работает без нового механизма.
- Frontend показывает базовые параметры, затем разделитель, затем параметры выбранного профиля; при смене профиля значения профильных полей сбрасываются на дефолты нового профиля, базовые значения сохраняются.
- Ключ кеша уже содержит `animation` и все `variables` — отдельного поля не требуется.

## Non-goals

- Новые типы переменных, новый синтаксис плейсхолдеров, новые эндпоинты.
- Обобщённые «группы переменных» или simultaneous variables из нескольких профилей.
- Изменение семантики `fps`/`durationMs`: тайминги по-прежнему влияют только на GIF.
- Изменение-default профиля: `defaultAnimationSlug()` остаётся `none`, иначе первый профиль.

## Constraints

Точные значения из текущего кода на HEAD `738e736`:

- `TemplateVariable { name, placeholder, type, required, default?, description?, maxLength?, pattern?, min?, max?, options? }`.
- `TemplateVariableType = 'string' | 'color' | 'integer' | 'select'`.
- `VARIABLE_NAME_PATTERN = /^[a-z][A-Za-z0-9]*$/`, `PLACEHOLDER_PATTERN = /^[A-Z][A-Z0-9_]*$/`.
- `RESERVED_PARAMS = ['template', 'format', 'height', 'animation']`.
- `AnimationProfile { slug, fps?, durationMs? }`, `slug /^[a-z0-9-]+$/`, fps 1–60, durationMs 1–10000, кадров ≤ 600; `none` без таймингов.
- `format = png | webp | gif`, `height` 1–1000 default 60, `animation` sentinel `''`.
- `TemplateParamsService.resolve(definition, raw)` отвергает неизвестные ключи и применяет дефолты/нормализацию только по переданному `definition.variables`.
- Ключ кеша: endpoint `/api/v1/generate` + `template`, `format`, `height`, `animation`, `...variables`; `CacheKeyFactory` сортирует ключи и хэширует SHA-256.
- Frontend: `GeneratorApi` уже имеет `animation`/`setAnimation`; `buildGenerateSearch` добавляет `animation` только если непустой и сортирует ключи; `app/page.tsx` ключует `SelectedGenerator` по id шаблона, поэтому смена шаблона уже сбрасывает всё состояние.

## Approaches

1. **`variables?: TemplateVariable[]` внутри каждого профиля** (выбран). Переиспользует `parseVariable`, `TemplateParameter`-маппинг и `ParameterField`. Меньше всего нового контракта.
2. Top-level `animationVariables: Record<slug, TemplateVariable[]>`. Те же данные, но разорваны от профиля; лишняя валидация и маппинг на frontend. Отвергнут.
3. Обобщённые группы переменных с произвольными именами и разделителями. Избыточно для одного случая; расширяет API и тесты без текущей нужды. Отвергнут (YAGNI).

## Decisions

1. **Формат манифеста.** `animations[*].variables?: TemplateVariable[]`. Отсутствие поля и `[]` означают «нет переменных». Каждый элемент валидируется тем же `parseVariable()`, что и базовые; сообщения об ошибках включают путь `animations[<slug>].variables[<i>]`.
2. **Коллизии имён.** Имя профильной переменной не должно совпадать ни с одной базовой переменной — ошибка манифеста. Совпадение имён между разными профилями разрешено: активен только выбранный профиль.
3. **Коллизии плейсхолдеров.** Плейсхолдер профильной переменной не должен совпадать с базовым плейсхолдером — ошибка манифеста. Между разными профилями совпадение разрешено.
4. **Порядок резолва.** В `parseGenerateParams`: получить `definition` → вычислить slug анимации → найти профиль → собрать `effectiveDefinition = { ...definition, variables: [...definition.variables, ...(profile?.variables ?? [])] }` → `params.resolve(effectiveDefinition, variables)`. Оригинальный кешированный `definition` не мутируется.
5. **Форматы.** Переменные профиля резолвятся и подставляются для `png`, `webp` и `gif`. Это осознанное изменение прежнего правила «animation влияет только на GIF»; тайминги остаются gif-only.
6. **`none`.** Профиль `none` может объявлять переменные; они становятся активными для дефолтного профиля.
7. **Кеш.** Изменений нет: `animation` и `variables` уже в ключе. Проверить тестом, что два разных значения профильной переменной дают разные ключи и разные байты.
8. **Metadata.** Ответ `GET /v1/templates/:id` и `list()` должны нести `animations[*].parameters`, построенные из `variables` профиля тем же маппером, что и базовые `parameters`.
9. **Frontend state.** `values` остаётся плоским `Record<string,string>`. `setAnimation(nextSlug)` удаляет из `values` ключи предыдущего профиля и добавляет дефолты ключей нового профиля; базовые значения, format и height не трогает. Хелпер `defaultAnimationValues(meta, slug)` строит дефолты по `animations[slug].parameters`. `buildGenerateSearch` не меняется — он уже spreading'ит `values`.
10. **UI.** После сетки базовых параметров отрендерить разделитель + секцию только когда у выбранного профиля есть `parameters.length > 0`. Заголовок секции — slug профиля. Поля — тот же `ParameterField`. Render/IFrame, Apply и Copy не трогать.
11. **Демо.** В `mglaroute-badge` добавить переменную `hueShift` в профиль `hue`: integer 0–360, default 0, placeholder `HUE_SHIFT`. Хук `setBadgeTime` использует `(t / durationMs * 360 + hueShift) % 360`. При default 0 рендер остаётся байт-идентичным golden `mglaroute-badge.png`.

## Tests

Backend:

- `template-manifest.service.spec.ts`: profile variables валидируются; `[]` допустимо; невалидный name/placeholder/required-default падает; коллизия с базовой переменной или плейсхолдером падает; коллизия между профилями допустима.
- `query-parser.spec.ts`: значения профильных переменных принимаются для `png` и `gif`; неизвестный ключ отвергается; `animation=none` с переменными работает; две разные величины дают разные ключи кеша.
- `template-params.service.spec.ts`/`generation.service.spec.ts`: `effectiveDefinition` содержит базовые + профильные переменные; original definition не мутируется.
- `templates.controller.spec.ts` / e2e metadata: ответ содержит `animations[].parameters`.
- Golden: `hueShift=0` не меняет байты `mglaroute-badge.png`.

Frontend:

- `lib/api.test.ts`: `defaultAnimationValues` берёт дефолты профиля; `buildGenerateSearch` включает профильные значения.
- `hooks/use-generator.test.tsx`: смена профиля сбрасывает только профильные значения; `dirty`/`apply` учитывают их.
- `components/generator-panel.test.tsx`: разделитель и поля профиля есть только при `parameters.length > 0`; выбор значения вызывает `setParam`.

## What's left to the builder

- Реализовать по плану `writing-plans` после одобрения этого дока.
- Перед frontend-правками прочитать Next.js docs в `frontend/node_modules/next/dist/docs/**/*.md` (shell `Get-ChildItem` видит, glob tool — нет).
- При вызове агентов использовать `opencode/hy4-flash-free`.
- Не трогать исторические `docs/superpowers/specs|plans/*` и грязный checkout `0.3.0`.

## Calls made by writer

- Размер определён как small change → короткий doc, builder-check пропущен по правилу skill.
- Коллизии имён/плейсхолдеров запрещены только с базовыми переменными; между профилями разрешены.
- Демо-переменная `hueShift` с default 0 выбрана так, чтобы golden остался байт-идентичным.
- Поле называется `parameters` в metadata, чтобы не разводить `variables`/`parameters` между backend и frontend.
