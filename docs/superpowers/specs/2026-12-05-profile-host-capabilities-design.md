# Профиль-объявленные host-возможности — короткий дизайн

## Намерение

Убрать знание конкретного эффекта (`jitter`) из бэкенда. Эффект — частная деталь графического профиля в `packages/profiles`; бэкенд должен знать только объявленные profile capabilities.

## Что найдено

- `backend/src/generation/generation.service.ts:97-98` — `profile?.slug === 'jitter'` для инъекции live-preview bootstrap.
- `backend/src/rendering/browser-renderer.ts:143,158-159` — `frame.slug === 'jitter'` для DOM-растра, передаваемого третьим аргументом в `setBadgeTime`.

Оба решения принимаются бэкендом по имени эффекта, хотя требование задаётся профилем.

## Цели

- В `backend/src` нет имени эффекта в коде принятия решений.
- Поведение HTML/GIF не меняется: bootstrap и DOM-source включаются ровно там, где сейчас.
- Возможность объявляется в манифесте профиля и проверяется валидатором.

## Non-goals

- Не трогать общий контракт рендера: селектор `.github-badge`, проверку шрифта `Lipstick Rage`, имя `window.setBadgeTime`.
- Не переименовывать и не переносить e2e-фикстуры с конкретными профилями.
- Не менять API клиентского хука `setBadgeTime(t, slug, source?)`.

## Подходы

- **A (выбран):** добавить в `AnimationProfile` опциональные булевы capability-флаги; профиль объявляет их у своего эффекта; бэкенд читает флаги. Минимальный diff, сохранена пиксельная стабильность.
- **B:** перенести получение DOM-растра и live-режим в клиент профиля. Бэкенд не знает про source, но нужен экспериментальный `drawElementImage` и возможна смена пикселей GIF. Отклонён.
- **C:** удалить live-preview bootstrap. Ломает WATCH e2e. Отклонён.

## Решение

1. `packages/profiles/src/types.ts`: в `AnimationProfile` поля `livePreview?: boolean` и `sourceFromDom?: boolean`.
   - `livePreview` — хосту нужно пометить HTML как live-превью в WATCH-режиме.
   - `sourceFromDom` — хосту нужно один раз снять растр badge из DOM и передать его в `setBadgeTime` как `sourceDataUrl`.
2. `packages/profiles/src/define-profile.ts`: валидировать оба флага как boolean и сохранять их в разобранном профиле (сейчас объект собирается явно).
3. `packages/profiles/src/garrison-cat-badge/manifest.ts`: у эффекта `jitter` выставить оба флага.
4. `backend/src/generation/generation.service.ts`: условие `isWatchMode() && profile?.livePreview === true`; в атрибуте `data-badge-live-preview` использовать `profile.slug` вместо константы.
5. `backend/src/rendering/browser-renderer.ts`: заменить `jitterSource` на generic `domSource`; список slug'ов, требующих source, брать из `input.template.animations` по флагу `sourceFromDom`; растра сделать один раз до цикла и отдать только первому кадру такого slug (как сейчас).
6. Тесты: в unit-спеках проверять флаги на синтетическом профиле без имени эффекта; e2e-фикстуры оставить как есть. Обновить `html-generation.spec.ts` и `browser-renderer.spec.ts` под новуюgeneric-логику.

## Проверка

- тесты пакета `packages/profiles` — валидация манифеста и флагов.
- `pnpm --filter badge-generator-backend test` — unit-спеки генерации и рендера; golden PNG должен остаться байт-в-байт.
- grep: `rg -n "jitter" backend/src` — только фикстуры в тестах, ни одного в implementation-коде.
