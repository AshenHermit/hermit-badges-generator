# Скриншот по ClientRect выбранного элемента — короткий дизайн

## Намерение

Серверный рендерер сейчас снимает `page.locator('.github-badge').screenshot(...)`. Для профиля `berserk` измеренный DOM `.character` выходит за пределы `.github-badge`:

- `.github-badge`: `x=0, y=0, w=562, h=562`
- `.character`: `x≈0.28, y≈0.94, w≈562.89, h≈562.89, right≈563.17, bottom≈563.82`

Текущий шот по `.github-badge` обрезает ~1–2 px рамки. Нужно, чтобы бэкенд сам мерил `getBoundingClientRect()` нужного элемента и снимал `clip` ровно по этому прямоугольнику. Селектор объявляется профилем в манифесте, а не хардкодится в бэкенде. Логика применяется ко всем путям рендера: статический `render()`, DOM-source кадр и кадры анимации в `renderFrames()`.

## Что найдено

- `backend/src/rendering/browser-renderer.ts:105,166,211` — три вызова `page.locator('.github-badge').screenshot({ path: undefined, type: 'png', omitBackground: true })`.
- `browser-renderer.ts:16-27` — `PageLike` содержит только `goto`, `evaluate`, `locator(selector).screenshot`, `close`. Метода `page.screenshot` нет, его нужно добавить.
- `browser-renderer.ts:58-74` — `waitForBadgeClient(page)` ждёт `window.__badgeInit === 'done'` перед снимком.
- `packages/profiles/src/types.ts:62-67` — `ProfileConfig` (id, variables, resizeKernel?, animations?).
- `packages/profiles/src/define-profile.ts:394-397` — `defineProfile()` только валидирует и возвращает конфиг как есть; разбор полей явно делается в `parseAnimations`/`validateConfig`.
- `packages/profiles/src/berserk/manifest.ts` — целевой профиль; `.character` описан в `badge.css:37-47` с `transform: rotate(-45deg)`, `scale: 0.4`, `transform-origin: center right`, `margin-left: -1123px`, `margin-top: -126px`.
- `backend/src/rendering/browser-renderer.spec.ts:18,65,87-88` — тест ожидает `locator('.github-badge')` и `screenshot(SCREENSHOT_OPTIONS)`. Мок `PageLike` придётся расширить.
- Проектная традиция: capability-флаги профиля уже добавлены в `Profile`/`AnimationProfile` и читаются бэкендом (`docs/superpowers/specs/2026-12-05-profile-host-capabilities-design.md`). Новое поле — по той же схеме.

## Цели

1. Профиль может объявить `captureSelector` — CSS-селектор элемента, по которому бэкенд считает область снимка.
2. Бэкенд читает `getBoundingClientRect()` этого элемента и делает `page.screenshot({ clip: { x, y, width, height }, omitBackground: true, type: 'png' })`.
3. Одинаковая логика для `render()`, dom-source кадра и всех кадров `renderFrames()`.
4. Старые профили без `captureSelector` работают как раньше (fallback `.github-badge`).
5. Если объявленный элемент не найден или rect вырожденный — fallback на `.github-badge`, без падения рендера.

## Non-goals

- Не менять CSS `berserk` и не убирать `margin-left/-top`, `transform`, `scale`.
- Не трогать контракт HTML-оболочки, шрифт `Lipstick Rage`, `window.setBadgeTime`, capability-флаги `livePreview`/`sourceFromDom`.
- Не добавлять per-animation override селектора — одно поле на профиль достаточно.
- Не менять формат ответа API, resize через `sharp`, GIF-сборку.

## Подходы

- **A (выбран):** добавить `captureSelector?: string` в `ProfileConfig`; валидировать как непустую строку; в `BrowserRenderer` ввести helper `captureBadge(page, selector)`, который делает `page.evaluate(selector => document.querySelector(selector)?.getBoundingClientRect())`, при неудаче/beз результата берёт rect `.github-badge`, затем вызывает новый метод `page.screenshot({clip,...})`. Минимальный diff, сохраняет обратную совместимость.
- **B:** передавать селектор в `RenderInput` из контроллера. Хуже: дублирует знание профиля и ломает текущий контракт `Renderer`.
- **C:** использовать `locator(selector).screenshot()` с опцией `clip`. Отклонено: `clip` у locator считается относительно элемента, а не документа; нужен именно абсолютный rect из `getBoundingClientRect()`.
- **D:** хардкод `.character` в `browser-renderer.ts`. Отклонено: бэкенд не должен знать детали конкретного профиля.

## Решение

### 1. `packages/profiles/src/types.ts`

В `ProfileConfig` добавить:

```ts
/** CSS selector of the element whose ClientRect defines the screenshot area. */
captureSelector?: string;
```

### 2. `packages/profiles/src/define-profile.ts`

В `validateConfig(raw)` валидировать `captureSelector`: если presente — строка, непустая, без обрезающих пробелов; в противном случае `fail('captureSelector: must be a non-empty string')`. `defineProfile` возвращает конфиг как есть, так что поле автоматически попадёт в `Profile`.

### 3. `packages/profiles/src/berserk/manifest.ts`

Добавить `captureSelector: '.character',`.

### 4. `backend/src/rendering/browser-renderer.ts`

- Расширить `PageLike`:

```ts
screenshot(options: {
  path: undefined;
  type: 'png';
  omitBackground: boolean;
  clip: { x: number; y: number; width: number; height: number };
}): Promise<Buffer>;
```

- Добавить тип `ClientRectLike = { x: number; y: number; width: number; height: number }` и константу `DEFAULT_CAPTURE_SELECTOR = '.github-badge'`.
- Добавить приватный метод:

```ts
private async captureBadge(page: PageLike, selector?: string): Promise<Buffer> {
  const rect = await page.evaluate((sel: string) => {
    const el = document.querySelector(sel);
    if (!el) return null;
    const r = el.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) return null;
    return { x: r.x, y: r.y, width: r.width, height: r.height };
  }, selector ?? DEFAULT_CAPTURE_SELECTOR) as ClientRectLike | null;

  const clip = rect ?? await this.measureDefaultRect(page);
  return page.screenshot({
    path: undefined,
    type: 'png',
    omitBackground: true,
    clip,
  });
}
```

  Где `measureDefaultRect(page)` — тот же `evaluate`, но с `DEFAULT_CAPTURE_SELECTOR`; если и он вернул `null`, использовать `{x:0,y:0,width:0,height:0}`? Лучше: бросить `BadRequestException('capture: .github-badge not found')` — это защита от полностью сломанной страницы. Для berserk fallback работает.

- Заменить три вызова `page.locator('.github-badge').screenshot(...)` на:
  - `render()`: `await this.captureBadge(page, input.template.captureSelector)`
  - `renderFrames()` dom-source: `await this.captureBadge(page, input.template.captureSelector)`
  - `renderFrames()` каждый кадр: `await this.captureBadge(page, input.template.captureSelector)`

  Селектор берётся из `TemplateDefinition` (это `Profile & { assetDir: string }`), поэтому новое поле доступно без изменений `template.service`.

- Удалить `locator` из `PageLike`, если после замены он нигде не используется. Проверить grep.

### 5. Тесты

- `browser-renderer.spec.ts`: обновить мок `PageLike` — добавить `screenshot: jest.fn()` и `evaluate` теперь вызывается с селектором. Проверить:
  - профиль без `captureSelector` → `evaluate` вызван с `.github-badge`, `screenshot({clip: <rect>, ...})`;
  - профиль с `captureSelector: '.character'` → `evaluate` вызван с `.character`;
  - если `evaluate` вернул `null` → второй замер по `.github-badge`, `screenshot` всё равно вызван;
  - `renderFrames()` — dom-source и кадры идут через новый helper.
- `packages/profiles` — unit-тест `defineProfile` на валидацию `captureSelector` (пустая строка / не строка → ошибка).
- Обновить `docs`-заметки? Нет, новый док уже есть.
- e2e/golden: `berserk` PNG может измениться на ~1 px по краю — это ожидаемо и является целью. Остальные профили обязаны остаться байт-в-байт (у них fallback на прежний rect).

## Проверка

- `pnpm --filter @badges/profiles build`
- `pnpm --filter @badges/profiles test`
- `pnpm --filter badge-generator-backend test`
- `pnpm backend:test:e2e` (generate/html/gif/live-canvas) — сравнить golden PNG; для berserk ожидать个小 сдвиг/расширение области, для остальных — идентично.
- Вручную: открыть `http://localhost:3000/api/v1/generate/html?...template=berserk...` в Playwright/eval, убедиться, что `clip` равен `getBoundingClientRect()` `.character` (`~x=0.28,y=0.94,w=562.89,h=562.89`).

## Риски

- Дробные координаты `clip`: Playwright принимает числа, но для консистентности можно округлить до целых (решить при реализации, сверить golden).
- `omitBackground: true` на `page.screenshot` работает так же, как у locator.
- Третий вызов в `renderFrames()` делает лишний `evaluate` на кадр; при 8 fps × 1 s = 8 вызовов — negligibly.
