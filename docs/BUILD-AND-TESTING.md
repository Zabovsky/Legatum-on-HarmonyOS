# Сборка и проверка HAP

Статус: собран неподписанный probe-HAP. Подписанного HAP нет, на планшет пакет не ставился. Игра на HarmonyOS не запускалась. Команды ниже — целевой конвейер игровой сборки, не отчёт о прогоне игры. Полная web-сборка и `app-dist` на этой машине тоже не запускались.

Пометки те же, что в [AUDIT.md](AUDIT.md): **подтверждено**, **предположение**, **требует проверки**.

Связанные документы: [HARMONYOS-PORTING.md](HARMONYOS-PORTING.md), [OFFLINE-MODE.md](OFFLINE-MODE.md), [SAVES-COMPATIBILITY.md](SAVES-COMPATIBILITY.md), [UPSTREAM-SYNC.md](UPSTREAM-SYNC.md), [ROADMAP.md](ROADMAP.md), [KNOWN-ISSUES.md](KNOWN-ISSUES.md). Корневой [ARCHITECTURE.md](../ARCHITECTURE.md) описывает движок игры и здесь не заменяется. Установка и подпись — [HARMONYOS-PORTING.md](HARMONYOS-PORTING.md). Чеклист работ — [../plan.md](../plan.md).

## Что уже умеет репозиторий

**подтверждено** наличием скриптов и файлов. На этой машине прогон этих команд в аудите не выполнялся.

| Команда | Результат | Сейчас |
| --- | --- | --- |
| `scripts/build-wasm.sh` | WASM → `app/src/wasm-pkg` (git-ignored) | есть |
| `scripts/build-web.sh` | hosted/web `app/dist` | есть |
| `tools/release/app-dist.sh` | `app/dist` для установленных приложений, фильмы внутри | есть |
| `tools/release/bundle-films.mjs` | кладёт mp4 в `app/dist/cinematics/` | есть |
| `cd app && npm test` | vitest UI; нужен WASM-пакет (`CONTRIBUTING.md`) | есть |
| `cargo test --workspace --release` | тесты движка, ИИ, sim, WASM-биндингов | есть |
| `tools/harmonyos/build-hap` | web → rawfile → hvigor → подписанный HAP | **нет** |
| `tools/harmonyos/install-hdc` | `hdc list targets` + `hdc install` | **нет** |
| `tools/harmonyos/test-offline` | в бандле нет live relay / games / accounts | **нет** |

Каталог `harmony/` есть в рабочей копии. Каталог `l10n/` и скрипт `tools/l10n/check-missing.mjs` есть. Каталога `tools/harmonyos/` нет.

Игровые команды полного прогона репозитория — `CONTRIBUTING.md` («Full run»): `cargo fmt`, `cargo clippy`, `cargo test --workspace --release`, затем `scripts/build-wasm.sh && (cd app && npm ci && npx playwright install chromium && npm test && npm run build)`. CI форка на зеркале `master` должен вести себя как CI того же SHA upstream; прогон Actions форка в аудите не снимался ([UPSTREAM-SYNC.md](UPSTREAM-SYNC.md)).

Для HAP нужна не hosted-сборка сайта, а тот же пакет, что уже получают iPhone и desktop:

```sh
LEGATUM_RELAY_URL=none LEGATUM_GAMES_URL= LEGATUM_ACCOUNTS_URL= tools/release/app-dist.sh
```

`scripts/build-web.sh:49-52` без `LEGATUM_RELAY_URL` подставляет live relay `https://relay.playlegatum.com`; значение `none` обнуляет URL. `LEGATUM_GAMES_URL` и `LEGATUM_ACCOUNTS_URL` по умолчанию пустые (`scripts/build-web.sh:54-63`). `app-dist.sh` пишет `app-config.json` (`:32-44`) и кладёт фильмы (`:45`). Если `LEGATUM_RELAY_URL` не задан, в `app-config.json` попадает тот же live relay. HarmonyOS-сборка обязана передавать те же пустые URL. Подробности — [OFFLINE-MODE.md](OFFLINE-MODE.md).

`--skip-wasm` у `app-dist.sh` уходит в `scripts/build-web.sh` и переиспользует уже собранный `app/src/wasm-pkg`. `--dev` есть только у `scripts/build-wasm.sh`.

## Инструменты на этой Windows-машине

**подтверждено** 2026-12-24 локальными командами этой сессии и [AUDIT.md](AUDIT.md). Версии DevEco/SDK/hdc/hvigor совпадают с аудитом.

| Что | Где фиксирует репозиторий или цель | На этой машине 2026-12-24 |
| --- | --- | --- |
| Rust | `rust-toolchain.toml` → `1.98.1`, цель `wasm32-unknown-unknown` | `rustc 1.98.1 (48a229cea 2026-09-01)` |
| Node | `.nvmrc` → `22`; CI читает `.nvmrc` (`.github/workflows/ci.yml:188` и соседние job) | `v25.7.0` |
| wasm-pack | CI `wasm-pack@0.15.0` (`.github/workflows/ci.yml:161`); `CONTRIBUTING.md` требует 0.15.0 | нет в `PATH`; нет `%USERPROFILE%\.cargo\bin\wasm-pack.exe` |
| Python 3 | `CONTRIBUTING.md`; `scripts/build-wasm.sh:21` вызывает `python3` | `python` и `python3` в `PATH` — заглушки WindowsApps, печатают только `Python`. Рядом `C:\Users\reper\AppData\Local\Programs\Python\Python310\python.exe` → `Python 3.10.11`. Git Bash 5.2.37 тоже видит `python3` как `/c/Users/reper/AppData/Local/Microsoft/WindowsApps/python3` |
| Git | — | `2.53.0.windows.1` ([AUDIT.md](AUDIT.md)) |
| Git Bash | игровые скрипты — bash | **подтверждено:** `C:\Program Files\Git\bin\bash.exe`, GNU bash `5.2.37(1)-release (x86_64-pc-msys)` |
| `bash` в `PATH` PowerShell | — | **подтверждено:** `C:\WINDOWS\system32\bash.exe` (Microsoft Bash Launcher), не Git Bash |
| WSL | — | **подтверждено:** дистрибутивы `docker-desktop` (по умолчанию, Stopped) и `Unsloth-Engines-0b21be81` (Stopped). Обычного Ubuntu/Debian для игровых скриптов нет |
| DevEco Studio | для HarmonyOS 7 нужен API **26.0.0** | `6.1.1.300` (`product-info.json`) |
| SDK | `compileSdkVersion` 26.0.0 | `apiVersion` 24, displayName `HarmonyOS 6.1.1`, version `6.1.1.125` |
| hdc | из SDK | `...\sdk\default\openharmony\toolchains\hdc.exe`, `Ver: 3.2.0d` |
| hvigor | из DevEco | `hvigorw.bat --version` → `6.24.4` |
| `app/node_modules` | нужен web-сборке после `npm ci` | каталога нет |
| Планшет | QXS-W00 | **подтверждено** повторной сверкой: `hdc list targets` видит устройство; модель `QXS-W00`, ОС `7.0.0.130`, API 26. Игра на планшет не ставилась |

Пока SDK не обновлён до линейки 26, сборку HAP под HarmonyOS 7 нельзя считать готовой даже после появления каталога `harmony/`. Это блокер среды, не устройства.

Системные требования DevEco Studio 26 на Windows (Windows 10/11 64-bit, 16 ГБ RAM, 100 ГБ диска) — документация Huawei ([HARMONYOS-PORTING.md](HARMONYOS-PORTING.md)). Соответствие этой машины по RAM и диску в аудите не измерялось.

Цель Rust `aarch64-unknown-linux-ohos` для первого WASM-пути не нужна. На машине она не установлена ([AUDIT.md](AUDIT.md)).

**подтверждено** отсутствием: после web-сборки `tools/release/third-party-licenses.mjs` пишет `app/public/THIRD_PARTY_LICENSES.txt` (git-ignored; сейчас файла нет, потому что web-сборка не запускалась). OFL-тексты terrain-шрифтов лежат рядом с лицами: `app/public/terrain/fonts/cormorant-LICENSE.txt`, `libre-franklin-LICENSE.txt`.

## Windows и bash

**подтверждено.** `scripts/build-wasm.sh`, `scripts/build-web.sh` и `tools/release/app-dist.sh` начинаются с `#!/usr/bin/env bash`. PowerShell эти файлы как bash не исполняет. В `PATH` команда `bash` указывает на WSL-launcher; дистрибутив по умолчанию — `docker-desktop`, не среда разработки игры.

Рабочий кандидат оболочки: Git Bash `C:\Program Files\Git\bin\bash.exe`. Что этот bash успешно проходит `app-dist.sh`, в аудите **не проверялось**: wasm-pack отсутствует, `python3` из Git Bash — заглушка WindowsApps, каталога `app/node_modules` нет.

Целевая обёртка `tools/harmonyos/build-hap` должна явно вызывать Git Bash (полный путь), не полагаться на `bash` из `PATH` и не считать WSL `docker-desktop` готовой оболочкой. Если Git Bash не протянет `find` / `while read` из `app-dist.sh`, запасной путь — отдельный Windows-конвейер с тем же результатом; его ещё нет.

Первая сборка фильмов требует сеть на компьютере: `bundle-films.mjs` качает ролики с `cinematics.playlegatum.com` и сверяет размер и SHA-256 (`tools/release/bundle-films.mjs:1-7`). Сумма поля `bytes` в `app/src/assets/cinematics/manifest.json`: 97 файлов, 272 996 691 байт ≈ 260,3 МиБ (**подтверждено** пересчётом 2026-12-24). Повторный прогон оставляет уже лежащие файлы с верным хешем (`:57-58`). Кэш фильмов держать вне git.

## Целевой конвейер HAP

После разрешения на реализацию одна команда `tools/harmonyos/build-hap` (имя рабочее, файла нет) должна:

1. Проверить инструменты: Rust 1.98.1, Node 22, wasm-pack 0.15.0, рабочий Python 3, Git Bash по полному пути, hvigor, SDK с `compileSdkVersion` 26.0.0. При расхождении остановиться, не подменять Node 25 и SDK 24 «почти тем же».
2. Собрать WASM, если нет `--skip-wasm` (`scripts/build-wasm.sh`).
3. Собрать автономный `app/dist`:
   - `LEGATUM_RELAY_URL=none`
   - пустые `LEGATUM_GAMES_URL` и `LEGATUM_ACCOUNTS_URL`
   - `tools/release/app-dist.sh` (фильмы через `bundle-films.mjs`)
4. Проверить офлайн-инварианты бандла: нет `https://relay.playlegatum.com`, нет непустых games/accounts URL в JS и в `app-config.json`. После появления моста packaged-app — локальный путь фильмов `cinematics/…`, не CDN как единственный источник (`app/src/celebrate/filmManifest.ts:9-13`).
5. Скопировать `app/dist` в rawfile модуля `harmony/`.
6. Положить лицензии, если копирование `app/dist` их не захватило: `LICENSE`, `LICENSE-ART`, `THIRD_PARTY_LICENSES.txt`, тексты OFL, `app/public/audio/CREDITS.md` ([HARMONYOS-PORTING.md](HARMONYOS-PORTING.md)).
7. Вызвать `hvigorw assembleHap` (или актуальный аналог той же задачи в DevEco 26). Команда в аудите не запускалась.
8. Подписать debug-профилем с UDID устройства. Материалы подписи и пароли не печатать в лог и не коммитить.
9. Положить артефакт в каталог сборки вне git, с `versionCode`, git SHA и `RULES_VERSION` в имени или sidecar-файле. `RULES_VERSION = 166` (`crates/core/src/lib.rs:167`); `saveVersion` 166 (`app/src/rules.generated.json:12210`).

Сборка probe-HAP этапа 1 игру не пакует: rawfile несёт короткую страницу проверки API, не `app/dist`.

Подпись: debug-сертификат + debug-профиль с UDID. Release-HAP через `hdc install` не ставится ([HARMONYOS-PORTING.md](HARMONYOS-PORTING.md)). Один и тот же сертификат на все обновления этого `bundleName`. `versionCode` монотонно растёт.

Полная сборка HAP на GitHub-hosted runner **не обещается**: нужны HarmonyOS SDK и подпись, обычный путь — локальный Windows + DevEco ([UPSTREAM-SYNC.md](UPSTREAM-SYNC.md)).

## Установка через HDC

Целевой скрипт `tools/harmonyos/install-hdc` (файла нет):

```text
hdc list targets
hdc install path\to\legatum-signed.hap
hdc install -r path\to\legatum-signed.hap
```

**подтверждено** справкой hdc: `-r` необязателен, по умолчанию уже overlap/overwrite ([HARMONYOS-PORTING.md](HARMONYOS-PORTING.md)). Явный `-r` оставляем в скрипте для читаемости.

Предусловия на планшете (документация Huawei, на устройстве не выполнялось):

1. Режим разработчика.
2. USB-отладка (или wireless debugging).
3. Устройство в debug-профиле подписи.

Официальный FAQ: обычный sideload HAP без магазина не поддерживается; `hdc` указан как способ установки с компьютера. Для этого форка путь — режим разработчика и `hdc`, не магазин и не самоустановка из приложения.

Скрипт установки не делает uninstall. Если подпись не совпала, он останавливается и просит человека решить, можно ли потерять данные. `hdc uninstall` без `-k` стирает песочницу приложения.

Перед обновлением: экспорт партий, пока старая сборка ещё открывается ([SAVES-COMPATIBILITY.md](SAVES-COMPATIBILITY.md)). Сохранение IndexedDB/localStorage после overlay на QXS-W00 **требует проверки**.

`hdc list targets` в аудите не выполнялся. Связь планшета с hdc 3.2.0d **требует проверки**.

## Критерии готовности этапов

Ни один критерий ниже ещё не закрыт прогоном. Сделанным считать только pass/fail с устройства или с машины сборки, не «должно работать».

### Среда (до probe)

- DevEco/SDK умеют `compileSdkVersion` 26.0.0.
- wasm-pack 0.15.0 в `PATH` или в обёртке.
- Node 22, как `.nvmrc`.
- `python3` в оболочке сборки печатает версию интерпретатора, не одно слово `Python`.
- Выбран постоянный `bundleName`; смена имени после первой установки = новое приложение и пустые сейвы.
- Debug-подпись и профиль с UDID лежат вне git.

### Probe (пустой HAP, этап 1)

- Ставится через hdc.
- Открывает `https://legatum.local/index.html` из rawfile.
- JS, module Worker, `WebAssembly.instantiate`, Canvas 2D, localStorage, IndexedDB: каждый пункт отдельно pass/fail.
- Запись в IndexedDB читается после убийства приложения.
- Запрос на чужой host не уходит в сеть.
- Зафиксированы CSS viewport и `devicePixelRatio`.
- Проверено, нужен ли `ohos.permission.INTERNET`, если все файлы локальные.

При провале WASM или Worker не маскировать: это вход в этап 8 ([ROADMAP.md](ROADMAP.md)), не повод переписывать UI.

### Первый играбельный HAP (этапы 2–3)

Сборка на машине (этап 2) и прогон на планшете (этап 3) — разные выходы.

- Холодный старт без сети открывает титул.
- Соло, ход игрока, ход ИИ.
- Автосейв в IndexedDB `legatum-autosave-v1` (`app/src/platform/autosaveStore.ts:48`) и Continue после перезапуска.
- Фильм или локальная карточка без CDN. Без моста `inPackagedApp()` ложен: тест `app/src/platform/app.test.ts:8-12` фиксирует, что в обычном браузере `filmUrl('opening')` идёт на `https://cinematics.playlegatum.com/`.
- Multiplayer недоступен без зависания. После `LEGATUM_RELAY_URL=none` титул уже показывает «Online play is unavailable in this version» (`app/src/screens/TitleScreen.tsx:359`); в ArkWeb это **требует проверки**.
- Save/Load файла — pass или явный обход через native picker. На coarse pointer клиент сначала пробует Web Share (`app/src/platform/files.ts:9-16`).
- Чеклист [OFFLINE-MODE.md](OFFLINE-MODE.md) закрыт прогоном или с явным fail.
- Лицензии внутри пакета.

Русификация в готовность первого HAP не входит.

### Обновление (этап 4)

- `hdc install -r` новой сборки с тем же `bundleName` и той же подписью.
- Автосейв, Continue, Load, имя игрока и ещё 1–2 настройки на месте.
- Экспорт, сделанный до обновления, открывается, если `RULES_VERSION` тот же.
- Импорт сейва другой `RULES_VERSION` отказывает тем же сообщением, что сейчас; конвертации нет ([SAVES-COMPATIBILITY.md](SAVES-COMPATIBILITY.md)).
- Большой сейв не обрезается (лимит движка 64 МиБ: `crates/wasm/src/json.rs:10`, `app/src/platform/saveLimits.ts:2-3`).

### Не входит в готовность первого релиза

- Русский UI (этап 6).
- Онлайн, аккаунты, выгрузка партий.
- Secure Shield.
- Нативный ARM64-движок (только если probe/perf провалят WASM).
- Магазин AppGallery и самообновление HAP.
- Публикация и раздача третьим лицам.
- Игровые миграции сейвов.

## Измерения на устройстве

Снять после первого запуска, не выдумывать заранее. Цифр с MatePad Edge нет ([AUDIT.md](AUDIT.md)).

| Метрика | Зачем |
| --- | --- |
| Время до титульного экрана | старт WebView + локальные файлы |
| Время загрузки WASM | Worker + instantiate |
| Ход 1 (конец хода + вид) | ранний ИИ; WASM однопоточный (`crates/wasm/Cargo.toml:27-29`) |
| Поздний ход большой партии | худший случай ИИ |
| Память процесса | 16+ ГБ на устройстве не отменяют лимит WebView |
| FPS карты при pan/pinch | Canvas 2D в ArkWeb (`app/src/map/MapCanvas.tsx:298`, `:366`) |
| Размер подписанного HAP | фильмы ≈ 260,3 МиБ плюс UI/WASM/арт/terrain, который кладёт `app-dist.sh` |
| Поведение батареи за короткую сессию | грубый ориентир |
| CSS viewport и `devicePixelRatio` | 3120×2080 — физические пиксели панели, не ширина layout; порог телефона ≤699 CSS px (`app/src/platform/phone.ts:5`) |

Оптимизации — только после этих чисел, без смены механики. Порог «ход неприемлемо долгий» для входа в этап 8 задать после измерений, не заранее.

## Что можно проверить без планшета

Когда среда сборки будет готова:

- Сборка WASM/web/`app-dist` на компьютере.
- Офлайн-флаги в бандле (поиск URL).
- Что `inPackagedApp()` без HarmonyOS-моста ложен — уже покрыто `app/src/platform/app.test.ts`.
- Совпадение `RULES_VERSION` и `saveVersion`.
- Наличие лицензионных файлов в `app/dist`.
- Подпись и `hdc list targets`, когда планшет подключён.

Нельзя без устройства закрыть: CORS intercept, IndexedDB persistence, Worker, WASM Legatum, gzip автосейвов, file picker, overlay update, FPS, CSS viewport, звук и видео в ArkWeb, Range для mp4.

Проверку UI в браузере на компьютере не считать заменой прогона на планшете. Образец офлайн-стенда уже есть у desktop: `desktop/e2e/offline.spec.ts` режет сеть и записывает чужие запросы; сборка CI с `LEGATUM_GAMES_URL` всё равно пытается выгрузить ход, и тест терпит только `/v1/games/` (`:16-19`). Для требования «отсутствие интернета не влияет» сборка HAP идёт с пустыми URL. Для HarmonyOS аналогичный стенд появится после probe; сейчас его нет.

## Регрессии после upstream sync

После каждого кандидата sync, даже без конфликтов ([UPSTREAM-SYNC.md](UPSTREAM-SYNC.md)):

1. `RULES_VERSION` и `saveVersion` совпадают.
2. Если версия правил выросла: экспорт старых партий и запись в заметках сборки.
3. Офлайн-флаги на месте.
4. Мост `inPackagedApp()` / HarmonyOS-метка на месте, если этап 2 уже сделан.
5. `app/src/wasmClient.ts` выбирает движок в одном месте (`createWasmClient`, `:145-157`; module Worker, если страница не помечена нативным движком, `:154`).
6. Origin WebView остаётся `https://legatum.local/`.
7. `bundleName` не менялся.
8. Web-тесты и WASM-сборка проходят, когда среда готова.
9. После этапа 6 — нет пропущенных ключей ([RUSSIAN-LOCALIZATION.md](RUSSIAN-LOCALIZATION.md)).
10. Лицензии в пакете на месте, если HAP уже собирается.

Полный планшетный чеклист — хотя бы на сборках, которые ставятся пользователю как обновление.

Hosted runner форка может проверять WASM, web-тесты и офлайн-флаги. Это будущая работа этапа 7. Workflow upstream `.github/workflows/` без нужды не менять.

## Чего этот документ не утверждает

- HAP, WASM Legatum, Worker, IndexedDB или `hdc install` уже выполнялись на HarmonyOS.
- DevEco 6.1.1 / SDK API 24 достаточны для цели HarmonyOS 7.
- Git Bash на этой машине уже успешно собрал `app-dist`.
- Node 25 даёт тот же `app/dist`, что Node 22.
- Overlay `hdc install -r` сохраняет сейвы.
- Размер будущего HAP известен: известна только сумма фильмов в манифесте.
