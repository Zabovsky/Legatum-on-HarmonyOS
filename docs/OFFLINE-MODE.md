# Автономный режим HAP

Требование форка: отсутствие интернета не мешает запуску, одиночной игре, ходу ИИ и сохранениям. Онлайн, аккаунты и выгрузка партий в первый HAP не входят.

Статус: план. Офлайн-прогон на HarmonyOS и на MatePad Edge не выполнялся. Факты ниже — по исходникам репозитория на 2026-12-24, не по планшету.

Пометки те же, что в [AUDIT.md](AUDIT.md): **подтверждено**, **предположение**, **требует проверки**.

Связанные документы: [HARMONYOS-PORTING.md](HARMONYOS-PORTING.md), [BUILD-AND-TESTING.md](BUILD-AND-TESTING.md), [SAVES-COMPATIBILITY.md](SAVES-COMPATIBILITY.md), [ROADMAP.md](ROADMAP.md).

## Что уже локально, если собрать как установленное приложение

**подтверждено по коду**, не по планшету.

Соло уже почти целиком локальное. Сайт `playlegatum.com` — другая сборка: фильмы стримятся, партии могут выгружаться, есть relay. HAP повторяет iPhone и desktop, не hosted-сайт.

| Что нужно соло | Где это в репозитории | Сеть в рантайме |
| --- | --- | --- |
| HTML, JS, CSS, арт, WASM | `scripts/build-web.sh` пишет `app/dist` | нет, если файлы в пакете |
| Шрифты UI | `@fontsource`, не CDN (`app/src/brand/fonts.ts:1-13`) | нет |
| Звук | `app/src/feel/sound.ts` грузит файлы своего origin (`fetch(url(file))`, строка 164) | нет, если файлы в пакете |
| ИИ | тот же процесс и Worker, что движок (`app/src/wasmWorkerBridge.ts:90-93`) | нет; отдельного AI-сервера нет |
| Автосейв | IndexedDB `legatum-autosave-v1` (`app/src/platform/autosaveStore.ts:48`); запасной слот localStorage `legatum.autosave.v1` (`:44`) | нет; нужен стабильный origin |
| История партии | IndexedDB `legatum-game-archive-v1` (`app/src/platform/archive.ts:7`) | выгрузка только если задан games URL |
| Передача сейва между сборками сайта | IndexedDB `legatum-handoff-v1` (`app/src/platform/versions.ts:110`) | для HAP не нужна; fetch списка сборок уже переживает отказ |
| Фильмы установленных приложений | `tools/release/bundle-films.mjs` кладёт mp4 в `app/dist/cinematics/`; сумма поля `bytes` в `app/src/assets/cinematics/manifest.json`: 97 файлов, 272 996 691 байт ≈ 260,3 МиБ | нет, если `inPackagedApp()` истинно |
| Лицензии третьих сторон | Guide читает `THIRD_PARTY_LICENSES.txt` своего origin (`app/src/ui/GuideContent.tsx:604-615`) | нет |

Service worker в репозитории нет: поиск `serviceWorker` по `*.ts`, `*.tsx`, `*.js`, `*.mjs`, `*.html` пуст. Офлайн не опирается на кэш SW.

Origin страницы должен быть одним и тем же между запусками. Desktop уже держит `legatum://app/` (`desktop/main.cjs:1-4`). Для HAP план — фиксированный `https://legatum.local/` ([HARMONYOS-PORTING.md](HARMONYOS-PORTING.md)). Смена origin выглядит для игрока как пропажа сейвов.

## Что сборка HAP обязана выключить

**подтверждено по исходникам.**

| Механизм | Как проявляется, если оставить | Как выключается | Где в коде |
| --- | --- | --- | --- |
| Relay онлайн-игры | Multiplayer ходит на `relay.playlegatum.com` | `LEGATUM_RELAY_URL=none` | дефолт `scripts/build-web.sh:49-52`; `RELAY_URL` становится `null` (`app/src/platform/online.ts:15`); кнопка Multiplayer выключается (`app/src/screens/TitleScreen.tsx:357-359`) |
| Выгрузка партий | клиент шлёт `PUT` на games URL | пустой `LEGATUM_GAMES_URL` | `app/src/platform/gameUpload.ts:8-16`; `uploadGameHistory` сразу возвращает `false`, если URL пуст (`:94`) |
| Аккаунты | UI и запросы accounts | пустой `LEGATUM_ACCOUNTS_URL` | `app/src/platform/accounts.ts:8-9`, `accountsEnabled` на `:27` |
| Фильмы CDN | `filmUrl()` отдаёт `https://cinematics.playlegatum.com/...` | мост packaged-app + локальные файлы | сайт: манифест `baseUrl` (`app/src/assets/cinematics/manifest.json:3`); установленное приложение: путь `/cinematics/<id>/<sha256>.mp4` (`app/src/celebrate/filmManifest.ts:9-13`) |
| Проверка новых версий сайта | `fetch(versions.json)` своего origin | файла может не быть; `fetchVersions` при ошибке возвращает `null` | `app/src/platform/versions.ts:73-80` |

Целевая команда веб-части (ещё не выполнялась для HarmonyOS):

```sh
LEGATUM_RELAY_URL=none LEGATUM_GAMES_URL= LEGATUM_ACCOUNTS_URL= tools/release/app-dist.sh
```

`scripts/build-web.sh` без `LEGATUM_RELAY_URL` подставляет live relay. Сборка «как сайт» для планшета недопустима.

`tools/release/app-dist.sh` дополнительно пишет `app-config.json` (`:32-44`). Если `LEGATUM_RELAY_URL` не задан, туда попадает тот же live relay. Веб-клиент этот JSON не читает (поиск `app-config.json` находит только iPhone Swift). HarmonyOS-сборка всё равно должна передавать те же пустые URL: иначе пакет несёт адреса серверов, а будущий native-экран может их подхватить.

Даже выключенный upload не должен оставлять URL в бандле. Desktop-тест режет сеть и записывает чужие запросы; сборка CI с `LEGATUM_GAMES_URL` всё равно пытается выгрузить ход, и тест терпит только `/v1/games/` (`desktop/e2e/offline.spec.ts:16-19`; `docs/learnings/2026-12/19-desktop-electron-shell.md`). Для требования «отсутствие интернета не влияет» сборка HAP идёт с пустыми URL, без «URL есть, сети нет».

После `LEGATUM_RELAY_URL=none` титул уже показывает «Online play is unavailable in this version» и не ждёт relay (`app/src/screens/TitleScreen.tsx:39`, `:359`). Это поведение веба; в ArkWeb оно **требует проверки**.

## Мост packaged-app

**подтверждено.** `inPackagedApp()` сейчас истинно только для Capacitor и Electron (`app/src/platform/app.ts:22-24`, `app/src/platform/phone.ts:13-14`). HarmonyOS-оболочки в репозитории нет.

Пока моста нет, даже локальные mp4 в rawfile не спасают: `filmUrl()` смотрит на `inPackagedApp()`. Без метки страница запросит CDN. Образец узкого моста — `window.legatumDesktop` (`app/src/platform/app.ts:8-14`). Для HAP нужен такой же узкий флаг, не копия всего Capacitor.

`scripts/build-web.sh` копирует `_headers` сайта (`:67-75`). CSP сайта разрешает `media-src` к CDN фильмов и `connect-src` к relay (`app/hosted/_headers:15`). `app-dist.sh` затем удаляет `_headers` из `app/dist` (`tools/release/app-dist.sh:12-13`). Автономия HAP держится на перехватчике оболочки, не на CSP Cloudflare. Поведение ArkWeb без этих заголовков **требует проверки**.

## Сеть, которая не является сервером игры

**подтверждено как наличие URL в исходниках**, не как трафик HAP.

Игрок может открыть внешние https только своим действием:

- Privacy: `https://github.com/samcorcos/legatum#privacy` (`app/src/platform/gameUpload.ts:14`; титул `app/src/screens/TitleScreen.tsx:372`);
- Credits и исторические источники Guide (`app/src/ui/GuideContent.tsx:562-584`, `app/src/wonderHistory.ts`);
- ссылки лицензий Creative Commons в том же Credits.

Запуск, ход и сейв от этих ссылок не зависят. Desktop открывает такие адреса во внешнем браузере и не даёт странице уйти с `legatum://app/` (`desktop/main.cjs:6-8`). Оболочка HAP должна сделать то же или отказать, иначе WebView уйдёт с `legatum.local` и можно потерять origin сессии. Конкретный API открытия внешнего браузера на HarmonyOS **требует проверки**.

`%SITE_URL%` в `app/index.html` нужен превью ссылок сайта. В установленном HAP это не условие игры. Если страница всё же запросит абсолютный `og.jpg` с чужого хоста, перехватчик должен отказать, а не ходить в сеть.

Живая голосовая обратная связь — опция игрока (`app/src/liveFeedback.ts`). Desktop её выключает, потому что у Electron нет речевой службы (`speechRecognitionSupported`, `:84-85`). Есть ли `SpeechRecognition` в ArkWeb и ходит ли он в сеть — **требует проверки**. Соло от этой опции не зависит; если API есть и тянет сеть, первый HAP может скрыть её так же, как desktop.

Разрешение `ohos.permission.INTERNET` для автономной игры планом не требуется ([HARMONYOS-PORTING.md](HARMONYOS-PORTING.md)). Нужно ли оно среде WebView — **требует проверки**. Даже с разрешением перехватчик не выпускает файлы игры наружу.

## Сеть на машине сборки, не на планшете

Автономный HAP не значит автономную первую сборку.

- `bundle-films.mjs` скачивает ролики с `cinematics.playlegatum.com` и сверяет размер и SHA-256 (`tools/release/bundle-films.mjs:1-7`, `:28-43`). Повторный прогон оставляет уже лежащие файлы с верным хешем (`:57-58`).
- `npm ci`, crates.io и при необходимости wasm-pack тоже требуют сеть на компьютере.
- После того как `app/dist` собран, установка через `hdc` сети планшета не требует. Это **план**, на устройстве не проверялось.

Кэш фильмов для следующих сборок имеет смысл держать вне git.

## Перехватчик как сетевой фильтр

Даже в авиарежиме `onInterceptRequest` не должен возвращать `null` для неизвестных URL: `null` означает «грузи как обычный запрос». Для автономии:

- свой origin → файл или 404;
- любой другой host → отказ.

Иначе баг в `inPackagedApp()` тихо уйдёт на CDN, как только сеть появится, и снова сломается без сети. Крупный WASM и mp4 могут не уместиться в цельный ответ перехватчика; тогда план допускает `WebSchemeHandler` и Range ([KNOWN-ISSUES.md](KNOWN-ISSUES.md)). Это **требует проверки**.

## Поведение без сети, которое план требует от HAP

Ни один пункт ниже на HarmonyOS ещё не закрыт прогоном.

1. Холодный старт в авиарежиме открывает титульный экран.
2. New Game → соло против ИИ доходит хотя бы до конца хода 1 и хода ИИ.
3. Автосейв переживает убийство приложения.
4. Load / Continue открывает ту же партию.
5. Save to file / Load from file работают без сети. На coarse pointer клиент пытается Web Share, иначе `<a download>` (`app/src/platform/files.ts:9-16`, `:36-47`). Системный диалог ArkWeb **требует проверки**; при провале — native picker ([ROADMAP.md](ROADMAP.md) этап 4).
6. Фильм открытия или карточка фильма показываются без запроса к CDN. Если локального mp4 нет, карточка допустима — но сборка HAP кладёт ролики, как другие установленные приложения.
7. Multiplayer скрыт или отказан без попытки ждать relay.
8. Ни один из шагов 1–6 не показывает ошибку «нет соединения» как блокер.
9. После убийства приложения origin тот же, сейвы на месте.

Образец проверки «все интернет-запросы отвергнуты» уже есть у desktop: `desktop/e2e/offline.spec.ts` и workflow `.github/workflows/desktop.yml`. Для HarmonyOS аналогичный стенд появится после probe; сейчас его нет.

## Что офлайн не обещает

- Онлайн-игра с другим человеком.
- Облачные сейвы аккаунта.
- Подтягивание новой версии игры.
- Страницы Privacy и Credits во внешнем браузере.
- Работу WASM при включённом Secure Shield: официальная документация ArkWeb ограничивает WebAssembly и JIT; первый релиз этого не требует ([KNOWN-ISSUES.md](KNOWN-ISSUES.md)).
- Нативный ARM64-движок. Он нужен только если WASM на планшете окажется медленным или нестабильным.

Игра не зависит от проверки обновлений. Обновление HAP — новый подписанный пакет через `hdc` с компьютера ([HARMONYOS-PORTING.md](HARMONYOS-PORTING.md)). Сохранение данных при overlay install **требует проверки**. Перед обновлением — экспорт сейвов ([SAVES-COMPATIBILITY.md](SAVES-COMPATIBILITY.md)).

## Проверка офлайн после реализации

На планшете, без WLAN (у Wi‑Fi модели сотовых данных всё равно нет):

1. Установить HAP через hdc.
2. Включить авиарежим или выключить WLAN.
3. Пройти чеклист выше.
4. Повторить после `hdc install -r` новой сборки.

До этого этапа документ не является отчётом об успешном офлайн-запуске.
