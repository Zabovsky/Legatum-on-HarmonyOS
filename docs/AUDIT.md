# Аудит форка Legatum для HarmonyOS

Дата аудита: 2026-12-24. Повторная сверка git и `hdc`: 2026-12-24.  
Локальный checkout: `g:\Prodjekt\legatum-on-HarmonyOS`.  
Этот файл фиксирует состояние репозитория, среды Windows и снятые с планшета параметры на момент аудита. После разрешения 2026-12-24 появился probe-каркас `harmony/` и неподписанный probe-HAP; игра на планшет не ставилась. 2026-12-24 пользователь попросил закоммитить обновление и запушить ветку `harmonyos`. Актуальный чеклист — [../plan.md](../plan.md).

Пометки:

- **подтверждено** — проверено в этом аудите по файлам, git, GitHub API или локальным командам;
- **предположение** — вывод из документации или аналогии, на устройстве не проверялся;
- **требует проверки** — нельзя считать фактом до измерения или прогона.

Связанные документы: [../plan.md](../plan.md) (утверждённый план и to-do этапов), [ARCHITECTURE.md](ARCHITECTURE.md) (предлагаемая HarmonyOS-архитектура), [UPSTREAM-COMPARISON.md](UPSTREAM-COMPARISON.md), [HARMONYOS-PORTING.md](HARMONYOS-PORTING.md), [KNOWN-ISSUES.md](KNOWN-ISSUES.md). Корневой [ARCHITECTURE.md](../ARCHITECTURE.md) описывает движок игры и здесь не заменяется.

## 1. Что это за репозиторий

**подтверждено.** Это форк исходной игры Legatum: историческая 4X на гекс-карте. Официальный источник — [`samcorcos/legatum`](https://github.com/samcorcos/legatum). Этот checkout — [`Zabovsky/legatum-on-HarmonyOS`](https://github.com/Zabovsky/legatum-on-HarmonyOS). GitHub API 2026-12-24: репозиторий публичный, `"fork": true`, родитель — `samcorcos/legatum`, описание: «A fork of legatum with ongoing efforts to port it to HarmonyOS.» Форк **не** является официальным продуктом Sam Corcos.

На закоммиченном локальном `master` (`e80b3f09`) в дереве нет:

- каталога `harmony/`;
- файлов `.ets`, `.json5`, `.hap`;
- каталога `l10n/`;
- каталога `tools/harmonyos/`;
- коммитов про HarmonyOS, русификацию или локализацию (`git log --all` по этим словам пуст).

Игровой стек закоммиченного `master` — полный upstream Legatum на указанном SHA: Rust-движок, WASM, React UI, Capacitor iPhone, Electron desktop.

На момент аудита рабочая копия была **не чистой**: правки `README.md`, `docs/README.md` и `.gitignore`, документы форка и позже каркас `harmony/`. 2026-12-24 пользователь попросил закоммитить это обновление и запушить ветку `harmonyos`. Служебный `.hvigor/`, ключи подписи, UDID и пароли в git не входят.

## 2. Git

**подтверждено** (локальный git после `git fetch origin` и `git fetch upstream`, `git ls-remote`, 2026-12-24):

| Поле | Значение |
| --- | --- |
| Ветка | локально `harmonyos` и `master`; на `origin` на момент аудита был только `master` |
| Закоммиченный локальный HEAD | `e80b3f096460d15b094448a5026175e255296845` |
| Сообщение HEAD | `Phone: queued Walls upgrades say the level they reach, and blocked Walls work reads the same everywhere (#2893)` |
| Дата коммита | 2026-12-23 14:21:56 -0800, автор Sam Corcos |
| Число коммитов на HEAD | 1707 |
| Число коммитов на `upstream/master` | 1707 |
| Теги | нет ни локально, ни на GitHub у форка и у upstream |
| `origin` | `https://github.com/Zabovsky/legatum-on-HarmonyOS.git` |
| `upstream` | `https://github.com/samcorcos/legatum.git` |
| Live `origin/master` | `5199a511e547e1db2d031b4e418a16736412f7fe` (локальный `master` впереди на 6 коммитов; пуш не делался) |
| Live `upstream/master` | `e80b3f096460d15b094448a5026175e255296845` |
| Tracking-refs | `origin/master`, `upstream/master` |

В первой сессии аудита `git fetch` завис, live SHA тогда снимали через GitHub API. В повторной сверке того же дня `git fetch origin master` и `git fetch upstream master` прошли; `git ls-remote` подтвердил те же SHA.

**подтверждено.** 2026-12-24 пользователь выбрал обновить зеркало. Локальный `master` сделан `git merge --ff-only upstream/master` с `5199a511` на `e80b3f09`. После этого `git rev-list --left-right --count HEAD...upstream/master` → `0 0`. Шесть коммитов, которые вошли в локальное зеркало:

1. `78d5b9c4` Settle map: the site card no longer ends up under the advisor (#2891)
2. `5af5aeed` perf(core,ai): speed up 6-player census simulations ~14-19% (round 2) (#2879)
3. `3c733263` Coalition lines count the empires you haven't met instead of repeating them (#2892)
4. `abcb2678` Online: a guest whose seat is lost during a game goes to Choose your seat (#2898)
5. `aef5ad00` Race alarms: your own near-victory alarm no longer tells you to take rivals' VP (#2894)
6. `e80b3f09` Phone: queued Walls upgrades say the level they reach, and blocked Walls work reads the same everywhere (#2893)

Локальных коммитов поверх `upstream/master` нет: `git log upstream/master..HEAD` пуст. Live `origin/master` на GitHub ещё `5199a511`, пока нет явной просьбы запушить.

`RULES_VERSION` на HEAD равен 166 (`crates/core/src/lib.rs`). `saveVersion` тоже 166. Среди 63 файлов шести коммитов есть `crates/core/*` и `crates/ai/*` (перф #2879), плюс UI коалиций, карточка поселения, онлайн-восстановление места, тревоги гонки VP и телефонные подписи стен. Подробности — [UPSTREAM-COMPARISON.md](UPSTREAM-COMPARISON.md).

## 3. Движок и crates

**подтверждено.** Workspace (`Cargo.toml`): `crates/core`, `ai`, `sim`, `wasm`, `archive`, `analysis`, `native`, `render`, `map-web`, `painted-map-web`, `rl`, `client`. Лицензия workspace: `PolyForm-Noncommercial-1.0.0`. `repository` в манифесте по-прежнему указывает на `https://github.com/samcorcos/legatum`.

| Crate | Роль | Файлы |
| --- | --- | --- |
| `legatum-core` | Правила, детерминизм, целочисленная математика, без I/O | `crates/core/` |
| `legatum-ai` | Скриптовый ИИ, планирует с вида игрока | `crates/ai/` |
| `legatum-wasm` | Сессия, сохранения, WASM-биндинги | `crates/wasm/` |
| `legatum-native` | Нативный JSON ABI для iPhone | `crates/native/` |
| `legatum-render` | Карта на wgpu | `crates/render/` |
| `legatum-client` | Логика хода игрока на Rust | `crates/client/` |
| `legatum-sim` | Headless runner и тесты движка | `crates/sim/` |
| `legatum-archive` | Записи партий | `crates/archive/` |
| `legatum-analysis` | Анализ записей | `crates/analysis/` |
| `legatum-map-web` | Опциональный WebGPU-адаптер карты | `crates/map-web/` |
| `legatum-painted-map-web` | Карта Rust по флагу `?rustmap=1` | `crates/painted-map-web/` |
| `legatum-rl` | Экспериментальный RL-слой | `crates/rl/` |

`RULES_VERSION = 166` — `crates/core/src/lib.rs:167`.  
`saveVersion` 166 — `app/src/rules.generated.json:12210`.

Детерминизм ядра: только целые числа, `#![deny(clippy::float_arithmetic)]` (`crates/core/src/lib.rs:6`).

Rust toolchain репозитория: `rust-toolchain.toml` — канал `1.98.1`, цель `wasm32-unknown-unknown`. На этой машине: `rustc 1.98.1 (48a229cea 2026-09-01)`, установленные цели: `wasm32-unknown-unknown`, `x86_64-pc-windows-msvc`. Цель `aarch64-unknown-linux-ohos` есть в списке rustup, но **не** установлена; для первого WASM-пути она не нужна.

WASM-сессия однопоточная: в `crates/wasm/Cargo.toml` `rayon` подключается только для `cfg(not(target_arch = "wasm32"))`. Комментарий манифеста: «WASM stays single-threaded.»

Нативный ABI: `legatum_engine_call` в `crates/native/include/legatum_engine.h`. Карта iPhone завязана на `CAMetalLayer` (`legatum_map_new`). `crates/render` зависит от `wgpu` 31.0.1. Сборка Legatum под ohos **не проверялась**.

## 4. WASM и веб-клиент

**подтверждено.**

- Сборка WASM: `scripts/build-wasm.sh` → `app/src/wasm-pkg`. Скрипт вызывает `python3` (`scripts/build-wasm.sh:21`).
- CI ставит `wasm-pack@0.15.0` (`.github/workflows/ci.yml:161` и соседние workflow). На этой машине `wasm-pack` **нет** ни в `PATH`, ни в `%USERPROFILE%\.cargo\bin\`.
- UI: `app/`, React 19 (`app/package.json`), Vite, `base: './'` (`app/vite.config.ts:39`).
- Движок по умолчанию крутится в module Worker, если доступен `Worker` и страница не помечена нативным движком: `app/src/wasmClient.ts:154`, фабрика `app/src/wasmWorkerBridge.ts:90-96`.
- Клиент UI говорит с движком через `app/src/wasmClient.ts`; если страница помечена `window.legatumNativeEngine`, используется нативный путь `app/src/platform/nativeEngine.ts`.
- Карта по умолчанию — Canvas 2D: `MapCanvas` ставит `mapMode` в `'2d'` (`app/src/map/MapCanvas.tsx:298`), рисует через `app/src/map/render.ts`. WebGPU-слой включается только при `?map3d=1` (`MapCanvas.tsx:275`). Отдельный Rust-рендер карты — только при `?rustmap=1` (`app/src/rustmap/flag.ts`). В обычной сборке оба пути не обязательны.
- Node репозитория: `.nvmrc` = `22`, `CONTRIBUTING.md` тоже требует Node 22. На этой машине `node --version` = `v25.7.0`, npm `11.10.1`. Сборка web на Node 25 **не проверялась**.
- Python: в `PATH` `python` и `python3` указывают на заглушки `C:\Users\reper\AppData\Local\Microsoft\WindowsApps\` и печатают только `Python`. Рядом установлен настоящий `C:\Users\reper\AppData\Local\Programs\Python\Python310\python.exe` → `Python 3.10.11`. Скрипты, которые зовут `python3` из `PATH`, на этой машине сейчас не получат рабочий интерпретатор. Это **требует проверки** перед любой сборкой.

## 5. Уже существующие установленные оболочки

**подтверждено.** Игра уже умеет жить как офлайн-приложение на других платформах:

- упаковка: `tools/release/app-dist.sh` собирает `app/dist`, выкидывает файлы хостинга, кладёт фильмы через `tools/release/bundle-films.mjs`;
- desktop: `desktop/main.cjs` отдаёт файлы с фиксированного origin `legatum://app/`, чтобы IndexedDB и localStorage не менялись между запусками;
- iPhone: `mobile/`, Capacitor 8.7.1; движок там **нативный** (`crates/native`), потому что Lockdown Mode выключает WebAssembly.

`inPackagedApp()` сейчас истинно только для Capacitor и Electron (`app/src/platform/app.ts:22-25`). Тест `app/src/platform/app.test.ts` фиксирует: в обычном браузере фильмы идут на `https://cinematics.playlegatum.com`. Без узкого HarmonyOS-моста то же поведение получит ArkWeb. Это ломает полную автономность, даже если остальные файлы лежат локально.

Шрифты бандлятся через `@fontsource`, не с CDN (`app/src/brand/fonts.ts`). Сейчас только latin-subset.

## 6. Сохранения и настройки

**подтверждено.**

- Автосохранения: IndexedDB `legatum-autosave-v1` (`app/src/platform/autosaveStore.ts:48`), запасной слот localStorage `legatum.autosave.v1`.
- Настройки и флаги UI тоже в localStorage (`legatum.playerName` в `app/src/platform/online.ts:49`, `legatum.research-view.v1`, `legatum.first-game-hints.v2` и другие ключи с префиксом `legatum.`).
- Origin страницы должен быть стабильным между запусками, иначе сохранения «пропадут» в другую корзину хранилища. Desktop уже решает это схемой `legatum://app/` (`desktop/main.cjs:1-4`).
- Игра отказывается грузить сейв другой `RULES_VERSION` (`app/src/saveErrors.ts`); файл при отказе не меняется (`olderRulesMessage`: «The file is not changed.»).
- `upgrade_from_49` в `crates/wasm/src/json.rs:185-190` — путь анализа, не игровой load path. Комментарий прямо говорит: приложение отказывается от старого сейва, analysis tooling его поднимает.

Экспорт/импорт: `app/src/platform/files.ts` (`saveToFile`, `loadFromFile`). На планшете с coarse pointer код пытается открыть Web Share; иначе — download через `<a download>`. Поведение ArkWeb **требует проверки**.

## 7. Сеть

**подтверждено** по исходникам:

| Зависимость | Когда нужна | Как выключается |
| --- | --- | --- |
| Файлы игры, WASM, IndexedDB | всегда | должны быть в HAP |
| Relay онлайн-игры | Multiplayer | `LEGATUM_RELAY_URL=none` → `VITE_LEGATUM_RELAY_URL` пуст, `RELAY_URL` = null (`scripts/build-web.sh:49-52`, `app/src/platform/online.ts:15`) |
| Загрузка партий | hosted web | пустой `LEGATUM_GAMES_URL` (`app/src/platform/gameUpload.ts:8-16`) |
| Аккаунты | опционально | пустой `LEGATUM_ACCOUNTS_URL` (`app/src/platform/accounts.ts:8-9`) |
| Фильмы сайта | website | `inPackagedApp()` + локальные файлы |
| `versions.json` | hosted web | без `BUILD_ID` `fetchVersions` сразу возвращает `null` (`app/src/platform/versions.ts:73-75`); при ошибке fetch тоже `null` (`:76-80`) |
| Service worker | нет | поиск `serviceWorker` по репозиторию без совпадений |

Дефолтная web-сборка **включает** live relay `https://relay.playlegatum.com` (`scripts/build-web.sh:49`). `LEGATUM_GAMES_URL` и `LEGATUM_ACCOUNTS_URL` по умолчанию пустые (`scripts/build-web.sh:54-59`). Офлайн-HAP обязан собирать web с `LEGATUM_RELAY_URL=none` и пустыми games/accounts URL.

Даже при пустых URL страница может запросить локальный `versions.json` того же origin, если у сборки задан `VITE_LEGATUM_BUILD_ID`. Это не интернет, если файл отдаёт перехватчик ArkWeb. Если файла нет, fetch падает в `null` — запуск не должен блокироваться. Фактическое поведение ArkWeb **требует проверки**.

Внешние https-ссылки в Guide/Credits открываются только по действию игрока. Для автономного запуска они не нужны.

Подробности — [OFFLINE-MODE.md](OFFLINE-MODE.md).

## 8. Локализация

**подтверждено.** Системы i18n нет: поиск `i18n` / `react-i18next` / `lingui` в `app/src` и `app/package.json` пуст. `app/index.html` — `lang="en"`. Строки захардкожены. `app/src/plural.ts` заточен под английский. Много вызовов `toLocaleString('en-US')` (не меньше 39 совпадений в `app/src`). Шрифты — latin.

Русификация — отдельный длинный этап, не часть первого «игра запускается» HAP. См. [RUSSIAN-LOCALIZATION.md](RUSSIAN-LOCALIZATION.md).

## 9. Планшетный UI

**подтверждено.** Порог телефона: ширина ≤699 CSS px (`app/src/platform/phone.ts:5`). Планшет получит desktop-layout плюс `app/src/touch.css` (подключается из `app/src/main.tsx`). Отдельного tablet layout нет.

Разрешение панели MatePad Edge 3120×2080 **не равно** CSS viewport. CSS-ширина и `devicePixelRatio` в ArkWeb **не измерялись**. Жесты карты (pan/pinch/tap, `app/src/map/gestures.ts`) в веб-клиенте уже есть; их работа в ArkWeb **требует проверки**.

## 10. HarmonyOS-слой и устройство

На момент первого аудита HarmonyOS-слоя не было. После разрешения 2026-12-24 в рабочей копии есть `harmony/` и неподписанный probe-HAP; на планшет пакет не ставился, игра не запускалась. Чеклист: [../plan.md](../plan.md).

Официальные внешние источники (прочитаны 2026-12-24, на устройстве не сверялись):

| Утверждение | Источник | Статус для этого форка |
| --- | --- | --- |
| HarmonyOS 7.0 соответствует API 26.0.0 | [upgrade guide 26.0.0](https://developer.huawei.com/consumer/en/doc/harmonyos-releases/upgrade-adaptation) | документация Huawei |
| MatePad Edge `QXS-W00` / `QXS-W10` / `QXS-W20` есть в списке устройств API 26.0.0 | [support-device](https://developer.huawei.com/consumer/cn/doc/doccenter-release-notes/support-device), раздел 26.0.0 | документация Huawei |
| Заводская ОС на странице specs — HarmonyOS 5.1 | [MatePad Edge specs](https://consumer.huawei.com/cn/tablets/matepad-edge/specs/) | официальные specs |
| Экран 14.2", 3120×2080, 264 ppi, Kirin X90/X90A, 16–32 ГБ RAM | те же specs | официальные specs |
| Пользователь указывает HarmonyOS 7 на своём экземпляре | заявление пользователя | **подтверждено** повторной сверкой 2026-12-24 через `hdc` |
| ArkWeb на HarmonyOS 7: Chromium M144 по умолчанию, M132 опционально | [ArkWeb简介](https://developer.huawei.com/consumer/cn/doc/doccenter-capabilities/web-component-overview) | документация, не прогон Legatum |
| `disableWebAssembly` по умолчанию `false` | [SecurityParams](https://developer.huawei.com/consumer/en/doc/harmonyos-references/arkts-apis-webview-securityparams) | документация API 26 |
| Secure Shield на ArkWeb ограничивает WebAssembly и JIT | [web-secure-shield-mode](https://developer.huawei.com/consumer/en/doc/harmonyOS-guides/web-secure-shield-mode) | документация; первый релиз этого не требует |

**подтверждено** повторной сверкой 2026-12-24, без установки HAP. UDID устройства в этот файл не записывается.

| Поле | Значение с устройства |
| --- | --- |
| `hdc list targets` | одно устройство видно |
| `const.product.model` | `QXS-W00` |
| `const.product.name` | `HUAWEI MatePad Edge` |
| `const.product.devicetype` | `tablet` |
| `const.product.software.version` | `QXS-W00 7.0.0.130(SP12C00E130R6P5)` |
| `const.ohos.apiversion` | `26` |
| `const.ohos.fullname` | `OpenHarmony-7.0.0.130` |
| `const.product.os.dist.version` | `7.0.0` |
| `const.product.os.dist.apiversion` | `260001` |
| Экран (`hidumper` RenderService) | physical и render `3120x2080`; активный режим 60 Гц; доступны 48/60/80/120 |

CSS viewport и `devicePixelRatio` в ArkWeb, WASM Legatum, Worker, IndexedDB persistence, Canvas 2D, жесты и FPS **не измерялись**. Игра на планшет не ставилась.

## 11. Среда этой Windows-машины

**подтверждено** 2026-12-24:

| Инструмент | Что найдено |
| --- | --- |
| OS | Windows 11 Pro, `10.0.26300` |
| Git | `2.53.0.windows.1` |
| Rust | 1.98.1, канал из `rust-toolchain.toml`; также установлен toolchain 1.99.1, но репозиторий его не выбирает |
| Node | v25.7.0 (репозиторий ожидает 22) |
| wasm-pack | нет |
| Python | PATH — заглушки WindowsApps; отдельно Python 3.10.11 в `...\Python310\` |
| DevEco Studio | установлен: `C:\Program Files\Huawei\DevEco Studio`, `product-info.json` version `6.1.1.300` |
| SDK в DevEco | `apiVersion` 24, displayName `HarmonyOS 6.1.1`, version `6.1.1.125` (`sdk\default\sdk-pkg.json`) |
| hdc | `...\toolchains\hdc.exe`, версия `Ver: 3.2.0d` |
| hvigorw | `C:\Program Files\Huawei\DevEco Studio\tools\hvigor\bin\hvigorw.bat --version` → `6.24.4` |
| Java в PATH | Oracle Java 8 (`1.8.0_431`) |
| JBR DevEco | OpenJDK 21.0.8 (`DevEco Studio\jbr\bin\java.exe`) |

**подтверждено.** На машине есть DevEco/hdc, но это линейка **6.1.1 / API 24**, не DevEco Studio 26.0.0 / API 26.0.0. Подключённый планшет уже сообщает API 26. Для цели HarmonyOS 7 набор инструментов **нужно обновить**. Сборка HAP на этом SDK не запускалась.

Подключение планшета в первой записи аудита не проверялось. В повторной сверке 2026-12-24 `hdc list targets` видит устройство; модель, ОС и разрешение сняты (раздел 10).

## 12. Лицензии

**подтверждено.**

- Код: PolyForm Noncommercial 1.0.0, Required Notice: Copyright (c) 2026 Sam Corcos (`LICENSE`). Личное некоммерческое использование — permitted purpose.
- Арт, тексты, бренд: All Rights Reserved (`LICENSE-ART`). Личное некоммерческое использование «play, test, mod, develop» разрешено; коммерция и отдельный продукт — нет.
- `LICENSE-ART` пишет, что среди аудио есть «GPL 2.0 or later» (`LICENSE-ART:48-51`). `THIRD_PARTY_NOTICES.md` и README утверждают, что GPL-аудио не поставляется. Поиск `GPL` по `app/public/audio/` пуст. Строка в `LICENSE-ART` расходится с notices; это расхождение upstream, не правка этого форка.
- Личный некоммерческий HAP с notices допустим по тексту лицензий. Публикация в магазине, раздача третьим лицам как продукт и коммерция требуют отдельного разрешения правообладателя.

HAP должен нести `LICENSE`, `LICENSE-ART`, third-party notices, OFL шрифтов и атрибуции аудио.

## 13. Производительность

Цифр с MatePad Edge нет. Нельзя утверждать, что WASM «достаточно быстрый» или «слишком медленный». Что измерять после появления устройства — в [BUILD-AND-TESTING.md](BUILD-AND-TESTING.md). Оптимизации — только после измерений, без смены механики.

## 14. Вывод аудита

1. Закоммиченный локальный `master` форка — игровой upstream на `e80b3f09`, без HarmonyOS-кода. Рабочая копия содержит незакоммиченные документы форка. GitHub `origin/master` ещё `5199a511`.
2. Локальное зеркало обновлено fast-forward по решению пользователя 2026-12-24. Автослияние в «стабильную» ветку план запрещает. Пуш `origin/master` не делался.
3. Первый путь — ArkTS + ArkWeb + существующий WASM, с абстракцией движка, чтобы позже подставить нативный ARM64 без переписывания UI.
4. Автономность достижима сборкой как установленного приложения, но только если HAP помечен как packaged (иначе фильмы уйдут в CDN) и сеть выключена флагами сборки.
5. Secure Shield не является требованием первого релиза; ограничение WASM при включённом режиме документировано.
6. На машине есть DevEco 6.1.1 / API 24, не 26.0.0; wasm-pack отсутствует; Node новее заявленного; `python3` в PATH — заглушка.
7. Планшет подключён: `QXS-W00`, HarmonyOS 7.0.0.130, API 26, тип `tablet`, экран 3120×2080. Игра на нём не запускалась.
8. Реализация не начинается, пока пользователь отдельно её не разрешит.
