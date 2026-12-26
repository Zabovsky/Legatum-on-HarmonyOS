# План портирования на HarmonyOS

Статус: этапы 1+ разрешены; есть probe-каркас `harmony/` и неподписанный probe-HAP. На планшет пакет не ставился, игра на HarmonyOS не запускалась. Факты репозитория — [AUDIT.md](AUDIT.md). Архитектура — [ARCHITECTURE.md](ARCHITECTURE.md). Корневой [ARCHITECTURE.md](../ARCHITECTURE.md) описывает движок игры и здесь не заменяется.

Пометки:

- **подтверждено** — проверено по файлам репозитория, локальным командам аудита или официальной странице, прочитанной 2026-12-24;
- **предположение** — вывод из документации или аналогии, на устройстве не проверялся;
- **требует проверки** — нельзя считать фактом до измерения или прогона.

Целевое устройство: MatePad Edge `QXS-W00`. Повторная сверка 2026-12-24 через `hdc` **подтвердила** модель, тип `tablet`, ПО `7.0.0.130` и API `26`. Игра на планшет не ставилась. Официальный список API 26.0.0 включает MatePad Edge `QXS-W00`. Официальные specs Huawei всё ещё пишут HarmonyOS 5.1 как заводскую ОС; на этом экземпляре уже 7.0.0.130.

Решения пользователя для этого плана:

- сначала ArkTS + ArkWeb + существующий WASM;
- нативный ARM64-движок — только если WASM на планшете медленный или нестабильный, и без переписывания UI;
- установка и обновление: личная сборка + `hdc` с компьютера;
- HAP полностью автономен;
- Secure Shield не обязателен для первого релиза.

HAP, WASM Legatum, Worker, IndexedDB, Canvas 2D и `hdc install` на планшете в этом аудите **не выполнялись**.

## Устройство и HarmonyOS 7

**подтверждено** повторной сверкой 2026-12-24 через `hdc` (UDID в этот файл не записывается): модель `QXS-W00`, имя `HUAWEI MatePad Edge`, тип `tablet`, ПО `7.0.0.130`, API `26`, физическое разрешение `3120×2080`. Игра на планшет не ставилась.

Документация Huawei:

| Утверждение | Источник | Статус для этого форка |
| --- | --- | --- |
| HarmonyOS 7.0 соответствует API 26.0.0 | [Version Overview 26.0.0](https://developer.huawei.com/consumer/en/doc/harmonyos-releases/overview-2600) | документация Huawei; на устройстве API 26 подтверждён |
| MatePad Edge `QXS-W00` есть в списке устройств API 26.0.0 | [support-device](https://developer.huawei.com/consumer/cn/doc/doccenter-release-notes/support-device) | документация Huawei; модель с устройства совпала |
| Экран 14.2", 3120×2080, 264 ppi, Kirin X90/X90A, 16–32 ГБ RAM | [MatePad Edge specs](https://consumer.huawei.com/cn/tablets/matepad-edge/specs/) | официальные specs; 3120×2080 подтверждено с устройства |
| ArkWeb на HarmonyOS 7: Chromium M144 по умолчанию, M132 опционально | [блог Huawei](https://developer.huawei.com/consumer/cn/blog/topic/03222819669059226) | документация, не прогон Legatum |
| `disableWebAssembly` по умолчанию `false` | [SecurityParams](https://developer.huawei.com/consumer/en/doc/harmonyos-references/arkts-apis-webview-securityparams) | документация API 26 |
| Secure Shield ограничивает WebAssembly и JIT | [web-secure-shield-mode](https://developer.huawei.com/consumer/en/doc/harmonyOS-guides/web-secure-shield-mode) | документация; первый релиз этого не требует |

CSS viewport и `devicePixelRatio` в ArkWeb **не измерялись**. 3120×2080 — физические пиксели панели, не ширина layout. Порог телефона в UI: ширина ≤699 CSS px (`app/src/platform/phone.ts:5`). Какой layout получит планшет, станет ясно только после измерения CSS-ширины.

Официальный User-Agent ArkWeb содержит `DeviceType` = `Phone` / `Tablet` / `PC` и поле `Mobile` ([Developing User-Agent](https://developer.huawei.com/consumer/en/doc/harmonyos-guides/web-default-useragent)). Если UA не содержит `Mobile`, атрибут viewport из `app/index.html:5` по умолчанию выключен; оболочка должна явно вызвать `metaViewport(true)`. Фактический UA MatePad Edge **требует проверки**.

## Инструменты

**подтверждено.** Для HarmonyOS 7 / API 26.0.0 Huawei указывает DevEco Studio 26.0.0 и SDK 26.0.0 ([Version Overview](https://developer.huawei.com/consumer/en/doc/harmonyos-releases/overview-2600)). Системные требования на Windows: Windows 10/11 64-bit, 16 ГБ RAM, 100 ГБ диска, разрешение от 1280×800 ([установка DevEco](https://developer.huawei.com/consumer/en/doc/doccenter-deveco-studio/ide-software-install)). Соответствие этой машины требованиям по RAM/диску в аудите не измерялось.

**подтверждено на этой машине (2026-12-24, [AUDIT.md](AUDIT.md)):** DevEco Studio `6.1.1.300`, SDK API 24 / HarmonyOS 6.1.1, hdc `3.2.0d`, hvigor `6.24.4`. Этого недостаточно, чтобы считать среду готовой к API 26.

Версии, которые фиксирует репозиторий игры:

| Что | Где | На этой машине 2026-12-24 |
| --- | --- | --- |
| Rust | `rust-toolchain.toml` → `1.98.1`, цель `wasm32-unknown-unknown` | 1.98.1 |
| Node | `.nvmrc` → `22` | v25.7.0 |
| wasm-pack | CI `0.15.0` (`.github/workflows/ci.yml:161`) | нет в `PATH` |
| `RULES_VERSION` | `crates/core/src/lib.rs:167` | 166 |
| `saveVersion` | `app/src/rules.generated.json:12210` | 166 |

Перед первой сборкой HAP **требует проверки**:

1. обновить DevEco Studio и command-line tools до версии, которая умеет `compileSdkVersion` 26.0.0;
2. поставить `wasm-pack` 0.15.0;
3. выровнять Node на 22, как `.nvmrc`;
4. подтвердить рабочий Python 3, если скрипты репозитория его требуют.

Цель Rust `aarch64-unknown-linux-ohos` для первого WASM-пути не нужна. Для native fallback она понадобится вместе с HarmonyOS NDK; на этой машине цель не установлена.

Сборка HAP на текущем SDK 6.1.1 в аудите не запускалась. Подключение планшета (`hdc list targets`) не выполнялось.

## Каркас HAP

Каталог `harmony/` в рабочей копии уже есть (probe). Состав, который план фиксирует:

- Stage model, модуль `entry`;
- `bundleName` постоянный, например `com.zabovsky.legatum` (точное имя выбрать один раз до первой установки на планшет: смена имени = новое приложение и пустые сохранения);
- `targetSdkVersion` / `compileSdkVersion`: `26.0.0`;
- `compatibleSdkVersion`: не выше API устройства; на планшете **подтверждены** HarmonyOS 7.0.0.130 и API 26, поэтому кандидат — 26.0.0; точное значение в манифесте первого HAP ещё не выбиралось;
- `deviceTypes` должны включать тип целевого устройства (`tablet` и/или `2in1`); фактический тип MatePad Edge **требует проверки**;
- одна Ability с компонентом `Web`;
- web-сборка кладётся в `rawfile` модуля, не скачивается.

Официально `ohos.permission.INTERNET` нужен для онлайн-ресурсов Web-компонента. Для полностью локальной игры через перехватчик разрешение, скорее всего, не требуется — **предположение**. Если среда WebView всё же его потребует из-за схемы `https://legatum.local/`, это **требует проверки**. Даже с разрешением перехватчик не должен выпускать запросы файлов игры в сеть.

Сборка пакета: `hvigorw assembleHap` (или актуальный аналог той же задачи в DevEco 26). Команда в этом аудите не запускалась.

## Локальный origin

**подтверждено.** Не открывать игру как `file://` или `resource://rawfile/…`: ArkWeb режет CORS для этих схем ([Resolving Cross-Origin Resource Access](https://developer.huawei.com/consumer/en/doc/HarmonyOS-Guides/web-cross-origin)). Vite собирает UI с `base: './'` (`app/vite.config.ts:38-39`), поэтому относительные пути переживают смену origin.

План:

1. `Web({ src: 'https://legatum.local/index.html' })`.
2. `onInterceptRequest` (или `WebSchemeHandler`, если цельный ответ не потянет WASM/фильмы) отдаёт файл из rawfile.
3. MIME обязателен: `.html`, `.js`/`.mjs`, `.css`, `.wasm` → `application/wasm`, `.json`, изображения, шрифты (`.woff2`), `.ogg`/`.mp3`, `.mp4`. Образец таблицы — `desktop/serve.cjs:9-14`.
4. Для `<video>` желательны Range-запросы; desktop уже так делает (`desktop/serve.cjs:37-40`). Поддержка Range в выбранном перехватчике **требует проверки**. `onInterceptRequest` официально не отдаёт поток по частям; для этого документация указывает `WebSchemeHandler`.
5. Запросы не к `legatum.local` — ответ 404, не `return null`. Официально `null` значит «грузить исходным способом» ([onInterceptRequest](https://developer.huawei.com/consumer/en/doc/harmonyos-references/arkts-basic-components-web-events)); пример Huawei для незамапленных URL возвращает `null`. Для автономии форк так делать не должен.

Origin `https://legatum.local` не должен совпадать с чужим сайтом, от которого игра зависит. Имя выбрано как локальное; коллизия с реальным DNS при отсутствии сети не важна, при случайно включённой сети перехватчик всё равно не должен ходить наружу за файлами игры.

Method 2 Huawei (`setPathAllowingUniversalAccess()` + `file://`) в том же руководстве назван высокорисковым и для первого HAP не выбран.

Путь traversal: перехватчик должен отказывать пути вне `rawfile`, как desktop отказывает пути вне корня сборки (`desktop/serve.cjs:26-35`).

## Возможности WebView, которые надо включить и проверить

| Возможность | Зачем | Статус |
| --- | --- | --- |
| `javaScriptAccess(true)` | UI | план; JS по умолчанию разрешён, вызов всё равно явный |
| `domStorageAccess(true)` | localStorage настроек и запасных сейвов | план; по умолчанию в ArkWeb выключено |
| `metaViewport(true)` | viewport из `app/index.html` | план; на 2-in-1 UA может не содержать `Mobile` |
| IndexedDB | автосохранения `legatum-autosave-v1` (`app/src/platform/autosaveStore.ts:48`) | подтверждено probe 2026-12-26 — см. раздел ниже |
| module Worker | WASM-движок (`app/src/wasmWorkerBridge.ts:90-96`) | подтверждено probe 2026-12-26 — см. раздел ниже |
| Canvas 2D | карта (`app/src/map/MapCanvas.tsx:366`) | подтверждено probe 2026-12-26 — см. раздел ниже |
| `application/wasm` + instantiate | движок | подтверждено probe 2026-12-26 — см. раздел ниже |
| gzip/распаковка сейвов | compact autosave (`autosaveStore.ts:8-9`) | **требует проверки** |
| file input / share | экспорт сейва (`app/src/platform/files.ts`) | **требует проверки** |
| audio/video | звук и фильмы | **требует проверки** |

Capability probe — отдельный пустой HAP до упаковки всей игры. См. [ROADMAP.md](ROADMAP.md) этап 1.

`databaseAccess` — про Web SQL, не про IndexedDB; после ядра M132 атрибут ни на что не влияет. Форум Huawei утверждает поддержку IndexedDB. Persistence после kill приложения **подтверждена** probe 2026-12-26 (см. ниже).

Ядро ArkWeb: не вызывать `enableAdvancedSecurityMode` с `disableWebAssembly: true`. Не включать Secure Shield как условие запуска. Оставить системный evergreen-ядро M144; откат на M132 не планируется, пока probe не покажет обратное.

## Сборка веб-части для HAP

**подтверждено.** Повторять установленные приложения, не сайт.

Целевая команда (ещё не выполнялась как часть HarmonyOS-сборки):

```sh
LEGATUM_RELAY_URL=none LEGATUM_GAMES_URL= LEGATUM_ACCOUNTS_URL= tools/release/app-dist.sh
```

`scripts/build-web.sh:49-52` по умолчанию подставляет live relay `https://relay.playlegatum.com`; значение `none` обнуляет URL. `app-dist.sh` пишет `app-config.json` (`tools/release/app-dist.sh:32-44`) и кладёт фильмы через `tools/release/bundle-films.mjs`. HarmonyOS-сборка должна сохранить этот шаг: иначе фильмы останутся CDN-URL.

На Windows без bash этот конвейер сейчас не является одной командой: `app-dist.sh` и `build-web.sh` — bash. Для автоматизации HAP понадобится обёртка в `tools/harmonyos/`, которая вызывает тот же результат (или Git Bash / WSL). Наличие Git Bash/WSL на этой машине в аудите не проверялось.

До моста packaged-app нельзя считать HAP автономным, даже если файлы фильмов лежат в rawfile: `filmUrl()` смотрит на `inPackagedApp()` (`app/src/celebrate/filmManifest.ts:9-13`, `app/src/platform/app.ts:22-25`).

Шрифты бандлятся через `@fontsource`, не с CDN (`app/src/brand/fonts.ts`). Сейчас только latin-subset; кириллица — этап русификации, не первого запуска.

Подробности автономии — [OFFLINE-MODE.md](OFFLINE-MODE.md). Конвейер сборки — [BUILD-AND-TESTING.md](BUILD-AND-TESTING.md).

## Мост

Минимальный `window.legatumHarmony` (имя уточняется при реализации) по образцу `legatumDesktop` (`desktop/preload.cjs:5`):

- `inPackagedApp()` становится истинным;
- оболочка может позже добавить выбор файла, если `<input type=file>` в ArkWeb не сработает (`app/src/platform/files.ts:50-75` уже кладёт input в DOM, потому что iPhone-webview игнорирует отсоединённый input);
- не открывать произвольный native RPC.

Официальный способ показать ArkTS-объект странице — `javaScriptProxy` вместе с `deleteJavaScriptRegister`. Это план транспорта метки, не проверенный прогон.

Когда (и только когда) WASM провалится: тот же UI, метка `window.legatumNativeEngine`, вызовы в `crates/native`. iPhone-мост на `prompt()` (`app/src/platform/nativeEngine.ts:21-31`, `:48`) — образец контракта, не образец транспорта. Текущая проверка `nativeEngineAvailable()` требует `window.prompt`; HarmonyOS-путь не должен копировать эту зависимость вслепую.

## Подпись

Для установки на реальное устройство HAP должен быть подписан ([AGC FAQ](https://developer.huawei.com/consumer/en/doc/doccenter-distribution/agc-help-releasefaq-0000001110342644)). Debug-профиль действует только на устройства, чей UDID в него внесён.

**подтверждено** документацией `bm` / установки:

- сценарий «недоверенный источник» / ошибка согласованности: использован release profile, либо в подписи нет UDID этого устройства ([bm-tool](https://developer.huawei.com/consumer/en/doc/harmonyos-guides/bm-tool), код `9568322`);
- `hdc install` не ставит release-подпись в сценарии отладки (`9568266`: install permission denied для release enterprise);
- APP-пакет для релиза локально не ставится (AGC FAQ).

Поэтому план личной установки: **debug**-сертификат + debug-профиль с UDID планшета + `hdc install`. Официальный FAQ [«Как реализовать приложение sideload?»](https://developer.huawei.com/consumer/cn/doc/harmonyOS-faqs/package-structure-faq-0007) отвечает, что обычная установка пакета без магазина не поддерживается. `hdc` в том же FAQ указан как способ установки с компьютера. Для этого форка путь — режим разработчика и `hdc`, не магазин и не самоустановка из приложения.

Стабильность подписи:

- один и тот же debug-сертификат и профиль для всех обновлений этого `bundleName`;
- UDID устройства получить один раз (`hdc shell bm get -u` / DevEco) и хранить вне git;
- материалы подписи (`.p12`, пароли, `.p7b`) не коммитить;
- `versionCode` монотонно растёт;
- смена сертификата ломает обновление; тогда система потребует удаление приложения, а `hdc uninstall` без `-k` стирает данные.

Автоподпись DevEco удобна для первого Run, но для обновлений лучше ручная подпись с сохранённым ключом. Срок действия debug-профиля **требует проверки** по актуальной справке AGC; истекший профиль остановит установку.

Ключей подписи в репозитории нет и не должно быть.

## Установка и обновление через hdc

План команд (ещё не выполнялись на планшете):

```text
hdc list targets
hdc install path\to\legatum-signed.hap
hdc install -r path\to\legatum-signed.hap
```

**подтверждено** справкой [hdc](https://developer.huawei.com/consumer/en/doc/harmonyos-guides/hdc): параметр `-r` необязателен, по умолчанию уже overlap/overwrite. Явный `-r` оставляем в скрипте установки для читаемости. Флаг DevEco «Keep Application Data» соответствует той же overwrite-установке — **предположение**, на устройстве не проверялось.

Предусловия на планшете (документация Huawei, на устройстве не выполнялось):

1. Режим разработчика.
2. USB-отладка (или wireless debugging).
3. Устройство в debug-профиле подписи.

Перед обновлением:

1. экспорт текущих партий (Save to file), пока старая сборка ещё открывается;
2. не uninstall;
3. `hdc install -r` нового HAP с тем же `bundleName` и той же подписью;
4. запуск, Continue / Load, проверка настроек.

Сохранение IndexedDB/localStorage после такого обновления **требует проверки**. Uninstall без `-k` уничтожит песочницу приложения.

Игра не проверяет обновления в сети и не скачивает HAP. In-app скачивание и самоустановка HAP обычному приложению недоступны. Обновление — действие человека на компьютере.

Понижение версии (`bm install -d`) в обычном обновлении не используется.

## Сборка и установка HAP одной командой

**подтверждено прогоном 2026-12-26 (Ч-Б, QXS-W00).**

Одна команда в корне репозитория собирает и ставит игру на планшет:

```bat
build-harmony.bat            rem собрать, установить через hdc, запустить
build-harmony.bat /no-install rem только собрать
```

Логика — в Node-скрипте `tools/harmonyos/build-hap.mjs`, батник — тонкая обёртка (по образцу `build-release.bat`). Шаги: проверка инструментов (node, cargo, wasm-pack, hdc, hvigorw, `harmony/build-profile.json5`) → `hdc list targets` (без планшета установка честно отказывается) → `node tools/harmonyos/build-dist.mjs` (WASM → офлайн `app/dist` → `rawfile/web`) → `hvigorw assembleHap --mode module -p product=default -p buildMode=debug --no-daemon` из `harmony/` c требованием строки `BUILD SUCCESSFUL` (при падении — один повтор на гонку) → `hdc install -r entry/build/default/outputs/default/entry-default-signed.hap` относительным путём из `harmony/` → `hdc shell aa start -b com.zabovsky.legatum -a EntryAbility`. Сообщения на русском, любая ошибка останавливает сборку с причиной.

Подтверждённый полный прогон на этой машине (Node 25.7.0, hvigor 6.24.4, DevEco 6.1.1): **378 с** суммарно, из них офлайн-бандл ~290 с, HAP 37 с; `install bundle successfully`, `start ability successfully`, `OnFirstScreenPaint` 1037 мс. `/no-install` — 344 с. Подпись берётся из локального `harmony/build-profile.json5` (AGC debug-набор, не коммитится), секретов в скриптах нет.

Замечание по вызову: путь `hvigorw.bat` содержит пробелы, поэтому из Node он зовётся одной строкой с кавычками (`spawn(\`"…hvigorw.bat" args\`, { shell: true })`) — разрозненные аргументы Node экранирует так, что cmd их не понимает.

## Нативный fallback

Условия перехода (любое):

- capability probe: WASM не instantiate или Worker не стартует при выключенном Secure Shield;
- игра запускается, но ход неприемлемо долгий на целевом планшете (порог задать после первых измерений, не заранее выдумывать число);
- нестабильность Worker/WASM, которую нельзя обойти настройкой ArkWeb.

Шаги fallback, без переписывания UI:

1. Собрать `crates/native` под `aarch64-unknown-linux-ohos` (Rust target Tier 2 with host tools; нужна связка с HarmonyOS NDK — **не проверялось**). Сейчас crate — `staticlib` для iPhone (`crates/native/Cargo.toml:10-12`); для HAP, вероятно, нужен `.so` — **предположение**.
2. Подключить библиотеку к HAP.
3. Реализовать на стороне ArkWeb тот же JSON-контракт, что `nativeEngine.ts` / `legatum_engine_call` (`crates/native/include/legatum_engine.h:13`). Игры движка thread-local: вызовы с одного потока (`legatum_engine.h:2-5`). Какой поток ArkWeb/`javaScriptProxy` для этого выбрать — **требует проверки**.
4. Оставить Canvas 2D карту в WebView.
5. Сохранения не мигрировать: формат тот же.

Карта wgpu на HarmonyOS — отдельный optional этап после движка, не условие замены WASM. `crates/render` сегодня рисует iPhone в `CAMetalLayer`; wgpu 31.0.1 в манифесте есть, upstream wgpu 31 добавил `VK_OHOS_surface`, сборка Legatum под ohos не проверялась.

Нативный путь также единственный задел на Secure Shield: этот режим выключает WASM в ArkWeb.

## Secure Shield

Первый релиз: режим не включать и не требовать. В UI/README форка честно написать: при Secure Shield ArkWeb отключает WebAssembly, текущий HAP играть не будет.

Официальный список ограничений ArkWeb в этом режиме включает WebAssembly, WebGL/WebGL2 и JIT ([Using Secure Shield Mode](https://developer.huawei.com/consumer/en/doc/harmonyOS-guides/web-secure-shield-mode)).

Будущая поддержка = native engine path выше. Проверка `HMS_DSM_GetDeviceSecurityMode` (Device Security Kit) может позже показать понятный отказ вместо белого экрана. Это улучшение диагностики, не часть первого играбельного HAP.

Не путать Secure Shield с добровольным `enableAdvancedSecurityMode({ disableWebAssembly: true })`: второе приложение не должно включать.

## Лицензионные файлы внутри HAP

**подтверждено.**

- Код: PolyForm Noncommercial 1.0.0 (`LICENSE`).
- Арт, тексты, бренд: All Rights Reserved (`LICENSE-ART`). Личное некоммерческое использование «play, test, mod, develop» разрешено.
- Web-сборка пишет `THIRD_PARTY_LICENSES.txt` через `tools/release/third-party-licenses.mjs`; Vite копирует `app/public` в `app/dist`.
- Аудио-кредиты: `app/public/audio/CREDITS.md`.

В rawfile или в ресурсах About HAP должен нести: `LICENSE`, `LICENSE-ART`, `THIRD_PARTY_LICENSES.txt`, тексты OFL шрифтов, `audio/CREDITS.md`. Игра уже показывает Credits; копирование `app/dist` не должно выкидывать эти файлы.

Если позже появится нативный ohos-движок, notices нужно расширить crate graph native-сборки, как iPhone делает через `tools/release/third-party-licenses.mjs --append-native`. Для первого WASM-HAP достаточно web-набора.

Личный некоммерческий HAP с notices допустим по тексту лицензий. Публикация в магазине, раздача третьим лицам как продукт и коммерция требуют отдельного разрешения правообладателя. Форк не является официальным Legatum.

`LICENSE-ART` всё ещё упоминает GPL audio; `THIRD_PARTY_NOTICES.md` говорит, что GPL не shipped. Это расхождение upstream, зафиксированное в [AUDIT.md](AUDIT.md); HAP не должен «исправлять» его молчаливым выкидыванием notices.

## Прогон capability probe на QXS-W00 — 2026-12-26 (Ч-03)

Фактический вывод с устройства, не оценка. HAP `com.zabovsky.legatum` 0.1.0-probe (SDK сборки API 24), планшет HUAWEI MatePad Edge `QXS-W00`, HarmonyOS 7.0.0.130, API 26. Probe-страница `harmony/entry/src/main/resources/rawfile/` (index.html + probe.js + worker.js + probe.wasm), origin `https://legatum.local/` через `onInterceptRequest`. Каждая строка выведена и на экран, и в hilog (`PROBE <имя> PASS|FAIL <детали>`, тег `LegatumProbe`, + консоль ArkWeb).

| # | Пункт | Результат | Фактический вывод |
| --- | --- | --- | --- |
| 1 | Страница `https://legatum.local/index.html` из rawfile | PASS | `PROBE page PASS https://legatum.local/index.html`; файлы отдаются перехватчиком, origin стабильный |
| 2 | JavaScript исполняется | PASS | `PROBE javascript PASS probe.js executed` |
| 3 | Module Worker стартует | PASS | `PROBE moduleWorker PASS {"ok":true,"worker":"module"}` |
| 4 | `WebAssembly.instantiate` | PASS | `PROBE webassembly PASS add(2,40)=42 mime=application/wasm; charset=utf-8` |
| 5 | Canvas 2D | PASS | `PROBE canvas2d PASS filled 32x32` (заливка + чтение пикселя) |
| 6 | `localStorage` пишет/читает | PASS | `PROBE localStorage PASS ok` (при `domStorageAccess(true)`) |
| 7 | IndexedDB пишет | PASS | `PROBE indexedDB.write PASS t1798280911382` (БД `legatum-probe-v1`) |
| 8 | IndexedDB читается после убийства приложения | PASS | `aa force-stop com.zabovsky.legatum` (без `-b`; с `-b` даёт `10104002`), `pidof` пуст, повторный запуск: `PROBE indexedDB.readAfterKill PASS found token t1798280911382` — ровно токен, записанный до убийства |
| 9 | Чужой host не уходит в сеть | PASS | fetch `https://example.com/` перехвачен (hilog `blocked foreign url`), страница получила отказ (`TypeError: Failed to fetch`), сеть не задействована |
| 10 | CSS viewport и `devicePixelRatio` | зафиксировано | `innerWidth 1101 × innerHeight 697`, `devicePixelRatio 1.899999976158142` (у рендерера ArkWeb `--virtual-pixel-ratio=1.900000`); ширина ≥700 — desktop-layout получится |
| 11 | `ohos.permission.INTERNET` нужен? | вывод: НЕ нужен | в `module.json5` нет `requestPermissions`; `bm dump` установленного пакета: `permissions: []`. Всё probe-функциональное работает без него; чужой host перехватывается до сети. Добавить только если позже понадобится реальная сеть (relay и т.п.) |
| 12 | Ядро ArkWeb и спец-API | зафиксировано | UA: `Mozilla/5.0 (Tablet; OpenHarmony 7.0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/144.0.0.0 Safari/537.36 ArkWeb/7.0.0.117` — Chromium M144, как ожидалось. `WebAssembly` — есть (PASS). **`SharedArrayBuffer` — FAIL: `typeof=undefined`**, `crossOriginIsolated=false` (COOP/COEP не выставлены перехватчиком) — многопоточный WASM/pthread на этом пути недоступен; Legatum WASM однопоточный, для первого HAP не блокер. `OffscreenCanvas` — PASS (`typeof=function; 2d drawn`) |

Попутно: `favicon.ico` отсутствует в rawfile (hilog `rawfile miss favicon.ico`, 404) — безвредно, учесть при упаковке `app/dist`. Вход в этап 8 (нативный движок) не открыт: WASM и Worker живы.

## Что этот план не делает

- Не обещает сборку HAP на GitHub hosted runner: нужен HarmonyOS SDK и подпись, обычно локальный Windows + DevEco.
- Не включает онлайн, магазин, самообновление, русификацию и Secure Shield в первый играбельный HAP.
- Не утверждает, что игра уже собрана в игровой HAP или запущена на HarmonyOS. Probe-HAP собран без подписи и на планшет не ставился.

Реализация не начинается, пока пользователь отдельно её не разрешит. Блокеры и открытые вопросы — [KNOWN-ISSUES.md](KNOWN-ISSUES.md). Этапы — [ROADMAP.md](ROADMAP.md).
