# Дорожная карта порта на HarmonyOS

Статус на 2026-12-24: этапы 1+ разрешены. На ветке `harmonyos` есть каркас `harmony/` и собран неподписанный probe-HAP. На планшет пакет не ставился. Игра на HarmonyOS не запускалась. Планшет виден через `hdc`, HarmonyOS 7 / API 26 подтверждены. Локальный `master` fast-forward до `e80b3f09`; GitHub `origin/master` ещё `5199a511`. Русификация этапа 6 идёт сейчас и больше не ждёт играбельный HAP.

Пометки те же, что в [AUDIT.md](AUDIT.md): **подтверждено**, **предположение**, **требует проверки**.

Приоритет с 2026-12-24: русский UI этапа 6 идёт сейчас и больше не ждёт играбельный HAP; портирование HAP продолжается после русского UI. Native — только по измерениям.

Утверждённый план и полный чеклист: [../plan.md](../plan.md). Ниже — обзор этапов с целями, выходами и блокерами. Закрывать работу по чеклисту в `plan.md`, не по этому обзору. Критерии готовности прогонов: [BUILD-AND-TESTING.md](BUILD-AND-TESTING.md). Риски: [KNOWN-ISSUES.md](KNOWN-ISSUES.md).

Решения пользователя, которые этапы не пересматривают:

- сначала ArkTS + ArkWeb + существующий WASM;
- нативный ARM64-движок — только если WASM на планшете медленный или нестабильный, без переписывания UI;
- установка и обновление: личная сборка DevEco + `hdc` с компьютера;
- HAP полностью автономен;
- Secure Shield не обязателен для первого релиза;
- русификация — отдельный длинный этап и не условие первого «игра запускается» HAP; с 2026-12-24 этап 6 идёт сейчас, до продолжения портирования HAP;
- имена городов на экране остаются как в движке;
- в Settings переключатель **Русский** / **English**; язык UI не входит в сейв;
- игровые миграции сейвов форк не добавляет.

## Этап 0. Документы

Цель: план, аудит и чеклист лежат в проекте. Код, сборка HAP и правки `app/` на этом этапе не делаются.

Сделано (входит в коммит ветки `harmonyos`):

- аудит репозитория и среды — [AUDIT.md](AUDIT.md);
- сравнение с upstream — [UPSTREAM-COMPARISON.md](UPSTREAM-COMPARISON.md);
- архитектура сменяемого движка — [ARCHITECTURE.md](ARCHITECTURE.md);
- план HAP, офлайн, сейвы, sync, сборка — соседние `docs/*.md`;
- риски — [KNOWN-ISSUES.md](KNOWN-ISSUES.md);
- утверждённый план и to-do — [../plan.md](../plan.md);
- [README.md](../README.md) и [README.md](README.md) ссылаются на документы форка.

Закрыто после этапа 0: разрешение на этапы 1+ дано 2026-12-24; коммит и пуш ветки `harmonyos` запрошены тем же днём.

Ещё открыто на этапе 0:

- не класть в git `.hvigor/`, ключи подписи, UDID, пароли. `.gitignore` закрывает `.hvigor/`, `oh_modules/`, `*.p7b`, `*.cer`;
- запушить `origin/master` после локального fast-forward — только по явной просьбе. 2026-12-24 пуш `origin/master` не просили.

Решение по зеркалу принято: 2026-12-24 локальный `master` обновлён fast-forward до `e80b3f09`.

На этапе 0 не делать: каталог `harmony/`, правки игрового кода, сборка HAP.

**подтверждено** 2026-12-24 после fast-forward: локальный `master` = `upstream/master` = `e80b3f096460d15b094448a5026175e255296845`. Live GitHub `origin/master` ещё `5199a511e547e1db2d031b4e418a16736412f7fe`. Шесть коммитов `RULES_VERSION` не поднимают; перф `#2879` меняет `crates/core` и `crates/ai` ([UPSTREAM-COMPARISON.md](UPSTREAM-COMPARISON.md)).

## Этап 1. Пустой HAP и capability probe

Цель: на планшете открывается пустая оболочка с локальным origin, и по каждому API WebView есть отдельный pass/fail. Игру на этом этапе не паковать.

Предусловия среды:

- обновить DevEco Studio и SDK до линейки, которая умеет `compileSdkVersion` 26.0.0 — открыто (сейчас на машине 6.1.1 / API 24; планшет уже на API 26);
- поставить `wasm-pack` 0.15.0 — открыто;
- выровнять Node на 22 — открыто (системный Node v25.7.0; у hvigor свой Node v18.20.1);
- подтвердить рабочий Python 3 — открыто: `python3` в `PATH` заглушка WindowsApps, рядом есть Python 3.10.11 ([BUILD-AND-TESTING.md](BUILD-AND-TESTING.md));
- Git Bash по полному пути `C:\Program Files\Git\bin\bash.exe` есть (5.2.37). Прогон `app-dist.sh` им не делался. Не вызывать `bash` из `PATH` (там WSL-launcher) и не WSL `docker-desktop`;
- постоянный `bundleName` выбран: `com.zabovsky.legatum`;
- режим разработчика и USB-отладка уже дают `hdc list targets`; UDID снят в локальный профиль вне git;
- debug-подпись, которую примет планшет, ещё не готова: локальный `.p7b` есть, подписанного HAP нет. `.p12` / `.p7b` / пароли не коммитить.

Каркас в рабочей копии уже есть (ветка `harmonyos`, `harmony/`, origin, intercept, MIME, 404, JS/DOM storage). Неподписанный probe-HAP собран. Подписи и `hdc install` на устройстве ещё нет. Исходники на планшете не проверялись.

Probe, каждый пункт отдельно pass/fail: страница из rawfile, JS, module Worker, `WebAssembly.instantiate`, Canvas 2D, localStorage, запись IndexedDB, чтение IndexedDB после убийства приложения, отказ сетевых URL, CSS viewport и `devicePixelRatio`, нужда в `ohos.permission.INTERNET`.

Выход: таблица pass/fail в документах форка. При провале WASM или Worker не маскировать: это вход в этап 8, не повод переписывать UI.

Блокер: SDK 26, debug-подпись, живой планшет.

## Этап 2. Упаковать существующий `app/dist`

Цель: HAP несёт текущую веб-сборку, соло и локальный ИИ. Русификация — этап 6, не работа этапа 2. Если к упаковке этап 6 уже дал русский UI, HAP показывает его. Узкий мост packaged-app нужен уже здесь: без него фильмы уйдут на CDN.

Сборка:

- WASM (`scripts/build-wasm.sh`);
- автономный `app/dist`: `LEGATUM_RELAY_URL=none`, пустые `LEGATUM_GAMES_URL` и `LEGATUM_ACCOUNTS_URL`;
- `tools/release/app-dist.sh` / `bundle-films.mjs` через выбранную оболочку этапа 1;
- в бандле нет live relay URL и нет games/accounts URL;
- копия `app/dist` в rawfile модуля;
- в пакете `LICENSE`, `LICENSE-ART`, `THIRD_PARTY_LICENSES.txt`, тексты OFL, `audio/CREDITS.md`.

Мост и запуск внутри WebView:

- узкий `window.legatumHarmony` (имя уточняется) по образцу `legatumDesktop`;
- `inPackagedApp()` истинно в HAP (`app/src/platform/app.ts:22-25` сейчас знает только Capacitor и Electron);
- фильмы читаются из локального `cinematics/…`, не с `cinematics.playlegatum.com` (`app/src/celebrate/filmManifest.ts:9-13`);
- титульный экран, New Game → соло против ИИ, ход игрока и ход ИИ;
- автосейв в IndexedDB `legatum-autosave-v1`; Continue после перезапуска;
- Multiplayer скрыт или отказан без ожидания relay;
- русификацию как работу этапа 2 не вести; если этап 6 уже дал русский UI, упаковать его.

Выход этапа: играбельная web-сборка внутри HAP на машине сборки. Полный офлайн-прогон на планшете — этап 3.

## Этап 3. hdc на QXS-W00 и офлайн-прогон

Цель: подписанный HAP стоит на планшете и играет соло без сети.

- `hdc list targets` видит устройство; модель с устройства — `QXS-W00` (**подтверждено** 2026-12-24);
- с устройства снята фактическая версия ОС: `7.0.0.130`, API 26 (**подтверждено** параметрами `hdc`);
- `hdc install` подписанного HAP;
- авиарежим или выключенный WLAN;
- чеклист [OFFLINE-MODE.md](OFFLINE-MODE.md);
- жесты карты pan / pinch / tap;
- звук и видео — pass/fail отдельно;
- внешние ссылки Credits/Guide не уводят WebView с `legatum.local`;
- `SpeechRecognition`: pass/fail; при сетевой зависимости скрыть live feedback, как на desktop;
- первые измерения из [BUILD-AND-TESTING.md](BUILD-AND-TESTING.md).

Выход этапа: чеклист офлайна закрыт прогоном или с явным fail.

Блокер: планшет, режим разработчика, UDID в профиле.

## Этап 4. Мост файлов, бэкап, версии

Цель: сейв можно вынести с планшета и вернуть; перед обновлением есть понятная памятка; в сборке видны версии.

- проверить Save to file в ArkWeb (`saveToFile`: share / download, `app/src/platform/files.ts:36-48`);
- проверить Load from file (`<input type=file>`, `:51-75`);
- большой сейв не обрезается (лимит 64 МиБ);
- при провале Web-пути — узкий native picker, формат файла не менять;
- импорт сейва другой `RULES_VERSION` отказывает тем же сообщением; конвертации нет;
- экран или строка версий: git SHA, `RULES_VERSION`, `versionCode` HAP;
- памятка: перед `hdc install -r` экспортировать партии;
- overlay новой сборки с тем же `bundleName` и той же подписью;
- после overlay: автосейв, Continue, Load, имя игрока и ещё 1–2 настройки на месте;
- экспорт, сделанный до обновления, открывается, если `RULES_VERSION` тот же;
- uninstall не использовать как способ обновления, если важны сейвы;
- `versionCode` монотонно растёт; один и тот же debug-сертификат на все обновления.

Подробности — [SAVES-COMPATIBILITY.md](SAVES-COMPATIBILITY.md).

## Этап 5. Планшетные правки UI

Цель: на реальном экране QXS-W00 следующее действие очевидно, жесты и desktop chrome не мешают игре. Механику не менять. Большой tablet-редизайн не начинать.

Ширина ≥700 CSS px даёт desktop-layout ([AUDIT.md](AUDIT.md), `app/src/platform/phone.ts:5`). Планшет получит этот chrome плюс `app/src/touch.css`. Отдельного tablet layout нет. Жесты карты уже есть (`app/src/map/gestures.ts`); их работа в ArkWeb **требует проверки**.

- скриншоты титула, карты, города, отчёта хода на фактическом CSS viewport;
- проверка, что ширина ≥700 CSS px даёт desktop-layout;
- правки только по найденным проблемам устройства;
- клавиатура и мышь MatePad Edge, если подключены: существующие desktop shortcuts — pass/fail;
- правила, баланс и состав экранов «на всякий случай» не менять;
- проверку в браузере на компьютере не считать заменой прогона на планшете.

## Этап 6. Русификация

Цель: русский UI форка по умолчанию. Этап идёт сейчас и больше не ждёт играбельный HAP; портирование HAP продолжается после русского UI. Первый играбельный HAP по-прежнему не зависит от русского интерфейса как критерия готовности. Движок и формат сейва остаются на английских ключах. Имена городов на экране остаются как в движке. В Settings — переключатель **Русский** / **English**.

Каталоги `l10n/en` и `l10n/ru`, тонкий runtime, кириллические и latin-ext subset тех же OFL-шрифтов, `Intl.PluralRules('ru')` вместо `app/src/plural.ts`, отказ от `toLocaleString('en-US')`, словарь падежных форм. Объём: меню, Guide, advisor, faction sheets, report. После каждого upstream sync — missing-keys.

Решения: [design/decisions/2026-12/24-city-names-stay-as-the-engine.md](design/decisions/2026-12/24-city-names-stay-as-the-engine.md), [design/decisions/2026-12/24-localize-before-playable-hap.md](design/decisions/2026-12/24-localize-before-playable-hap.md), [design/decisions/2026-12/24-language-switcher-in-settings.md](design/decisions/2026-12/24-language-switcher-in-settings.md).

Подробности: [RUSSIAN-LOCALIZATION.md](RUSSIAN-LOCALIZATION.md). План и точка продолжения: [STAGE-6-PLAN.md](STAGE-6-PLAN.md). На 2026-12-24 в дереве: display-имена, переключатель языка, меню, титул, Settings и отказы сейвов. Следующая часть — 6.1 (аккаунт, лобби, настройка партии). Карточки, Guide, advisor, faction sheets и отчёт хода ещё английские.

## Этап 7. Sync-скрипты и CI форка

Цель: upstream забирается через кандидата, без автослияния в стабильную ветку. HAP на hosted runner не обещать.

Ветки:

- `master` остаётся зеркалом `upstream/master` без HarmonyOS-кода;
- `harmonyos` — стабильная интеграция;
- `harmonyos-sync/<shortsha>` — кандидат после fetch;
- запрет `git merge upstream/master` прямо в `harmonyos` без ветки-кандидата;
- запрет force-push в `master` и `harmonyos`.

Скрипты в `tools/harmonyos/` (имена рабочие, файлов нет): `sync-upstream`, `build-hap`, `install-hdc`, `test-offline`; проверка l10n missing-keys после этапа 6. `apply-patches.sh` — только для неизбежных правок upstream-файлов, не как способ хранения форка.

CI форка на hosted runner: WASM, web-тесты, офлайн-флаги; после этапа 6 — missing-keys. Секреты подписи в публичный репозиторий не класть. Workflow upstream `.github/workflows/` без нужды не менять.

Подробности: [UPSTREAM-SYNC.md](UPSTREAM-SYNC.md), [BUILD-AND-TESTING.md](BUILD-AND-TESTING.md).

## Этап 8. Нативный движок ARM64

Вход только если этап 1 или 3 показали одно из трёх:

- WASM не instantiate / Worker не стартует при выключенном Secure Shield;
- ход неприемлемо долгий (порог задать после измерений этапа 3);
- Worker/WASM нестабильны и настройка ArkWeb не помогает.

Пока WASM жив, этап не начинать.

- записать, какое именно условие входа сработало, с числами или fail probe;
- собрать `crates/native` под `aarch64-unknown-linux-ohos` (связка с HarmonyOS NDK — сначала проверить, что она вообще собирается);
- подключить `.so` к HAP (`crates/native` сейчас `staticlib` + `rlib` для iPhone, `crates/native/Cargo.toml:10-12`; `.so` — **предположение**);
- мост ArkTS / `javaScriptProxy` с тем же контрактом страницы, что `nativeEngine.ts`: `window.legatumNativeEngine` + методы `Game`. iPhone-транспорт на `prompt()` не копировать вслепую;
- React-экраны по-прежнему не знают, WASM это или `.so`;
- карта остаётся Canvas 2D в WebView;
- формат сейва не менять; сейв WASM-сборки того же `RULES_VERSION` открывается нативной — проверить на устройстве;
- ключи IndexedDB не менять;
- wgpu-карту на HarmonyOS не делать условием замены WASM (`crates/render` сегодня рисует iPhone в `CAMetalLayer`; wgpu 31.0.1 в `crates/render/Cargo.toml:24`).

Secure Shield по-прежнему не обязателен. При включённом режиме без native path HAP на WASM не играет — это уже записано ([KNOWN-ISSUES.md](KNOWN-ISSUES.md)). Native engine сам по себе не ускорит JS карты в WebView.

## Порядок блокеров до первого играбельного HAP

Отмечать по мере закрытия. Разрешение на реализацию дано 2026-12-24.

1. Разрешение пользователя на реализацию — дано.
2. Решение по обновлению зеркала `master`.
3. Обновление DevEco/SDK до API 26.
4. Capability probe на реальном планшете.
5. CORS / локальная загрузка WASM и Worker.
6. IndexedDB persistence после убийства приложения.
7. Подпись HAP и hdc.
8. Мост packaged-app и офлайн-флаги.
9. Лицензионные notices в пакете.

Среда машины (wasm-pack, Node 22, Python 3, Git Bash по полному пути) входит в блокер 3–4 как предусловие probe и первой игровой сборки ([BUILD-AND-TESTING.md](BUILD-AND-TESTING.md)).

## Вне скоупа первого играбельного HAP

Эти пункты не отмечать как долг этапа 3:

- русский UI как условие готовности этапа 3 (сам этап 6 с 2026-12-24 идёт раньше продолжения портирования HAP);
- онлайн, аккаунты, выгрузка партий;
- Secure Shield;
- нативный ARM64-движок (только этап 8);
- магазин AppGallery и самообновление HAP;
- публикация и раздача третьим лицам;
- игровые миграции сейвов.

## Чего этот документ не утверждает

- Этапы 1–8 уже начаты.
- DevEco на этой машине готов к API 26.
- WASM на MatePad Edge работает или не работает.
- GitHub `origin/master` уже запушен до `e80b3f09`. Локальный fast-forward сделан; пуш не делался.
- Игра уже запускалась на планшете.
