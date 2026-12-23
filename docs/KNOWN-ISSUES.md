# Известные риски и открытые вопросы

Список на 2026-12-24, после повторной сверки git и `hdc`. Это не баг-трекер игры. Игра на MatePad Edge не запускалась. Собран неподписанный probe-HAP; на планшет он не ставился. Модель, ОС и разрешение экрана с устройства сняты.

Пометки те же, что в [AUDIT.md](AUDIT.md): **подтверждено**, **предположение**, **требует проверки**.

Связанные документы: [AUDIT.md](AUDIT.md), [HARMONYOS-PORTING.md](HARMONYOS-PORTING.md), [OFFLINE-MODE.md](OFFLINE-MODE.md), [SAVES-COMPATIBILITY.md](SAVES-COMPATIBILITY.md), [BUILD-AND-TESTING.md](BUILD-AND-TESTING.md), [ROADMAP.md](ROADMAP.md), [UPSTREAM-SYNC.md](UPSTREAM-SYNC.md). Корневой [ARCHITECTURE.md](../ARCHITECTURE.md) описывает движок игры и здесь не заменяется.

## Блокеры первого играбельного HAP

| Риск | Почему важно | Статус |
| --- | --- | --- |
| Разрешение на реализацию | этапы 1+ нельзя начинать без него | закрыто 2026-12-24: пользователь разрешил этапы 1+ |
| GitHub `origin/master` ещё `5199a511` | локальное зеркало уже на `e80b3f09`, опубликованный `master` форка отстаёт | **подтверждено** 2026-12-24: локальный fast-forward сделан, пуш не делался |
| DevEco/SDK на машине — 6.1.1.300 / API 24 | планшет уже на HarmonyOS 7 / API 26 | **подтверждено**; нужно обновление SDK |
| wasm-pack нет в `PATH` и нет в `%USERPROFILE%\.cargo\bin\` | без него нет WASM | **подтверждено** |
| Node v25.7.0 при `.nvmrc` 22 | web-сборка может разойтись с CI | **подтверждено** расхождение; сборка не гонялась |
| `python3` в `PATH` и в Git Bash — заглушка WindowsApps | `scripts/build-wasm.sh:21` вызывает `python3` | **подтверждено**; рядом есть Python 3.10.11, но скрипты его из `PATH` не видят |
| `bash` в `PATH` — WSL-launcher; WSL по умолчанию `docker-desktop` | игровые скрипты — bash | **подтверждено**; Git Bash 5.2.37 есть по полному пути, прогон `app-dist.sh` им не делался |
| `app/node_modules` нет | `scripts/build-web.sh` делает `npm ci` при отсутствии каталога | **подтверждено** отсутствием; на первый web-прогон нужна сеть |
| Capability probe не делался | неизвестно, живы ли WASM, Worker, IndexedDB в ArkWeb | **требует проверки** |
| CORS локальных модулей | `file://` / `resource://` официально ломают cross-origin | план: свой HTTPS origin + intercept ([HARMONYOS-PORTING.md](HARMONYOS-PORTING.md)) |
| `inPackagedApp()` не знает HarmonyOS | фильмы уйдут на CDN | **подтверждено** по коду (`app/src/platform/app.ts:22-25`, тест `app/src/platform/app.test.ts:8-12`); моста ещё нет |
| Подпись debug и UDID | без них `hdc install` не поставит пакет | UDID снят вне git; локальный `.p7b` есть; подписанного HAP нет; `hdc install` неподписанного пакета вернул `9568320`. Ключей в репозитории нет и не должно быть |
| Сохранение данных при overlay | требование обновления | **требует проверки** |
| Лицензии в пакете | личный HAP без notices расходится с текстом лицензий | план; web-сборка ещё не писала `THIRD_PARTY_LICENSES.txt` |

Порядок закрытия — [ROADMAP.md](ROADMAP.md) и чеклист [../plan.md](../plan.md). Разрешение на реализацию дано 2026-12-24.

## Среда Windows

**подтверждено** 2026-12-24 ([AUDIT.md](AUDIT.md), [BUILD-AND-TESTING.md](BUILD-AND-TESTING.md)):

- OS Windows 11 Pro, `10.0.26300`.
- Rust 1.98.1 совпадает с `rust-toolchain.toml`. Цель `aarch64-unknown-linux-ohos` не установлена; для WASM-пути она не нужна.
- DevEco/hdc на машине есть, линейка 6.1.1 / API 24, не 26.0.0. Сборка HAP на этом SDK не запускалась.
- hdc `3.2.0d`, hvigor `6.24.4`. В повторной сверке `hdc list targets` видит планшет.
- Git Bash установлен (`C:\Program Files\Git\bin\bash.exe`). Команда `bash` из PowerShell указывает на `C:\WINDOWS\system32\bash.exe`. WSL: `docker-desktop` (Stopped) и `Unsloth-Engines-0b21be81` (Stopped).
- Java в `PATH` — Oracle Java 8; JBR DevEco — OpenJDK 21.0.8 ([AUDIT.md](AUDIT.md)). Какая Java нужна `hvigorw` на SDK 26 — **требует проверки** после обновления DevEco.

Системные требования DevEco 26 по RAM и диску на этой машине не измерялись.

## Устройство и ОС

- **подтверждено** 2026-12-24 через `hdc`: модель `QXS-W00`, имя `HUAWEI MatePad Edge`, тип `tablet`, ПО `7.0.0.130`, API `26`. UDID в этот файл не записывается.
- Официальные specs MatePad Edge всё ещё пишут заводскую HarmonyOS 5.1. На этом экземпляре стоит 7.0.0.130.
- Физическое разрешение экрана **подтверждено**: 3120×2080. CSS viewport и DPR в ArkWeb не измерялись. Нельзя заранее выбрать «телефонный» или «широкий» layout по 3120×2080. Порог телефона: ширина ≤699 CSS px (`app/src/platform/phone.ts:5`).
- Официальный User-Agent ArkWeb содержит `DeviceType` и поле `Mobile`. Если UA не содержит `Mobile`, атрибут viewport из `app/index.html:5` по умолчанию выключен; оболочка должна явно вызвать `metaViewport(true)` ([HARMONYOS-PORTING.md](HARMONYOS-PORTING.md)). Фактический UA **требует проверки**.
- `deviceTypes` в манифесте HAP должны включать `tablet`: устройство так себя называет. Нужен ли ещё `2in1` — **требует проверки** по фактическому поведению клавиатуры и мыши.
- Планшет 2-in-1: мышь и клавиатура возможны, работа shortcuts в ArkWeb не проверялась.
- Жесты карты (pan/pinch/tap, `app/src/map/gestures.ts`) в веб-клиенте уже есть; в ArkWeb **требует проверки**.

## ArkWeb

- WASM Legatum на планшете не запускался. Документация: Chromium M144 по умолчанию, `disableWebAssembly` по умолчанию `false`. Это не прогон игры.
- Module Worker с локального origin не проверялся. Фабрика `createBrowserWasmWorker` создаёт module Worker (`app/src/wasmWorkerBridge.ts:90-96`). `createWasmClient` стартует Worker, только если `Worker` доступен и страница не помечена нативным движком (`app/src/wasmClient.ts:154`). Если Worker в ArkWeb нет, клиент не создаёт мост; жив ли тогда WASM на главном потоке — **требует проверки**.
- Canvas 2D: карта по умолчанию ставит `mapMode` `'2d'` (`app/src/map/MapCanvas.tsx:298`) и рисует через `getContext('2d')` (`:366`). WebGPU (`?map3d=1`, `:275`) и `?rustmap=1` для первого HAP не обязательны.
- IndexedDB: форум и пример WebStorage говорят, что API есть; persistence после kill приложения не проверялась. Автосейвы живут в `legatum-autosave-v1` (`app/src/platform/autosaveStore.ts:48`).
- `databaseAccess` — про Web SQL, не про IndexedDB; после ядра M132 атрибут ни на что не влияет ([HARMONYOS-PORTING.md](HARMONYOS-PORTING.md)).
- `domStorageAccess` по умолчанию в ArkWeb выключен; оболочка должна включить явно.
- Старые слоты автосейва gzip-ятся в поле `gz` (`autosaveStore.ts:8-9`, `PLAIN_SLOTS = 2` на строке 42). Распаковка gzip в ArkWeb **требует проверки**. Continue читает только несжатые записи.
- `onInterceptRequest` отдаёт тело целиком; крупный WASM и mp4 могут потребовать `WebSchemeHandler` и Range. Desktop уже отдаёт Range (`desktop/serve.cjs:37-40`). Поддержка Range в выбранном перехватчике **требует проверки**.
- Если перехватчик вернёт `null` для чужого URL, WebView может выйти в сеть. Официально `null` значит «грузить исходным способом». Для автономии форк так делать не должен.
- File picker / download / share для сейвов не проверялись. На coarse pointer `saveToFile` сначала идёт в Web Share (`app/src/platform/files.ts:9-16`). MatePad Edge почти наверняка coarse pointer.
- Звук и `<video>` в ArkWeb не проверялись.
- Нужен ли `ohos.permission.INTERNET`, если все файлы локальные — **требует проверки**. Даже с разрешением перехватчик не выпускает файлы игры наружу.

## Сеть и автономия

- Сборка «как сайт» включит live relay `https://relay.playlegatum.com` (`scripts/build-web.sh:49`). Для HAP обязательны `LEGATUM_RELAY_URL=none` и пустые games/accounts URL.
- `app-dist.sh` пишет те же URL в `app-config.json` (`tools/release/app-dist.sh:32-44`). Веб-клиент этот JSON не читает; HAP всё равно должен передавать пустые значения.
- Без моста packaged-app локальные mp4 в rawfile не спасают: `filmUrl()` смотрит на `inPackagedApp()` (`app/src/celebrate/filmManifest.ts:9-13`).
- `versions.json` на HAP не обязателен; без `BUILD_ID` `fetchVersions` сразу возвращает `null` (`app/src/platform/versions.ts:73-75`). Fetch может шуметь, но код уже переживает отказ.
- Внешние ссылки Credits/Guide требуют отдельного решения оболочки (внешний браузер vs отказ), иначе WebView уйдёт с `legatum.local` ([OFFLINE-MODE.md](OFFLINE-MODE.md)).
- Живая голосовая обратная связь — опция игрока (`app/src/liveFeedback.ts`). Desktop её выключает. Есть ли `SpeechRecognition` в ArkWeb и ходит ли он в сеть — **требует проверки**.
- Первая сборка фильмов требует сеть на компьютере, не на планшете: 97 роликов, 272 996 691 байт ≈ 260,3 МиБ.
- Service worker в репозитории нет. Офлайн не опирается на кэш SW.

## Сохранения

- Смена `bundleName`, origin или сертификата выглядит для игрока как потеря сейвов. Origin плана: `https://legatum.local/`. Точное `bundleName` ещё не выбрано; пример в плане — `com.zabovsky.legatum`.
- Поднятие `RULES_VERSION` после upstream sync откажется от старых партий. Сейчас `RULES_VERSION = 166` (`crates/core/src/lib.rs:167`), `saveVersion` 166 (`app/src/rules.generated.json:12210`). Миграций в игровом load path нет.
- `upgrade_from_49` в `crates/wasm/src/json.rs:185-190` нельзя подключать к Load Game «чтобы сейвы открывались». Это путь analysis.
- У HAP нет сетки `v/<id>/` сайта: старый сейв либо подходит текущим правилам установленного пакета, либо отвергается ([SAVES-COMPATIBILITY.md](SAVES-COMPATIBILITY.md)).
- Сейв с несколькими `is_human` соло не продолжает: `needsOnlineHost`. В офлайн-HAP Multiplayer выключен.
- Совместимость сейва с сайта `playlegatum.com` и будущего HAP следует из общего формата `legatum-save`; это **предположение**, пока нет прогона.
- Пути песочницы HarmonyOS не снимались. `hdc file recv` — запасной путь разработчика, не замена кнопке Save to file.

## Движок и native fallback

- Сборка `crates/native` под `aarch64-unknown-linux-ohos` не проверялась.
- `crates/native` сейчас `staticlib` + `rlib` (`crates/native/Cargo.toml:10-12`). Для HAP почти наверняка нужен `.so` — **предположение**.
- Карта iPhone завязана на `CAMetalLayer` (`legatum_map_new`, `crates/native/include/legatum_engine.h:18-22`); на HarmonyOS этого слоя нет. Первый native-шаг карту не переносит.
- wgpu 31.0.1 уже в `crates/render/Cargo.toml:24`; upstream wgpu 31 добавил `VK_OHOS_surface`. Сборка `crates/render` под ohos не проверялась.
- JSON ABI `legatum_engine_call` уже есть (`legatum_engine.h:13`). Игры thread-local: вызовы с одного потока (`:2-5`). Какой поток ArkWeb/`javaScriptProxy` выбрать — **требует проверки**.
- iPhone-мост на `prompt()` (`app/src/platform/nativeEngine.ts:21-31`, `:48`) — образец контракта, не образец транспорта.
- WASM-ИИ однопоточный: `rayon` только для `cfg(not(target_arch = "wasm32"))` (`crates/wasm/Cargo.toml:27-29`). Native мог бы дать параллельный ИИ; это не измерение и не обещание скорости.
- Native engine не ускорит сам по себе JS карты в WebView.

## Secure Shield

Официальная страница ArkWeb: в Secure Shield ограничиваются WebAssembly, JIT, WebGL и ряд других API. Первый релиз WASM-HAP в этом режиме играть не будет.

Это задокументированное ограничение, не требование первого релиза. Будущая поддержка — нативный движок при том же UI; полный отказ от WebView не планируется сейчас.

Не путать Secure Shield с добровольным `enableAdvancedSecurityMode({ disableWebAssembly: true })`: второе приложение не должно включать.

Проверка `HMS_DSM_GetDeviceSecurityMode` может позже показать понятный отказ вместо белого экрана. Это улучшение диагностики, не часть первого играбельного HAP.

## Подпись и обновления

- Debug-профиль истекает; срок **требует проверки** по AGC.
- Автоподпись DevEco неудобна как единственный ключ обновлений.
- Release-HAP через hdc не ставится. Официальный FAQ: обычный sideload без магазина не поддерживается.
- Самообновление из приложения обычному HAP недоступно; план и не обещает его.
- hdc на этой машине есть (3.2.0d), связь с планшетом не проверялась.
- Смена сертификата ломает обновление; тогда система потребует удаление приложения, а `hdc uninstall` без `-k` стирает данные.
- `hdc install` по умолчанию уже overlap/overwrite; сохранение IndexedDB после overlay **требует проверки**.
- Игра не проверяет обновления в сети и не скачивает HAP. Обновление — действие человека на компьютере.
- Секреты подписи, UDID и пароли в git не класть. Служебный `.hvigor/` закрыт локальным `.gitignore`; его тоже не коммитить ([AUDIT.md](AUDIT.md)).

## Лицензии

- Код: PolyForm Noncommercial 1.0.0 (`LICENSE`). Арт, тексты, бренд: All Rights Reserved (`LICENSE-ART`). Личный некоммерческий HAP с notices допустим по тексту; магазин и раздача как продукт — нет без разрешения Sam Corcos.
- `LICENSE-ART:48-51` упоминает среди аудио «GPL 2.0 or later». `THIRD_PARTY_NOTICES.md` и README утверждают, что GPL-аудио не поставляется. Поиск `GPL` по `app/public/audio/` пуст ([AUDIT.md](AUDIT.md)). Расхождение upstream; HAP не должен «исправлять» его молчаливым выкидыванием notices.
- Web-сборка пишет `THIRD_PARTY_LICENSES.txt` через `tools/release/third-party-licenses.mjs`. OFL-тексты: `app/public/terrain/fonts/cormorant-LICENSE.txt`, `libre-franklin-LICENSE.txt`. Аудио-кредиты: `app/public/audio/CREDITS.md`.
- Если позже появится нативный ohos-движок, notices нужно расширить crate graph native-сборки (`third-party-licenses.mjs --append-native`). Для первого WASM-HAP достаточно web-набора.
- Форк не является официальным Legatum.

## Производительность

Цифр нет. Любые оценки «пойдёт / не пойдёт» до измерений — предположения.

Что измерить: старт, WASM load, ход 1, поздний ход, память, FPS карты, батарея, размер HAP ([BUILD-AND-TESTING.md](BUILD-AND-TESTING.md)). Оптимизации — только после этих чисел, без смены механики.

Размер фильмов известен (≈ 260,3 МиБ). Размер подписанного HAP с UI, WASM, артом и terrain из `app-dist.sh` неизвестен: пакет не собирался.

## Upstream и CI

Локальный `master` уже содержит эти 6 коммитов; GitHub `origin/master` ещё нет:

1. `78d5b9c4` Settle map: the site card no longer ends up under the advisor (#2891)
2. `5af5aeed` perf(core,ai): speed up 6-player census simulations ~14-19% (round 2) (#2879)
3. `3c733263` Coalition lines count the empires you haven't met instead of repeating them (#2892)
4. `abcb2678` Online: a guest whose seat is lost during a game goes to Choose your seat (#2898)
5. `aef5ad00` Race alarms: your own near-victory alarm no longer tells you to take rivals' VP (#2894)
6. `e80b3f09` Phone: queued Walls upgrades say the level they reach, and blocked Walls work reads the same everywhere (#2893)

2026-12-24 пользователь выбрал обновить локальное зеркало. Автослияние в стабильную HarmonyOS-ветку запрещено планом [UPSTREAM-SYNC.md](UPSTREAM-SYNC.md). Влияние перф-коммита на будущий WASM-HAP неизвестно: в локальный `master` он вошёл, но не гонялся.

`git fetch` в первой сессии аудита зависал; live SHA снимали через GitHub API. В повторной сверке fetch прошёл. Стабильность fetch на длинной дистанции **требует проверки**. За одну сверку upstream успел уйти ещё на несколько коммитов.

Workflow в `.github/workflows/` проверяют игру, не HAP. Полная сборка HAP на GitHub-hosted runner не обещается. Прогон Actions форка в аудите не снимался.

## Открытые вопросы к реализации (не к этому аудиту)

1. Запушить ли GitHub `origin/master` до локального `e80b3f09`? Локальное зеркало уже обновлено; пуш не делался.
2. Точный `bundleName`.
3. Git Bash по полному пути достаточно для `app-dist.sh`, или нужен отдельный Windows-конвейер? Прогон ещё не делался.
4. Как сделать рабочий `python3` для `scripts/build-wasm.sh` (не заглушка WindowsApps).
5. `onInterceptRequest` или сразу `WebSchemeHandler`.
6. Нужен ли `ohos.permission.INTERNET`, если все игровые файлы локальные.
7. Точный `compatibleSdkVersion` при уже снятых ОС 7.0.0.130 / API 26 и типе `tablet`; нужен ли манифесту ещё `2in1`.

Эти вопросы не закрывать выдуманным прогоном. Их закрывает этап 1 после разрешения на реализацию.

## Чего этот список не утверждает

- Что игра уже собрана в игровой HAP или запущена на HarmonyOS. Неподписанный probe-HAP собран, на планшет не ставился.

- WASM на планшете достаточно быстрый или слишком медленный.
- Overlay-установка сохраняет сейвы.
- Git Bash уже доказал, что тянет игровые bash-скрипты.
- Шесть upstream-коммитов безопасны для будущего HAP.
