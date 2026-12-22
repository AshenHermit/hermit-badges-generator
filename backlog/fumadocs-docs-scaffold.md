## Backlog Ready Spec

### Verdict
READY WITH RISKS

### Source
Brief / issue / roadmap item:
> ### документация во фронтенде
> - [ ] добавить endpoint /docs для рендера fumadocs https://www.fumadocs.dev/docs
> - [ ] в ней будут разделы документаций для пользователя и документация для разработчиков профилей (profiles)

Уточнение пользователя: «содержание документации не надо писать, нужно просто подготовить основу».

Related issues: не найдено (`gh issue list --state all --limit 50` не дал вывода; поиск `fumadocs|/docs` по репозиторию показал только бэкенд Swagger `/api/docs`, `docs/reference/params-processor.md` и `README.md` без `/docs`-страницы во фронтенде).
Related code:
- `frontend/package.json` — Next.js `16.4.6`, React `19.2.0`, Tailwind CSS `4.1.17`, TypeScript `5.9.3`, pnpm workspace; Fumadocs-зависимостей нет.
- `frontend/next.config.ts` — `output: "standalone"`, `outputFileTracingRoot: path.resolve(process.cwd(), "..")`, `rewrites()` для `/api/:path*` → `${apiBase}/api/:path*`.
- `frontend/tsconfig.json` — `"@/*": ["./src/*"]`, `moduleResolution: "bundler"`, `type: "module"` в `frontend/package.json`.
- `frontend/src/app/layout.tsx` — root layout с `<ParallaxBackground />` + `<AnimateUIProvider>`, `<html lang="en" className="dark">`, `body` с `bg-neutral-950 text-neutral-100`.
- `frontend/src/app/globals.css` — `@import "tailwindcss"`, `@import "tw-animate-css"`, `@custom-variant dark (&:is(.dark *))`, кастомные CSS-переменные и scrollbar-стили.
- `frontend/src/app/page.tsx` — единственная страница приложения (`/`); навигации на `/docs` нет.
- `frontend/project.json`, `package.json` — targets `frontend:dev`, `frontend:build`, `frontend:serve`, `frontend:test`, `frontend:check-types`.
- `Dockerfile` — `builder` копирует `frontend/` и запускает `pnpm nx run frontend:build`; `frontend-prod` копирует `.next/standalone`, `.next/static`, `frontend/public` (в `.next/standalone` попадают только.trace-файлы, поэтому `content/docs` должен быть включён в трассировку или скопирован отдельно).
- `docs/reference/params-processor.md`, `backend/README.md`, `README.md` — существующая документация в репозитории; в рамках этой задачи не переносится и не переписывается.
- `packages/profiles/src/types.ts`, `packages/profiles/src/*/manifest.ts`, `packages/profiles/package.json` — профили (проект Lua-style `defineProfile`), материал для будущего раздела developers/profiles; в этой задаче только секция навигации.

### User Outcome
Во фронтенде появляется рабочий раздел `/docs` на базе Fumadocs с каркасом навигации: раздел для пользователей и раздел для разработчиков профилей (profiles). Содержимое страниц не пишется — только инфраструктура, маршруты и пустые заглушки разделов, готовые к наполнению.

### Problem
У фронтенда нет doc-сайта. Документация сейчас разрознена по `README.md`, `backend/README.md`, `docs/reference/*.md`; публичного `/docs` на фронтенде нет.

### Scope
In:
- Установка Fumadocs (`fumadocs-core`, `fumadocs-ui`, `fumadocs-mdx`, `@types/mdx`) в `frontend/package.json` с обновлением `pnpm-lock.yaml`.
- Подключение `createMDX()` из `fumadocs-mdx/next` к конфигурации Next.js с сохранением текущих `output: "standalone"`, `outputFileTracingRoot` и `rewrites()`.
- MDX-источник (`frontend/src/lib/source.ts` через `defineDocs` из `fumadocs-mdx/macro` + `loader` из `fumadocs-core/source`, `baseUrl: "/docs"`), каталог `frontend/content/docs` с `meta.json` двух разделов и минимальными заглушками `index.mdx` (только frontmatter `title`, без текста).
- Маршрут `frontend/src/app/docs/[[...slug]]/page.tsx` (рендер страниц из `source`, `generateStaticParams`, `generateMetadata`, `notFound()`).
- Все названия разделов, заголовки и элементы UI документации — на английском языке.
- Лейаут `frontend/src/app/docs/layout.tsx` с `DocsLayout` и общие опции `frontend/src/lib/layout.shared.tsx`; `getMDXComponents` в `frontend/src/components/mdx.tsx`.
- Подключение стилей Fumadocs (`fumadocs-ui/css/neutral.css` и `fumadocs-ui/css/preset.css`) и `RootProvider` из `fumadocs-ui/provider/next` без ломки текущей тёмной темы и `ParallaxBackground`/`AnimateUIProvider` на `/`.
- Ссылка на `/docs` с главной страницы (`frontend/src/app/page.tsx`).
- Search-эндпоинт `/next-api/search` (`createFromSource`, `language: "english"`) и подключение поиска в `DocsLayout` (`search: { enabled: true }` / `SearchDialog`), вне зоны действия rewrite `/api/:path*`.

Out:
- Написание какого-либо содержательного текста документации, перенос существующих `.md` в MDX, примеры кода, API-справочник, описание формата профилей.
- Изменение бэкенда, `@badges/profiles`, API, генерации бейджей.
- Кастомизация дизайна/темы Fumadocs сверх базового подключения, i18n, версионирование docs, авторизация.

### Proposed Implementation Direction
Likely files/modules:
- `frontend/package.json`, `pnpm-lock.yaml`
- `frontend/next.config.ts` (или переименование в `next.config.mjs` / `.mts` из-за ESM-only `fumadocs-mdx/next`)
- `frontend/source.config.ts` (глобальные опции MDX, если потребуются; в MDX v16 опционален)
- `frontend/content/docs/meta.json`, `frontend/content/docs/users/meta.json` + `index.mdx`, `frontend/content/docs/profiles/meta.json` + `index.mdx`
- `frontend/src/lib/source.ts`, `frontend/src/lib/layout.shared.tsx`
- `frontend/src/components/mdx.tsx`
- `frontend/src/app/docs/layout.tsx`, `frontend/src/app/docs/[[...slug]]/page.tsx`
- `frontend/src/app/layout.tsx`, `frontend/src/app/globals.css`, `frontend/src/app/page.tsx`
- `Dockerfile` (если `content/docs` не попадёт в standalone-трассировку), `README.md` (ссылка на `/docs` при желании)

Implementation notes:
- Актуальная тулчейн-база: Fumadocs MDX v16 (макро-API `defineDocs` в `lib/source.ts`, без сгенерированных entry-файлов и `postinstall`) и Fumadocs для Next.js 16 + Tailwind CSS 4 — совпадает с версиями проекта.
- `createMDX()` из `fumadocs-mdx/next` ESM-only. Project использует `"type": "module"`, но `next.config.ts` с ESM-импортами требует Node.js native TypeScript resolver (v22.18+ включён по умолчанию; доступен на v22.10+), либо переименовать конфиг в `next.config.mjs`/`.mts`. Перед правкой прочитать `frontend/node_modules/next/dist/docs/01-app/03-api-reference/05-config/02-typescript.md` и `frontend/AGENTS.md`.
- Search размещается по `/next-api/search` (`frontend/src/app/next-api/search/route.ts`), чтобы не попадать под rewrite `/api/:path*` на бэкенд; в `baseOptions()`/`DocsLayout` включить `search` с этим эндпоинтом.
- `RootProvider` из `fumadocs-ui/provider/next` может быть размещён только в `app/docs/layout.tsx` (не в root layout), чтобы не затрагивать `/`; текущий root layout физически находится в `frontend/src/app/layout.tsx` (не в `src/app/<group>`), поэтому `app/docs/layout.tsx` = `frontend/src/app/docs/layout.tsx`.
- Стилевой конфликт: `globals.css` задаёт `@custom-variant dark (&:is(.dark *))` и переменные `:root`/`.dark`; Fumadocs preset.css тоже определяет CSS-переменные. Подключить Fumadocs CSS в `globals.css` после Tailwind и проверить, что тёмная тема и фон `/` не изменились; при необходимости изолировать подключение через отдельный CSS, импортируемый только из `app/docs/layout.tsx`.
- В `meta.json` задать два раздела на английском: `users` («User Guide») и `profiles` («Profiles» / «Profile Development»), плюс корневой `title`/`pages`; содержимое страниц — только frontmatter заглушка.
- Убедиться, что при `output: "standalone"` MDX-файлы из `frontend/content/docs` доступны в рантайме: проверить `.next/standalone` после сборки и при необходимости добавить копирование `frontend/content` в `Dockerfile` (TARGET `frontend-prod`).

Reuse existing code:
- `frontend/next.config.ts` `rewrites()` и `outputFileTracingRoot` — сохранить без изменений семантики прокси API.
- `frontend/src/app/globals.css`, `frontend/src/app/layout.tsx` — расширить, не переписывая стиль главной страницы.
- `frontend/src/components/ui/*` и `@/*` path alias — для `components/mdx.tsx` и ссылки на `/docs`.

### Acceptance Criteria
- [ ] `pnpm frontend:build` и `pnpm frontend:check-types` проходят без ошибок; `pnpm frontend:test` проходит.
- [ ] `GET /docs` отдаёт 200 и рендерит макет Fumadocs с боковой навигацией; `GET /docs/users` и `GET /docs/profiles` отдаёт 200 без ошибок рендера.
- [ ] В навигации видны два раздела на английском: `User Guide` и `Profiles`; `GET /next-api/search` работает и не перехватывается rewrite `/api/:path*`.
- [ ] Страницы разделов содержат только заголовки-заглушки (без авторского текста документации); URL `/docs/nonexistent` возвращает 404.
- [ ] Главная страница `/` и прокси `/api/:path*` работают как раньше; тёмная тема и `ParallaxBackground` на `/` не сломаны.
- [ ] В `Dockerfile` standalone-образ содержит всё необходимое для `/docs` (проверено по сборке или явно скопировано).

### Validation
Automated:
- `pnpm install --frozen-lockfile` (после обновления lockfile)
- `pnpm frontend:check-types`
- `pnpm frontend:test`
- `pnpm frontend:build`
- `pnpm frontend:dev` + `curl -s -o /dev/null -w "%{http_code}" http://localhost:3001/docs` (и `/docs/users`, `/docs/profiles`, `/docs/nonexistent`, `/`, `/next-api/search`)
Manual:
- Открыть `/docs` в браузере, проверить боковую панель с двумя разделами, переходы между ними, отсутствие ошибок в консоли.
- Убедиться, что `/` внешне не изменилась и ссылка на `/docs` работает.

### Risks And Dependencies
- **ESM/TS config**: `fumadocs-mdx/next` ESM-only; текущий `frontend/next.config.ts` использует ESM-импорты при `"type": "module"`. Может потребоваться `next.config.mjs` или `.mts` / Node.js native TS resolver; проверить по локальным Next.js docs до правок.
- **Версии пакетов**: Fumadocs UI требует точную совместимую версию `fumadocs-core`; устанавливать все `fumadocs-*` одной линейки под Next.js 16 / Tailwind 4 / React 19, фиксировать в `pnpm-lock.yaml`.
- **Сборка в Docker**: `FROM mcr.microsoft.com/playwright:v1.65.1-noble` — Node.js версия в образе должна поддерживать requirements Fumadocs/MDX (проверить при сборке).
- **CSS-конфликт**: `fumadocs-ui/css/preset.css` и существующие токены Tailwind v4 / `.dark` могут конфликтовать; изолировать стили docs, если `/` изменится визуально.
- **Search route**: `/next-api/search` выбран вне `/api/:path*`, чтобы избежать перехвата rewrite; проверить, что Fumadocs `BaseLayoutProps.search` поддерживает кастомный `api` URL (или передать `search={{ api: '/next-api/search' }}`).
- **Standalone output**: файлы `frontend/content/docs` могут не попасть в `.next/standalone` и исчезнуть в prod-образе.

### Open Questions
Нет. Решения пользователя:
- Поиск подключается сразу по `/next-api/search` (вне rewrite `/api/:path*`).
- Весь UI документации и названия разделов — на английском (`User Guide`, `Profiles`).

### GitHub Issue Body
```markdown
### документация во фронтенде
- [ ] добавить endpoint /docs для рендера fumadocs https://www.fumadocs.dev/docs
- [ ] в ней будут разделы документаций для пользователя и документация для разработчиков профилей (profiles)

Содержание документации не писать — подготовить только основу (каркас, маршруты, навигация, заглушки разделов).
```
