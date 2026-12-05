# Профили без SSR:(client-only Badge + inline-бандл — дизайн

## Намерение

Сейчас профиль в `packages/profiles/src/<slug>/` — это мини-движок: `manifest.ts`, `Badge.tsx` (SSR-разметка), `client.ts` (императивная инициализация 4.7–7 КБ), `client-script.ts` (стаб для плагина). Общая логика частично вынесена в `src/effects`, но剖面 всё ещё дублируют bootstrap, чтение конфига, генерацию frame-данных, readiness-флаги и ветвление live/offscreen. `PostProcessContainer` и `garrison-cat-badge/client.ts` запускают один и тот же `startShaderEffect` разными путями.

Цель переделки: профиль редактируется как один `Badge.tsx` + данные + CSS; вся «решающая логика» живёт в компоненте, а инфраструктура — в core-библиотеке `profiles`. SSR убирается полностью: страница — каркас с inline-бандлом, содержащим React, который монтирует `Badge` в браузере.

## Что найдено (текущее состояние)

- `src/index.ts:20-29`: реестр захардкожен, `Profile.render` = `renderDocument(createElement(Badge, values))` через `renderToStaticMarkup`. Снаружи пакет используют только `profiles` (`backend/src/templates/profiles-registry.ts:51`) и `profile.render` (`backend/src/rendering/template.service.ts:19-21`); `getProfile`/`renderProfile`/`renderDocument` — внутренние.
- `scripts/build.mjs:84-124` подменяет импорт `client-script.ts` бандлом `client.ts` (строка) и инлайнит его через `effects/EffectSetup.tsx:15-18`. `vitest.config.mts:8-39` дублирует этот плагин.
- `badge-client-runtime.ts`: конфиг пишется дважды JSON-слоями (`scriptJson`) и дважды читается.
- `garrison-cat-badge/client.ts`: Jimp-перекраска, crop frame-частей, lazy `loadJimp`, `startShaderEffect`, legacy `__jitterReady/__jitterFailed`, `__badgeInit`, live/offscreen-ветвление.
- `mglaroute-badge/client.ts`: SVG frame-генерация из `frame-data.ts`, `startCssEffect`, `installSetBadgeTime`, `registerFrameSource`, `__badgeInit`.
- `rust-badge` — незавершённая работа пользователя: есть `manifest.ts`, `client-script.ts`, ассеты; нет `Badge.tsx`, `client.ts`, регистрации. Оставляем вне реестра и вне плана.
- Контракт бэкенда: `TemplateService.prepare/renderHtml`, `<base href="/api/v1/assets/templates/<id>/">` (`generation.service.ts:87-109`), Playwright ждёт `__badgeInit` и шрифт, `.github-badge` и `window.setBadgeTime(t, slug, source?)`, capability-флаги `livePreview`/`sourceFromDom`.

## Цели

1. Профиль состоит из `manifest.ts`, `Badge.tsx`, `badge.css`, данных/ассетов. Никакого `client.ts` с bootstrap-кодом.
2. `Badge.tsx` — клиентский React-компонент; вся профильная логика (загрузка ассетов, эффект, разметка) в нём или в вызываемых им core-хуках.
3. SSR удалён: `renderToStaticMarkup` и `react-dom/server` не используются ни в исходниках, ни в `dist/index.cjs`.
4. `Profile.render(values)` по-прежнему возвращает полный HTML-документ — контракт с бэкендом не меняется.
5. Каждый профиль имеет самодостаточный inline-бандл с React внутри; общий тяжёлый чанк `browser-libs.mjs` остаётся внешним.
6. Сохранены поведение GIF/PNG/HTML, селектор `.github-badge`, проверка шрифта, сигнатура `setBadgeTime`, capability-флаги и пиксельная стабильность golden-тестов.

## Non-goals / антицели

- Не достраивать `rust-badge` и не регистрировать его.
- Не менять API бэкенда, capability-флаги и селекторы. Правки в рабочем дереве пользователь вогнал в историю только для отката: файлы можно свободно изменять в ходе рефактора, включая `build.mjs`, `Badge.tsx`, `client.ts`, `badge.css`, `effect-controller.ts`, `shader-primitives.ts` и e2e-фикстуры. Сохранять их содержимое дословно не требуется; сохранять нужно работоспособность и внятную историю коммитов.
- Расхождения в тестах (`fps: 24, durationMs: 2000` против `8/1000` в манифесте) исправлены вместе с переходом на клиентский контракт; манифест не менялся.
- Не добавлять генеративный AI и не обещать совместимость с Photoshop.

## Ограничения

- React и react-dom попадают в браузерный бандл (решение пользователя). Размер ~50 КБ на страницу допустим; в HTML грузится только бандл выбранного профиля.
- `dist/index.cjs` остаётся CJS для Node-хоста; `react-dom/server` из внешних зависимостей больше не нужен.
- Inline `<script type="module">` исполняется после парсинга документа; DOM-зависимости должны быть готовы до выставления `__badgeInit`.
- Хост может вызвать `setBadgeTime` до монтирования React — хук должен быть установлен синхронно в entry и безопасно игнорировать кадры, пока эффект не готов (текущий `set-badge-time.ts` уже делает это через `__badgeEffectApply`).
- Бэкенд инъектит ticker анимации в конец `<body>` и WATCH-bootstrap в начало HTML — каркас должен сохранить `<head>` и `<body>`.

## Подходы

- **A (выбран):** отдельный бандл на профиль. Entry `src/<slug>/client.tsx` (3–5 строк) импортирует `Badge` и generic `mountBadge`; esbuild бандлит React внутрь, `browser-libs.mjs` — external. Плагин `client-script.ts` меняет_entry с `client.ts` на `client.tsx`. Плюсы: минимальный diff сборки, один профиль = один изолированный inline-скрипт, `base href` и ассеты работают как сейчас. Минус: React дублируется в исходном коде бандлов всех профилей (но загружается только один).
- **B:** общий React-рантайм + динамический `import()` профиля. Экономит duplication, но добавляет второй чанк, асинхронную гонку `setBadgeTime`/`__badgeInit` и риск для Playwright/GIF. Отклонён.
- **C:** один бандл на все профили. Проще сборка, но каждый HTML тащит код и шейдеры всех профилей, включая незавершённый `rust-badge`. Отклонён.

## Решение: устройство core и профиля

### 1. Каркас документа (серверная часть без React)

Новый `src/client/render-shell.ts`: чистая функция `renderShell({ title, css, script, props, rootId, bodyColor, documentStyle }): string` — собирает `<!doctype html><html style={documentStyle}><head>…<style>{css}</style>…</head><body style={{color: bodyColor}}><div id="badge-root"></div><script id="badge-props" type="application/json">{scriptJson(JSON.stringify(props))}</script><script type="module">{script}</script></body></html>`. Инлайн-стили `<html>`/`body` сохраняются в точности как сейчас (`width/height: fit-content`, `color` из `props.textColor`) — это влияет на golden PNG. Проба шрифта `<span class="font-probe">x</span>` остаётся в `Badge.tsx` garrison-профиля (он её и объявляет в CSS), shell её не дублирует. Экранирование через существующий `scriptJson`; props кодируются его вызовом на уже сериализованном объекте (двойной JSON-слой, как сегодня). `Profile.render(values)` вызывает `renderShell`; `react-dom/server` и `createElement` удаляются из `index.ts`.

### 2. Точка монтирования

`src/client/mount-badge.tsx`: `mountBadge({ Badge })` читает `#badge-props` один раз через общий `readBadgeProps()` (двойной `JSON.parse`, как текущий `readBadgeConfig`), синхронно ставит `window.setBadgeTime` (`installSetBadgeTime`) и legacy-флаги, затем `createRoot(document.getElementById('badge-root')!).render(<Badge {...props} />)`. Защита от повторного монтирования. Entry профиля — `src/<slug>/client.tsx`: импортирует `Badge` и вызывает `mountBadge({ Badge })`.

### 3. Core-хуки и компоненты

- `useBadgeRuntime()` — ставит generic-глобалы (`prepareEffectPage`), следит за `__badgeLivePreview`, выставляет `__badgeInit` в `loading|done|failed:…`; прежняя работа с `window.__badgeInit` из `client.ts` переезжает сюда. Контракт `done`: ассеты применены, эффект создан, `setBadgeTime` установлен. **Не ждать `effect.ready`** — в offscreen-режиме первый кадр приходит от хоста только после `done`, иначе дедлок. `effect.ready` по-прежнему только помечает `__badgeEffectReady` и legacy-флаги garrison; отказ инициализации ведёт в `failed:…`.
- `useBadgeAssets(loader)` — асинхронная загрузка ассетов профиля (Jimp/SVG), возвращает `ready|error`; `Badge.tsx` рендерит эффект только когда ассеты готовы.
- Shader-путь остаётся в `PostProcessContainer` (публичный React-компонент), получает lifecycle-колбэки `onStarted/onReady/onError`; CSS-путь обёрнут в `useCssEffect({ targetRef, applyInitial?, onFrame })` + `registerFrameSource`. Отдельный универсальный `useBadgeEffect` не нужен: после удаления `client.ts` дублирования нет.
- `BadgeFrame` / `BadgePart` — компоненты разметки `.github-badge` и `.badge-left-part`/`.badge-right-part` с CSS-переменной `--frame-data`, чтобы профили не повторяли обёртку.
- `src/client/browser-libs.ts` — `loadBrowserLibs()` с типами из `../../js/browser-libs.mjs` (внутри/core, не в профиле).
- `frame-data.ts` (core) — `setCssFrameVar(varId, dataUrl)`, `svgFrameData({ paths, colors, props })`; `recolor-image.ts` — `recolorJimp(image, from, to, Color)` и `cropToDataUrl`. Профильную специфику (`framePaths`, цвета, прямоугольники кропа) оставить в `src/<slug>/data.ts`.
- `EffectStyle` и `EffectPageSetup` (`effects/EffectSetup.tsx`) перестают использоваться; удаляются или остаются как deprecated-реэкспорт без вызовов.

### 4. Форма профиля после рефактора

- `manifest.ts` — без изменений (`defineProfile`).
- `Badge.tsx` — default export React-компонент, возвращающий только содержимое badge (не `<html>`): использует `useBadgeAssets`, `BadgeFrame`, `useBadgeEffect`/`PostProcessContainer`, profile-specific `data.ts`.
- `badge.css`, `assets/` — как сейчас.
- `data.ts` — только чистые функции/константы профиля; без DOM и глобалов.
- `client-script.ts` — 1-строчный стаб, создаётся один раз при добавлении профиля; редактирование профиля его не касается.
- Реестр в `src/index.ts` собирает `Profile` из `{ ...manifest, render: (values) => renderShell({ ... css, script, props }) }`.

### 5. Сборка

- `scripts/build.mjs`: плагин `profiles-client-script` резолвит `client-script.ts` → соседний `client.tsx`; убрать alias на `react-jsx-shim.mjs` (React теперь нужен в бандле), оставить `external: ['../../js/browser-libs.mjs']`. CJS-сборка: убрать `react-dom/server` из `external` и `renderToStaticMarkup` из кода. `buildBrowserLibs`, копирование ассетов/шрифтов и атомарная публикация — без изменений.
- Вынести плагин в общий `scripts/client-script-plugin.mjs` и импортировать и в `build.mjs`, и в `vitest.config.mts`, чтобы устранить текущий дубль и риск расхождения.
- `tsconfig.build.json` — без изменений (declarations по-прежнему через tsc).

### 6. Тесты и проверка

- `index.test.ts`, `garrison-cat-badge.test.ts`, `mglaroute-badge.test.ts`: вместо SSR-разметки проверять каркас (`doctype`, `#badge-root`, `#badge-props`, inline-бандл), экранирование `scriptJson`, наличие профильных артефактов в бандле (uniform-имена, пути ассетов, внешний импорт browser-libs) и ошибку для неизвестного профиля.
- Новые unit-тесты core: `renderShell` (экранирование, структура, стили документа), `readBadgeProps` (двойной JSON, битые данные), `frame-data`/`recolor-image` на чистых данных. Vitest остаётся в `environment: 'node'`; новый jsdom/happy-dom не вводим — монтирование в DOM покрывается существующими backend e2e (`live-canvas`, `jitter-failure`, `html`).
- Обязательная проверка бэкенда: `pnpm --filter @badges/profiles build`, `pnpm --filter @badges/profiles test`, `pnpm --filter badge-generator-backend test`, затем `pnpm backend:test:e2e` (`html`, `gif`, `generate`, `live-canvas`, `jitter-failure`) и сравнение golden PNG.
- Готовность: `__badgeInit` выставляется только после того, как React смонтировал badge и профильные ассеты/эффект применены; до этого `setBadgeTime` безопасен.

## Что остаётся на реализатора

Имена новых хуков/компонентов и точный splits между `useBadgeRuntime` и `useBadgeEffect` (в пределах описанных обязанностей); имя файла `data.ts` для профильных чистых функций; публичность реэкспортов `EffectStyle`/`EffectPageSetup`; подробные шаги миграции и порядок коммитов — в плане реализации.
