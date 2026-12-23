# Сохранения и совместимость

Статус на 2026-12-24: описание текущего формата игры и план для HAP. Прогонов сохранений на HarmonyOS не было. IndexedDB, file picker и overlay-обновление на QXS-W00 не проверялись.

Пометки:

- **подтверждено** — проверено в этом аудите по файлам репозитория;
- **предположение** — вывод из документации или аналогии с уже существующими оболочками;
- **требует проверки** — нельзя считать фактом до измерения или прогона на устройстве.

Связанные документы: [AUDIT.md](AUDIT.md), [ARCHITECTURE.md](ARCHITECTURE.md), [HARMONYOS-PORTING.md](HARMONYOS-PORTING.md), [OFFLINE-MODE.md](OFFLINE-MODE.md), [UPSTREAM-SYNC.md](UPSTREAM-SYNC.md), [BUILD-AND-TESTING.md](BUILD-AND-TESTING.md), [RUSSIAN-LOCALIZATION.md](RUSSIAN-LOCALIZATION.md). Корневой [ARCHITECTURE.md](../ARCHITECTURE.md) описывает формат сейва движка и здесь не заменяется.

Решение пользователя: игровые миграции сейвов форк не добавляет. Чужой `RULES_VERSION` — отказ, бэкап, экспорт и импорт того же файла.

## Два слоя одного сохранения

**подтверждено** по исходникам.

Файл и автосейв — конверт `legatum-save`. Внутри поля `game` лежит JSON движка.

Конверт пишет UI: `saveFile()` в `app/src/store.ts:624-648`. Обязательные поля интерфейса `SaveFile` (`app/src/store.ts:197-212` и соседние):

| Поле | Смысл |
| --- | --- |
| `format` | всегда `'legatum-save'` |
| `version` | версия конверта, сейчас `1` |
| `client` | `'wasm'` для локальной партии |
| `savedAt`, `turn`, `names` | метаданные титульного экрана |
| `game` | строка JSON движка |
| `rulesVersion` | копия `RULES.saveVersion` на момент записи |
| `playtest`, `build` | метка сборки сайта, если есть |

Автосейв читается через `parseAutosave` (`app/src/store.ts:680-690`): конверт отвергается, если нет `format === 'legatum-save'`, `version === 1`, `client === 'wasm'` и строки `game`.

Файл, выбранный через Load Game, читает `parseSaveFile` (`app/src/saveErrors.ts:65-73`): не JSON, не объект, чужой `format` или пустой `game` дают `NOT_A_SAVE_MESSAGE`. Конверт с `version`, отличной от `1`, даёт сообщение про другую версию формата (`app/src/saveErrors.ts:57`).

Движок пишет состояние через `state_to_json` / `state_to_value`: поле `save_version` ставится в `legatum_core::RULES_VERSION` (`crates/wasm/src/json.rs:74-80`). `Session::save_json` может добавить `archive` и `ai_opponent_memory` ([ARCHITECTURE.md](../ARCHITECTURE.md), раздел Save files and versioning).

Имя файла игрока: `legatum-turn-<turn>.legatum.json` (`app/src/platform/files.ts:38`). Экран сбоя умеет скачать автосейв как `legatum-autosave.legatum.json`, если номер хода неизвестен (`app/src/ui/CrashScreen.tsx:128`).

## Версия правил

**подтверждено.**

- `RULES_VERSION = 166` — `crates/core/src/lib.rs:167`.
- `saveVersion`: 166 — `app/src/rules.generated.json:12210`. UI читает JSON как `RULES` (`app/src/data.ts:17-20`).
- Проверка UI: `saveHasCurrentRules` сравнивает верхнеуровневый `save_version` внутри `game` с `RULES.saveVersion` (`app/src/saveErrors.ts:47-49`).
- `saveRulesVersion` читает только верхнеуровневое поле: архивные ходы внутри строки `game` могут нести более старый JSON (`app/src/saveErrors.ts:15-45`). Тест фиксирует, что вложенный `archive.initial_state.save_version: 5` при текущем верхнем номере не мешает (`app/src/saveErrors.test.ts:14`).
- Онлайн-протокол отдельно: `ONLINE_PROTOCOL = 1` в `app/src/platform/online.ts:7`. Для автономного HAP онлайн не нужен, поле живёт в том же клиенте.

Движок при игровой загрузке тоже проверяет версию: `Session::from_save_json` вызывает `state_from_value(..., true)` (`crates/wasm/src/session.rs:640-655`). Несовпадение или отсутствие `save_version` даёт `incompatible rules version: saved …, current …` (`crates/wasm/src/json.rs:102-108`). `parse_state` всегда включает эту проверку (`crates/wasm/src/json.rs:83-85`). Тест `rules_166_saves_round_trip_and_a_version_165_save_is_refused` (`crates/wasm/src/json.rs:411`) фиксирует отказ сейва 165.

Клиент сначала смотрит `saveHasCurrentRules` (`app/src/store.ts:1089-1096`). Если версия чужая, сайт может открыть старую web-сборку (`openInOwnBuild`). Если такой сборки нет, загрузка бросает `olderRulesMessage`. Тот же отказ есть у Host from save (`app/src/store.ts:2184`).

## Сообщения игроку

**подтверждено.** Строки английские, пока нет l10n. Перевод отказов — этап 6, формат файла от языка не зависит ([RUSSIAN-LOCALIZATION.md](RUSSIAN-LOCALIZATION.md)).

| Когда | Текст | Где |
| --- | --- | --- |
| Load Game, чужие правила | `This game was saved by … with older rules and can't continue. The file is not changed.` | `olderRulesMessage`, `app/src/saveErrors.ts:13` |
| Автосейв чужих правил на титуле | то же начало; `Starting a new game replaces the autosave.` | `olderAutosaveMessage`, `app/src/saveErrors.ts:10` |
| Не сейв Legatum | `This file is not a Legatum save. Nothing was changed; choose another file or start a new game.` | `app/src/saveErrors.ts:55` |
| Повреждённый сейв | `This save file is damaged and can't be loaded. Your save file is kept; …` | `app/src/saveErrors.ts:56` |
| Другая версия конверта | `This save file was made by a different version of Legatum and can't be loaded. Your save file is kept; …` | `app/src/saveErrors.ts:57` |

Тест фиксирует точные фразы для Playtest 8.9.19 (`app/src/saveErrors.test.ts:8-9`). Ошибка движка `incompatible rules version` мапится на `olderRulesMessage` (`app/src/saveErrors.ts:80`).

Load Game только читает выбранный файл. Отказ файл не переписывает. Автосейв чужих правил на титуле остаётся на месте, пока игрок не начнёт новую партию: комментарий у `olderAutosaveMessage` прямо говорит, что новая игра сразу пишет автосейв.

Сейв с `client`, отличным от `'wasm'`, отвергается: `This save used the retired TypeScript engine…` (`app/src/store.ts:1099`). Это не HarmonyOS-ветка формата.

Лимит размера: `MAX_SAVE_BYTES = 64 MiB` в движке (`crates/wasm/src/json.rs:10`) и в UI (`app/src/platform/saveLimits.ts:2-3`). Комментарий UI: лимит включает конверт.

## Сайт умеет открыть старый сейв в прошлой сборке. HAP — нет

**подтверждено** по коду.

Сайт `playlegatum.com` публикует каждую web-сборку ещё и в `v/<id>/` и список в `versions.json` на 30 дней (`app/src/platform/versions.ts:1-10`, корневой [ARCHITECTURE.md](../ARCHITECTURE.md)). Если автосейв сделан другими правилами, титул ищет сборку, которая его откроет (`app/src/screens/TitleScreen.tsx:186-188`). `openInOwnBuild` уводит на эту сборку (`app/src/store.ts:706-724`).

Без `VITE_LEGATUM_BUILD_ID` `fetchVersions` сразу возвращает `null` (`app/src/platform/versions.ts:73-75`). `buildForSave(null, …)` тоже `null` (`app/src/platform/versions.ts:92-96`). Тогда `openInOwnBuild` возвращает `false`, и загрузка отказывает.

У HAP одной установленной версии этой сетки `v/<id>/` в плане нет. Старый сейв либо подходит текущим правилам установленного HAP, либо отвергается. Чтобы доиграть партию после поднятия `RULES_VERSION`, нужна предыдущая сборка HAP или экспорт, открытый той сборкой, которая партию записала.

`versions.json` для запуска HAP не обязателен: при ошибке fetch код уже падает в `null` ([OFFLINE-MODE.md](OFFLINE-MODE.md)).

## Что не является игровой миграцией

**подтверждено.**

`upgrade_from_49` в `crates/wasm/src/json.rs:185-190` читает состояния rules 49–165 как текущие **для analysis**. Комментарий: analysis стартует с записанных позиций, которые нельзя сгенерировать заново. Игровой load path этот reader не вызывает: `from_save_json` идёт через `state_from_value(..., true)`.

`parse_state_for_rehash` (`crates/wasm/src/json.rs:87-88`) читает старую версию, чтобы перештамповать сценарий. Игровая загрузка по-прежнему вызывает `parse_state`.

Форк HarmonyOS этот путь в Load Game не включает и чужие старые сейвы открывать не обещает. Подключать `upgrade_from_49` «чтобы сейвы открывались» нельзя ([KNOWN-ISSUES.md](KNOWN-ISSUES.md)).

Поднятие `RULES_VERSION` в upstream уже сопровождается служебной перештамповкой фикстур (`tools/sim/refresh-save-version-fixtures.py`), регенерацией `app/src/rules.generated.json` и добавлением старого номера в `upgrade_from_49` (`.claude/skills/legatum-workflow/SKILL.md`). Это инструменты разработчика и analysis, не миграция партий игрока.

## Где лежат данные

**подтверждено по коду UI**, не по песочнице HarmonyOS.

| Данные | Где |
| --- | --- |
| Автосейвы кампании | IndexedDB `legatum-autosave-v1` (`app/src/platform/autosaveStore.ts:48`), store `saves` |
| Отложенные приказы | тот же DB, store `orders` (`autosaveStore.ts:49-50`); запасной ключ localStorage `legatum.autosave.orders.v1` (`:47`) |
| Запасной одиночный слот | localStorage `legatum.autosave.v1` (`autosaveStore.ts:44`; тот же ключ `AUTOSAVE_KEY` в `app/src/store.ts:181`) |
| Слоты после шага назад | localStorage `legatum.autosave.skipped.v1` (`autosaveStore.ts:46`) |
| История партии | IndexedDB `legatum-game-archive-v1` (`app/src/platform/archive.ts:7`) |
| Передача сейва между сборками сайта | IndexedDB `legatum-handoff-v1` (`app/src/platform/versions.ts:110`); для HAP не нужна |
| Имя игрока | localStorage `legatum.playerName` (`app/src/platform/online.ts:49`) |
| Подсказки первой партии | `legatum.first-game-hints.v2` (`app/src/ui/advisorModel.ts:30`) |
| Другие настройки UI | ключи с префиксом `legatum.`, например `legatum.tech-tree-details.v1` (`app/src/ui/TechTree.tsx:67`), `legatum.cities-sort.v1` (`app/src/ui/CitiesOverview.tsx:22`), `legatum.intro.v1` (`app/src/store.ts:784`) |
| Экран сбоя | дублирует чтение `legatum-autosave-v1` без игрового кода (`app/src/ui/CrashScreen.tsx:33-35`) |

Кампания держит до `AUTOSAVE_SLOTS = 10` ходов (`autosaveStore.ts:40`). Два новейших слота хранят текст; более старые gzip-ятся в поле `gz` (`autosaveStore.ts:8-9`, `PLAIN_SLOTS = 2` на строке 42). Continue и экран сбоя читают только несжатые записи. Распаковка gzip в ArkWeb **требует проверки** ([HARMONYOS-PORTING.md](HARMONYOS-PORTING.md)).

Если IndexedDB недоступен, код падает на одиночный слот localStorage (`autosaveStore.ts:13-14`). Для нормальной игры с «Load an earlier turn» нужен IndexedDB.

`domStorageAccess` в ArkWeb по умолчанию выключен: оболочка должна включить его явно ([ARCHITECTURE.md](ARCHITECTURE.md)). Persistence IndexedDB после убийства HAP **требует проверки**.

## Origin и песочница

IndexedDB и localStorage привязаны к origin страницы. Desktop уже держит фиксированный `legatum://app/` (`desktop/main.cjs:1-4`), чтобы сейвы не менялись между запусками.

План HAP: origin `https://legatum.local/` через `onInterceptRequest` ([HARMONYOS-PORTING.md](HARMONYOS-PORTING.md), [ARCHITECTURE.md](ARCHITECTURE.md)). Имя зафиксировать в первом же HAP и больше не менять.

Смена любого из трёх ключей выглядит для игрока как пропажа сейвов:

1. origin WebView;
2. `bundleName` приложения;
3. сертификат подписи, если обновление из-за этого потребует uninstall.

Точное имя `bundleName` ещё не выбрано. HARMONYOS-PORTING приводит пример `com.zabovsky.legatum` и требует выбрать имя один раз до первой установки на планшет.

Конкретные пути песочницы HarmonyOS в этом аудите не снимались. Команда `hdc file recv -b <bundleName>` официально умеет забирать файлы из песочницы приложения ([hdc](https://developer.huawei.com/consumer/en/doc/harmonyos-guides/hdc)). Где именно ArkWeb кладёт LevelDB IndexedDB внутри этой песочницы — **требует проверки**. На этот путь нельзя опираться как на основной бэкап игрока: основной бэкап — экспорт файла из игры.

## Обновление HAP

Требование: при обновлении приложения пользовательские сохранения и настройки остаются на месте, если `RULES_VERSION` тот же.

Условия, все обязательны:

1. тот же `bundleName`;
2. та же подпись (сертификат и профиль согласованы);
3. overlay install, без `hdc uninstall`;
4. тот же origin WebView;
5. тот же `RULES_VERSION`, либо игрок сознательно принимает отказ старых сейвов после sync upstream, который поднял правила.

Пункты 1–4 — про данные приложения. Пункт 5 — про формат партии. Обновление оболочки при том же `RULES_VERSION` не должно требовать новой партии. Обновление, которое принесло новые правила, откажется грузить старый сейв: файл и автосейв отказ Load Game не переписывает, Continue старой партии не заработает.

**подтверждено** справкой [hdc](https://developer.huawei.com/consumer/en/doc/harmonyos-guides/hdc):

- `hdc install` по умолчанию уже overlap/overwrite; `-r` необязателен;
- `hdc uninstall` по умолчанию не сохраняет данные; `-k` сохраняет data и cache.

Сохранение IndexedDB/localStorage после overlay на QXS-W00 **требует проверки**. Флаг DevEco «Keep Application Data» соответствует той же overwrite-установке — **предположение**, на устройстве не проверялось ([HARMONYOS-PORTING.md](HARMONYOS-PORTING.md)).

Смена сертификата ломает обновление; тогда система потребует удаление приложения, а `hdc uninstall` без `-k` стирает данные ([HARMONYOS-PORTING.md](HARMONYOS-PORTING.md)). Uninstall без сохранения данных — не способ «починить» обновление, если важны сейвы.

Игра не проверяет обновления в сети и не скачивает HAP. Обновление — действие человека на компьютере: DevEco / `hdc` с компьютера.

Перед каждым обновлением план:

1. Save to file всех нужных партий, пока старая сборка ещё открывается;
2. не uninstall;
3. `hdc install -r` нового HAP с тем же `bundleName` и той же подписью;
4. запуск, Continue, ручной Load, проверка 1–2 настроек (например имя игрока);
5. если новая сборка подняла `RULES_VERSION` — ждать отказ старых сейвов и открывать экспортированные файлы предыдущим HAP, пока партия не доиграна.

Критерий готовности обновления в [BUILD-AND-TESTING.md](BUILD-AND-TESTING.md): автосейв и настройки на месте; экспорт, сделанный до обновления, открывается, если `RULES_VERSION` тот же. Этот критерий ещё не закрыт прогоном.

## Экспорт и импорт

**подтверждено по коду** `app/src/platform/files.ts`. Поведение ArkWeb **требует проверки**.

`saveToFile` (`files.ts:36-48`):

- на iOS или при `pointer: coarse` пробует `navigator.share` с файлом (`shareFile`, `files.ts:9-16`);
- иначе download через `<a download>` (`files.ts:19-29`);
- если share система отказала, код падает на download; закрытие share ничего не сохраняет.

MatePad Edge почти наверняка coarse pointer. Тогда HAP сначала пойдёт в Web Share, не в download. Что именно покажет ArkWeb — **требует проверки**.

`loadFromFile` (`files.ts:51-75`) создаёт скрытый `<input type=file accept=".legatum,.json,application/json">`, кладёт его в `document.body` (комментарий: web view внутри приложения не открывает picker у detached input) и читает текст. Отмена picker возвращает `null`.

На ArkWeb **требует проверки**:

- срабатывает ли file picker у скрытого input внутри Web;
- создаётся ли download;
- доступен ли share и куда система кладёт файл;
- не обрезается ли большой сейв (лимит 64 МиБ);
- переживает ли выбранный файл чтение `file.text()`.

Если Web-путь не работает, оболочка добавляет узкий file picker, не меняя формат файла. Формат остаётся тем же JSON, что у сайта и desktop. Этап 4 roadmap как раз про эту проверку ([ROADMAP.md](ROADMAP.md)).

Импорт чужого сейва другой `RULES_VERSION` должен отказать тем же сообщением, что сейчас. Форк файл не конвертирует.

Сейв, в котором больше одного `is_human`, Load Game соло не продолжает: `needsOnlineHost` (`app/src/store.ts:228-232`, вызов на `:1098`) требует Host a saved game. В офлайн-HAP Multiplayer выключен, поэтому такой файл на титуле соло не откроется. Конверт при этом тот же `legatum-save`.

## Бэкап вне приложения

Рекомендуемый минимум, когда появится играбельный HAP:

- экспорт файла из игры на компьютер (share, download или native picker — что заработает на планшете);
- не полагаться только на автосейв внутри WebView;
- хранить копию перед sync, который поднимает `RULES_VERSION`;
- хранить копию перед любым uninstall, сменой `bundleName`, origin или сертификата.

`hdc file recv` — запасной путь разработчика, когда известен путь в песочнице. Игроку он не замена кнопке Save to file.

Конкретные пути и успешный круг «экспорт → компьютер → импорт» на QXS-W00 в этом аудите не снимались.

## Смена WASM на нативный движок

Формат сейва задаёт движок, не оболочка. `crates/native` читает тот же конверт `legatum-save` (`crates/native/src/session.rs:901-906`) и пишет его же (`session.rs:1566-1568`). iPhone уже продолжает партии этим конвертом.

Если HarmonyOS native ABI использует тот же `legatum_wasm::Game`, сейв WASM-сборки должен открыться нативной сборкой того же `RULES_VERSION`. Это **предположение** по архитектуре iPhone. На HarmonyOS не проверялось. UI при смене движка не переписывается; ключи IndexedDB не меняются ([ARCHITECTURE.md](ARCHITECTURE.md)).

Нативный fallback — этап 8, только если WASM на планшете медленный или нестабильный.

## Язык UI и офлайн

Язык интерфейса не входит в состояние партии. После русификации сейв русской сборки должен открываться английской того же `RULES_VERSION`. Проверка — на этапе l10n.

Автосейв не требует сети: IndexedDB локален, если origin стабилен ([OFFLINE-MODE.md](OFFLINE-MODE.md)). Выгрузка партий и аккаунты в первый HAP не входят; пустые URL их выключают.

## Чего этот документ не утверждает

- Игра, IndexedDB или file picker уже запускались на HarmonyOS.
- Overlay `hdc install -r` на QXS-W00 сохраняет автосейвы.
- Сейв с сайта `playlegatum.com` уже открывался в будущем HAP. Совместимость следует из общего формата `legatum-save` и той же `RULES_VERSION`; это **предположение**, пока нет прогона.
- Форк будет мигрировать старые партии.
- Пути песочницы планшета известны.
