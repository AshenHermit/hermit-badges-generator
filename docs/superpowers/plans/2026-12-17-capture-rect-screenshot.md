# Capture-Rect Screenshot Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Снимать область скриншота по `getBoundingClientRect()` элемента, заданного профилем, вместо фиксированного `.github-badge`.

**Architecture:** Профиль объявляет `captureSelector?: string` в манифесте. `BrowserRenderer` через `page.evaluate` получает ClientRect этого элемента и вызывает новый `page.screenshot({ clip })`, с fallback на `.github-badge`, если элемент не найден. Логика вынесена в один helper, используемый во всех трёх путях захвата.

**Tech Stack:** TypeScript, NestJS, Playwright (`playwright-core`), Vitest, Jest.

**Spec:** `docs/superpowers/specs/2026-12-17-capture-rect-screenshot-design.md`

## Global Constraints

- `captureSelector?: string` — одно поле на весь профиль; per-animation override не добавлять.
- Fallback при отсутствии/вырожденном rect — `.github-badge`, без падения.
- Старые профили без поля обязаны оставаться байт-в-байт совместимыми по области снимка.
- Не менять CSS berserk, HTML-оболочку, `window.setBadgeTime`, capability-флаги и формат API.
- Скриншот: `{ path: undefined, type: 'png', omitBackground: true, clip: { x, y, width, height } }`.
- Селектор по умолчанию: `.github-badge`. Бerserk: `.character`.

## Review Focus

- Профиль без `captureSelector` → замер по `.github-badge`, результат как раньше → тест в Task 3 проверяет аргумент `evaluate` и `clip`.
- `captureSelector: '.character'` → замер именно `.character`, clip равен его rect → тест в Task 3.
- Элемент не найден или `width/height <= 0` → повторный замер `.github-badge`, `screenshot` всё равно вызван → тест в Task 3.
- `renderFrames()` dom-source кадр и обычные кадры идут через helper → тест в Task 3.
- Валидация манифеста: пустая/не строковая строка `captureSelector` отвергается → тест в Task 1.

---

### Task 1: Manifest field + validation

**Files:**
- Modify: `packages/profiles/src/types.ts:62-67`
- Modify: `packages/profiles/src/define-profile.ts:358-388`
- Modify: `packages/profiles/src/define-profile.test.ts`
- Modify: `packages/profiles/src/berserk/manifest.ts`

**Interfaces:**
- Consumes: `ProfileConfig`, `defineProfile`, `fail()` из `define-profile.ts`.
- Produces: `ProfileConfig.captureSelector?: string`; berserk profile имеет `captureSelector: '.character'`.

- [ ] **Step 1: Write failing validation tests**

Добавить в `packages/profiles/src/define-profile.test.ts`:

```ts
  it('rejects a non-string captureSelector', () => {
    expect(() =>
      defineProfile({
        id: 'test',
        variables: BASE_VARIABLES as unknown as typeof BASE_VARIABLES[number][],
        captureSelector: 42,
      } as never),
    ).toThrow(/captureSelector: must be a non-empty string/);
  });

  it('rejects an empty captureSelector', () => {
    expect(() =>
      defineProfile({
        id: 'test',
        variables: BASE_VARIABLES as unknown as typeof BASE_VARIABLES[number][],
        captureSelector: '   ',
      }),
    ).toThrow(/captureSelector: must be a non-empty string/);
  });

  it('preserves a valid captureSelector', () => {
    const config = defineProfile({
      id: 'test',
      variables: BASE_VARIABLES as unknown as typeof BASE_VARIABLES[number][],
      captureSelector: '.character',
    });
    expect(config.captureSelector).toBe('.character');
  });
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `pnpm --filter @badges/profiles test -- define-profile`
Expected: FAIL (`captureSelector` не валидируется /不存在).

- [ ] **Step 3: Implement field and validation**

В `packages/profiles/src/types.ts` добавить в `ProfileConfig`:

```ts
  /** CSS selector whose ClientRect defines the screenshot capture area. */
  captureSelector?: string;
```

В `packages/profiles/src/define-profile.ts` внутри `validateConfig(raw)` добавить:

```ts
  if (config.captureSelector !== undefined) {
    if (
      typeof config.captureSelector !== 'string' ||
      config.captureSelector.trim().length === 0
    ) {
      throw fail('captureSelector: must be a non-empty string');
    }
  }
```

В `packages/profiles/src/berserk/manifest.ts` в объект `defineProfile({...})` добавить сразу после `id`:

```ts
  captureSelector: '.character',
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `pnpm --filter @badges/profiles test`
Expected: PASS, включая новые кейсы и `index.test.ts`.

- [ ] **Step 5: Commit**

```bash
git add packages/profiles/src/types.ts packages/profiles/src/define-profile.ts packages/profiles/src/define-profile.test.ts packages/profiles/src/berserk/manifest.ts
git commit -m "feat(profiles): add captureSelector manifest field"
```

---

### Task 2: Extend PageLike with page.screenshot

**Files:**
- Modify: `backend/src/rendering/browser-renderer.ts:16-27`

**Interfaces:**
- Consumes: `PageLike`.
- Produces: `PageLike.screenshot(options)` signature; `locator` remains until Task 3 removes its uses.

- [ ] **Step 1: Write failing type-level test**

В `browser-renderer.spec.ts` в `fakePage()` добавить в возвращаемый объект `screenshot` уже есть; изменить cast:

```ts
    page: { goto, evaluate, locator, screenshot, close } as unknown as PageLike,
```

(сейчас `screenshot` не входит в cast — тест упадёт компиляцией/типом после extension, но до реализации поле не нужно). Подтвердить, что `pnpm --filter badge-generator-backend test` сейчас компилируется без `screenshot` в `PageLike`.

- [ ] **Step 2: Implement interface extension**

В `backend/src/rendering/browser-renderer.ts` в `PageLike` добавить метод:

```ts
  screenshot(options: {
    path: undefined;
    type: 'png';
    omitBackground: boolean;
    clip: { x: number; y: number; width: number; height: number };
  }): Promise<Buffer>;
```

Оставить `locator(...)` пока используется в Task 3.

- [ ] **Step 3: Verify compilation**

Run: `pnpm --filter badge-generator-backend build` (или `tsc --noEmit`),
Expected: без ошибок типов.

- [ ] **Step 4: Commit**

```bash
git add backend/src/rendering/browser-renderer.ts
git commit -m "refactor(backend): add page.screenshot with clip to PageLike"
```

---

### Task 3: captureBadge helper and replace all screenshot calls

**Files:**
- Modify: `backend/src/rendering/browser-renderer.ts:16-27,88-120,160-217`
- Modify: `backend/src/rendering/browser-renderer.spec.ts:16-18,32-58,65-91,205-245,247-...`

**Interfaces:**
- Consumes: `PageLike.screenshot` from Task 2; `TemplateDefinition.captureSelector` from Task 1.
- Produces: `BrowserRenderer.captureBadge(page, selector?): Promise<Buffer>` — приватный helper; три вызова заменены.

- [ ] **Step 1: Write failing tests**

В `browser-renderer.spec.ts` заменить `SCREENSHOT_OPTIONS`:

```ts
const RECT = { x: 0.28, y: 0.94, width: 562.89, height: 562.89 };
const SCREENSHOT_OPTIONS = {
  path: undefined,
  type: 'png' as const,
  omitBackground: true,
  clip: RECT,
};
```

В `fakePage()` и `fakeFramePage()` `evaluate` должен возвращать `RECT` на запрос rect (добавить ветку):

```ts
    if (source.includes('getBoundingClientRect')) return RECT;
```

Обновить/добавить тесты:

```ts
  it('measures .github-badge when the profile has no captureSelector', async () => {
    const { page, evaluate, screenshot } = fakePage();
    // ... injected browser/renderer как в первом тесте ...
    await renderer.render({ template: definition, values });
    expect(evaluate.mock.calls.some(([fn, arg]) =>
      String(fn).includes('getBoundingClientRect') && arg === '.github-badge')).toBe(true);
    expect(screenshot).toHaveBeenCalledWith(SCREENSHOT_OPTIONS);
  });

  it('measures the declared captureSelector element', async () => {
    const captureDefinition: TemplateDefinition = { ...definition, captureSelector: '.character' };
    const { page, evaluate, screenshot } = fakePage();
    // ... renderer ...
    await renderer.render({ template: captureDefinition, values });
    expect(evaluate.mock.calls.some(([fn, arg]) =>
      String(fn).includes('getBoundingClientRect') && arg === '.character')).toBe(true);
    expect(screenshot).toHaveBeenCalledWith(SCREENSHOT_OPTIONS);
  });

  it('falls back to .github-badge when the selector yields no rect', async () => {
    const { page, evaluate, screenshot } = fakePage();
    evaluate.mockImplementation(async (fn: unknown, arg?: unknown) => {
      const source = String(fn);
      if (source.includes('fonts.check')) return true;
      if (source.includes('__badgeInit')) return 'done';
      if (source.includes('getBoundingClientRect') && arg === '.character') return null;
      if (source.includes('getBoundingClientRect')) return RECT;
      return undefined;
    });
    // ... renderer.render({ template: {...definition, captureSelector: '.character'}, values }) ...
    const rectCalls = evaluate.mock.calls.filter(([fn]) =>
      String(fn).includes('getBoundingClientRect'));
    expect(rectCalls).toHaveLength(2);
    expect(rectCalls[1][1]).toBe('.github-badge');
    expect(screenshot).toHaveBeenCalledWith(SCREENSHOT_OPTIONS);
  });
```

В `renderFrames` тесте `expect(screenshot).toHaveBeenCalledTimes(2)` и `toHaveBeenCalledWith(SCREENSHOT_OPTIONS)` остаются; добавить проверку, что `locator` не вызывался, а `evaluate` с `getBoundingClientRect` вызывался 2 раза (или 3 при dom-source). В dom-source тесте заменить `expect(locator).toHaveBeenCalledTimes(1)` на проверку двух вызовов rect.

- [ ] **Step 2: Run tests to verify they fail**

Run: `pnpm --filter badge-generator-backend test -- browser-renderer`
Expected: FAIL — `screenshot` вызывается со старыми опциями, `evaluate` не получает селектор.

- [ ] **Step 3: Implement helper and replace calls**

В `backend/src/rendering/browser-renderer.ts`:

1) Добавить тип и константу near `CLIENT_INIT_TIMEOUT_MS`:

```ts
type CaptureRect = { x: number; y: number; width: number; height: number };
const DEFAULT_CAPTURE_SELECTOR = '.github-badge';
```

2) Добавить приватный метод класса `BrowserRenderer`:

```ts
  private async measureRect(page: PageLike, selector: string): Promise<CaptureRect | null> {
    const rect = (await page.evaluate((sel: string) => {
      const el = document.querySelector(sel);
      if (!el) return null;
      const r = el.getBoundingClientRect();
      if (r.width <= 0 || r.height <= 0) return null;
      return { x: r.x, y: r.y, width: r.width, height: r.height };
    }, selector)) as CaptureRect | null;
    return rect;
  }

  private async captureBadge(page: PageLike, selector?: string): Promise<Buffer> {
    const rect =
      (await this.measureRect(page, selector ?? DEFAULT_CAPTURE_SELECTOR)) ??
      (await this.measureRect(page, DEFAULT_CAPTURE_SELECTOR));
    if (!rect) {
      throw new BadRequestException('capture: .github-badge element not found');
    }
    return page.screenshot({
      path: undefined,
      type: 'png',
      omitBackground: true,
      clip: rect,
    });
  }
```

3) Заменить в `render()` (строка 105):

```ts
      return await this.captureBadge(page, input.template.captureSelector);
```

4) Заменить в `renderFrames()` dom-source (строки 166-170) и в цикле (строки 211-215):

```ts
            const sourcePng = await this.captureBadge(page, input.template.captureSelector);
...
        screenshots.push(await this.captureBadge(page, input.template.captureSelector));
```

5) Удалить `locator` из `PageLike` и из всех моков, если grep не находит других использований:

Run: `rg -n "locator" backend/src`
Expected: только в тестах до удаления; после — ни одного.

- [ ] **Step 4: Run tests to verify they pass**

Run: `pnpm --filter badge-generator-backend test -- browser-renderer`
Expected: PASS, все кейсы про fallback и селектор.

- [ ] **Step 5: Commit**

```bash
git add backend/src/rendering/browser-renderer.ts backend/src/rendering/browser-renderer.spec.ts
git commit -m "feat(backend): capture badge screenshots by element ClientRect"
```

---

### Task 4: Full verification

**Files:** none (verification only)

**Interfaces:**
- Consumes: все предыдущие задачи.

- [ ] **Step 1: Unit tests**

Run:
```bash
pnpm --filter @badges/profiles build
pnpm --filter @badges/profiles test
pnpm --filter badge-generator-backend test
```
Expected: all PASS.

- [ ] **Step 2: E2E / golden**

Run: `pnpm backend:test:e2e`
Expected: generate/html/gif/live-canvas проходят; golden PNG для berserk может отличаться на ~1 px по краю (ожидаемо), остальные профили — байт-в-байт.

- [ ] **Step 3: Manual browser check**

Открыть `http://localhost:3000/api/v1/generate/html?...template=berserk...`, в.evaluate проверить, что `clip` равен rect `.character` (`~x=0.28,y=0.94,w=562.89,h=562.89`) и что png из `/generate` больше не обрезает рамку.

- [ ] **Step 4: Final commit / status**

```bash
git status --short
```
Expected: рабочее дерево чистое, все изменения закоммичены.
