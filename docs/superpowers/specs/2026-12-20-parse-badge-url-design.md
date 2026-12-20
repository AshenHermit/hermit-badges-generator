# Parse Badge URL Design

## Backlog Ready Spec

### Verdict
READY WITH RISKS

### Source
Brief / issue / roadmap item: РїРѕР»СЊР·РѕРІР°С‚РµР»СЊСЃРєРёР№ С‡РµРєР»РёСЃС‚ В«РїР°СЂСЃРµСЂ СЃСЃС‹Р»РєРё РЅР° Р±РµР№РґР¶ СЃ Р·Р°РїРѕР»РЅРµРЅРЅС‹РјРё РЅР°СЃС‚СЂРѕР№РєР°РјРёВ» (4 РїСѓРЅРєС‚Р°).
Related issues: `gh issue list` РїСѓСЃС‚ (issues РЅРµ Р·Р°РІРµРґРµРЅС‹).
Related code:
- `frontend/src/app/page.tsx` вЂ” РІС‹Р±РѕСЂ С€Р°Р±Р»РѕРЅР°, `SelectedGenerator key={selected?.id}`.
- `frontend/src/hooks/use-generator.ts` вЂ” СЃРѕСЃС‚РѕСЏРЅРёРµ РіРµРЅРµСЂР°С‚РѕСЂР° (`useGenerator(template)`), `buildGenerateSearch`, `appliedDraft`, `previewUrl/linkUrl/iframeUrl`.
- `frontend/src/lib/api.ts` вЂ” `buildGenerateSearch`, `buildAbsoluteGenerateUrl`, `defaultValues`, `defaultAnimation`, `clampHeight`.
- `frontend/src/lib/processor-config.ts` вЂ” `encodeProcessorConfig`, `hasProcessorConfig`, `toBackendProcessorConfig`.
- `frontend/src/components/template-list.tsx` вЂ” Р·Р°РіРѕР»РѕРІРѕРє В«TemplatesВ» (СЃС‚СЂРѕРєРё 73вЂ“76), РєСѓРґР° СЃС‚Р°РІРёС‚СЃСЏ РєРЅРѕРїРєР° Parse URL.
- `frontend/src/components/generator-panel.tsx` вЂ” `Tabs` В«Render | IFrameВ» (СЃС‚СЂРѕРєРё 131вЂ“145), РїРѕР»Рµ `generated-link` + `CopyButton` (185вЂ“206), `ParamsProcessorPanel`, РїРѕР»СЏ format/height/animation/parameters.
- `backend/src/generation/query-parser.ts` вЂ” РїСЂР°РІРёР»Р° РІР°Р»РёРґР°С†РёРё generate-Р·Р°РїСЂРѕСЃР°.
- `backend/src/generation/processor-config.ts` вЂ” С„РѕСЂРјР°С‚ Рё Р»РёРјРёС‚С‹ `_processor`.
- `backend/src/templates/template-params.service.ts` вЂ” РЅРµРёР·РІРµСЃС‚РЅС‹Рµ РєР»СЋС‡Рё в†’ РѕС€РёР±РєР°.

### User Outcome
РџРѕР»СЊР·РѕРІР°С‚РµР»СЊ РјРѕР¶РµС‚ РІСЃС‚Р°РІРёС‚СЊ РіРѕС‚РѕРІСѓСЋ СЃСЃС‹Р»РєСѓ `/api/v1/generate?...` (РёР· РїР°РЅРµР»Рё, curl, С‡СѓР¶РѕРіРѕ СЃРѕРѕР±С‰РµРЅРёСЏ) РІ В«Parse URLВ» РёР»Рё РѕС‚РєСЂС‹С‚СЊ СЃС‚СЂР°РЅРёС†Сѓ СЃ `?url=...`, СѓРІРёРґРµС‚СЊ, С‡С‚Рѕ СЂР°СЃРїРѕР·РЅР°РЅРѕ Рё РєР°РєРёРµ РїРѕР»СЏ Р±РёС‚С‹Рµ, Рё РѕРґРЅРёРј РЅР°Р¶Р°С‚РёРµРј РѕС‚РєСЂС‹С‚СЊ Р±РµР№РґР¶ РІ СЂРµРґР°РєС‚РѕСЂРµ СЃ Р·Р°РїРѕР»РЅРµРЅРЅС‹РјРё РїР°СЂР°РјРµС‚СЂР°РјРё Рё РїСЂРµРІСЊСЋ. РЎРїСЂР°РІР° РѕС‚ С‚Р°Р±РѕРІ РїРѕСЏРІР»СЏРµС‚СЃСЏ РєРЅРѕРїРєР° РєРѕРїРёСЂРѕРІР°РЅРёСЏ СЃСЃС‹Р»РєРё РЅР° СЃС‚СЂР°РЅРёС†Сѓ СЂРµРґР°РєС‚РёСЂРѕРІР°РЅРёСЏ СЃ С‚РµРєСѓС‰РёРјРё РЅР°СЃС‚СЂРѕР№РєР°РјРё.

### Problem
РЎРµР№С‡Р°СЃ СЂРµРґР°РєС‚РѕСЂ СЃС‚Р°СЂС‚СѓРµС‚ С‚РѕР»СЊРєРѕ СЃ РґРµС„РѕР»С‚РѕРІ РІС‹Р±СЂР°РЅРЅРѕРіРѕ С€Р°Р±Р»РѕРЅР°; РїРµСЂРµРЅРµСЃС‚Рё РЅР°СЃС‚СЂРѕР№РєРё РёР· СЃРіРµРЅРµСЂРёСЂРѕРІР°РЅРЅРѕР№ СЃСЃС‹Р»РєРё РЅРµР»СЊР·СЏ. РЎСЃС‹Р»РєСѓ РЅР° СЃРѕСЃС‚РѕСЏРЅРёРµ СЂРµРґР°РєС‚РѕСЂР° СЃРєРѕРїРёСЂРѕРІР°С‚СЊ С‚РѕР¶Рµ РЅРµР»СЊР·СЏ.

### Scope
In:
- РљРЅРѕРїРєР° В«Parse URLВ» РІ С€Р°РїРєРµ Р±РѕРєРѕРІРѕР№ РїР°РЅРµР»Рё Templates (СЃРїСЂР°РІР°).
- РњРѕРґР°Р»СЊРЅРѕРµ РѕРєРЅРѕ: textarea/input РґР»СЏ СЃСЃС‹Р»РєРё, РїР°СЂСЃРёРЅРі, СЃС‚Р°С‚РёСЃС‚РёРєР° (slug С€Р°Р±Р»РѕРЅР°, format, height, animation, СЂР°СЃРїРѕР·РЅР°РЅРЅС‹Рµ РїР°СЂР°РјРµС‚СЂС‹, datasources: РєРѕР»РёС‡РµСЃС‚РІРѕ/РёРјРµРЅР°, РЅР°Р»РёС‡РёРµ `code`, `expressionMode`, `expressions`), СЃРїРёСЃРѕРє РѕС€РёР±РѕРє; РєРЅРѕРїРєР° В«РћС‚РєСЂС‹С‚СЊВ» (disabled РїСЂРё РѕС‚СЃСѓС‚СЃС‚РІРёРё РІР°Р»РёРґРЅРѕРіРѕ slug С€Р°Р±Р»РѕРЅР° РёР»Рё РµСЃР»Рё С€Р°Р±Р»РѕРЅ РЅРµ РЅР°Р№РґРµРЅ РІ Р·Р°РіСЂСѓР¶РµРЅРЅРѕРј СЃРїРёСЃРєРµ).
- Query-РїР°СЂР°РјРµС‚СЂ РіР»Р°РІРЅРѕР№ СЃС‚СЂР°РЅРёС†С‹ `?url=<encodeURIComponent(generateUrl)>`: РїСЂРё Р·Р°РіСЂСѓР·РєРµ РїР°СЂСЃРёС‚ Рё РѕС‚РєСЂС‹РІР°РµС‚ С€Р°Р±Р»РѕРЅ СЃ Р·Р°РїРѕР»РЅРµРЅРЅС‹РјРё РїР°СЂР°РјРµС‚СЂР°РјРё; РѕС€РёР±РєРё РїРѕРєР°Р·С‹РІР°СЋС‚СЃСЏ РІ СЂРµРґР°РєС‚РѕСЂРµ (СѓРІРµРґРѕРјР»РµРЅРёРµ/Р±Р°РЅРЅРµСЂ РЅР°Рґ РїР°РЅРµР»СЊСЋ), РІР°Р»РёРґРЅС‹Рµ С‡Р°СЃС‚Рё РїСЂРёРјРµРЅСЏСЋС‚СЃСЏ.
- РљРЅРѕРїРєР° РєРѕРїРёСЂРѕРІР°РЅРёСЏ СЃСЃС‹Р»РєРё РЅР° СЃС‚СЂР°РЅРёС†Сѓ СЂРµРґР°РєС‚РёСЂРѕРІР°РЅРёСЏ: `origin + pathname + "?url=" + encodeURIComponent(generator.linkUrl)`; СЃРїСЂР°РІР° РѕС‚ С‚Р°Р±РѕРІ Render | IFrame.

Out:
- РР·РјРµРЅРµРЅРёРµ backend/С„РѕСЂРјР°С‚Р° `/api/v1/generate`.
- Р“РµРЅРµСЂР°С†РёСЏ РєРѕСЂРѕС‚РєРёС… СЃСЃС‹Р»РѕРє, С…СЂР°РЅРµРЅРёРµ СЃРѕСЃС‚РѕСЏРЅРёСЏ РЅР° СЃРµСЂРІРµСЂРµ, С€Р°СЂРёРЅРі С‡РµСЂРµР· Р‘Р”.
- РџР°СЂСЃРёРЅРі HTML/iframe-СЃСЃС‹Р»РѕРє (`/api/v1/generate/html`) вЂ” С‚РѕР»СЊРєРѕ generate-СЃСЃС‹Р»РєР°; html-СЃСЃС‹Р»РєР° СЃС‡РёС‚Р°РµС‚СЃСЏ РѕС€РёР±РєРѕР№ В«not a generate URLВ».
- РџРѕРґРґРµСЂР¶РєР° РјРЅРѕР¶РµСЃС‚РІРµРЅРЅС‹С… Р·РЅР°С‡РµРЅРёР№ РѕРґРЅРѕРіРѕ query-РїР°СЂР°РјРµС‚СЂР° (backend РёС… РѕС‚РІРµСЂРіР°РµС‚: `must be a single string value`).

### Proposed Implementation Direction
Likely files/modules:
- РќРѕРІС‹Р№ `frontend/src/lib/url-parser.ts` (+ `url-parser.test.ts`): С‡РёСЃС‚Р°СЏ С„СѓРЅРєС†РёСЏ
  `parseGenerateUrl(raw: string): ParsedBadgeLink` Р±РµР· Р·РЅР°РЅРёСЏ Рѕ РјРµС‚Р°РґР°РЅРЅС‹С… С€Р°Р±Р»РѕРЅР°:
  `{ url, template, format, height, animation, values, processor, stats, errors }`.
  РџСЂР°РІРёР»Р°:
  - РџСЂРёРЅРёРјР°С‚СЊ Р°Р±СЃРѕР»СЋС‚РЅС‹Р№ `http(s)://.../api/v1/generate?...` Рё РѕС‚РЅРѕСЃРёС‚РµР»СЊРЅС‹Р№ `/api/v1/generate?...`; РёРЅР°С‡Рµ РѕС€РёР±РєР° `invalid URL`.
  - `template` РѕР±СЏР·Р°С‚РµР»РµРЅ; `format` в€€ png/webp/gif (РёРЅР°С‡Рµ РґРµС„РѕР»С‚ png + РѕС€РёР±РєР°); `height` С†РµР»РѕРµ 1..1000 (РёРЅР°С‡Рµ РґРµС„РѕР»С‚ 60 + РѕС€РёР±РєР°); `_` РёРіРЅРѕСЂРёСЂРѕРІР°С‚СЊ.
  - `_processor`: base64url в†’ UTF-8 JSON, `version: 1`; РїСЂРѕРІРµСЂСЏС‚СЊ datasources (в‰¤8, name `/^[A-Za-z_][A-Za-z0-9_]*$/`, http/https url), code в‰¤8KB, expressionMode вЂ” bool-Р·Р°РїРёСЃСЊ, expressions вЂ” string-Р·Р°РїРёСЃСЊ в‰¤2KB. РџСЂРё С‡Р°СЃС‚РёС‡РЅРѕР№ РІР°Р»РёРґРЅРѕСЃС‚Рё Р·Р°РїРѕР»РЅСЏС‚СЊ С‡С‚Рѕ РјРѕР¶РЅРѕ, РѕС€РёР±РєРё РІ `errors`. РќРµРІР°Р»РёРґРЅС‹Р№ `_processor` С†РµР»РёРєРѕРј в†’ РѕС€РёР±РєР°, РєРѕРЅС„РёРі РїСѓСЃС‚РѕР№.
  - РћСЃС‚Р°Р»СЊРЅС‹Рµ РєР»СЋС‡Рё в†’ `values` (РєР°Рє РµСЃС‚СЊ, СЃС‚СЂРѕРєРё).
  - `stats`: `template`, `format`, `height`, `animation`, `paramCount`, `datasources: {name,url}[]`, `hasCode`, `hasExpressionMode`, `hasExpressions`.
- `validateParsedLink(parsed, template): { values, processor, errors }` (С‚Р°Рј Р¶Рµ) вЂ” СЃРІРµСЂРєР° СЃ `TemplateMetadata`: РЅРµРёР·РІРµСЃС‚РЅС‹Рµ РїР°СЂР°РјРµС‚СЂС‹ в†’ РѕС€РёР±РєР° РЅР° РєР»СЋС‡ (РІ СЂРµРґР°РєС‚РѕСЂРµ РЅРµ РїСЂРёРјРµРЅСЏСЋС‚СЃСЏ), РЅРµРёР·РІРµСЃС‚РЅС‹Р№ animation slug в†’ РѕС€РёР±РєР° + РѕС‚РєР°С‚ РЅР° `defaultAnimation`, РїР°СЂР°РјРµС‚СЂС‹ РїСЂРѕС„РёР»СЏ Р°РЅРёРјР°С†РёРё РјРµСЂР¶Р°С‚СЃСЏ РїРѕ С‚РµРј Р¶Рµ РїСЂР°РІРёР»Р°Рј, С‡С‚Рѕ `setAnimation`. `values` РґРѕРїРѕР»РЅСЏСЋС‚СЃСЏ РґРµС„РѕР»С‚Р°РјРё (`defaultValues` + `defaultAnimationValues`), СЂР°СЃРїР°СЂСЃРµРЅРЅС‹Рµ Р·РЅР°С‡РµРЅРёСЏ РїРµСЂРµРєСЂС‹РІР°СЋС‚ РґРµС„РѕР»С‚С‹.
- `frontend/src/lib/processor-config.ts`: РґРѕР±Р°РІРёС‚СЊ `decodeProcessorConfig(encoded): ProcessorConfig | null` (СЃРёРјРјРµС‚СЂРёС‡РЅРѕ encode, СЃ С‚РµРјРё Р¶Рµ РїСЂРѕРІРµСЂРєР°РјРё, С‡С‚Рѕ backend) Рё РёСЃРїРѕР»СЊР·РѕРІР°С‚СЊ РІ РїР°СЂСЃРµСЂРµ; datasources РїРѕР»СѓС‡Р°СЋС‚ `id` (crypto.randomUUID fallback РєР°Рє РІ `params-processor-panel.tsx`).
- `frontend/src/hooks/use-generator.ts`: СЂР°СЃС€РёСЂРёС‚СЊ API РјРµС‚РѕРґРѕРј `loadParsed(state: { values; format; height; animation; processorConfig })` вЂ” РѕРґРЅРёРј Р±Р°С‚С‡РµРј СЃС‚Р°РІРёС‚ РІСЃРµ СЃРѕСЃС‚РѕСЏРЅРёСЏ, `appliedDraft` = СЃРѕР±СЂР°РЅРЅС‹Р№ `buildGenerateSearch` СЃ processor, `refreshNonce=0` (dirty=false, РїСЂРµРІСЊСЋ СЃСЂР°Р·Сѓ РѕР±РЅРѕРІР»РµРЅРѕ). РћРїС†РёРѕРЅР°Р»СЊРЅРѕ РІС‚РѕСЂРѕР№ Р°СЂРіСѓРјРµРЅС‚ `initialState` РґР»СЏ СЃС‚Р°СЂС‚РѕРІРѕРіРѕ `?url=`.
- РќРѕРІС‹Р№ `frontend/src/components/parse-url-dialog.tsx`: Р±РµР· РІРЅРµС€РЅРµР№ dialog-Р±РёР±Р»РёРѕС‚РµРєРё (РІ `ui/` РЅРµС‚ dialog) вЂ” РїСЂРѕСЃС‚Р°СЏ РјРѕРґР°Р»РєР° РЅР° `fixed inset-0` + `role="dialog" aria-modal`, Р·Р°РєСЂС‹С‚РёРµ РїРѕ Escape/backdrop/РєРЅРѕРїРєРµ. Р’РЅСѓС‚СЂРё: РїРѕР»Рµ URL, РєРЅРѕРїРєР° В«ParseВ», СЃС‚Р°С‚РёСЃС‚РёРєР°, РѕС€РёР±РєРё, РєРЅРѕРїРєР° В«OpenВ».
- `frontend/src/components/template-list.tsx`: РїСЂРѕРї `onParseUrl` / РІСЃС‚СЂРѕРµРЅРЅР°СЏ РјРѕРґР°Р»РєР°; РєРЅРѕРїРєР° РІ `<header>` (flex justify-between) СЃ `aria-label="Parse URL"`.
- `frontend/src/app/page.tsx`: `useSearchParams()` (РѕР±РµСЂРЅСѓС‚СЊ РІ `<Suspense>` РґР»СЏ СЃР±РѕСЂРєРё Next 16), РїРѕСЃР»Рµ Р·Р°РіСЂСѓР·РєРё С€Р°Р±Р»РѕРЅРѕРІ: РµСЃР»Рё РµСЃС‚СЊ `url` вЂ” РїР°СЂСЃРёС‚СЊ, РЅР°Р№С‚Рё С€Р°Р±Р»РѕРЅ РїРѕ slug, РІС‹Р±СЂР°С‚СЊ РµРіРѕ Рё РїРµСЂРµРґР°С‚СЊ СЂР°СЃРїР°СЂСЃРµРЅРЅРѕРµ СЃРѕСЃС‚РѕСЏРЅРёРµ РІ `SelectedGenerator`; РѕС€РёР±РєРё РїР°СЂСЃРёРЅРіР° РїРѕРґРЅСЏС‚СЊ РІ СЃРѕСЃС‚РѕСЏРЅРёРµ СЃС‚СЂР°РЅРёС†С‹ Рё РїРѕРєР°Р·Р°С‚СЊ Р±Р°РЅРЅРµСЂРѕРј РІ `GeneratorPanel` (РЅРѕРІС‹Р№ РїСЂРѕРї `parseErrors?: string[]`). Р•СЃР»Рё slug РЅРµ РЅР°Р№РґРµРЅ вЂ” Р±Р°РЅРЅРµСЂ В«Template not foundВ» Рё РѕСЃС‚Р°С‘С‚СЃСЏ С‚РµРєСѓС‰РёР№ РІС‹Р±РѕСЂ. РџРѕСЃР»Рµ РїСЂРёРјРµРЅРµРЅРёСЏ `?url` РјРѕР¶РЅРѕ РѕР±РЅРѕРІРёС‚СЊ URL С‡РµСЂРµР· `history.replaceState` (РЅРµ РѕР±СЏР·Р°С‚РµР»СЊРЅРѕ, РЅРµ Р»РѕРјР°С‚СЊ back).
- `frontend/src/components/generator-panel.tsx`: СЂСЏРґРѕРј СЃ `TabsHighlight`/`TabsList` (РѕР±С‘СЂС‚РєР° flex, tabs СЃР»РµРІР°, РєРЅРѕРїРєР° СЃРїСЂР°РІР°) вЂ” `CopyButton` СЃ `content = buildEditorLink(generator.linkUrl)` Рё aria-label В«Copy editor linkВ»; С…РµР»РїРµСЂ `buildEditorLink(generateUrl)` РїРѕР»РѕР¶РёС‚СЊ РІ `lib/api.ts` (РёСЃРїРѕР»СЊР·СѓРµС‚ `window.location.origin+pathname` РІ СЂР°РЅС‚Р°Р№РјРµ, РґР»СЏ С‚РµСЃС‚РѕРІ РїСЂРёРЅРёРјР°С‚СЊ `base`).

Implementation notes:
- РџСЂРё РѕС‚РєСЂС‹С‚РёРё РёР· Parse URL РјРѕРґР°Р»РєР° Р·Р°РєСЂС‹РІР°РµС‚СЃСЏ, `onSelect(templateId)` + `loadParsed`.
- Р•СЃР»Рё `?url` РІРµРґС‘С‚ РЅР° С‚РѕС‚ Р¶Рµ С€Р°Р±Р»РѕРЅ, С‡С‚Рѕ РІС‹Р±СЂР°РЅ СЃРµР№С‡Р°СЃ, `SelectedGenerator` РЅРµ РїРµСЂРµРјРѕРЅС‚РёСЂСѓРµС‚СЃСЏ вЂ” СЃРѕСЃС‚РѕСЏРЅРёРµ РїСЂРёРјРµРЅСЏРµС‚СЃСЏ С‡РµСЂРµР· `loadParsed` (СЌС„С„РµРєС‚/РёРјРїРµСЂР°С‚РёРІРЅС‹Р№ РІС‹Р·РѕРІ), Р»РёР±Рѕ РєР»СЋС‡ СЂР°СЃС€РёСЂСЏРµС‚СЃСЏ nonce-РѕРј РїСЂРёРјРµРЅРµРЅРёСЏ.
- РџР°СЂСЃРµСЂ РЅРµ РґРѕР»Р¶РµРЅ Р±СЂРѕСЃР°С‚СЊ РёСЃРєР»СЋС‡РµРЅРёСЏ вЂ” РІСЃС‘ РІ `errors`.
- `generator.linkUrl` РїСѓСЃС‚РѕР№ РїСЂРё РѕС‚СЃСѓС‚СЃС‚РІРёРё С€Р°Р±Р»РѕРЅР° вЂ” РєРЅРѕРїРєР° РєРѕРїРёСЂРѕРІР°РЅРёСЏ disabled.

Reuse existing code: `buildGenerateSearch`, `defaultValues`, `defaultAnimation`, `defaultAnimationValues`, `clampHeight`, `EMPTY_PROCESSOR_CONFIG`, `hasProcessorConfig`, `encodeProcessorConfig`, `toBackendProcessorConfig`, `CopyButton`.

### Acceptance Criteria
- [x] Р’ С€Р°РїРєРµ В«TemplatesВ» СЃРїСЂР°РІР° РµСЃС‚СЊ РєРЅРѕРїРєР° В«Parse URLВ»; РѕС‚РєСЂС‹РІР°РµС‚ РјРѕРґР°Р»СЊРЅРѕРµ РѕРєРЅРѕ СЃ РїРѕР»РµРј РІРІРѕРґР°.
- [x] Р’СЃС‚Р°РІРєР° РІР°Р»РёРґРЅРѕР№ generate-СЃСЃС‹Р»РєРё РїРѕРєР°Р·С‹РІР°РµС‚: slug, format, height, animation, СЃРїРёСЃРѕРє РїР°СЂР°РјРµС‚СЂРѕРІ, datasources (РёРјРµРЅР°), РЅР°Р»РёС‡РёРµ code / expressionMode / expressions.
- [x] РљРЅРѕРїРєР° В«РћС‚РєСЂС‹С‚СЊВ» РІС‹Р±РёСЂР°РµС‚ С€Р°Р±Р»РѕРЅ, Р·Р°РїРѕР»РЅСЏРµС‚ РїР°СЂР°РјРµС‚СЂС‹, format, height, animation, processor config, Рё РїСЂРµРІСЊСЋ СЃРѕРѕС‚РІРµС‚СЃС‚РІСѓРµС‚ СЃСЃС‹Р»РєРµ.
- [x] Р‘РёС‚С‹Рµ РїРѕР»СЏ РЅРµ Р±Р»РѕРєРёСЂСѓСЋС‚ РїР°СЂСЃРёРЅРі: РІР°Р»РёРґРЅС‹Рµ РїСЂРёРјРµРЅСЏСЋС‚СЃСЏ, РѕС€РёР±РєРё РїРµСЂРµС‡РёСЃР»РµРЅС‹ РІ СЃС‚Р°С‚РёСЃС‚РёРєРµ РјРѕРґР°Р»РєРё Рё/РёР»Рё Р±Р°РЅРЅРµСЂРѕРј РІ СЂРµРґР°РєС‚РѕСЂРµ.
- [x] `?url=<generateUrl>` РЅР° РіР»Р°РІРЅРѕР№ РѕС‚РєСЂС‹РІР°РµС‚ С€Р°Р±Р»РѕРЅ СЃ Р·Р°РїРѕР»РЅРµРЅРЅС‹РјРё РїР°СЂР°РјРµС‚СЂР°РјРё; РїСЂРё РѕС€РёР±РєР°С… Р±Р°РЅРЅРµСЂ РІРёРґРµРЅ РІ СЂРµРґР°РєС‚РѕСЂРµ.
- [x] РќРµРёР·РІРµСЃС‚РЅС‹Р№ slug С€Р°Р±Р»РѕРЅР° в†’ РїРѕРЅСЏС‚РЅР°СЏ РѕС€РёР±РєР°, СЂРµРґР°РєС‚РѕСЂ РѕСЃС‚Р°С‘С‚СЃСЏ СЂР°Р±РѕС‡РёРј.
- [x] РЎРїСЂР°РІР° РѕС‚ С‚Р°Р±РѕРІ Render | IFrame РµСЃС‚СЊ РєРЅРѕРїРєР° РєРѕРїРёСЂРѕРІР°РЅРёСЏ СЃСЃС‹Р»РєРё РЅР° СЃС‚СЂР°РЅРёС†Сѓ СЂРµРґР°РєС‚РёСЂРѕРІР°РЅРёСЏ РІРёРґР° `<origin><pathname>?url=<encoded generate url>`; РїРµСЂРµС…РѕРґ РїРѕ РЅРµР№ РІРѕСЃРїСЂРѕРёР·РІРѕРґРёС‚ С‚РµРєСѓС‰РµРµ СЃРѕСЃС‚РѕСЏРЅРёРµ.
- [x] `frontend` С‚РµСЃС‚С‹ Рё `check-types` Р·РµР»С‘РЅС‹Рµ.

### Validation
Automated:
- `pnpm --filter frontend test` (РёР»Рё `npm test` РІ `frontend/`) вЂ” РЅРѕРІС‹Рµ С‚РµСЃС‚С‹ `url-parser.test.ts` (РІР°Р»РёРґРЅС‹Р№ URL, РѕС‚РЅРѕСЃРёС‚РµР»СЊРЅС‹Р№ URL, Р±РёС‚С‹Рµ format/height/animation/processor, Р»РёРјРёС‚С‹ `_processor`, unknown params), `parse-url-dialog.test.tsx`, С‚РµСЃС‚С‹ `use-generator` РЅР° `loadParsed`, `generator-panel` РЅР° РєРЅРѕРїРєСѓ РєРѕРїРёСЂРѕРІР°РЅРёСЏ, `template-list` РЅР° РєРЅРѕРїРєСѓ Parse URL.
- `pnpm --filter frontend check-types`.
- `pnpm --filter frontend build` вЂ” РїСЂРѕРІРµСЂРёС‚СЊ, С‡С‚Рѕ `useSearchParams` РЅРµ Р»РѕРјР°РµС‚ СЃС‚Р°С‚РёС‡РµСЃРєСѓСЋ СЃР±РѕСЂРєСѓ (Suspense).
Manual:
- РЎРіРµРЅРµСЂРёСЂРѕРІР°С‚СЊ СЃСЃС‹Р»РєСѓ РІ РїР°РЅРµР»Рё в†’ РІСЃС‚Р°РІРёС‚СЊ РІ Parse URL в†’ РѕС‚РєСЂС‹С‚СЊ в†’ СЃСЂР°РІРЅРёС‚СЊ РїСЂРµРІСЊСЋ.
- РЎРєРѕРїРёСЂРѕРІР°С‚СЊ СЃСЃС‹Р»РєСѓ РЅР° СЂРµРґР°РєС‚РѕСЂ в†’ РѕС‚РєСЂС‹С‚СЊ РІ РЅРѕРІРѕР№ РІРєР»Р°РґРєРµ в†’ РїР°СЂР°РјРµС‚СЂС‹ СЃРѕРІРїР°РґР°СЋС‚.
- Р’СЃС‚Р°РІРёС‚СЊ URL СЃ РЅРµРІРµСЂРЅС‹Рј `height=abc` Рё РЅРµСЃСѓС‰РµСЃС‚РІСѓСЋС‰РёРј РїР°СЂР°РјРµС‚СЂРѕРј в†’ СѓРІРёРґРµС‚СЊ РѕС€РёР±РєРё Рё РїСЂРёРјРµРЅС‘РЅРЅС‹Рµ РІР°Р»РёРґРЅС‹Рµ РїРѕР»СЏ.

### Risks And Dependencies
- Next 16: `useSearchParams` С‚СЂРµР±СѓРµС‚ Suspense-РѕР±С‘СЂС‚РєРё РїСЂРё СЃР±РѕСЂРєРµ; РїСЂРѕРІРµСЂРёС‚СЊ `frontend/node_modules/next/dist/docs/01-app/03-api-reference/04-functions/use-search-params.md`.
- `?url` СЃРѕРґРµСЂР¶РёС‚ РІР»РѕР¶РµРЅРЅС‹Р№ URL вЂ” РґРІРѕР№РЅРѕРµ РєРѕРґРёСЂРѕРІР°РЅРёРµ РѕР±СЏР·Р°С‚РµР»СЊРЅРѕ; РґР»РёРЅРЅС‹Рµ `_processor` РјРѕРіСѓС‚ СѓРїРµСЂРµС‚СЊСЃСЏ РІ Р»РёРјРёС‚С‹ РґР»РёРЅС‹ URL Р±СЂР°СѓР·РµСЂР°/РїСЂРѕРєСЃРё.
- РџР°СЂСЃРµСЂ С„СЂРѕРЅС‚РµРЅРґР° РґРѕР»Р¶РµРЅ РїРѕРІС‚РѕСЂСЏС‚СЊ backend-РІР°Р»РёРґР°С†РёСЋ (`query-parser.ts`, `processor-config.ts`), РёРЅР°С‡Рµ РІРѕР·РјРѕР¶РµРЅ СЂР°Р·РЅС‹Р№ РІРµСЂРґРёРєС‚; РґСѓР±Р»РёСЂРѕРІР°РЅРёРµ РїСЂР°РІРёР» вЂ” СЂРёСЃРє РґСЂРµР№С„Р°.
- `SelectedGenerator` РјРѕРЅС‚РёСЂСѓРµС‚СЃСЏ РїРѕ РєР»СЋС‡Сѓ С€Р°Р±Р»РѕРЅР°; РїСЂРёРјРµРЅРµРЅРёРµ `?url` Рє СѓР¶Рµ РІС‹Р±СЂР°РЅРЅРѕРјСѓ С€Р°Р±Р»РѕРЅСѓ С‚СЂРµР±СѓРµС‚ СЏРІРЅРѕРіРѕ РјРµС…Р°РЅРёР·РјР° (nonce/СЌС„С„РµРєС‚).

### Open Questions
- РћС€РёР±РєРё РїР°СЂСЃРёРЅРіР° `?url` РїРѕРєР°Р·С‹РІР°С‚СЊ С‚РѕР»СЊРєРѕ Р±Р°РЅРЅРµСЂРѕРј РІ СЂРµРґР°РєС‚РѕСЂРµ вЂ” СЂРµС€РµРЅРѕ.
- РЎСЃС‹Р»РєРё РЅР° `/api/v1/generate/html` РЅРµ РїРѕРґРґРµСЂР¶РёРІР°РµРј вЂ” СЂРµС€РµРЅРѕ (РѕС€РёР±РєР° В«not a generate URLВ»).

### GitHub Issue Body
```markdown
## Parse badge URL into editor

### Summary
Add ability to parse an existing `/api/v1/generate?...` link and open the badge in the editor with all settings filled in, plus a shareable editor link.

### Tasks
- [x] Templates sidebar: "Parse URL" button (top-right) opening a modal with a URL input; parse and show stats: template slug, format, height, animation, recognized params, datasources (names), presence of processor code / expressionMode / expressions; "Open" button loads the badge into editor + preview.
- [x] Main page query param `?url=<encoded generate URL>` opens the badge with parsed settings.
- [x] Parse errors are shown on the editor page as a banner; all valid fields are still applied.
- [x] Copy button next to the "Render | IFrame" tabs copying the editor page link (`<origin><pathname>?url=<encoded generate url>`).

### Acceptance
- Valid link в†’ template selected, params/format/height/animation/processor filled, preview matches.
- Partial/invalid link в†’ valid parts applied, errors listed.
- Unknown template slug в†’ clear error, editor stays usable.
- Editor link reproduces current state in a new tab.
- Frontend tests, `check-types`, `build` pass.

### Notes
- Parser in `frontend/src/lib/url-parser.ts`, validation mirrors `backend/src/generation/query-parser.ts` and `processor-config.ts`.
- `useGenerator` gets `loadParsed`; `page.tsx` uses `useSearchParams` inside Suspense.
- No backend changes.
```

