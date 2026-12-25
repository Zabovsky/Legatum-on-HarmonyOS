# Этап 6. Русификация UI форка

Сохранённый план работ. Чеклист: [../plan.md](../plan.md). Решения и факты: [RUSSIAN-LOCALIZATION.md](RUSSIAN-LOCALIZATION.md).

Статус на 2026-12-25: этап в работе. Каркас, шрифты, числа, склонения, падежи, display-имена, переключатель языка, проход «меню, титул, настройки, отказы сейвов» и части 6.1–6.13 (аккаунт, лобби, настройка партии; оболочка партии; город; юнит; исследование; отказы приказов; дипломатия и гонка VP; карта и ресурсы; карточки; весь Guide; advisor первого хода) лежат в дереве. Оставшиеся тексты идут частями 6.14–6.24 в [../plan.md](../plan.md). Игра на HarmonyOS не запускалась.

Каждую часть делает отдельный чат; чаты запускает только пользователь, выбирая модель и режим.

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

Сделано и проверено файлом или командой 2026-12-24 — 2026-12-25:

- каталоги `l10n/en` и `l10n/ru` по областям `ui`, `report`, `guide`, `advisor`, `factions`, `names`;
- runtime `app/src/l10n/`: `t()`, `?lang=`, `localStorage` ключ `legatum.lang.v1`, `html lang`;
- Vitest setup `app/src/test/setupL10n.ts` ставит английский;
- `tools/l10n/check-missing.mjs`: 6864 ключа совпали (2026-12-25, после части 6.13);
- шрифты `app/src/brand/fonts.css` (latin, latin-ext, cyrillic, cyrillic-ext) и `document.fonts.load` с образцом;
- `plural.ts` с `Intl.PluralRules('ru')`;
- числа и даты через `app/src/l10n/numbers.ts`;
- падежи народов в `l10n/*/names.json` и `app/src/l10n/people.ts`;
- unit-тесты runtime, чисел, склонений и шрифтов: 19 зелёных;
- display-имена юнитов, зданий, технологий, местности, эпох, улучшений и замен народов читаются из `l10n/*/names.json` по id; `ENGINE_*` держат английский источник для парсеров;
- переключатель языка в `SettingsDialog` и `SettingsPage`: **Русский** / **English**, `localStorage`, сразу без перезагрузки; `?lang=` перекрывает сохранённый выбор только на этот запуск;
- проход меню, титула, Settings и отказов сейвов: строки читаются из `l10n/*/ui.json` через `t()`. Английский каталог копирует прежние литералы. Русские отказы сейва, часы «1 / 2 / 5 / 21 час назад» и уведомление «партия не сохранилась в браузере» покрыты тестами. `isOlderVersionMessage` узнаёт префикс и на английском, и на русском. Онлайн-интерьер AccountDialog, строки аккаунта, лобби и настройка партии в этот проход не входят. Сборка `app` прошла. Целевой набор тестов титула, меню, Settings и сейвов зелёный. Полный `npm test` на этой Windows-машине дал 19 красных файлов: пути `E:\E:\...` из `import.meta.url.pathname`, CRLF в экспортах, `python3`, и таймауты wasm при параллельном прогоне. Это не регрессия прохода меню.

Сделано 2026-12-25 (коммит `91802aca7`): 6.1 аккаунт, лобби, настройка партии (`ui.account`, `ui.host`, `ui.lobby`, `ui.setup`; тест `app/src/lobby.l10n.test.ts`); 6.2 оболочка партии (`ui.game`; `app/src/gameShell.l10n.test.ts`); 6.3 город (`ui.city`; `app/src/city.l10n.test.ts`). Три теста частей зелёные, сборка `app` прошла.

Ещё не сделано: части 6.14–6.24 в [../plan.md](../plan.md). Каталоги `report` / `factions` почти пустые; в `guide` закрыты все разделы, в `advisor` закрыт контур первого хода (модель, discovery, хром). Советы 6.14–6.15, faction sheets, отчёт хода и моменты ещё английские.

Часть **6.4** юнит, плитка, прогноз боя, промоушен, авиация — сделано 2026-12-25: все 13 файлов части (`UnitPanel`, `UnitPage`, `UnitTray`, `UnitAction`, `TileCard`, `TileAim`, `ForecastCard`, `ForecastStrip`, `PromotionModal`, `UnitImprovements`, `AirWing`, `AirTray`, `forecastWarnings`) читаются через `t('ui.unit.…')`, каталог `ui.unit` — 602 ключей (шаг 6.4-a — `902070a06`, остальные 12 файлов — коммит `Localization: part 6.4 unit, tile, forecast, promotion, air`). `node tools/l10n/check-missing.mjs` дал `3187 keys match`, тест `app/src/unit.l10n.test.ts` зелёный, сборка `app` прошла. Английский хвост этих экранов вне файлов части — `forecastModel.ts`, `forecastWhy.ts`, `unitCardModel.ts`, `unitOrbs.ts`, `unitFacts.ts`, `unitNotes.ts`, `moveWords.ts`, `airWing.ts`, `promotion.ts`, `promotionChoices.ts`, `tileAimText.ts`, `orders.ts`, `path.ts`, `resources.ts`, `wonders.ts`, `goalCities.ts`, `empires.ts`, `barbarians.ts`: их нужно отнести к частям.

Следующий шаг: **6.15** Advisor: экономика, цели, договоры.

Пункт К1 (2026-12-25): волны 1–2 приняты — листы народов (`factions.json`, 163 ключа), оболочка отчёта (`reportShell.json`, 115), советы войны (`advisorWar.json`, 100), отчёт о бое (`reportCombat.json`, 422), тревоги (`alarms.json`, 121). Любой файл `l10n/<lang>/<имя>.json` подхватывается загрузчиком как своё пространство ключей. Сборка проходит, l10n-тесты зелёные (16 файлов, 66 тестов; добавлен `app/src/parallel.l10n.test.ts`), `check-missing` — 7785 ключей. На пункте исправлено то, что чаты оставили: пять незакрытых скобок в `GameReportPage.tsx`, сломанный импорт в `factionSheets.ts`, двойной импорт `t` в `format.ts`, десять неверных обращений `RESOURCE_INFO.Gold`/`.Food`, три ошибки типов в `format.ts`, лишнее «the» в английском `factions.json`.

Сделано 2026-12-25 после 6.4: 6.5 исследование (`9283a7351`, `ui.tech`, `tech.l10n.test.ts`); 6.6 отказы приказов, 6.7a дипломатия, 6.7b гонка VP, 6.8 карта и ресурсы (`ae404920a`: `ui.refuse`, `ui.diplo`, `ui.race`, `ui.map`; `refuse`, `diplomacy`, `race`, `map` l10n-тесты); 6.9 карточки (`c2fee5af4`, `cc50e18e8`, `ui.card`, `card.l10n.test.ts`); 6.10–6.11 Guide `start`, `turns`, `cities`, `combat` (`cc50e18e8`, `6ca2f26b1`, каталог `guide`, `guide.l10n.test.ts`); 6.12 Guide `victory`, `factions`, `controls`, `credits` и оболочка `GuideDialog` / `GuidePage` (`65faf8ce6` шаг 6.12-a, `9f59a750b` шаг 6.12-b). Английская выкладка этих разделов побайтно сверена с исходником до и после перевода. Английский хвост Guide вне файлов части: строки блица `blitzRuleLines()` в `app/src/score.ts`, листы народов (`FACTION_SHEETS`, девизы и цели в `factionSheets.ts` / `data.ts` — часть 6.16) и `WonderHistory`. `node tools/l10n/check-missing.mjs` дал `6540 keys match` (2026-12-25).

Сделано 2026-12-25, часть **6.13** Advisor первого хода (`4912761dd` шаг 6.13-a, `f41a70bde` шаг 6.13-b): `advisorModel.ts`, `advisorDiscovery.ts` и хром `Advisor.tsx` читаются через каталог `advisor` (+324 ключа). Шаги-инструкции строятся через `advisorText` (каталог + реестр шаблонов); хром оболочки переприцеливает их по шаблону, а не разбором текста. Названия кнопок в подсказках — готовые ключи `ui.unit` / `ui.city` / `ui.game` / `ui.map` / `ui.race` / `ui.diplo`. Тест `app/src/advisor.l10n.test.ts`; тесты advisor зелёные (6 файлов, 139 тестов), сборка `app` прошла. Английский хвост: `advisorTips.ts` (6.14–6.15), `advisorAim.ts`, ярлыки коалиции в `rivalWin.ts`, орбы `unitOrbs.ts` и «Choose» в `PromotionTray.tsx`. `check-missing` — `6864 keys match`.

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
