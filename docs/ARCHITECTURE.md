# Архитектура порта Legatum на HarmonyOS

Этот файл описывает **предлагаемую** оболочку HarmonyOS. Он не заменяет корневой [ARCHITECTURE.md](../ARCHITECTURE.md): там crate graph, конвейер хода, детерминизм, клиенты движка и сохранения. Решения по движку и правилам игры живут в корневом файле. Здесь — только шов «HAP + ArkWeb + сменяемый движок».

Статус на 2026-12-24: в рабочей копии есть probe-каркас `harmony/` и неподписанный probe-HAP. Игра на HarmonyOS не собиралась в HAP и не запускалась. Факты checkout — [AUDIT.md](AUDIT.md). Технический план HAP — [HARMONYOS-PORTING.md](HARMONYOS-PORTING.md).

Пометки:

- **подтверждено** — проверено по файлам репозитория или по официальной странице, прочитанной 2026-12-24;
- **предположение** — вывод из документации или аналогии с уже существующими оболочками;
- **требует проверки** — нельзя считать фактом до измерения или прогона на устройстве.

## Цель

Сделать личный HAP, в котором:

1. интерфейс остаётся существующим React/TypeScript UI (`app/`);
2. на первом релизе движок — тот же Rust, собранный в WebAssembly;
3. позже движок можно заменить на нативный Rust ARM64 **без переписывания экранов**;
4. отсутствие интернета не мешает запуску, одиночной игре, ИИ и сохранениям.

Решения пользователя для этого плана: сначала ArkTS + ArkWeb + существующий WASM; нативный движок — только если WASM на планшете медленный или нестабильный. Установка и обновление: личная сборка DevEco + `hdc` с компьютера.

Secure Shield не входит в требования первого релиза. Ограничения и будущая поддержка — в конце файла и в [KNOWN-ISSUES.md](KNOWN-ISSUES.md).

## Что уже есть в игре

**подтверждено** по корневой архитектуре и исходникам.

Корневая схема уже «оболочка + клиент + один Rust-движок»:

```
  UI (app/)  →  wasmClient / Worker  →  crates/wasm  →  crates/ai  →  crates/core
```

- Правила живут только в `crates/core`. UI их не пересказывает. Подробности — корневой [ARCHITECTURE.md](../ARCHITECTURE.md).
- UI говорит с движком через интерфейс `GameClient` (`app/src/client.ts`). Локальная партия использует `createWasmClient()` в `app/src/wasmClient.ts:145-157`.
- По умолчанию движок крутится в module Worker: `new Worker(new URL('./wasmWorker.ts', import.meta.url), { type: 'module' })` (`app/src/wasmWorkerBridge.ts:90-96`). Если Worker недоступен, фабрика возвращает `null`.
- Сборка Vite использует относительный `base: './'` (`app/vite.config.ts:38-39`), поэтому один и тот же `app/dist` можно отдавать с любого стабильного origin.
- Карта по умолчанию — Canvas 2D: `MapCanvas` берёт `canvas.getContext('2d')` (`app/src/map/MapCanvas.tsx:366`, `:1054`). Экспериментальный Rust-рендер карты (`?rustmap=1`) в обычной сборке не обязателен.
- Установленные приложения уже пакуют `app/dist` офлайн, включая фильмы: `tools/release/app-dist.sh`.
- Desktop держит стабильный origin `legatum://app/` (`desktop/main.cjs:1-4`, `:12-15`), чтобы IndexedDB и localStorage не менялись между запусками. Файлы отдаёт `desktop/serve.cjs`, включая MIME `application/wasm` и Range-запросы для фильмов (`desktop/serve.cjs:9-14`, `:37-40`).
- iPhone подменяет WASM нативным движком через узкий мост. Страница видит тот же контракт `Game`, что и WASM-пакет (`app/src/wasmClient.ts`, `app/src/engineGame.ts`, `app/src/platform/nativeEngine.ts`, `crates/native/include/legatum_engine.h`).

Именно этот шов позволяет сменить движок, не переписывая экраны.

## Предлагаемая схема первого HAP

```mermaid
flowchart TB
  subgraph hap [HAP HarmonyOS]
    ArkTS[ArkTS Stage shell]
    Web[ArkWeb]
    Raw[rawfile app dist]
    Save[IndexedDB and localStorage]
    Bridge[узкий JS bridge]
  end
  ArkTS --> Web
  ArkTS --> Bridge
  Web --> Raw
  Web --> TS[React TypeScript UI]
  TS --> Client[wasmClient GameClient]
  Client --> Worker[WASM Worker]
  Worker --> Engine[legatum-wasm]
  Engine --> AI[legatum-ai]
  Engine --> Core[legatum-core]
  TS --> Save
  Bridge -.-> Client
```

Каталоги форка (после разрешения на реализацию 2026-12-24 `harmony/` уже создан как probe; `l10n/` начат на этапе 6; `tools/harmonyos/` ещё нет):

| Путь | Назначение |
| --- | --- |
| `harmony/` | Stage-приложение ArkTS, Web-компонент, перехват локальных файлов, подпись |
| `l10n/` | каталоги строк этапа 6; с 2026-12-24 русификация идёт сейчас и не условие первого запуска HAP |
| `tools/harmonyos/` | `build-hap`, `install-hdc`, проверки офлайн-сборки |

Игровые правила в эти каталоги не копируются. Оболочка ArkTS не содержит правил хода, ИИ и карты.

Первый релиз рассчитан на обычный режим устройства, где WebAssembly в ArkWeb по умолчанию доступен. Фактический запуск Legatum WASM на MatePad Edge **не проводился**.

## Контракт, который нельзя ломать при смене движка

**подтверждено.** UI вызывает не «WASM» и не «NAPI», а `GameClient` (`app/src/client.ts`): новая партия, view, validate, forecast, end turn, save/load.

Уже есть две реализации одного контракта:

| Путь | Когда | Где |
| --- | --- | --- |
| WASM Worker | сайт, desktop, первый HarmonyOS | `app/src/wasmWorker.ts`, `app/src/wasm-pkg` |
| Нативный JSON ABI | iPhone | `app/src/platform/nativeEngine.ts` ↔ `legatum_engine_call` |

Правило для HarmonyOS:

- React-экраны не импортируют ArkTS и не знают, WASM это или `.so`.
- Выбор движка — одна проверка при старте клиента. Сейчас это `nativeEngineAvailable()` (`app/src/platform/nativeEngine.ts:21-31`): страница должна быть помечена `window.legatumNativeEngine === 1` **и** иметь `window.prompt`. iPhone-транспорт (`prompt()` с префиксом `legatum-engine:`, `nativeEngine.ts:37-48`) — образец контракта страницы, не образец транспорта для HarmonyOS.
- `createWasmClient()` не стартует Worker, если нативный движок доступен (`app/src/wasmClient.ts:153-155`). Тот же развилка нужна HarmonyOS, если WASM позже заменят.
- Сохранение остаётся тем же JSON состояния с `save_version` / `RULES_VERSION` 166 (`crates/core/src/lib.rs:167`, `app/src/rules.generated.json:12210`). Смена WASM → native не должна менять формат сейва.
- Оболочка ArkTS не содержит правил хода, ИИ и карты.

Нативный fallback (только после измерений или провала WASM):

- Тот же JSON ABI `legatum_engine_call` уже есть (`crates/native/include/legatum_engine.h:13`).
- Для HarmonyOS мост будет ArkTS `javaScriptProxy` или аналог, не Swift `prompt()`. Контракт страницы (`window.legatumNativeEngine` + методы `Game`) сохраняется. Как именно HarmonyOS отдаст синхронный JSON-ответ странице — **требует проверки**; копировать iPhone-`prompt()` нельзя считать готовым решением.
- `crates/native` сейчас собирается как `staticlib` + `rlib` для iPhone (`crates/native/Cargo.toml:10-12`, `tools/release/ios-engine.sh`). Для HAP почти наверняка понадобится `cdylib` / `.so` — **предположение**, сборка под ohos не проверялась.
- Карта на iPhone рисуется в `CAMetalLayer` (`legatum_map_new`, `legatum_engine.h:18-22`). На HarmonyOS этого слоя нет. wgpu 31.0.1 уже в `crates/render/Cargo.toml:24`. Upstream wgpu 31.0.0 добавил `VK_OHOS_surface` (changelog wgpu, PR #9908). Сборка `crates/render` / `crates/native` под `aarch64-unknown-linux-ohos` **не проверялась**. Первый релиз карту не переносит: она остаётся Canvas 2D внутри ArkWeb.
- Rust target `aarch64-unknown-linux-ohos` — Tier 2 with host tools ([rustc platform support](https://doc.rust-lang.org/rustc/platform-support/openharmony.html)). Для WASM-пути компиляция под ohos не нужна. На этой машине цель ohos не установлена ([AUDIT.md](AUDIT.md)).

## Загрузка локальных файлов

**подтверждено** официальной страницей Huawei [Resolving Cross-Origin Resource Access](https://developer.huawei.com/consumer/en/doc/HarmonyOS-Guides/web-cross-origin) (обновлена 2026-11-30): ядро ArkWeb не даёт схемам `file` и `resource` кросс-доменный доступ. CORS разрешён для `http`, `arkweb`, `data`, `chrome-extension`, `chrome`, `https`, `chrome-untrusted`.

Официальный рабочий паттерн (Method 1): свой HTTP/HTTPS-origin и `onInterceptRequest`. Method 2 (`setPathAllowingUniversalAccess()` для `file://`) в той же странице назван высокорисковым и для первого HAP не выбран.

Предлагаемый origin: `https://legatum.local/` (имя зафиксировать в первом же HAP и больше не менять: от origin зависят IndexedDB и localStorage). Huawei просит выбирать собственное имя, чтобы не столкнуться с настоящим сайтом в интернете.

Перехватчик отдаёт файлы из `rawfile` (собранный `app/dist`) с правильным MIME, включая `application/wasm` и `text/javascript` для module Worker. Desktop уже держит ту же таблицу MIME (`desktop/serve.cjs:9-14`).

Официальное поведение `onInterceptRequest` ([Web events](https://developer.huawei.com/consumer/en/doc/harmonyos-references/arkts-basic-components-web-events)): если колбэк возвращает `null`, URL грузится «исходным способом». Для автономного HAP план такой:

- URL на `https://legatum.local/…` — ответ из rawfile;
- любой другой URL — ответ 404, не `null`. Иначе WebView может уйти в настоящую сеть. Это политика форка, не текст официального примера: пример Huawei для незамапленных URL как раз возвращает `null`.

`onInterceptRequest` не читает тело POST и не отдаёт поток по частям; в таких случаях документация отсылает к `WebSchemeHandler`. Для крупных `.wasm` и фильмов может понадобиться `WebSchemeHandler`. Это **требует проверки** на устройстве. Desktop уже умеет Range-запросы (`desktop/serve.cjs:37-40`).

Включить явно:

| Атрибут | Зачем | Официальный default |
| --- | --- | --- |
| `javaScriptAccess(true)` | UI | JS разрешён и без вызова ([Web attributes](https://developer.huawei.com/consumer/en/doc/harmonyos-references/arkts-basic-components-web-attributes)) |
| `domStorageAccess(true)` | localStorage | по умолчанию выключено |
| `metaViewport(true)` | viewport из `app/index.html:5` | если User-Agent не содержит `Mobile`, meta viewport по умолчанию выключен ([User-Agent](https://developer.huawei.com/consumer/en/doc/harmonyos-guides/web-default-useragent), атрибут `metaViewport`) |

MatePad Edge — 2-in-1. Официальный UA может содержать `Tablet` или `PC`, и поле `Mobile` — **требует проверки** на экземпляре пользователя. Поэтому оболочка должна явно включить `metaViewport(true)`, не полагаясь на UA.

`databaseAccess` управляет устаревшим Web SQL и после ядра M132 ни на что не влияет (та же страница атрибутов). Отдельного атрибута IndexedDB в справке Web нет. Форум Huawei утверждает, что ArkWeb поддерживает IndexedDB ([вопрос 2026-01-23](https://developer.huawei.com/consumer/cn/forum/topic/0201204561917715586)). Persistence IndexedDB после перезапуска HAP **требует проверки**.

`fileAccess` нужен для `file://` из песочницы. При схеме intercept + `https://legatum.local/` это, скорее всего, не основной путь — **предположение**.

`ohos.permission.INTERNET` официально требуется для онлайн-ресурсов ([описание Web](https://developer.huawei.com/consumer/en/doc/harmonyos-references/arkts-basic-components-web)). Нужен ли он, если все игровые файлы отдаёт перехватчик по схеме `https` — **требует проверки**. Даже с разрешением перехватчик не должен выпускать запросы файлов игры в сеть.

Сеть: HAP первого релиза не ходит в интернет за файлами игры. Подробности — [OFFLINE-MODE.md](OFFLINE-MODE.md) и [HARMONYOS-PORTING.md](HARMONYOS-PORTING.md).

Ядро ArkWeb на HarmonyOS 7: Chromium **M144** по умолчанию, M132 опционально ([блог Huawei](https://developer.huawei.com/consumer/cn/blog/topic/03222819669059226), enum `ArkWebEngineVersion`). WASM в процессе рендеринга заявлен платформой; `disableWebAssembly` по умолчанию `false` ([SecurityParams](https://developer.huawei.com/consumer/en/doc/harmonyos-references/arkts-apis-webview-securityparams), API 26.0.0). Фактический запуск Legatum WASM на планшете **не проводился**.

## Мост packaged-app

**подтверждено.** `inPackagedApp()` сейчас истинно только для Capacitor и Electron (`app/src/platform/app.ts:22-25`). Desktop помечает страницу узким `window.legatumDesktop` (`desktop/preload.cjs:1-5`). iPhone определяется через `window.Capacitor?.isNativePlatform?.()` (`app/src/platform/phone.ts:13-15`).

Без такой метки `filmUrl()` возвращает CDN-URL манифеста и только при `inPackagedApp()` переписывает его на локальный `cinematics/…` (`app/src/celebrate/filmManifest.ts:9-13`). Даже если ролики лежат в rawfile, HAP без моста пойдёт на `https://cinematics.playlegatum.com`.

HarmonyOS нужна такая же узкая метка, по образцу `legatumDesktop`:

- фильмы читаются из локального `cinematics/…`, не с CDN;
- UI понимает, что это установленное приложение (офлайн, без hosted `versions.json` как обязательного ресурса).

Имя объекта (`window.legatumHarmony` или иное) уточняется при реализации. Мост не должен тащить в UI знание про `hdc`, подпись или пути rawfile. Произвольный native RPC не открывать.

`javaScriptProxy` — официальный способ зарегистрировать ArkTS-объект в странице ([Web attributes](https://developer.huawei.com/consumer/en/doc/harmonyos-references/arkts-basic-components-web-attributes)). Для узкой packaged-метки этого достаточно. Для будущего нативного движка тот же механизм может нести JSON-вызовы; синхронность ответа **требует проверки**.

## Сохранения и обновление HAP

**подтверждено по коду UI**, не по песочнице HarmonyOS.

- Автосохранения: IndexedDB `legatum-autosave-v1` (`app/src/platform/autosaveStore.ts:48`), запасной слот localStorage `legatum.autosave.v1` (`autosaveStore.ts:44`).
- Игра отказывается грузить сейв другой `RULES_VERSION` (`app/src/saveErrors.ts`); файл при отказе не меняется.
- Экспорт/импорт: `saveToFile` / `loadFromFile` (`app/src/platform/files.ts:36-51`). На устройстве с coarse pointer код пытается открыть Web Share; иначе — download. Поведение ArkWeb **требует проверки**.

Данные WebView живут в песочнице приложения, ключ — origin. Поэтому:

- `bundleName` стабилен;
- origin стабилен;
- overlay-установка не должна менять origin.

`hdc install` по умолчанию уже overlap/overwrite; `-r` необязателен ([hdc](https://developer.huawei.com/consumer/en/doc/harmonyos-guides/hdc)). Сохранение IndexedDB/localStorage после такого обновления **требует проверки** на устройстве. Перед обновлением план предписывает экспорт сейвов. См. [SAVES-COMPATIBILITY.md](SAVES-COMPATIBILITY.md) и [BUILD-AND-TESTING.md](BUILD-AND-TESTING.md).

Смена WASM → native не должна чистить IndexedDB: UI продолжает писать те же ключи.

`hdc uninstall` по умолчанию стирает данные приложения; `-k` сохраняет их ([hdc uninstall](https://developer.huawei.com/consumer/en/doc/harmonyos-guides/hdc)). План обновления uninstall не использует.

## Потоки и производительность

**подтверждено по манифесту.** WASM-сборка `crates/wasm` однопоточная; rayon подключается только на не-wasm32 (`crates/wasm/Cargo.toml:27-29`). Нативный `crates/wasm` как rlib умеет параллельно планировать места ИИ. Это возможный выигрыш native-пути, не обещание первого релиза.

Никаких цифр старта, хода, памяти и FPS с MatePad Edge нет. Что измерять — [BUILD-AND-TESTING.md](BUILD-AND-TESTING.md). Оптимизации — только после измерений, без смены механики.

## Secure Shield (не требование первого релиза)

**подтверждено** официальной страницей [Using Secure Shield Mode](https://developer.huawei.com/consumer/en/doc/harmonyOS-guides/web-secure-shield-mode): при включённом режиме ArkWeb ограничивает WebAssembly, WebGL/WebGL2, JIT и ряд других HTML5 API. Карта Legatum — Canvas 2D, не WebGL; движок первого релиза — WASM. Поэтому WASM-HAP в Secure Shield играть не будет.

`disableWebAssembly` в `SecurityParams` по умолчанию `false`. Первый релиз рассчитан на обычный режим. Приложение не должно само вызывать `enableAdvancedSecurityMode` с `disableWebAssembly: true`.

Проверить режим можно через Device Security Kit: `HMS_DSM_GetDeviceSecurityMode()` возвращает `DSM_NORMAL_MODE` или `DSM_SECURE_SHIELD_MODE` ([C API](https://developer.huawei.com/consumer/en/doc/harmonyos-references/devicesecurity-capi-device-security-mode-8h)). Это будущая диагностика, не условие первого играбельного HAP.

Будущая поддержка, если понадобится играть с Secure Shield:

1. нативный движок ARM64 вместо WASM;
2. UI и карта всё ещё в WebView на первом таком шаге — JS без JIT будет медленнее, это отдельное измерение;
3. полный отказ от WebView — отдельный проект, не этот план.

Пока Secure Shield выключен, первый релиз от него не зависит.

## Что сознательно не входит в оболочку

- Онлайн-мультиплеер, аккаунты, выгрузка партий.
- Магазин AppGallery и самообновление HAP из приложения.
- Перенос нативных экранов iPhone (SwiftUI) на ArkTS.
- Русификация как условие первого запуска.
- Игровые миграции сохранений вопреки upstream: отказ, бэкап, экспорт/импорт.

Дальше: технический план — [HARMONYOS-PORTING.md](HARMONYOS-PORTING.md); этапы — [ROADMAP.md](ROADMAP.md). Реализация не начинается, пока пользователь отдельно её не разрешит.
