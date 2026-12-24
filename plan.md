# План портирования Legatum на HarmonyOS 7

Утверждённый план форка. Дата записи в репозиторий: 2026-12-24. Повторная сверка фактов: 2026-12-24 после `git fetch` и `hdc`.

Статус: 2026-12-24 пользователь разрешил этапы 1+. На ветке `harmonyos` есть каркас `harmony/` и собран **неподписанный** probe-HAP. На планшет пакет не ставился: `hdc install` неподписанного HAP вернул `9568320` (нет файла подписи). Подписанного probe-HAP нет. Игра на HarmonyOS не запускалась. 2026-12-24 пользователь попросил закоммитить обновление и запушить его на GitHub. Тем же днём решено: русификация этапа 6 идёт сейчас и больше не ждёт играбельный HAP. Тем же днём в рабочей копии появились каталоги `l10n/`, runtime, шрифты с кириллицей, склонения и падежи народов. Переключатель в Settings и проходы текстов ещё не сделаны. Подробный план этапа: [docs/STAGE-6-PLAN.md](docs/STAGE-6-PLAN.md).

To-do по этапам — в конце этого файла. Краткий обзор этапов: [docs/ROADMAP.md](docs/ROADMAP.md). Факты репозитория: [docs/AUDIT.md](docs/AUDIT.md).

Корневой [ARCHITECTURE.md](ARCHITECTURE.md) описывает движок игры и этим планом не заменяется.

## Цель

Личная автономная сборка Legatum на планшете HarmonyOS (MatePad Edge `QXS-W00`, модель снята с устройства):

1. интерфейс остаётся существующим React/TypeScript UI;
2. на первом релизе движок — тот же Rust, собранный в WebAssembly;
3. позже движок можно заменить на нативный Rust ARM64 без переписывания UI;
4. отсутствие интернета не мешает запуску, одиночной игре, ходу ИИ и сохранениям.

Форк неофициальный. Это не продукт Sam Corcos и не релиз игры.

## Решения пользователя

- Сначала **ArkTS + ArkWeb + существующий WASM**. Нативный движок — только если WASM на планшете медленный или нестабильный.
- Установка и обновление: **личная сборка DevEco + `hdc` с компьютера**.
- HAP полностью автономен: без relay, без выгрузки партий, без аккаунтов.
- Secure Shield не обязателен для первого релиза.
- Русификация — отдельный длинный этап и не условие первого «игра запускается» HAP. С 2026-12-24 этап 6 идёт сейчас и больше не ждёт играбельный HAP; портирование HAP продолжается после русского UI.
- Игровые миграции сейвов форк не добавляет: отказ чужой `RULES_VERSION`, бэкап, экспорт/импорт.
- 2026-12-24: реализацию не начинать, остаться на документах.
- 2026-12-24: локальный `master` обновить fast-forward до `e80b3f09`; пуш на GitHub не просили.
- 2026-12-24: документы не коммитить.
- 2026-12-24: дописать `.gitignore` в рабочей копии без коммита.
- 2026-12-24: разрешение на этапы 1+.
- 2026-12-24: закоммитить обновление форка и запушить ветку `harmonyos` на GitHub. `origin/master` этим запросом не пушить.
- 2026-12-24: имена городов на экране остаются как в движке (`Bern`, `Zürich`, `Karakorum`). Сейв не меняется. [docs/design/decisions/2026-12/24-city-names-stay-as-the-engine.md](docs/design/decisions/2026-12/24-city-names-stay-as-the-engine.md)
- 2026-12-24: русификация идёт сейчас; портирование HAP продолжается после русского UI. Русский — язык форка по умолчанию; английский каталог сохраняется. [docs/design/decisions/2026-12/24-localize-before-playable-hap.md](docs/design/decisions/2026-12/24-localize-before-playable-hap.md)
- 2026-12-24: в Settings переключатель **Русский** / **English**. Выбор помнится, действует сразу, в сейв не входит. `?lang=en` и тестовый setup держат английский. [docs/design/decisions/2026-12/24-language-switcher-in-settings.md](docs/design/decisions/2026-12/24-language-switcher-in-settings.md)

## Фактическое состояние

Пометки те же, что в [docs/AUDIT.md](docs/AUDIT.md): **подтверждено**, **предположение**, **требует проверки**. Сверка 2026-12-24 после `git fetch origin`, `git fetch upstream` и `git ls-remote`.

**подтверждено:**

- Локальный checkout `g:\Prodjekt\legatum-on-HarmonyOS` сейчас на ветке `harmonyos`, база `e80b3f096460d15b094448a5026175e255296845` (1707 коммитов). Fast-forward `master` с `5199a511` выполнен 2026-12-24 по решению пользователя.
- `origin` = `Zabovsky/legatum-on-HarmonyOS`, `upstream` = `samcorcos/legatum`.
- Live `origin/master` на GitHub пока `5199a511e547e1db2d031b4e418a16736412f7fe`: локальный `master` впереди `origin/master` на 6 коммитов. Пуш не делался.
- Live `upstream/master` = тот же SHA, что локальный HEAD. Подробности: [docs/UPSTREAM-COMPARISON.md](docs/UPSTREAM-COMPARISON.md).
- `RULES_VERSION` и `saveVersion` на текущем HEAD равны 166.
- `git fetch` в этой сверке прошёл. В первой сессии аудита fetch зависал; стабильность на длинной дистанции **требует проверки**.
- В рабочей копии есть каталог `harmony/` с probe-оболочкой ArkWeb. Собран неподписанный `entry-default-unsigned.hap`. Подписанного HAP нет, на планшет пакет не ставился. Игровой стек репозитория по-прежнему полный upstream: Rust, WASM, React UI, Capacitor iPhone, Electron desktop.
- Документы форка и каркас `harmony/` входят в коммит ветки `harmonyos`.
- `hdc list targets` видит одно устройство. UDID в этот файл и в git не записывается.
- С устройства снято: модель `QXS-W00`, имя `HUAWEI MatePad Edge`, тип `tablet`, ПО `7.0.0.130`, API `26` (`const.ohos.apiversion`), дистрибутив `OpenHarmony-7.0.0.130`.
- Физическое и render-разрешение экрана: 3120×2080, активный режим 60 Гц (доступны 48/60/80/120). Это не CSS viewport ArkWeb.

**требует проверки:** CSS viewport и `devicePixelRatio` в ArkWeb, WASM Legatum, Worker, IndexedDB persistence, жесты и FPS на QXS-W00. Игра на планшет не ставилась.

## Что уже написано (этап 0)

Все тексты на русском, со ссылками на файлы. Прогонов игры на устройстве в них нет. Сверка после написания документов сняла с планшета модель, версию ОС и разрешение экрана через `hdc`.

| Файл | Содержание |
| --- | --- |
| [docs/AUDIT.md](docs/AUDIT.md) | Состояние форка, git, crates, WASM, UI, сохранения, сеть, лицензии, среда Windows |
| [docs/UPSTREAM-COMPARISON.md](docs/UPSTREAM-COMPARISON.md) | Отличие от `samcorcos/legatum` и как сравнивать дальше |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | Предлагаемая оболочка ArkWeb + WASM со сменяемым движком |
| [docs/HARMONYOS-PORTING.md](docs/HARMONYOS-PORTING.md) | HAP, локальный origin, подпись, hdc, native fallback, Secure Shield |
| [docs/OFFLINE-MODE.md](docs/OFFLINE-MODE.md) | Обязательные и необязательные сетевые зависимости |
| [docs/RUSSIAN-LOCALIZATION.md](docs/RUSSIAN-LOCALIZATION.md) | i18n с нуля, кириллица, склонения |
| [docs/UPSTREAM-SYNC.md](docs/UPSTREAM-SYNC.md) | Ветки, запрет автослияния, будущие скрипты |
| [docs/SAVES-COMPATIBILITY.md](docs/SAVES-COMPATIBILITY.md) | `RULES_VERSION` 166, отказ старых сейвов, обновление HAP |
| [docs/BUILD-AND-TESTING.md](docs/BUILD-AND-TESTING.md) | Сборка WASM/web/HAP, критерии готовности, измерения |
| [docs/ROADMAP.md](docs/ROADMAP.md) | Этапы по приоритету |
| [docs/KNOWN-ISSUES.md](docs/KNOWN-ISSUES.md) | Риски и открытые вопросы |
| этот файл | Утверждённый план и to-do по этапам |

[README.md](README.md) помечает форк и текущий статус: probe-HAP собран без подписи, игра на HarmonyOS не запускалась. Оригинальное описание игры сохранено.

## Архитектура первого HAP

Текущий Legatum уже схема «оболочка + веб-клиент + Rust»:

- движок: `crates/core`, ИИ: `crates/ai`, сессия/WASM: `crates/wasm`;
- UI: `app/`, карта по умолчанию Canvas 2D (`app/src/map/render.ts`);
- установленные приложения пакуют `app/dist` офлайн (`tools/release/app-dist.sh`, desktop `legatum://app/`, iPhone `mobile/`);
- iPhone гоняет движок нативно (`crates/native`) из-за Lockdown Mode; для HarmonyOS это запасной путь.

Первый HAP:

- каталог `harmony/` — ArkTS Stage-приложение, Web-компонент ArkWeb;
- локальные файлы не как `file://` / `resource://` (CORS режет модули), а фиксированный origin `https://legatum.local/` + `onInterceptRequest` (официальный паттерн Huawei);
- включить `javaScriptAccess`, `domStorageAccess`; IndexedDB на устройстве **требует проверки**;
- офлайн-сборка: `LEGATUM_RELAY_URL=none`, пустые `LEGATUM_GAMES_URL` / `LEGATUM_ACCOUNTS_URL`, фильмы через существующий `bundle-films.mjs`;
- `inPackagedApp()` сейчас знает только Capacitor и Electron (`app/src/platform/app.ts`); нужен узкий мост по образцу `legatumDesktop`;
- сохранения остаются в IndexedDB `legatum-autosave-v1`; origin стабилен между запусками.

Нативный fallback (только после измерений или провала WASM):

- JSON ABI `legatum_engine_call` уже есть (`crates/native/include/legatum_engine.h`);
- карта iPhone завязана на Metal; первый native-шаг карту не переносит, она остаётся Canvas 2D;
- Secure Shield на HarmonyOS 7 отключает WASM и JIT; первый релиз этого не требует, ограничение записано явно.

Подробности: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md), [docs/HARMONYOS-PORTING.md](docs/HARMONYOS-PORTING.md).

## HarmonyOS 7 и устройство

- На подключённом экземпляре **подтверждено** через `hdc`: HarmonyOS / OpenHarmony **7.0.0.130**, API **26**, модель **`QXS-W00`**, тип **`tablet`**.
- HarmonyOS 7.0 соответствует API **26.0.0** (официальный upgrade guide). Список устройств API 26.0.0 включает MatePad Edge `QXS-W00`.
- Официальные specs Huawei всё ещё пишут HarmonyOS 5.1 как заводскую ОС. На этом экземпляре заводская версия уже не 5.1.
- Экран: физическое разрешение **3120×2080** снято с устройства. Диагональ 14.2", 264 ppi, Kirin X90/X90A, 16–32 ГБ RAM — официальные specs, в этой сверке не перепроверялись. CSS viewport и `devicePixelRatio` в ArkWeb **не измерялись**.
- `deviceTypes` манифеста HAP должен включать `tablet`: устройство так себя называет.
- ArkWeb на HarmonyOS 7: Chromium **M144** (опционально M132). WASM в процессе рендеринга заявлен; `disableWebAssembly` по умолчанию false. Запуск Legatum WASM на планшете **не проводился**.
- Для WASM-пути компиляция Rust под `aarch64-unknown-linux-ohos` не нужна.
- На машине: DevEco Studio 6.1.1 / SDK API 24, hdc 3.2.0d. Планшет уже на API 26; набор **нужно обновить** до линейки 26. Сборка HAP не запускалась.

## Автономность

Для соло уже почти всё локально, если собрать как установленное приложение:

- шрифты: `@fontsource`, не CDN;
- обязательны: файлы игры, WASM, IndexedDB;
- необязательны: relay, games upload, accounts, cinematic CDN на сайте, `versions.json` (падает в `null`);
- service worker нет.

Офлайн-сборка HarmonyOS выключает upload/accounts/relay. Подробности: [docs/OFFLINE-MODE.md](docs/OFFLINE-MODE.md).

## Русификация

Подходящей i18n-системы нет. Строки захардкожены, `html lang="en"`, шрифты только Latin. Движок остаётся на английских ключах; переводится слой UI. Понадобятся каталоги `en`/`ru`, кириллические subset тех же OFL-шрифтов, `Intl.PluralRules('ru')`, отказ от `toLocaleString('en-US')`, проверка пропущенных ключей после каждого upstream sync.

Объём большой: меню, Guide, advisor, faction sheets, report. Этап 6. Первый HAP от русского UI как критерия готовности не зависит, но с 2026-12-24 русификация идёт до продолжения портирования HAP. Имена городов остаются как в движке. В Settings — переключатель языка. Подробности: [docs/RUSSIAN-LOCALIZATION.md](docs/RUSSIAN-LOCALIZATION.md).

## Планшетный UI

Ширина ≥700 CSS px даёт desktop-layout. Планшет получит desktop chrome + `app/src/touch.css`. Отдельного tablet layout нет. Жесты карты уже есть. Адаптацию делать поверх существующего UI, без смены механики. Клавиатура/мышь MatePad Edge — существующие desktop shortcuts, **требует проверки**.

## Обновления upstream

- `master` зеркалит upstream и не содержит HarmonyOS-работы.
- `harmonyos` — интеграционная ветка.
- `harmonyos-sync/<sha>` — кандидат после fetch upstream; в стабильную ветку только после ручной проверки.
- Свои файлы изолировать: `harmony/`, `l10n/`, `tools/harmonyos/`, узкие правки `app/src/platform/`.
- Автослияние в стабильную ветку запрещено.

GitHub Actions форка: проверять web/WASM/l10n/offline flags. Полная сборка HAP на hosted runner не обещается: нужен HarmonyOS SDK и подпись, обычно локальный Windows + DevEco. Подробности: [docs/UPSTREAM-SYNC.md](docs/UPSTREAM-SYNC.md).

## Установка и обновление HAP

Официальный FAQ: обычный sideload HAP не поддерживается; `hdc install` / `hdc install -r` — путь разработки. In-app скачивание и самоустановка обычному приложению недоступны. Обновление: новый подписанный HAP с тем же `bundleName`. Сохранение данных при overlay install **требует проверки**. Перед обновлением — экспорт сохранений. Игра не зависит от проверки обновлений.

## Сохранения

- `RULES_VERSION = 166`, `saveVersion` 166 на HEAD форка и на текущем `upstream/master`.
- Игра отказывается грузить сейв другой версии; файл не меняется.
- `upgrade_from_49` — только analysis, не игровой load path.
- Форк не включает игровые миграции: бэкап, отказ, экспорт/импорт.
- Share/download на ArkWeb **требует проверки**; может понадобиться нативный file picker.

Подробности: [docs/SAVES-COMPATIBILITY.md](docs/SAVES-COMPATIBILITY.md).

## Лицензии

- Код: PolyForm Noncommercial 1.0.0 (`LICENSE`).
- Арт, тексты, бренд: All Rights Reserved (`LICENSE-ART`).
- Личный некоммерческий HAP с notices допустим по тексту лицензий; публикация, магазин и коммерция — нет без разрешения Sam Corcos.
- `LICENSE-ART` всё ещё упоминает GPL; текущие CREDITS GPL не поставляют — устаревшая строка upstream.
- HAP несёт LICENSE, LICENSE-ART, THIRD_PARTY notices, OFL, атрибуции аудио.

## Производительность

Цифр с MatePad Edge нет. Измерять: старт, WASM load, ход 1 и поздний ход, память, FPS карты, батарея, размер HAP с фильмами. Оптимизации — только после измерений, без смены механики. WASM-ИИ однопоточный; native мог бы дать rayon.

## Этапы

0. Документы (этот план, аудит, чеклист).
1. Пустой HAP + ArkWeb + capability probe (WASM, Worker, IndexedDB, Canvas 2D, intercept origin).
2. Упаковать существующий `app/dist` офлайн, соло + локальный ИИ + сохранения.
3. hdc-установка на QXS-W00, офлайн-прогон.
4. Мост packaged-app, file picker, бэкап сохранений, экран версий.
5. Планшетные правки UI по результатам устройства.
6. Русификация + кириллические шрифты + CI missing-keys. С 2026-12-24 этап идёт сейчас, до продолжения портирования HAP.
7. Sync-скрипты и CI форка.
8. Нативный движок — только если probe/perf провалятся.

Блокеры до первого играбельного HAP: обновление DevEco/SDK до API 26; capability probe на реальном планшете; CORS/локальная загрузка WASM и Worker; IndexedDB persistence; подпись HAP; мост packaged-app; лицензионные notices в пакете. Разрешение на реализацию получено 2026-12-24.

## Правила работы по этому плану

- Этапы 1+ не начинать без отдельного разрешения на реализацию.
- Не утверждать, что что-то собрано или запущено на HarmonyOS, пока нет прогона.
- Игровые правила не копировать в оболочку и не переводить как источник истины.
- Секреты подписи, UDID и пароли в git не класть.
- Коммит документов — только по явной просьбе. 2026-12-24 такая просьба дана для обновления на ветке `harmonyos`.

## To-do

Как отмечать: `- [ ]` открыто, `- [x]` сделано. Сделанным считать только то, что проверено файлом, командой или прогоном. Не закрывать пункт устройства выдуманным результатом.

Из этапов 1–8 закрыты только пункты, которые сверка или текущая работа подтвердили файлом либо командой. Probe на планшете не гонялся, подписанный HAP не ставился. Критерии готовности: [docs/BUILD-AND-TESTING.md](docs/BUILD-AND-TESTING.md).

### Этап 0. Документы и решения до реализации

Цель: план, аудит и чеклист лежат в проекте. Код, сборка HAP и правки `app/` на этом этапе не делаются.

Сделано (входит в коммит ветки `harmonyos`):

- [x] Аудит репозитория и среды — [docs/AUDIT.md](docs/AUDIT.md)
- [x] Сравнение с upstream — [docs/UPSTREAM-COMPARISON.md](docs/UPSTREAM-COMPARISON.md)
- [x] Архитектура сменяемого движка — [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)
- [x] План HAP, офлайн, сейвы, sync, сборка — соседние `docs/*.md`
- [x] Риски — [docs/KNOWN-ISSUES.md](docs/KNOWN-ISSUES.md)
- [x] Утверждённый план и to-do записаны в этот файл
- [x] README и [docs/README.md](docs/README.md) ссылаются на документы форка

Ещё открыто на этапе 0:

- [x] Получить явное разрешение на реализацию (этапы 1+). 2026-12-24: разрешение дано
- [x] Решить sync зеркала: 2026-12-24 выбран fast-forward локального `master` до `e80b3f09`
- [x] Локальный `master` обновлён fast-forward до `upstream/master` (`e80b3f09`); `origin/master` на GitHub ещё `5199a511`, пуш только по явной просьбе
- [x] Закоммитить документы — только по явной просьбе. 2026-12-24: пользователь попросил залить обновление на GitHub
- [x] Не класть в git `.hvigor/`, ключи подписи, UDID, пароли. `.gitignore` закрывает `.hvigor/`, `oh_modules/`, `*.p7b`, `*.cer`; `*.p12` игнорировался и раньше. `git check-ignore` подтвердил `.hvigor`, `*.p7b`, `*.p12`, `*.cer`, `harmony/local.properties`, `harmony/.hvigor`
- [x] Повторно сверить `origin/master` и `upstream/master` после `git fetch` (2026-12-24: `5199a511` vs `e80b3f09`)
- [x] Снять с планшета модель, тип устройства, версию ОС и физическое разрешение через `hdc` (без установки HAP)

На этапе 0 не делать: каталог `harmony/`, правки игрового кода, сборка HAP.

### Этап 1. Пустой HAP и capability probe

Цель: на планшете открывается пустая оболочка с локальным origin, и по каждому API WebView есть отдельный pass/fail. Игру на этом этапе не паковать.

Предусловия:

- [x] Разрешение на реализацию. 2026-12-24
- [x] Решение по sync `master` (этап 0): локальный fast-forward до `e80b3f09`
- [ ] Обновить DevEco Studio и SDK до линейки, которая умеет `compileSdkVersion` 26.0.0 (сейчас на машине 6.1.1 / API 24; планшет уже на API 26)
- [ ] Поставить `wasm-pack` 0.15.0
- [ ] Выровнять Node на 22, как `.nvmrc` (системный Node v25.7.0; у hvigor свой Node v18.20.1)
- [ ] Подтвердить рабочий Python 3, если скрипты репозитория его требуют. Python 3.10.11 есть в `...\Python310\`, но `python3` из `PATH` по-прежнему заглушка WindowsApps
- [x] Проверить Git Bash: `C:\Program Files\Git\bin\bash.exe` отвечает, GNU bash 5.2.37. Прогон `app-dist.sh` этим bash ещё не делался
- [x] Выбрать постоянный `bundleName` один раз до первой установки: `com.zabovsky.legatum` (`harmony/AppScope/app.json5`)
- [x] Режим разработчика и USB-отладка: `hdc list targets` видит устройство (2026-12-24)
- [x] Снять UDID в профиль подписи; хранить UDID вне git. Локальный debug-профиль лежит вне репозитория; UDID в документы не записан
- [ ] Подготовить debug-подпись и профиль с UDID; `.p12` / `.p7b` / пароли не коммитить. Профиль `.p7b` собран локально, подписанного HAP нет: `sign-app` остановился с ошибкой

Каркас:

- [x] Создать ветку `harmonyos` (документы и оболочка живут здесь, не на зеркале `master`)
- [x] Создать `harmony/`: Stage model, модуль `entry`, одна Ability с компонентом `Web`
- [x] Зафиксировать origin `https://legatum.local/` и больше его не менять
- [x] Отдавать файлы из rawfile через `onInterceptRequest` (или сразу `WebSchemeHandler`, если цельный ответ не потянет крупные файлы). В исходниках есть; на устройстве не проверялось
- [x] Выставить MIME: `.html`, `.js`/`.mjs`, `.css`, `.wasm` → `application/wasm`, `.json`, изображения, шрифты. В исходниках есть
- [x] Чужой host → 404, не `return null`. В исходниках перехватчик отвечает 404
- [x] Включить `javaScriptAccess(true)`, `domStorageAccess(true)`
- [x] Не вызывать `enableAdvancedSecurityMode` с `disableWebAssembly: true`. В `harmony/` такого вызова нет
- [ ] Собрать и подписать probe-HAP (`hvigorw assembleHap` или актуальный аналог). Неподписанный HAP собран 2026-12-24; подписи нет
- [ ] Поставить probe через `hdc install`. Неподписанный пакет планшет отверг: `9568320 no signature file`

Probe, каждый пункт отдельно pass/fail:

- [ ] Страница `https://legatum.local/index.html` открывается из rawfile
- [ ] JavaScript исполняется
- [ ] Module Worker стартует
- [ ] `WebAssembly.instantiate` проходит
- [ ] Canvas 2D рисует
- [ ] `localStorage` пишет и читает
- [ ] IndexedDB пишет
- [ ] Запись IndexedDB читается после убийства приложения
- [ ] Запрос на чужой host не уходит в сеть
- [ ] Зафиксировать CSS viewport и `devicePixelRatio` в ArkWeb
- [ ] Проверить, нужен ли `ohos.permission.INTERNET`, если все файлы локальные

Выход этапа:

- [ ] Таблица pass/fail сохранена в документах форка
- [ ] При провале WASM или Worker не маскировать: это вход в этап 8, не повод переписывать UI

Блокер: SDK 26, debug-подпись, живой планшет.

### Этап 2. Упаковать существующий `app/dist`

Цель: HAP несёт текущую веб-сборку, соло и локальный ИИ. Русификация — этап 6, не работа этапа 2. Если к упаковке этап 6 уже дал русский UI, HAP показывает его. Узкий мост packaged-app нужен уже здесь: без него фильмы уйдут на CDN.

Сборка:

- [ ] Собрать WASM (`scripts/build-wasm.sh`)
- [ ] Собрать автономный `app/dist`: `LEGATUM_RELAY_URL=none`, пустые `LEGATUM_GAMES_URL` и `LEGATUM_ACCOUNTS_URL`
- [ ] Прогнать `tools/release/bundle-films.mjs` / `tools/release/app-dist.sh` (на Windows — через выбранную оболочку этапа 1)
- [ ] Проверить бандл: нет live relay URL, нет games/accounts URL
- [ ] Скопировать `app/dist` в rawfile модуля
- [ ] Положить в пакет `LICENSE`, `LICENSE-ART`, `THIRD_PARTY_LICENSES.txt`, тексты OFL, `audio/CREDITS.md`

Мост и запуск внутри WebView:

- [ ] Узкий `window.legatumHarmony` (имя уточняется) по образцу `legatumDesktop`
- [ ] `inPackagedApp()` истинно в HAP
- [ ] Фильмы читаются из локального `cinematics/…`, не с `cinematics.playlegatum.com`
- [ ] Титульный экран открывается
- [ ] New Game → соло против ИИ
- [ ] Ход игрока и ход ИИ
- [ ] Автосейв пишется в IndexedDB `legatum-autosave-v1`
- [ ] Continue после перезапуска открывает ту же партию
- [ ] Multiplayer скрыт или отказан без ожидания relay
- [ ] Не вести русификацию как работу этапа 2; если этап 6 уже дал русский UI, упаковать его

Выход этапа: играбельная web-сборка внутри HAP на машине сборки; полный офлайн-прогон на планшете — этап 3.

### Этап 3. hdc на QXS-W00 и офлайн-прогон

Цель: подписанный HAP стоит на планшете и играет соло без сети.

- [x] `hdc list targets` видит устройство; модель с устройства — `QXS-W00`
- [x] С устройства снята фактическая версия ОС: `7.0.0.130`, API 26 (параметры `hdc`, не экран About)
- [ ] `hdc install` подписанного HAP
- [ ] Включить авиарежим или выключить WLAN
- [ ] Холодный старт открывает титул без ошибки «нет соединения»
- [ ] Соло доходит хотя бы до конца хода 1 и хода ИИ
- [ ] Автосейв переживает убийство приложения
- [ ] Continue / Load открывает ту же партию
- [ ] Фильм открытия или локальная карточка без запроса к CDN
- [ ] Multiplayer недоступен без зависания
- [ ] Origin после перезапуска тот же, сейвы на месте
- [ ] Жесты карты: pan / pinch / tap
- [ ] Звук и видео: pass/fail отдельно
- [ ] Внешние ссылки Credits/Guide не уводят WebView с `legatum.local` (открыть снаружи или отказать)
- [ ] Проверить, есть ли `SpeechRecognition` и не тянет ли он сеть; при необходимости скрыть live feedback, как на desktop

Первые измерения (записать числа, не оценивать заранее):

- [ ] Время до титульного экрана
- [ ] Время загрузки WASM
- [ ] Ход 1 (конец хода + вид)
- [ ] Поздний ход большой партии, если уже есть сейв
- [ ] Память процесса
- [ ] FPS карты при pan/pinch
- [ ] Размер подписанного HAP
- [ ] Грубое поведение батареи за короткую сессию

Выход этапа: чеклист [docs/OFFLINE-MODE.md](docs/OFFLINE-MODE.md) закрыт прогоном или с явным fail.

Блокер: планшет, режим разработчика, UDID в профиле.

### Этап 4. Мост файлов, бэкап, версии

Цель: сейв можно вынести с планшета и вернуть; перед обновлением есть понятная памятка; в сборке видны версии.

- [ ] Проверить Save to file в ArkWeb (`saveToFile`: share / download)
- [ ] Проверить Load from file (`<input type=file>`)
- [ ] Проверить, что большой сейв не обрезается (лимит движка 64 МиБ)
- [ ] При провале Web-пути — узкий native file picker, формат файла не менять
- [ ] Импорт сейва другой `RULES_VERSION` отказывает тем же сообщением, что сейчас; конвертации нет
- [ ] Экран или строка версий: git SHA, `RULES_VERSION`, `versionCode` HAP
- [ ] Памятка: перед `hdc install -r` экспортировать партии
- [ ] `hdc install -r` новой сборки с тем же `bundleName` и той же подписью
- [ ] После overlay: автосейв, Continue, Load, имя игрока и ещё 1–2 настройки на месте
- [ ] Экспорт, сделанный до обновления, открывается, если `RULES_VERSION` тот же
- [ ] Не использовать uninstall как способ обновления, если важны сейвы
- [ ] `versionCode` монотонно растёт; один и тот же debug-сертификат на все обновления

### Этап 5. Планшетные правки UI

Цель: на реальном экране QXS-W00 следующее действие очевидно, жесты и desktop chrome не мешают игре. Механику не менять. Большой tablet-редизайн не начинать.

- [ ] Снять скриншоты титула, карты, города, отчёта хода на фактическом CSS viewport
- [ ] Проверить, что ширина ≥700 CSS px даёт desktop-layout, как задумано `phone.ts`
- [ ] Правки только по найденным проблемам устройства (обрезка, слишком мелкие цели, жест vs клик)
- [ ] Клавиатура и мышь MatePad Edge, если подключены: существующие desktop shortcuts — pass/fail
- [ ] Не менять правила, баланс, состав экранов «на всякий случай»
- [ ] Проверку в браузере на компьютере не считать заменой прогона на планшете

### Этап 6. Русификация

Цель: русский UI форка по умолчанию. Этап идёт сейчас и больше не ждёт играбельный HAP; портирование HAP продолжается после русского UI. Первый играбельный HAP по-прежнему не зависит от русского интерфейса как критерия готовности. Движок и формат сейва остаются на английских ключах. Имена городов на экране остаются как в движке. В Settings — переключатель **Русский** / **English**.

Как продолжить: [docs/STAGE-6-PLAN.md](docs/STAGE-6-PLAN.md). Следующий незакрытый шаг — display-имена по id в `data.ts`, затем переключатель в Settings.

Где остановились 2026-12-24: каркас, шрифты, числа, склонения и падежи народов есть в файлах. `node tools/l10n/check-missing.mjs` дал `159 keys match`. Vitest: `src/l10n/index.test.ts`, `src/l10n/numbers.test.ts`, `src/plural.test.ts`, `src/brand/fonts.test.ts` — 19 тестов зелёные. Полный `npm test` и сборка `app` этим сохранением не гонялись. Settings ещё без строки языка. `BUILDING_NAME`, `TECH_NAME`, `TERRAIN_NAME` и `factionName` по-прежнему английские. Каталоги `ui`/`report`/`guide`/`advisor`/`factions` пока почти пустые: игровые экраны ещё на английских литералах.

Решения:

- [x] Записать решения: города как в движке, сначала русификация, переключатель языка в Settings. Файлы в `docs/design/decisions/2026-12/`; обновлены [docs/RUSSIAN-LOCALIZATION.md](docs/RUSSIAN-LOCALIZATION.md) и этот план
- [x] Сохранить план этапа в [docs/STAGE-6-PLAN.md](docs/STAGE-6-PLAN.md)

Каркас:

- [x] Каталоги `l10n/en` и `l10n/ru` (`ui`, `report`, `guide`, `advisor`, `factions`, `names`)
- [x] Тонкий runtime в `app/src/l10n/`: выбор языка, подстановка, отсутствие ключа видно в dev-сборке
- [x] `html lang` ставит runtime при старте (`ru` по умолчанию); `app/index.html` стартует с `lang="ru"`
- [x] Английский каталог сохранён для sync upstream и существующих тестов
- [x] `?lang=en|ru` на этот запуск, иначе сохранённый выбор, иначе `ru`
- [x] Vitest setup принудительно ставит английский (`app/src/test/setupL10n.ts`)

Шрифты и формы:

- [x] Cyrillic-, cyrillic-ext- и latin-ext-subset тех же OFL-шрифтов Cormorant и Libre Franklin (`app/src/brand/fonts.css` с явным `unicode-range`)
- [x] Повторно загрузить лица для Canvas-карты (`document.fonts.load` с образцом `Zürich` и `Рим`)
- [x] `Intl.PluralRules('ru')` в `plural.ts`; английская ветка сохранена
- [x] Убрать жёсткий `toLocaleString('en-US')`: числа и даты идут через `app/src/l10n/numbers.ts`
- [x] Словарь падежных форм имён народов («с Римом», «Монголы») в `l10n/*/names.json`

Объём текстов (отдельными проходами):

- [ ] Display-имена юнитов, зданий, технологий, местности и народов читать из каталога по id, не из сырого `RULES`
- [ ] Меню, титул, настройки, отказы сейвов; в том же проходе строка языка в Settings
- [ ] Карточки, тултипы, подсказки хода
- [ ] Guide
- [ ] Advisor
- [ ] Faction sheets
- [ ] Report
- [ ] Имена городов на экране не переводить и не транслитерировать
- [ ] Не переводить `RULES_VERSION`, ключи сейва, id приказов
- [ ] Не держать русский текст только в ArkTS-оболочке
- [ ] Не принимать машинный перевод без вычитки

Проверка:

- [x] Скрипт missing-keys: `node tools/l10n/check-missing.mjs` — 159 ключей совпали в `en` и `ru` (2026-12-24)
- [x] Склонения на 1 / 2 / 5 / 21 и падеж «с Римом» — unit-тесты `plural.test.ts` зелёные (2026-12-24)
- [ ] Переключатель в Settings меняет язык сразу; после перезапуска выбор на месте; `?lang=` перекрывает сохранённый выбор только на этот запуск
- [ ] Кириллица на титуле, в городе, в отчёте хода и на карте; имена городов остаются латиницей из движка
- [ ] Длинные русские строки не ломают главную кнопку экрана
- [ ] Сейв не содержит язык UI; загрузка не зависит от каталога
- [ ] Сейв русской сборки открывается английской того же `RULES_VERSION` и наоборот
- [ ] Полный `npm test` и сборка `app` после проходов текстов
- [ ] После каждого upstream sync — повторная проверка missing-keys

Подробности: [docs/RUSSIAN-LOCALIZATION.md](docs/RUSSIAN-LOCALIZATION.md). План работ: [docs/STAGE-6-PLAN.md](docs/STAGE-6-PLAN.md).

### Этап 7. Sync-скрипты и CI форка

Цель: upstream забирается через кандидата, без автослияния в стабильную ветку. HAP на hosted runner не обещать.

Ветки:

- [ ] `master` остаётся зеркалом `upstream/master` без HarmonyOS-кода
- [ ] `harmonyos` — стабильная интеграция
- [ ] `harmonyos-sync/<shortsha>` — кандидат после fetch
- [ ] Запретить `git merge upstream/master` прямо в `harmonyos` без ветки-кандидата
- [ ] Запретить force-push в `master` и `harmonyos`

Скрипты в `tools/harmonyos/` (имена рабочие):

- [ ] `sync-upstream`: fetch, отчёт `master` vs `upstream`, создание `harmonyos-sync/<sha>`
- [ ] `build-hap`: проверка инструментов → WASM → офлайн `app/dist` → rawfile → hvigor → подписанный HAP
- [ ] `install-hdc`: `hdc list targets` + `hdc install -r`; при несовпадении подписи остановиться, не делать uninstall
- [ ] `test-offline`: в бандле нет relay/games/accounts URL и CDN-фильмов как единственного источника
- [ ] Проверка l10n missing-keys (после этапа 6)
- [ ] `apply-patches.sh` — только для неизбежных правок upstream-файлов, не как способ хранения форка

CI форка:

- [ ] Hosted runner: WASM, web-тесты, офлайн-флаги
- [ ] После этапа 6: missing-keys
- [ ] Не обещать полную сборку HAP на GitHub-hosted runner
- [ ] Секреты подписи в публичный репозиторий не класть
- [ ] Workflow upstream `.github/workflows/` без нужды не менять

На каждом кандидате sync, даже без конфликтов:

- [ ] `RULES_VERSION` и `saveVersion` совпадают
- [ ] Если версия правил выросла: экспорт старых партий и запись в заметках сборки
- [ ] Офлайн-флаги на месте
- [ ] Мост `inPackagedApp()` / HarmonyOS-метка на месте
- [ ] `app/src/wasmClient.ts` выбирает движок в одном месте
- [ ] Web-тесты и WASM-сборка проходят
- [ ] После этапа 6 — нет пропущенных ключей
- [ ] Fast-forward `harmonyos` только после ручной проверки кандидата

### Этап 8. Нативный движок ARM64

Вход только если этап 1 или 3 показали одно из трёх: WASM не instantiate / Worker не стартует при выключенном Secure Shield; ход неприемлемо долгий (порог задать после измерений этапа 3); Worker/WASM нестабильны и настройка ArkWeb не помогает.

Пока WASM жив, этап не начинать.

- [ ] Записать, какое именно условие входа сработало, с числами или fail probe
- [ ] Собрать `crates/native` под `aarch64-unknown-linux-ohos` (связка с HarmonyOS NDK — сначала проверить, что она вообще собирается)
- [ ] Подключить `.so` к HAP
- [ ] Мост ArkTS / `javaScriptProxy` (или актуальный аналог) с тем же контрактом страницы, что `nativeEngine.ts`: `window.legatumNativeEngine` + методы `Game`
- [ ] React-экраны по-прежнему не знают, WASM это или `.so`
- [ ] Карта остаётся Canvas 2D в WebView
- [ ] Формат сейва не менять; сейв WASM-сборки того же `RULES_VERSION` открывается нативной — проверить на устройстве
- [ ] Ключи IndexedDB не менять
- [ ] wgpu-карту на HarmonyOS не делать условием замены WASM
- [ ] Secure Shield по-прежнему не обязателен; при включённом режиме без native path HAP на WASM не играет — это уже записано, отдельный отказ в UI можно добавить позже

### Порядок блокеров до первого играбельного HAP

Отмечать по мере закрытия. Разрешение на реализацию дано 2026-12-24.

1. [x] Разрешение пользователя на реализацию. 2026-12-24
2. [x] Решение по обновлению зеркала `master`: локальный fast-forward до `e80b3f09`; GitHub `origin/master` ещё не запушен
3. [ ] Обновление DevEco/SDK до API 26
4. [ ] Capability probe на реальном планшете
5. [ ] CORS / локальная загрузка WASM и Worker
6. [ ] IndexedDB persistence после убийства приложения
7. [ ] Подпись HAP и hdc
8. [ ] Мост packaged-app и офлайн-флаги
9. [ ] Лицензионные notices в пакете

### Вне скоупа первого играбельного HAP

Эти пункты не отмечать как долг этапа 3:

- русский UI как условие готовности этапа 3 (сам этап 6 с 2026-12-24 идёт раньше продолжения портирования HAP)
- онлайн, аккаунты, выгрузка партий
- Secure Shield
- нативный ARM64-движок (только этап 8)
- магазин AppGallery и самообновление HAP
- публикация и раздача третьим лицам
- игровые миграции сейвов
