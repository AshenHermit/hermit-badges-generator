# Params processor и expressions

Params processor — панель в генераторе бейджей, которая позволяет вычислять значения параметров **на бэкенде во время генерации бейджа**. Код и datasources выполняются при каждом запросе `/api/v1/generate`; в URL передаётся только конфигурация процессора, а не заранее вычисленные значения.

Frontend по-прежнему запускает код и expressions локально, но только как редакторскую проверку: чтобы показать ошибки в панели. Результаты этой проверки не попадают в URL.

## Быстрый сценарий

1. Откройте генератор и выберите шаблон.
2. В секции **Params processor** нажмите **Add datasource**.
3. Заполните поля:
   - **name** — `named_shields_io_source`;
   - **url** — `https://img.shields.io/github/actions/workflow/status/AshenHermit/hermit-badges-generator/deploy.yml?style=flat-square&label=deploy`.
4. Вставьте в поле **Code** код из раздела [Пример кода](#пример-кода).
5. Включите switch **expression** над нужным параметром или над полем **animation**.
6. В появившемся текстовом поле введите expression, например `indicatorColor` или `animation`.
7. Нажмите **Apply**. В preview, generated link и iframe URL появится параметр `_processor` с закодированной конфигурацией.
8. При каждом запросе бейджа бэкенд заново получает datasource, выполняет код и expression, рендерит бейдж и обновляет кеш, если значение источника изменилось.

## Datasources

Datasource — именованный внешний SVG/XML-источник.

| Поле | Назначение |
| --- | --- |
| `name` | Имя, под которым источник доступен в коде. |
| `url` | Публичный HTTP/HTTPS URL, откуда бэкенд загружает SVG/XML. |

После загрузки источник доступен в блоке кода как `datasources["<name>"]`. У него есть поле `root` — разобранный SVG/XML:

```js
datasources["named_shields_io_source"].root.getElementsByTagName("text")[1].textContent
```

На бэкенде SVG/XML разбирается лёгким парсером. Адаптер `root` поддерживает `getElementsByTagName(tag)` и `textContent`; это те же вызовы, что и в редакторской проверке в браузере.

Бэкенд может загрузить любой публичный HTTP/HTTPS URL, но блокирует private, loopback, link-local и metadata IP-адреса. В редакторе браузерная проверка источника всё ещё может показать ошибку CORS; на генерацию бейджа это не влияет.

## Code block

Поле **Code** выполняется на бэкенде в изолированном worker/VM с таймаутом 1000 мс. Переменные, объявленные через `let`, `const` или `var`, становятся доступны в expression-полях.

Доступные имена в блоке кода:

- `datasources` — объект с загруженными источниками;
- все переменные, объявленные в самом блоке кода.

В редакторе код по-прежнему выполняется локально, чтобы показать ошибку под полем **Code**. Если код падает на бэкенде, expression-поля не вычисляются и параметры используют literal-значения.

### Пример кода

```js
let deployState = datasources["named_shields_io_source"].root.getElementsByTagName("text")[1].textContent;
let animation = "wheel-spin";
let indicatorColor = "#A6FF7D";
if (deployState == "failing"){
	animation = "wheel-spin-glitch";
	indicatorColor = "#C8A875";
}
else if (deployState == "running" || deployState == "pending"){
	animation = "wheel-spin-fast";
	indicatorColor = "#FFE457";
}
else if (deployState == "cancelled" || deployState == "skipped" || deployState == "unknown"){
	animation = "wheel-still";
	indicatorColor = "#555";
}
```

Здесь `deployState` читает текст из SVG shields.io, а `animation` и `indicatorColor` выбираются по статусу workflow.

## Expression-поля

Switch **expression** есть над каждым параметром шаблона и над полем **animation**.

- **Выключен** — обычное поле параметра: строка, цвет, число, select или slug анимации.
- **Включён** — текстовое поле, куда вводится целиком JavaScript-выражение.

Expression — это весь текст поля, а не шаблон с `{{ ... }}`. Примеры корректных expression:

```js
indicatorColor
animation
deployState === "passing" ? "#A6FF7D" : "#C8A875"
```

Результат expression преобразуется в строку. Для `null` и `undefined` подставляется пустая строка.

Пустое expression-поле не вызывает ошибку: параметр сохраняет обычное (literal) значение. Если выражение написано неверно, в редакторе под полем показывается ошибка, а на бэкенде параметр снова использует literal-значение.

Переключение expression-режима не стирает обычное значение параметра: при выключенном switch возвращается предыдущий ввод.

## Пример: динамический статус deploy

Datasource из быстрого сценария и код из [примера](#пример-кода) дают переменные `animation` и `indicatorColor`.

1. Включите **expression** для параметра цвета и введите:

   ```js
   indicatorColor
   ```

2. Включите **expression** для поля **animation** и введите:

   ```js
   animation
   ```

3. Нажмите **Apply**.

Если при генерации статус deploy равен `passing`, бэкенд подставит `#A6FF7D` и `wheel-spin`. Если `failing` — `#C8A875` и `wheel-spin-glitch`. При изменении ответа shields.io меняется fingerprint datasource, ключ кеша становится другим, и рендерится новый бейдж.

## Что попадает в URL

Конфигурация процессора передаётся в query-параметре `_processor` как base64url от JSON schema version `1`:

```json
{
  "version": 1,
  "datasources": [{ "name": "named_shields_io_source", "url": "https://…" }],
  "code": "let indicatorColor = '#A6FF7D';",
  "expressionMode": { "borderColor": true, "animation": true },
  "expressions": { "borderColor": "indicatorColor", "animation": "animation" }
}
```

Пример ссылки:

```text
/api/v1/generate?template=hermit-frame&left=Hello&_processor=eyJ2ZXJzaW9uIjoxLC...
```

В URL попадают:

- literal-значения параметров;
- `_processor` с datasources, кодом, expressionMode и expressions.

В URL не попадают заранее вычисленные значения expressions: они определяются только во время генерации на бэкенде. Служебные ключи (`template`, `format`, `height`, `animation`, `_`, `_processor`) не считаются параметрами шаблона.

## Кеш и ошибки

| Ситуация | Поведение |
| --- | --- |
| Значение datasource изменилось | Fingerprint меняется → новый ключ кеша → бейдж перерисовывается. |
| Datasource недоступен или вернул ошибку | Fallback на literal-значения + короткий TTL 60 секунд (ключ по минутному bucket). |
| SVG/XML не разбирается | То же, что при недоступном источнике. |
| Ошибка в блоке **Code** на бэкенде | Expression-поля не вычисляются; используются literal-значения. |
| Пустое expression-поле | Ошибки нет; используется обычное значение. |
| Неверный JavaScript в expression | В редакторе ошибка под полем; на бэкенде используется literal-значение. |
| Превышение лимитов конфигурации | Конфигурация отклоняется: до 8 datasources, code до 8 КБ, expression до 2 КБ, JSON до 16 КБ. |
| Перезагрузка страницы или смена шаблона | Состояние Params processor не сохраняется. |

Код выполняется в изолированном worker/VM на бэкенде и не получает доступ к серверному процессу. В редакторе код всё ещё выполняется через `new Function` только для проверки ошибок.
