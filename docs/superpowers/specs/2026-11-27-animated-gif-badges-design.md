# Анимированные GIF-бейджи

## Intent

Научить сервис отдавать анимированный бейдж в GIF. Анимация живёт внутри HTML-шаблона (CSS-анимации и/или WebGL-шейдеры), сервис лишь детерминированно снимает кадры и собирает их в GIF. Пользователь выбирает профиль анимации через query-параметр `animation`; профили описываются в манифесте шаблона.

Причина: сейчас `/api/v1/generate` снимает ровно один кадр, а `/api/v1/generate/html` показывает живой iframe. Нужен экспорт анимации в формате, пригодном для вставки в README/чаты.

## Goals

- `format=gif`: PNG-кадры шаблона → `ffmpeg` two-pass палитра → GIF.
- В манифесте шаблона секция `animations` с произвольным числом профилей, включая профиль без анимации. У каждого профиля свой `slug`, анимированные профили несут `fps` и `durationMs`.
- Выбор профиля: зарезервированный query-параметр `animation=<slug>`; попадает в ключ кеша.
- Контракт шаблона: `window.setBadgeTime(t, slug)`; `t` в мс от начала цикла.
- Демо-профиль `hue` в существующем шаблоне `mglaroute-badge`: плавная прокрутка `hue-rotate` на `.github-badge`.
- Frontend: `gif` в списке форматов; селектор `animation` показывается только если у шаблона есть профили.
- Починить красный baseline: удалить `DEFAULT_TEMPLATE`, сделать `template` обязательным, убрать явные ожидания удалённого `hermit-frame` из тестов.

## Non-goals

- Анимированный WebP/APNG/MP4. GIF — единственный анимированный формат.
- Универсальный «движок анимаций», который сам умеет проигрывать произвольный CSS/JS без контракта в шаблоне.
- Пользовательские `fps`/`durationMs` в query; редактирование исходника шаблона в UI.
- Изменение пиксельного результата PNG/WebP-рендера. Golden PNG для существующего шаблона остаётся эталоном путей PNG.

## Constraints

- Deliberate determinism: одинаковый запрос обязан давать байт-в-байт одинаковый GIF. `requestAnimationFrame` и `performance.now()` не детерминированы, поэтому время задаётся только через хук.
- `ffmpeg` отсутствует в образе `mcr.microsoft.com/playwright:v1.65.1-noble`; на Windows dev-машине он есть в WinGet PATH. Нужна установка в `backend-prod`, инструкция в README и шаг установки в CI `verify`.
- Один GIF = N скриншотов. Кеш обязателен; ключ уже включает `format`, добавляем `animation`.
- Существующий `TemplateManifestService.parseManifest` игнорирует неизвестные поля, поэтому новое поле `animations` не ломает старые манифесты.
- Frontend — Next.js с breaking changes; перед правкой frontend-кода читать `frontend/node_modules/next/dist/docs/` (см. `frontend/AGENTS.md`).

## Approaches

1. **Playwright PNG-кадры + ffmpeg `palettegen`/`paletteuse` (выбран).** Переиспользует текущий screenshots-рендер, палитра строится по всей последовательности — градиенты шейдера не полосатят. Минусы: бинарная зависимость ffmpeg и N скриншотов на запрос.
2. **Те же кадры + `gifenc` в процессе.** Нет ffmpeg в контейнере, но качество палитры хуже и добавляется npm-зависимость. Отклонён: пользователь выбрал ffmpeg.
3. **CDP virtual time + Web Animations API без хука.** Избавляет автора шаблона от контракта, но не управляет rAF/WebGL → кадры нестабильны. Отклонён.

## Decisions

### Манифест шаблона

- `animations?: AnimationProfile[]`, где `AnimationProfile = { slug: string; fps?: number; durationMs?: number }`.
- `slug`: `/^[a-z0-9-]+$/`, уникален в манифесте. Профиль `none` — зарезервированный slug без `fps`/`durationMs`, означает один кадр.
- Для остальных профилей `fps` — целое 1–60, `durationMs` — целое 1–10000; число кадров `round(fps * durationMs / 1000)`, не более 600. Отсутствие `animations` допустимо.
- Валидация в `template-manifest.service.ts` по образцу `parseResizeKernel`, ошибки — `Invalid template manifest: ...`.
- `GET /api/v1/templates/:id` отдаёт `animations` в метаданных; frontend-тип `TemplateMetadata` расширяется.

### Query и API

- `animation` добавляется в `RESERVED_PARAMS`; `parseGenerateParams` валидирует slug всегда (даже для PNG/WebP), но эффект имеет только при `format=gif`.
- Если `animation` отсутствует: `none`, если профиль объявлен; иначе первый анимированный профиль; если профилей нет — один кадр.
- `animation=none` валиден только если профиль `none` объявлен в манифесте; иначе `400`. Любой неизвестный slug тоже `400`. Шаблон без `animations` + `format=gif` → однокадровый GIF, не ошибка.
- `format` расширяется до `png|webp|gif`; Swagger и README обновляются.
- **Baseline:** `DEFAULT_TEMPLATE` удаляется, `template` становится обязательным (`400` без него). Swagger `template` становится `required: true`. Тесты и e2e получают id шаблона из `TemplateManifestService.list()` вместо хардкода `hermit-frame`; golden-фикстура переименовывается под существующий шаблон и перегенерируется в зафиксированном toolchain.

### Рендер GIF

- `GifRenderer` — отдельный сервис, не реализует старый `Renderer` (ему нужны профиль и `height`). Вызывается из `GenerationService.generate()` при `format=gif`; PNG/WebP-путь не меняется.
- Схема: `TemplateService.prepare()` → один `page.goto()` → `document.fonts.ready` → проверка шрифта → для кадра `n`: `window.setBadgeTime(t, slug)`, ожидание двух `requestAnimationFrame`, `locator('.github-badge').screenshot({omitBackground:true})`.
- Время кадра: `N = round(fps * durationMs / 1000)`, `n = 0 … N−1`, `t = round(n * durationMs / N)`. Кадр при `t = durationMs` не добавляется: у периодической анимации он дублировал бы первый кадр.
- Каждый кадр ресайзится `sharp(png).resize({height, kernel})` и пишется во временную папку как `frame%04d.png`; `height` и `resizeKernel` ведут себя как для PNG.
- Вызов ffmpeg: `-framerate <fps> -i frame%04d.png -filter_complex "[0:v]split[a][b];[a]palettegen[p];[b][p]paletteuse[v]" -map "[v]" -loop 0 -f gif <out>`; путь к бинарнику — `FFMPEG_PATH` или `ffmpeg` из PATH. Временные файлы удаляются в `finally`.
- Профиль `none`: один кадр, тот же ffmpeg-конвейер с `-framerate 1`; хук не вызывается.
- Отсутствие `window.setBadgeTime` при анимированном профиле → `400` с сообщением, что шаблон не поддерживает анимацию. шаблон сам отвечает за паузу CSS-анимаций (`getAnimations()`) и запись времени в WebGL-юниформу.

### Демо

- `backend/assets/templates/mglaroute-badge/manifest.json`: добавить профили `none` и `hue` (`fps: 24`, `durationMs: 2000`).
- В `template.html` этого шаблона добавить `window.setBadgeTime(t, slug)`, для `hue` выставляющий CSS-переменную `filter: hue-rotate(<deg>)` на `.github-badge`. phase = `t / durationMs`.

### Docker и локальная разработка

- `Dockerfile`, стадия `backend-prod`: `RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg && rm -rf /var/lib/apt/lists/*` (база noble).
- `backend/.env.example` и корневой `.env.example`: `FFMPEG_PATH` (опционально).
- `.github/workflows/deploy.yml`, job `verify`: после установки Chromium — `sudo apt-get update && sudo apt-get install -y --no-install-recommends ffmpeg`, затем `pnpm nx run backend:test:e2e`. Golden GIF в репо не коммитится: версия ffmpeg в apt плавает, e2e проверяет magic/pages/детерминизм в рамках одного запуска.

### Frontend

- `BadgeFormat` дополняется `"gif"`; в dropdown `generator-panel.tsx` добавляется пункт.
- Селектор `animation` рендерится только если `template.animations?.length > 0`; значения — slug'ы профилей, дефолт совпадает с backend-дефолтом.
- `buildGenerateSearch` включает `animation` только когда селектор показан; `useGenerator` хранит выбранный slug и сбрасывает его при смене шаблона.

## Tests

- Unit: парсер профилей (валидные/невалидные slug, fps, durationMs, `none`, дубликаты); `parseGenerateParams` (обязательный `template`, `animation` по умолчанию, неизвестный slug, `gif` без профилей); `GifRenderer` с подменённым `PageLike` и подменённым вызовом ffmpeg (проверка последовательности `setBadgeTime`, числа кадров, command line и cleanup).
- E2E (`backend/test/gif.e2e-spec.ts`, `createApp()` + `supertest`, без поднятия отдельного сервера): `GET /api/v1/generate?template=mglaroute-badge&format=gif&animation=hue&...` → `200`, `Content-Type: image/gif`, magic `GIF89a`, `sharp(body).metadata().pages > 1`, высота == `height`. При `CACHE_DISABLED=true` два одинаковых запроса дают байт-в-байт одинаковый ответ. Негативки: неизвестный `animation` → `400`; шаблон без профилей + `format=gif` → `pages === 1`. PNG golden остаётся байт-в-байт.
- Frontend unit: `buildGenerateSearch` с `animation`; селектор скрыт без профилей и показан с ними; сброс slug при смене шаблона.
- Baseline: полный backend-набор зелёный после удаления `DEFAULT_TEMPLATE` и правки тестов; frontend-набор зелёный.

## What's left to the builder

- Точная реализация `spawn` ffmpeg (crash-обработка, таймаут, буферизация вывода) и имя временной директории.
- Способ ожидания отрисовки кадра (два rAF против Promise, возвращаемого хуком) — выбрать при реализации, зафиксировать в тесте.
- Место перегенерации golden PNG и точный набор версий тулчейна записать в `backend/test/golden/README.md`.

## Calls made by writer

- Golden GIF не коммитится (в тестах достаточно magic/pages/детерминизма); это убрало двусмысленность в Constraints.
- Время кадра: `n = 0 … N−1`, `t = round(n * durationMs / N)`, без конечной точки.
- Роль `none` в UI: дефолт селектора = backend-дефолт; `none` показывается только если объявлен.
