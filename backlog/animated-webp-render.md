## Backlog Ready Spec

### Verdict
READY

### Source
Brief / issue / roadmap item:
> ### добавить рендер в анимированный webp
> - [ ] полноценную поддержку рендера в webp с прозрачностью и анимацией

Related issues: GitHub CLI доступен, `gh issue list --state all --limit 100` пустой вывод — открытых/закрытых issue нет. В `git log --all --grep='webp' -i` только старые коммиты статичного WebP (`5a921e7`, `8ab2057`, `79ba626`, `e7e9852`) — дубликатов нет.
Related code:
- `backend/src/generation/generation.service.ts` — `generateParsed()` отправляет `format=gif` в `GifRenderer`, остальные форматы — через `rendererRegistry.get('png')` + `ImageTransformer.transform()`.
- `backend/src/generation/query-parser.ts` — `format: 'png' | 'webp' | 'gif'`, `animation` валидируется для всех форматов.
- `backend/src/generation/generation.controller.ts` — `Content-Type: image/webp` для `format=webp`, `image/gif` для `gif`, Swagger `@ApiProduces('image/png', 'image/webp', 'image/gif')`.
- `backend/src/rendering/image-transformer.ts` — `sharp().resize().webp({quality: 90})`, только статичный кадр.
- `backend/src/rendering/gif-renderer.ts` — `getFrameTimes()`/`getFrameCount()` + `BrowserRenderer.renderFrames()`, покадровые PNG во временной директории, `ffmpeg` с `-loop 0 -f gif`. `authoredFrameResolver()` поддерживает authored frame sequences.
- `backend/src/rendering/ffmpeg-runner.ts` — `SpawnFfmpegRunner.run(args)`, `process.env.FFMPEG_PATH || 'ffmpeg'`.
- `backend/src/rendering/rendering.module.ts` — провайдеры рендеров.
- `backend/src/rendering/browser-renderer.ts` — `captureBadge()` делает скриншот с `omitBackground: true` (альфа уже есть в исходных PNG).
- `backend/src/rendering/animation-frames.ts` (new) — общие `getFrameTimes()`/`getFrameCount()`/`authoredFrameResolver()`, вынесенные из `GifRenderer` для переиспользования WebP-рендером.
- `backend/src/templates/template-definition.ts` — `AnimationProfile { slug, fps?, durationMs?, authoredFrames?, ... }`.
- `backend/src/cache/cache-key.factory.ts` — ключ SHA-256 из отсортированных параметров, `format` и `animation` уже входят в ключ.
- `frontend/src/types/template.ts` — `BadgeFormat = "png" | "webp" | "gif"`.
- `frontend/src/components/generator-panel.tsx`, `frontend/src/hooks/use-generator.ts` — UI и состояние формата/анимации.
- `backend/README.md`, `README.md` — документация форматов; `"only affects format=gif"` больше не будет верным.
- Спеки/планы: `docs/superpowers/specs/2026-11-29-animation-variables-design.md` и `docs/superpowers/plans/2026-11-27-animated-gif-badges.md` явно фиксируют animation-only-GIF — нужно обновить.

### User Outcome
`format=webp` вместе с анимированным профилем (`animation=hue`, `jitter`, `idle` и др.) возвращает настоящий анимированный WebP с той же последовательностью кадров, что и GIF, с сохранением альфа-канала. Статичный WebP продолжает работать как раньше. В UI выбор `webp` + animation даёт предпросмотр анимированного WebP.

### Problem
Сейчас `format=webp` всегда проходит через `ImageTransformer.transform()` и кодирует один кадр через `sharp.webp()`. `animation` влияет только на `format=gif`: `GenerationService.generateParsed()` для `webp` вызывает `rendererRegistry.get('png').render()` без `setBadgeTime`, поэтому анимация не рендерится. Требуется полноценная поддержка WebP с прозрачностью и анимацией.

### Scope
In:
- Новый `AnimatedWebpRenderer` в `backend/src/rendering/`, переиспользующий логику выбора кадров/таймингов из `GifRenderer` и `BrowserRenderer.renderFrames()`.
- Кодирование анимированного WebP через `ffmpeg` с `-c:v libwebp_anim` (доступен в установленном ffmpeg), с alpha; `-loop 0`, `-framerate` из профиля, `pipe:1`.
- Параметры сжатия WebP задаются только через env-переменные, не через query/manifest: `WEBP_QUALITY` (0–100, default 90), `WEBP_LOSSLESS` (boolean, default true для анимированного WebP), `WEBP_COMPRESSION_LEVEL` (0–6, default 4; для статичного sharp маппится в `effort`). Значения читаются в `backend/src/config/env.ts`, валидируются на старте (невалидное значение → явная ошибка запуска), документируются в `backend/.env.example` и `backend/README.md`.
- Ветвление в `GenerationService.generateParsed()`: `webp` + анимированный профиль → `AnimatedWebpRenderer`; `webp` + `none`/нет профиля → прежний путь `ImageTransformer` (использует те же env-параметры сжатия вместо захардкоженного `quality: 90`).
- Обновление `Content-Type: image/webp` и кеширования (ключ уже различает `format`/`animation`, отдельной соли не требуется).
- Обновление README, Swagger-описаний и комментариев, где сказано «animation only affects gif».
- Unit-тесты рендерера (mocked ffmpeg) и e2e-тест анимированного WebP (как `backend/test/gif.e2e-spec.ts`).
- Обновление устаревших формулировок в `docs/superpowers/specs/...` и `docs/superpowers/plans/...`.

Out:
- Изменение формата манифеста анимаций или добавление WebP-specific профилей — используется существующий `AnimationProfile.fps`/`durationMs`.
- Изменение публичного URL API: `format=webp`, `animation`, `height` остаются прежними; новый формат не вводится.
- Новые query/manifest-параметры сжатия WebP — только env.
- Изменение GIF-рендера, HTML preview, processor expressions и frontend-компонентов сверх обновления типа/документации.
- Поддержка WebP в браузерах без анимированного WebP — формат остаётся опциональным `format=webp`.

### Proposed Implementation Direction
Likely files/modules:
- `backend/src/rendering/animated-webp-renderer.ts` (new), `animated-webp-renderer.spec.ts` (new).
- `backend/src/rendering/gif-renderer.ts` — переиспользовать вынесенные функции кадров; оставить в файле только GIF-фильтр и сборку ffmpeg-команды.
- `backend/src/rendering/rendering.module.ts` — зарегистрировать новый рендерер и `FFMPEG_RUNNER` уже есть.
- `backend/src/generation/generation.service.ts` — ветвление для `webp` + animated profile.
- `backend/src/generation/generation.controller.ts` — без изменения кода (уже отдаёт `image/webp`); при необходимости обновить Swagger-описание `format`/`animation`.
- `backend/src/generation/query-parser.ts` — комментарии/сообщения, если нужно уточнить про webp.
- `backend/src/config/env.ts` — чтение/валидация `WEBP_QUALITY`, `WEBP_LOSSLESS`, `WEBP_COMPRESSION_LEVEL` (чистые функции с unit-тестами).
- `backend/src/config/env.spec.ts` (new) — тесты парсинга/валидации `WEBP_*`.
- `backend/src/rendering/image-transformer.ts` — использовать env-параметры WebP вместо захардкоженного `quality: 90`.
- `backend/.env.example` — задокументировать новые env-переменные и допустимые диапазоны.
- `backend/test/animated-webp.e2e-spec.ts` (new) по образцу `backend/test/gif.e2e-spec.ts`.
- `backend/README.md`, `README.md`, `docs/superpowers/specs/2026-11-29-animation-variables-design.md`, `docs/superpowers/plans/2026-11-27-animated-gif-badges.md`.
- `frontend/src/types/template.ts` — тип `BadgeFormat` уже включает `webp`; при необходимости обновить подписи/тултипы.

Implementation notes:
- Выбор профиля: `definition.animations?.find(p => p.slug === query.animation) ?? { slug: NO_ANIMATION }`. Считать анимированным профиль с `fps !== undefined && durationMs !== undefined`; `none` и профили без таймингов идут в статичный путь.
- Кадры: `getFrameTimes(profile)` → `[0, 1000/fps, ..., durationMs - 1000/fps]`, `getFrameCount(profile)` = `Math.round(durationMs / (1000/fps))`. Переиспользовать `authoredFrameResolver` для authored sequences (crab/dna).
- Рендер: `BrowserRenderer.renderFrames()` возвращает PNG-буферы с альфой (`omitBackground: true`). Записать их во временную директорию `path.join(os.tmpdir(), 'badge-webp-')` как `frame%04d.png`, затем `ffmpeg.run([...])`.
- ffmpeg-аргументы (проверено на локальном бинарнике: `libwebp_anim` присутствует):
  `-framerate <fps> -i <dir>/frame%04d.png -c:v libwebp_anim -lossless <0|1> -quality <WEBP_QUALITY> -compression_level <WEBP_COMPRESSION_LEVEL> -loop 0 -f webp pipe:1`.
  Важно: не использовать `-filter_complex` palettegen/paletteuse — это GIF-специфично и убивает альфу/цвет.
- Env-контракт (единый для статичного и анимированного WebP):
  - `WEBP_QUALITY` — целое 0–100, default `90`; передаётся в `sharp.webp({ quality })` и ffmpeg `-quality`.
  - `WEBP_LOSSLESS` — `1/true/yes` или `0/false/no`, default `true`; для sharp — `lossless`, для ffmpeg — `-lossless 1|0`. При `lossless=1` качество не влияет на результат, но параметр остаётся валидным.
  - `WEBP_COMPRESSION_LEVEL` — целое 0–6, default `4`; для sharp — `effort`, для ffmpeg — `-compression_level`.
  - Невалидное значение (не число, вне диапазона, не boolean) → ошибка на старте приложения с именем переменной; в `env.ts` добавить `getWebpEncodingOptions()` с парсингом и unit-тестами.
  - Env входит в поведение рендера, но не в ключ кеша: смена env требует сброса/рестарта кеша (как и `FFMPEG_PATH`); задокументировать в README.
- Размер: `height` применяется через `sharp(png).resize({height, kernel}).png().toBuffer()` на каждый кадр перед записью (или через ffmpeg `-vf scale=-1:<height>`, но тогда теряется `resizeKernel` из манифеста).
- Временная директория удаляется в `finally`, как в `GifRenderer`.
- Ошибки ffmpeg пробрасываются как есть (аналогично GIF), `describeError` уже логирует контекст.

Reuse existing code:
- `GifRenderer` — frame timing, authored frames, temp dir lifecycle, error semantics.
- `BrowserRenderer.renderFrames()` — детерминированный захват кадров с `setBadgeTime`.
- `SpawnFfmpegRunner` — запуск ffmpeg и сбор stdout.
- `ImageTransformer` для статичного WebP; `CacheKeyFactory` без изменений.

### Acceptance Criteria
- [ ] `GET /api/v1/generate?template=mglaroute-badge&left=Hello&right=World&format=webp&animation=hue&height=80` возвращает `200` с `Content-Type: image/webp` и валидным RIFF/WEBP-файлом с несколькими кадрами (проверка через `sharp(metadata).pages > 1` или `ffprobe`).
- [ ] Анимированный WebP сохраняет прозрачность: пиксель в прозрачной области фона имеет alpha < 255 (проверка `sharp().ensureAlpha().raw()` на первом кадре).
- [ ] Число кадров и длительность соответствуют профилю: `fps=24`, `durationMs=2000` → 48 кадров; анимация зациклена (`-loop 0`).
- [ ] `format=webp&animation=none` (или без `animation`) остаётся статичным WebP и байт-идентичен текущему выводу (no golden regression).
- [ ] `format=gif` работает без изменений; `format=png` работает без изменений.
- [ ] `animation` валидируется для `webp` так же, как для `gif`: неизвестный slug → `400`.
- [ ] Одинаковые запросы дают байт-идентичный результат; разные `animation`/`height`/`format` дают разные ключи кеша.
- [ ] Ошибка ffmpeg или невалидный профиль приводят к `500`/`400` с логированием контекста, без утечки временных файлов.
- [ ] Документация и UI больше не утверждают, что `animation` влияет только на GIF.
- [ ] Параметры сжатия WebP берутся из env: `WEBP_QUALITY`, `WEBP_LOSSLESS`, `WEBP_COMPRESSION_LEVEL`; захардкоженного `quality: 90` в коде не осталось.
- [ ] Невалидные значения env (например `WEBP_QUALITY=101`, `WEBP_COMPRESSION_LEVEL=9`, `WEBP_LOSSLESS=maybe`) отклоняются на старте с сообщением, содержащим имя переменной.
- [ ] Статичный и анимированный WebP используют один и тот же env-контракт; изменения env отражены в `backend/.env.example` и README.
- [ ] Unit + e2e тесты проходят (`npm test -- --runInBand`, `npm run test:e2e` с ffmpeg на PATH).

### Validation
Automated:
- `cd backend && npm test -- --runInBand` — unit-тесты (`animated-webp-renderer.spec.ts`, `generation.service.spec.ts`, `query-parser.spec.ts`, `env.spec.ts` для `WEBP_*`).
- `cd backend && npm run test:e2e` — e2e, включая новый `animated-webp.e2e-spec.ts`; при необходимости `FFMPEG_PATH=<path>`.
- `cd backend && npm run build` — TypeScript-сборка.
- `cd frontend && npm run check-types` — если менялись типы/подписи.

Manual:
- `curl -o badge.webp 'http://localhost:3000/api/v1/generate?template=mglaroute-badge&left=Hello&right=World&format=webp&animation=hue'` — открыть в браузере, убедиться в анимации и прозрачном фоне.
- Сравнить тот же URL с `animation=none`: картинка статична.
- Сравнить `format=gif` с тем же профилем: последовательность кадров совпадает.
- Проверить `curl -I` / заголовки: `Content-Type: image/webp`, `Cache-Control: public, max-age=3600`.
- Запустить с `WEBP_LOSSLESS=false WEBP_QUALITY=70 WEBP_COMPRESSION_LEVEL=6` — файл меньше; с невалидным `WEBP_QUALITY=101` приложение не стартует и называет переменную.

### Risks And Dependencies
- Зависимость от ffmpeg с `libwebp_anim`. Локально доступен (`ffmpeg-6.1.1-essentials_build`, `libwebp_anim` в списке энкодеров); в окружениях без ffmpeg анимированный WebP не заработает — GIF уже требует ffmpeg, поэтому требование не новое, но нужно явно документировать.
- `sharp` 0.35.5 не умеет кодировать анимированный WebP напрямую (`webp()` пишет только один кадр), поэтому нужен ffmpeg.
- `-lossless 1` может давать большие файлы при 48 кадрах; оператор может снизить размер через `WEBP_LOSSLESS=false` и `WEBP_QUALITY`/`WEBP_COMPRESSION_LEVEL` без пересборки.
- Изменение env-параметров сжатия не инвалидирует существующий кеш (env не входит в ключ кеша); при смене значений нужен сброс кеша/рестарт с отключённым кешем — задокументировать.
- Общая логика кадров сейчас внутри `GifRenderer`; при выносе в `animation-frames.ts` нужно не сломать GIF-тесты.
- Возможна путаница: `ImageTransformer` остаётся ответственным за статичный WebP, `AnimatedWebpRenderer` — за анимированный; нужно чёткое ветвление в `GenerationService`, иначе анимация снова «не сработает».
- Документация `docs/superpowers/...` описывает прошлое поведение; обновление обязательно, иначе spec/plan разойдутся с кодом.

### Open Questions
- Нужно ли добавлять env-параметры для GIF-сжатия по аналогии? В этой задаче нет — только WebP (`WEBP_*`).
- Должны ли env-параметры влиять на ключ кеша? Нет: смена настроек сжатия — операционное действие, а не пользовательский параметр; документируем сброс кеша при смене.
- Следует ли выносить общую логику кадров в `animation-frames.ts` или дублировать 2 функции? Рекомендуется вынести, чтобы GIF и WebP не разошлись.
- Нужно ли обновлять `frontend` сверх текста подсказок? Тип `BadgeFormat` уже включает `webp`; UI работает без изменений.

### GitHub Issue Body
```markdown
## Задача
Добавить полноценный рендер в анимированный WebP: с прозрачностью и анимацией.

## Что сейчас
- `format=webp` кодирует один кадр через `sharp.webp()`.
- `animation` влияет только на `format=gif`.
- GIF-рендер уже умеет захватывать кадры через `setBadgeTime` и кодировать их ffmpeg.

## Что сделать
- Переиспользовать кадровую логику GIF-рендера для WebP.
- Кодировать кадры через ffmpeg `-c:v libwebp_anim`, сохраняя альфу, с `-loop 0`.
- Ветвить `GenerationService`: animated profile + `webp` → новый рендерер; `none` → статичный WebP как раньше.
- Параметры сжатия WebP — только из env: `WEBP_QUALITY`, `WEBP_LOSSLESS`, `WEBP_COMPRESSION_LEVEL`; валидация на старте, документирование в `.env.example` и README.
- Обновить документацию и тесты.

## Acceptance
- `format=webp&animation=hue` — анимированный WebP с альфой, корректным fps/кадрами и зацикливанием.
- `format=webp&animation=none` — статичный WebP (без регрессий).
- `format=gif`/`png` — без изменений.
- Параметры сжатия WebP задаются через env, невалидные значения отклоняются на старте.
- Unit + e2e тесты проходят, README не противоречит поведению.
```
