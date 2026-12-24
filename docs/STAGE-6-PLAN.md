# Этап 6. Русификация UI форка

Сохранённый план работ. Чеклист: [../plan.md](../plan.md). Решения и факты: [RUSSIAN-LOCALIZATION.md](RUSSIAN-LOCALIZATION.md).

Статус на 2026-12-24: этап в работе. Каркас, шрифты, числа, склонения и падежи народов лежат в дереве. Переключатель Settings и проходы игровых текстов ещё не сделаны. Игра на HarmonyOS не запускалась.

## Решения

- Имена городов на экране остаются как в движке (`Bern`, `Zürich`, `Karakorum`). Сейв и состояние партии не меняются.
- Русификация идёт сейчас; портирование HAP продолжается после русского UI.
- Русский — язык форка по умолчанию. Английский каталог сохраняется для sync upstream и для существующих тестов.
- В Settings можно сменить язык: **Русский** и **English**. Выбор помнится между запусками и действует сразу, без перезагрузки. Язык UI не входит в сейв.
- `?lang=en` и тестовый setup держат английский для регрессии; переключатель в Settings их не ломает.
- Имена народов, юнитов, зданий и технологий переводятся в слое представления по стабильным id (`Rome` → `Рим`). Идентификаторы приказов, `RULES_VERSION` и ключи сейва не переводятся.
- `crates/core`, `crates/client` (нативный отчёт iPhone) и дампы `app/public/guide/phone.json` / `peoples.json` в этот этап не входят: HAP показывает веб-UI.
- Машинный черновик допустим только как сырьё; игровым текстом считается вычитанная строка.

Записи: [design/decisions/2026-12/24-city-names-stay-as-the-engine.md](design/decisions/2026-12/24-city-names-stay-as-the-engine.md), [design/decisions/2026-12/24-localize-before-playable-hap.md](design/decisions/2026-12/24-localize-before-playable-hap.md), [design/decisions/2026-12/24-language-switcher-in-settings.md](design/decisions/2026-12/24-language-switcher-in-settings.md).

## Где остановились

Сделано и проверено файлом или командой 2026-12-24:

- каталоги `l10n/en` и `l10n/ru` по областям `ui`, `report`, `guide`, `advisor`, `factions`, `names`;
- runtime `app/src/l10n/`: `t()`, `?lang=`, `localStorage` ключ `legatum.lang.v1`, `html lang`;
- Vitest setup `app/src/test/setupL10n.ts` ставит английский;
- `tools/l10n/check-missing.mjs`: 159 ключей совпали;
- шрифты `app/src/brand/fonts.css` (latin, latin-ext, cyrillic, cyrillic-ext) и `document.fonts.load` с образцом;
- `plural.ts` с `Intl.PluralRules('ru')`;
- числа и даты через `app/src/l10n/numbers.ts`;
- падежи народов в `l10n/*/names.json` и `app/src/l10n/people.ts`;
- unit-тесты runtime, чисел, склонений и шрифтов: 19 зелёных.

Ещё не сделано:

- `BUILDING_NAME`, `TECH_NAME`, `TERRAIN_NAME`, `factionName` читают английский источник;
- в Settings нет строки языка;
- игровые экраны ещё держат английские литералы;
- каталоги `ui` / `report` / `guide` / `advisor` / `factions` почти пустые, кроме служебных ключей runtime;
- полный `npm test` и сборка `app` после каркаса этим сохранением не гонялись.

Следующий шаг: display-имена по id, затем переключатель в Settings, затем проходы текстов.

## 1. Каркас каталогов и runtime

Свои файлы форка, чтобы sync не размазывал перевод по `.tsx`:

- `l10n/en/*.json` и `l10n/ru/*.json` по областям: `ui`, `report`, `guide`, `advisor`, `factions`, `names`.
- Тонкий runtime в `app/src/l10n/`: `t(key, vars)`, выбор языка, подстановка `{name}`. Без `i18next`.
- Язык: `?lang=en|ru` на этот запуск, иначе сохранённый выбор, иначе `ru`. В `import.meta.env.DEV` пропущенный ключ виден как сам ключ.
- Выбор из Settings пишется в `localStorage` (`legatum.lang.v1`), обновляет `html lang` и перерисовывает UI и подписи Canvas. Ключ сейва и состояние партии не меняются.
- Имена языков на переключателе всегда на своём языке (`Русский`, `English`).
- Скрипт `tools/l10n/check-missing.mjs`: каждый ключ `en` есть в `ru`; лишние ключи в `ru` тоже ошибка. Позже тот же скрипт войдёт в этап 7.
- Vitest setup принудительно ставит `en`. Отдельные тесты runtime и склонений идут на `ru`.
- `html lang` ставит runtime при старте (`ru` по умолчанию).

Точки входа правок `app/src`: каждый игрокский литерал уходит в `t('…')`. Display-геттеры в `app/src/data.ts` читают каталог по id, а не сырой `RULES`. Парсеры английских фраз движка (`format.ts` prefixes, `plainOrderError`, `amountParts`, tech-card reverse lookup) продолжают смотреть на английский источник; на экран уходит уже переведённая фраза.

## 2. Шрифты, числа, склонения, падежи

- Cyrillic, cyrillic-ext и latin-ext тех же OFL-шрифтов Cormorant и Libre Franklin. Системный шрифт не использовать.
- У `@fontsource` 5.3.1 subset CSS без `unicode-range`: лица перечислены в `app/src/brand/fonts.css` с явными диапазонами. См. [learnings/2026-12/24-fontsource-subset-css-lacks-unicode-range.md](learnings/2026-12/24-fontsource-subset-css-lacks-unicode-range.md).
- Canvas: `document.fonts.load` с образцом, где есть кириллица и `Zürich`.
- Копии `app/public/terrain/fonts/*-latin-*.woff` для iPhone/Rust-карты не трогать.
- `plural.ts`: английская ветка для `lang=en`; для `ru` — `one` / `few` / `many`.
- Один хелпер чисел вместо `toLocaleString('en-US')`. Даты автосейва идут через выбранный язык.
- Словарь падежей народов, варваров, «неизвестная империя» и шаблона «Рим и Спарта».

Календарь `4000 BC` показывается через каталог (`4000 до н. э.`), ключ сейва не меняется.

## 3. Проходы текстов

Отдельными изменениями, каждый проход закрывает missing-keys своей области:

1. Display-имена по id.
2. Меню, титул, настройки, отказы сейвов. В том же проходе — строка языка в `app/src/ui/SettingsDialog.tsx` и `app/src/mobile/pages/SettingsPage.tsx`. Планшет шириной ≥700 CSS px берёт desktop-диалог.
3. Карточки, тултипы, отказы приказов, подсказки хода.
4. Guide (`app/src/ui/GuideContent.tsx`).
5. Advisor (`app/src/ui/advisorTips.ts`, `advisorModel.ts`, `advisorDiscovery.ts`).
6. Faction sheets (`app/src/factionSheets.ts`, `FACTION_INFO` в `data.ts`).
7. Отчёт хода (`app/src/format.ts`) и моменты (`app/src/celebrate/moments.ts`).

Стиль: короткое правило на карточке, нюанс в Guide. Русский текст не класть в ArkTS-оболочку `harmony/`.

Имена городов на плашках карты остаются латиницей из движка.

## 4. Проверка

- `tools/l10n/check-missing.mjs` зелёный.
- `cd app && npm test` на английском setup; отдельные ru-тесты: ключи, 1/2/5/21, падеж «с Римом».
- Тест переключателя: Settings меняет язык, после «перезапуска» выбор на месте, `?lang=` перекрывает сохранённый выбор только на этот запуск.
- Сборка `app` проходит.
- Юнит-проверка: сейв не содержит язык UI; загрузка не зависит от каталога.
- Длинные русские подписи главных кнопок: править CSS только если строка реально ломает кнопку.
- Прогон на планшете и HAP — после возврата к портированию. В браузере проверять только если будет явная просьба.

Не утверждать, что русский UI проверен на HarmonyOS, пока нет установки на планшет.

## 5. Документы и sync

- Обновлять чеклист этапа 6 в `plan.md` по факту.
- После каждого будущего upstream sync — повторный missing-keys.

## Вне этого этапа

- Подпись HAP, hdc, capability probe, мост packaged-app.
- Перевод `crates/*`, iPhone dumps, ArkTS probe-строк.
- Перевод или транслитерация городов.
- Игровые миграции сейвов.
- Онлайн, аккаунты, магазин.
