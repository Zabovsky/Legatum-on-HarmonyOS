# План портирования Legatum на HarmonyOS 7

Утверждённый план форка. Дата записи в репозиторий: 2026-12-24. Повторная сверка фактов: 2026-12-24 после `git fetch` и `hdc`.

Статус на 2026-12-26 (Ч-16): **этап 2 закрыт — причина многоминутного LOADING найдена и устранена: `.onlineImageAccess(false)` в оболочке блокировал все растровые картинки с перехваченного `https://legatum.local`, из-за чего арт местности (`terrainSpritesReady()`) не грузился никогда, а LOADING ждал его вечно (в браузере и эмуляторе origin другой — поэтому там мгновенно). Фикс — `onlineImageAccess(true)` в `Index.ets` (чужой host по-прежнему перехватывается до сети). После фикса на QXS-W00: титул с артом, экран настройки открывается сразу, генерация партии 147 мс, Worker 169 мс; соло-партия играется, ходы игрока и ИИ до хода 3, автосейв пережил `aa force-stop`, Continue открыл ту же партию, запросов в сеть нет. Пункты 4–9 Ч-06 подтверждены; следующая работа — Ч-07 (этап 3, офлайн-прогон: авиарежим, жесты, звук).** Замечание Ч-Р5 закрыто 2026-12-26 на QXS-W00: «Выход из игры» добавлена на титульный экран (только HAP, вне HAP и на phone-раскладке не рендерится; тот же мост `exit()` с `onConfirm`-диалогом, что в меню партии); закрытие приложения и «Продолжить» после перезапуска подтверждены, скриншоты в `release/ch-r5/`. Замечание игрока Ч-Р1 закрыто на машине сборки (меню без «Загрузок», «Выход из игры» через мост; живой прогон — Ч-07). Замечание Ч-Р3 закрыто 2026-12-26 на QXS-W00: «Выход из игры» не срабатывал потому, что ArkWeb без `onConfirm` молча возвращает `false` из `window.confirm` (мост не вызывался); фикс — `.onConfirm` с AlertDialog в `Index.ets`; на планшете закрытие подтверждено (`LegatumProbe: exit`, pidof пуст), автосейв пережил закрытие, «Сохранить партию»/«На титульный экран»/«Продолжить» — PASS (чеклист в «Замечаниях игрока»). Замечание Ч-Р4 закрыто 2026-12-26 на машине сборки: русская подпись цены покупки («КУПИТЬ −N (золото)») не влезала в кнопку — `nowrap` в колонке 92px рассчитан на английское «BUY»; фикс — цена переносится на вторую строку внутри кнопки (`CostChip.css`, `CityBorders.css`), подтверждено автопрогоном `check-ch-r4.mjs` со скриншотами до/после на viewport 1101×697 dpr 1.9 (замер переполнения: 5 → 0, английский не сломан); живой прогон на планшете — Ч-07/Ч-11. Этап 1 закрыт: capability probe 11/12 PASS на планшете, значок приложения фирменный; единственный FAIL — `SharedArrayBuffer` (`typeof=undefined`, `crossOriginIsolated=false`): многопоточный WASM на этом пути недоступен, однопоточному Legatum WASM не мешает, вход в этап 8 не открыт. Зафиксировано: ArkWeb `7.0.0.117` (Chromium M144), CSS viewport 1101×697, dpr 1.9, IndexedDB переживает `aa force-stop`, `ohos.permission.INTERNET` не нужен, module Worker и `WebAssembly.instantiate` работают, чужой host перехватывается. Таблица — [docs/HARMONYOS-PORTING.md](docs/HARMONYOS-PORTING.md), раздел 2026-12-26. Подпись — AGC debug-материал `com.zabovsky.legatum`; `signingConfigs` в отслеживаемом `harmony/build-profile.json5` по-прежнему не коммитить. Замечание по командам: на этой прошивке `aa force-stop` работает **без** `-b` (`aa force-stop com.zabovsky.legatum`; с `-b` даёт ошибку `10104002`). Ч-O закрыт 2026-12-26: лицо репозитория переписано (`README.md` на английском, `README.ru.md` на русском, переключатель языков, лицензия и блок поддержки с заглушкой кошелька), устаревший статус «probe-HAP собран без подписи, игра не запускалась» убран из `README.md` и `docs/README.md`. Ч-Б закрыт 2026-12-26: одна команда `build-harmony.bat` собирает WASM → офлайн dist → rawfile → подписанный HAP → ставит и запускает на QXS-W00 (полный прогон 378 с; `/no-install` — только сборка; см. docs/HARMONYOS-PORTING.md «Сборка и установка HAP одной командой»).

Сделано с 2026-12-25: тексты русификации 6.1–6.22 закрыты, последний коммит текстов — чекпоинт K2 `98bd49ec4` («Russian UI complete»); `node tools/l10n/check-missing.mjs` 2026-12-26 дал `9002 keys match`. Осталась финальная проверка этапа 6 (6.23) и сверка документов (6.24). Сделан промежуточный релиз для Windows (`c036ec0d0`…`ac63425c3`, [RELEASE-WINDOWS.md](RELEASE-WINDOWS.md)), этап W ниже.

Замечание Ч-Р2 закрыто 2026-12-26 (чат Ч-Р2): игра на QXS-W00 открывается как приложение — immersive 3120×2080 без статус-бара, навигационной полосы, заголовка окна и дока (`maximize(ENTER_IMMERSIVE)` + `setWindowLayoutFullScreen` + `setWindowSystemBarEnable([])` в `EntryAbility.ets`), CSS viewport 1643×1095 @ dpr 1.9 (было 1101×697 в оконном режиме), ориентация зафиксирована альбомной, устройство передаётся странице мостом `legatumHarmony.device()`; «На весь экран» в Настройках в HAP скрыта (браузерный Fullscreen API в ArkWeb ломал игру) — отчёт в разделе Ч-Р2. Следующая работа — Ч-07: этап 3, офлайн-прогон на QXS-W00 (авиарежим, жесты, звук, полный чеклист). Загрузка партии в HAP починена Ч-16 (причина и числа — в отчёте Ч-16 ниже); пункты 4–9 Ч-06 подтверждены 2026-12-26. Сборка HAP пока идёт на SDK API 24. Ч-05 (2026-12-26) сделал мост packaged-app и подтвердил локальные фильмы/отказ мультиплеера в браузере (отчёт ниже). Ч-04 (2026-12-26) собрал офлайн-бандл в rawfile/web и закрыл notices (отчёт ниже). Ч-01 (2026-12-26) сверил инструменты: DevEco Studio 6.1.1.300 с SDK только API 24 — до API 26 нужен DevEco Studio 26.0.0, который ставится только вручную (загрузка под Huawei ID + лицензия в SDK Manager); Node 22 для сборки не требуется (сборка `app` и классы падений `npm test` от Node 25 не зависят); Python 3.10.11 рабочий. Ч-02 (2026-12-26) закрыл подпись и установку. Ч-03 (2026-12-26) прошёл capability probe на планшете — отчёт ниже. Остальные детали — в предусловиях этапа 1. Подробный план русификации: [docs/STAGE-6-PLAN.md](docs/STAGE-6-PLAN.md) (его статус ещё описывает момент после 6.13 — обновляется в чате Ч-10).

## Как работать по этому файлу

Этот чат — план. Каждый пункт «Очередь чатов» ниже запускается **отдельным новым чатом**; пользователь копирует туда готовую строку запуска.

1. Новый чат начинает с чтения этого файла целиком и своего пункта очереди.
2. Чат делает только свой пункт, отмечает в To-do `- [x]` с хешем коммита или командой, которой это подтверждено, и обновляет строку «Статус».
3. Что нельзя подтвердить файлом, командой или прогоном — остаётся `- [ ]`, с записью, что именно мешает.
4. Устройство: не закрывать пункт планшета без реального прогона на `QXS-W00`.
5. Коммит и пуш — только по явной просьбе пользователя (правило этапа 0 действует и дальше).
6. Если чат нашёл новую работу — она дописывается в To-do соответствующего этапа, а не держится в голове.

## Очередь чатов

Порядок сверху вниз. Строка в кавычках — готовый текст для нового чата.

| № | Пункт | Готовый запуск | Статус |
| --- | --- | --- | --- |
| Ч-01 | Этап 1, инструменты | «Читай plan.md. Делай пункт Ч-01: предусловия этапа 1 — DevEco/SDK до API 26, Node 22, Python 3. Что установится — отметь, что нет — запиши препятствие.» | закрыто 2026-12-26: всё сверено; SDK 26 требует действий пользователя (DevEco 26 под Huawei ID + лицензия), Node 22 не нужен для сборки — решение за пользователем |
| Ч-02 | Этап 1, подпись и установка | «Читай plan.md. Делай пункт Ч-02: debug-подпись probe-HAP и `hdc install` на QXS-W00. Секреты и UDID в git не класть.» | закрыто 2026-12-26: подписанный HAP установлен и запущен; `signingConfigs` в `harmony/build-profile.json5` не коммитить |
| Ч-03 | Этап 1, capability probe | «Читай plan.md. Делай пункт Ч-03: прогон capability probe на планшете, таблица pass/fail в документах форка.» | закрыто 2026-12-26: 11/12 PASS на QXS-W00; FAIL — `SharedArrayBuffer` (многопоточность, не блокер для однопоточного WASM); таблица в docs/HARMONYOS-PORTING.md, раздел 2026-12-26 |
| Ч-04 | Этап 2, сборка и пакет | «Читай plan.md. Делай пункт Ч-04: офлайн `app/dist`, фильмы, копирование в rawfile, лицензионные notices.» | закрыто 2026-12-26: `node tools/harmonyos/build-dist.mjs` — rawfile/web 1990 файлов / 310 МБ, офлайн-флаги проверены, notices в пакете; CDN не отдаёт файлы целиком — собрано без фильмов (карточки эпох); отчёт ниже |
| Ч-05 | Этап 2, мост packaged-app | «Читай plan.md. Делай пункт Ч-05: мост `window.legatumHarmony` и `inPackagedApp()`, фильмы из локального `cinematics/`.» | закрыто 2026-12-26: мост + `openExternal` + локальные фильмы подтверждены юнит-тестами и Playwright-прогоном `dist` с подставленным мостом; прогон внутри HAP — Ч-06 |
| Ч-И | Значок и имя приложения | «Читай plan.md. Делай пункт Ч-И: значок форка из фирменного значка Legatum (`app/public/icon-512.png`, `favicon.svg`) вместо шаблонного DevEco; метка `Legatum`.» | закрыто 2026-12-26: layered-иконка из фирменного знака собрана, установлена, проверена скриншотом лаунчера; см. «Значок приложения» в этапе 1 |
| Ч-06 | Этап 2, прогон на машине сборки | «Читай plan.md. Делай пункт Ч-06: соло, автосейв, Continue и Multiplayer внутри HAP на машине сборки.» | закрыт 2026-12-26 (завершён после Ч-16): сборка/установка/титул — PASS; LOADING-провал починен Ч-16; пункты 4–9 подтверждены прогоном на QXS-W00 — ходы до хода 3, автосейв, Continue, мультиплеер отказан, сеть чистая; отчёт ниже |
| Ч-16 | Ускорение загрузки партии в HAP | «Читай plan.md. Делай пункт Ч-16: найти и убрать причину многоминутной загрузки соло-партии в HAP (экран LOADING >9.5 мин на QXS-W00), с замером до/после.» | закрыто 2026-12-26: причина — `onlineImageAccess(false)` в `Index.ets` (арт местности с перехваченного origin не грузился); фикс — `onlineImageAccess(true)`; генерация партии 147 мс, LOADING исчез; отчёт ниже |
| Ч-07 | Этап 3, офлайн-прогон | «Читай plan.md. Делай пункт Ч-07: подписанный HAP на QXS-W00, авиарежим, соло, автосейв, жесты, звук и видео.» | после Ч-03, Ч-06 |
| Ч-Р1 | Замечание игрока: сейв без «загрузок», выход в меню | «Читай plan.md. Делай пункт Ч-Р1: сохранение партии в HAP не должно открывать меню «Загрузки»; в игре нужна кнопка выхода в главное меню и закрытия приложения.» | закрыто на машине сборки 2026-12-26: файловые строки скрыты в HAP, «Сохранить партию» в автосейв, «На титульный экран» с сейвом, «Выход из игры» через мост; отчёт ниже; живой прогон в HAP — Ч-06/Ч-07 |
| Ч-Р2 | Замечание игрока: режим «как приложение» на MatePad Edge | «Читай plan.md. Делай пункт Ч-Р2: определить устройство; на HUAWEI MatePad Edge (QXS-W00) открывать игру в полный экран без системных полос и подстроить интерфейс под экран 3120×2080.» | открыто; замечание игрока 2026-12-26; запусляется сразу после Ч-Р3 (оба держат планшет и `Index.ets`), закрыто 2026-12-26: immersive 3120×2080 без полос, viewport 1643×1095 @ dpr 1.9, устройство через legatumHarmony.device(), ориентация — альбомная; «На весь экран» скрыта в HAP; отчёт и список для Ч-11 в разделе Ч-Р2 |
| Ч-Р3 | Правка игрока: кнопка «Выход из игры» не работает | «Читай plan.md. Делай пункт Ч-Р3: кнопка «Выход из игры» в HAP не закрывает приложение — найти причину по hilog и починить закрытие через мост.» | закрыто 2026-12-26: причина — ArkWeb без обработчика `onConfirm` молча возвращает `false` из `window.confirm`, мост не вызывался; фикс — `.onConfirm` с AlertDialog в `Index.ets`; на QXS-W00 «Выход из игры» закрывает процесс, автосейв переживает закрытие; чеклист в «Замечаниях игрока» |
| Ч-Р4 | Правка игрока: подпись «купить за N монет» вылезает за кнопку | «Читай plan.md. Делай пункт Ч-Р4: в городе, при выборе исследования, покупки юнита или постройки русская подпись цены сильно вылезает за пределы кнопки; вписать её в кнопку на всех экранах.» | закрыто на машине сборки 2026-12-26: причина — `nowrap` у `btn-buy` в колонке 92px (русское «КУПИТЬ» + чип цены шире английского «BUY»); фикс в `CostChip.css`/`CityBorders.css` — цена переносится на вторую строку внутри кнопки; автопрогон `check-ch-r4.mjs` + скриншоты до/после в `release/ch-r4/`; живой прогон на QXS-W00 — за Ч-07/Ч-11; чеклист в «Замечаниях игрока» |
| Ч-Р5 | Правка игрока: кнопка «Выход из игры» на титульном экране | «Читай plan.md. Делай пункт Ч-Р5: на титульном экране в HAP нужна кнопка «Выход из игры», закрывающая приложение; вне HAP не показывать.» | закрыто 2026-12-26: кнопка «Выход из игры» в конце главного меню титула только в HAP (вне HAP и на мобильной раскладке не рендерится), тот же путь выхода, что в меню партии (`harmonyBridge().exit()` + `onConfirm`-диалог в `Index.ets`); на QXS-W00 кнопка видна, «Выйти» в диалоге закрыло процесс (`pidof` пуст), «Продолжить» на месте после перезапуска; тесты в `TitleScreen.test.tsx` — кнопка есть в HAP/нет вне HAP; скриншоты в `release/ch-r5/` |
| Ч-08 | Этап 3, измерения | «Читай plan.md. Делай пункт Ч-08: замеры старта, WASM, хода, памяти, FPS карты, размера HAP, батареи. Записать числа.» | после Ч-07 |
| Ч-09 | Этап 4, мост файлов и версии | «Читай plan.md. Делай пункт Ч-09: Save/Load из файла в ArkWeb, экран версий, `hdc install -r` и сохранность данных.» | после Ч-07 |
| Ч-10 | Этап 6, финал | «Читай plan.md. Делай пункт Ч-10: проверка 6.23, полный `npm test`, сборка `app`, обновить docs/STAGE-6-PLAN.md и docs/RUSSIAN-LOCALIZATION.md (6.24).» | открыто, можно параллельно |
| Ч-11 | Этап 5, планшетный UI | «Читай plan.md. Делай пункт Ч-11: скриншоты на реальном viewport QXS-W00 и правки только по найденным проблемам.» | после Ч-07 |
| Ч-12 | Этап 7, скрипты | «Читай plan.md. Делай пункт Ч-12: `tools/harmonyos/` — sync-upstream, build-hap, install-hdc, test-offline, missing-keys.» | после Ч-07 |
| Ч-13 | Этап 7, CI форка | «Читай plan.md. Делай пункт Ч-13: CI форка — WASM, web-тесты, офлайн-флаги, missing-keys. Секреты подписи не класть.» | после Ч-12 |
| Ч-Б | Один батник: собрать HAP и поставить на планшет | «Читай plan.md. Делай пункт Ч-Б: `build-harmony.bat` — WASM → офлайн dist → rawfile → HAP → hdc install → запуск, с русской диагностикой.» | закрыто 2026-12-26: `build-harmony.bat` + `tools/harmonyos/build-hap.mjs` (логика в Node, батник — обёртка, ключ `/no-install`); полный прогон на QXS-W00 — 378 с: BUILD SUCCESSFUL (37 с), `install bundle successfully`, `start ability successfully`, `OnFirstScreenPaint` 1037 мс, процесс жив (`pidof` 59242); раздел в docs/HARMONYOS-PORTING.md «Сборка и установка HAP одной командой»; закрывает `build-hap`+`install-hdc` из этапа 7 |
| Ч-O | README и описание репозитория на двух языках | «Читай plan.md. Делай пункт Ч-O: README на английском основном, `README.ru.md` на русском, переключатель вверху; честный статус форка; блок поддержки с местом под кошелёк.» | закрыто 2026-12-26: `README.md` переписан на английский, `README.ru.md` — русский, переключатель, лицензия, блок поддержки с заглушкой кошелька; устаревший статус в `docs/README.md` убран; коммита нет |
| Ч-14 | Этап W, хвост Windows-релиза | «Читай plan.md. Делай пункт Ч-14: непроверенное из RELEASE-WINDOWS.md — фильмы из CDN, сборка на чистом ПК, диалоги ошибок.» | по желанию |
| Ч-15 | Этап 8, нативный движок | «Читай plan.md. Делай пункт Ч-15: нативный движок ARM64.» | только при провале WASM |

To-do по этапам — в конце этого файла. Краткий обзор этапов: [docs/ROADMAP.md](docs/ROADMAP.md). Факты репозитория: [docs/AUDIT.md](docs/AUDIT.md).

### Отчёт Ч-01 (2026-12-26): инструменты машины сборки

Подтверждено командами: DevEco Studio 6.1.1.300 (`product-info.json`); SDK `sdk.dir` = `C:/Program Files/Huawei/DevEco Studio/sdk`, `default/openharmony` и `default/hms` — **API 24** (6.1.1.125), `default/harmonyos` отдельного нет; дубликат `C:\deveco-sdk` — тоже API 24; hvigor 6.24.4 (свой Node v18.20.1); hdc 3.2.0d; Node v25.7.0; Python 3.10.11 (в PATH — заглушка WindowsApps, звать по полному пути); rustc/cargo 1.98.1; wasm-pack 0.15.2; Git Bash 5.2.37.

Требует действий пользователя — SDK API 26: API 26 = линейка **DevEco Studio 26.0.0** (SemVer; HarmonyOS 7 beta = API 26). Установить без пользователя нельзя: установщик скачивается с developer.huawei.com под Huawei ID, SDK встроен в студию и доустанавливается через **SDK Manager** в GUI с принятием лицензии. Шаги: (1) войти на developer.huawei.com своим Huawei ID; (2) Download Center → DevEco Studio 26.x для Windows, установить (можно параллельно с 6.1.1); (3) при первом запуске — Settings → SDK Manager, принять лицензию, доустановить HarmonyOS SDK API 26.0.0; (4) проверить `Help → About HarmonyOS SDK` и обновить `harmony/local.properties`, если путь SDK сменится; (5) в `harmony/build-profile.json5` перевести `compatibleSdkVersion`/`targetSdkVersion` на `26.0.0` (это делает Ч-02, не сейчас).

Node 22: не требуется для этапов 1–2. Сборка `app` на Node 25 прошла; падения полного `npm test` — Windows-пути тестов и контентные расхождения после волн русификации, от Node не зависят (разбор — Ч-10). Если Node 22 всё же понадобится — portable-архив в отдельный каталог вне PATH, глобально ничего не менять.

Корневой [ARCHITECTURE.md](ARCHITECTURE.md) описывает движок игры и этим планом не заменяется.

### Отчёт Ч-02 (2026-12-26): подпись probe-HAP и установка на планшет

Причина прошлой ошибки `sign-app`: не материалы подписи, а (1) неверные имена параметров CLI — `hap-sign-tool` принимает только `-keystoreFile` / `-keystorePwd` строчными, а `-keyStoreFile` даёт `11011005 Param is not trusted` (им же отвечало и `-h`); (2) у ключа `legatum-debug` в локальном наборе `C:\Users\reper\.ohos\legatum-harmony\OpenHarmony.p12` собственный пароль, отличный от пароля кейстора, — он нигде не записан, поэтому этим ключом подписать нельзя. Локальный OpenHarmony-PKI профиль сам по себе корректен (`bundle-name com.zabovsky.legatum`, UDID планшета совпадает) и оставлен как запасной.

Рабочий путь: в `C:\Users\reper\.ohos\config\` нашёлся AGC debug-набор для `com.zabovsky.legatum` (выпущен под Huawei ID, UDID планшета в профиле) — автоподпись DevEco Studio записала `signingConfigs` с шифрованными паролями прямо в `harmony/build-profile.json5` (рабочая копия, не коммит). Сборка: `hvigorw assembleHap --mode module -p product=default -p buildMode=debug --no-daemon` → `BUILD SUCCESSFUL in 15 s`, `entry-default-signed.hap` (176 КиБ). Установка: `hdc install -r …` → `install bundle successfully`. Запуск: `hdc shell aa start -b com.zabovsky.legatum -a EntryAbility` → `start ability successfully`; hilog: `OnFirstScreenPaint` (579 ms), `WebDelegate::OnFirstMeaningfulPaint`, ядро ArkWeb рисует кадры. Ошибка `9568320 no signature file` больше не воспроизводится.

Открытое: DevEco/SDK на машине ещё API 24 (`compatibleSdkVersion` 6.1.1(24)) — работает, но до линейки 26 нужен DevEco Studio 26.0.0 (действия пользователя, см. отчёт Ч-01). Секреты: `signingConfigs` в отслеживаемом файле — при любом коммите сначала убрать их из индекса/файла.

### Отчёт Ч-03 (2026-12-26): capability probe на планшете

Прогон: дополнен `probe.js` (построчные `PROBE <имя> PASS|FAIL` в hilog через консоль ArkWeb и `javaScriptProxy`-мост, проверки `SharedArrayBuffer`/`OffscreenCanvas`, свежий IndexedDB-токен на каждый запуск), пересобран `hvigorw assembleHap` (BUILD SUCCESSFUL, 14 s), `hdc install -r` → `install bundle successfully`, `aa start` → старт. Итог 11/12 PASS — таблица и точные строки hilog в [docs/HARMONYOS-PORTING.md](docs/HARMONYOS-PORTING.md), раздел 2026-12-26. Ключевые факты: WASM PASS (`add(2,40)=42`, mime `application/wasm`), module Worker PASS, IndexedDB переживает kill (токен `t1798280911382` прочитан после `aa force-stop` + перезапуска), чужой host перехвачен до сети, viewport 1101×697 @ dpr 1.9, ArkWeb `7.0.0.117` / Chromium M144, `OffscreenCanvas` PASS, `SharedArrayBuffer` FAIL (`typeof=undefined`, `crossOriginIsolated=false`). `ohos.permission.INTERNET` не нужен (`permissions: []` в `bm dump`). Командные заметки: `aa force-stop` на этой прошивке без `-b`; `hdc install` требует путь без смешанных разделителей (звать из `harmony/` относительным путём). Секреты и UDID в документы не записывались; `.snap`-файлы Ч-01 не тронуты; коммит не делался.

### Значок приложения (Ч-И, 2026-12-26)

Шаблонные зелёные человечки DevEco заменены на layered-иконку из фирменного знака Legatum (`app/public/favicon.svg` / `icon-512.png`: тёмная Λ `#2b2419` + красная четырёхлучевая звезда `#9a3322` на пергаменте `#f2ead8`). Сделано:

- Генератор `tools/harmonyos/make-icons.mjs` (Node + `sharp` из `app/node_modules`; сборка HAP от него не зависит — PNG лежат в дереве). Перегенерация после upstream sync: `node tools/harmonyos/make-icons.mjs`. Каталог `tools/harmonyos/` создан.
- `harmony/AppScope/resources/base/media/` и та же тройка в `harmony/entry/src/main/resources/base/media/`: `background.png` 1024×1024 (сплошной пергамент, без прозрачности), `foreground.png` 1024×1024 (кольцо + Λ + звезда, знак в центральной зоне ~2/3, ничего не режется круглой маской), `startIcon.png` 144×144 (непрозрачный, для стартового окна). Размеры взяты с шаблона, лежавшего в дереве.
- Метки: `app_name` и `EntryAbility_label` в `string.json` — теперь `Legatum` (было `Legatum Probe`).
- Сборка `hvigorw assembleHap --mode module -p product=default -p buildMode=debug --no-daemon` → `BUILD SUCCESSFUL in 18 s`. Установка `hdc install -r` → `install bundle successfully`.
- Подтверждение на устройстве: скриншот домашнего экрана QXS-W00 — `harmony/homescreen.jpeg` (после замены метки — `harmony/home4.jpeg`: иконка и подпись «Legatum» на месте, кроп крупным планом `.icon-ondevice.png`). Знак читается в лаунчере и в доке, маской не обрезан, ореолов нет. Нюанс: при overlay-установке (`install -r`) лаунчер обновляет иконку, но кэширует старую подпись ярлыка; метка обновилась только после `bm uninstall` + повторной установки (партия на планшете одна, данных нет).

### Отчёт Ч-04 (2026-12-26): офлайн-бандл в rawfile, фильмы, notices

Команда одна: `node tools/harmonyos/build-dist.mjs` (Windows, без bash) — шаги: проверка инструментов → wasm-pack (`crates/wasm` → `app/src/wasm-pkg`) → npm ci (пропущен, node_modules есть) → `third-party-licenses.mjs` → `vite build` офлайн (`LEGATUM_WEBP=1`, `VITE_LEGATUM_PACKAGED=1`, relay/games/accounts не заданы — тот же приём, что `tools/release/windows/build.mjs`; build id = commit + хеш dirty-диффа, как в `scripts/build-web.sh`) → `check-dist-refs` (2410 ссылок сходятся) → `app-config.json`/`versions.json` с пустыми URL → шаг фильмов → notices → копирование `app/dist` → `harmony/entry/src/main/resources/rawfile/web/` → проверка офлайн-флагов (шаг 11). Затрачено 353 с.

- rawfile/web: **1990 файлов, 310 МБ** (фильмов нет; с фильмами было бы ~570 МБ). `check-dist-refs`: все ссылки сходятся.
- Фильмы: probe первого ролика CDN дал HTTP 200, но `bundle-films` оборвался на первом же файле (`terminated`) — CDN с машины сборки отвечает, но файлы целиком не отдаёт (та же картина, что в RELEASE-WINDOWS.md). Запасной путь принят как факт: бандл без фильмов, игра показывает карточки эпох; `LEGATUM_NO_FILMS=1` — явный пропуск. Повторять при живом CDN.
- Офлайн-проверка (шаг 11, заготовка `test-offline` этапа 7): в текстовых файлах бандла нет `relay.playlegatum.com`, `wss://relay…`, `games.playlegatum.com`, `accounts.playlegatum.com`. В бандле остаётся манифест фильмов с CDN-URL — ожидаемо (`filmManifest.ts`), без локальных файлов фильм ведёт на карточки.
- Маппинг URL→файл: перехватчик `Index.ets` берёт путь URL после origin как относительный путь в rawfile (вложенные пути и пути с расширением работают, `..`/`\` запрещены, чужой host → 404). Vite собирает с `base: './'`, поэтому весь бандл работает под префиксом `/web/` без правок сборки. START_URL переведён на `https://legatum.local/web/index.html` (файлы probe в корне rawfile сохранены); `harmony/entry/src/main/resources/rawfile/web/` добавлен в `.gitignore`.
- Notices: в `rawfile/web/` лежат `LICENSE`, `LICENSE-ART`, `THIRD_PARTY_NOTICES.md`, `THIRD_PARTY_LICENSES.txt` (текст OFL шрифтов Cormorant/Libre Franklin внутри — шаг 9 это проверяет), `audio/CREDITS.md` и `audio/licenses/` (CC-BY/CC0 тексты). Откуда их покажет игра — решает Ч-09.
- Риски: (1) ~2000 файлов через `onInterceptRequest`/`getRawFileContentSync` — производительность не мерялась, замер в Ч-06/Ч-08; решение при провале — `WebSchemeHandler`, оболочку пока не переписывал. (2) HAP с фильмами был бы ~570+ МБ в rawfile — при живом CDN решить, паковать ли всё. (3) Старт теперь `/web/index.html` — Ч-05 должен учесть префикс в мосте.
- Не делал: `hvigorw assembleHap` (Ч-06 после Ч-05), правки `app/src/platform/app.ts` (Ч-05), коммит (по правилам). `harmony/build-profile.json5` не цитировался.

### Отчёт Ч-05 (2026-12-26): мост packaged-app и локальные фильмы

Мост узкий, имя зафиксировано `window.legatumHarmony` (по образцу `legatumDesktop`). Страница: `app/src/platform/app.ts` — `harmonyBridge()` / `inHarmonyApp()`, `inPackagedApp()` истинно при мосте (и при `VITE_LEGATUM_PACKAGED=1`, так что бандл Ч-04 упакован правильно независимо от моста). `app/src/platform/externalLinks.ts` (новый) — capture-listener на клики по внешним `http(s)`-ссылкам: URL уходит в `legatumHarmony.openExternal`, WebView с `legatum.local` не уходит; если моста нет — клик просто отклоняется, без сетевого запроса. Установка — в `main.tsx` рядом с `installPhoneClass()`. Голосовой ввод (live feedback) в HAP отключён так же, как на desktop (`liveFeedback.ts`): API в Chromium есть, сервис дал бы сетевой вызов. Фильмы: отдельного кода не потребовалось — `filmManifest.ts` при `inPackagedApp()` уже отдаёт `BASE_URL/cinematics/<id>/<sha256>.mp4`; мост лишь делает флаг истинным. Multiplayer: с пустым `VITE_LEGATUM_RELAY_URL` (Ч-04) `RELAY_URL=null`, кнопка «Мультиплеер» на титуле неактивна с подписью «В этой версии нет игры по сети» — не виснет, `online().info()` возвращает null; аккаунты и выгрузка партий отказаны так же, на уровне пустых URL сборки.

Оболочка: `harmony/entry/src/main/ets/pages/Index.ets` — второй `javaScriptProxy` с именем `legatumHarmony`, метод один (`openExternal`): принимает только `http(s)` до 2048 символов, открывает системный браузер через `startAbility` (`ohos.want.action.viewData` + `entity.system.browser`); ошибки — в hilog `LegatumProbe`. Русских строк в ArkTS нет. Регистр снимается в `aboutToDisappear`; probe-мост `legatumProbe` не тронут (rawfile-файлы Ч-04/Ч-И не менялись).

Подтверждено командами на машине сборки: `npx tsc --noEmit` чисто; `node tools/l10n/check-missing.mjs` — `9002 keys match`; `npx vitest run` по `platform/app.test.ts`, `platform/externalLinks.test.ts`, `platform/display.test.ts` — 16/16 (новые тесты: мост HAP → `inPackagedApp`+локальные фильмы, отказ голосового ввода, перехват внешних ссылок); офлайн-сборка `LEGATUM_RELAY_URL=none … VITE_LEGATUM_PACKAGED=1 npm run build` прошла. Playwright-прогон собранного `dist` через Edge со подставленным `window.legatumHarmony`: титул на русском, «Мультиплеер» неактивен, внешняя ссылка ушла в мост и страница не навигировалась, соло-партия стартовала (ход 1), ни одного запроса мимо локального origin, ошибок страницы нет. Это **не** замена прогона внутри HAP: реальный мост `javaScriptProxy`, локальные фильмы и автосейв/Continue — Ч-06 (в бандле Ч-04 фильмов нет, так что на планшете фильм ведёт на карточки, а не в видео).

Изменённые файлы: `app/src/platform/app.ts`, `app/src/platform/externalLinks.ts` (новый), `app/src/platform/externalLinks.test.ts` (новый), `app/src/platform/app.test.ts`, `app/src/liveFeedback.ts`, `app/src/main.tsx`, `harmony/entry/src/main/ets/pages/Index.ets`. Коммита нет; `.snap`-файлы не тронуты; `signingConfigs` не цитировались.

### Отчёт Ч-06 (2026-12-26; прерван утром, завершён после Ч-16): прогон внутри HAP

Девять пунктов чата: (1) PASS — `hvigorw assembleHap` (DevEco wrapper, `BUILD SUCCESSFUL in 37 s`), `hdc install -r` → `install bundle successfully`, `aa start` → старт; (2) PASS — титул на русском, скриншот; от `aa start` (13:55:28.132) до `WebDelegate::OnFirstMeaningfulPaint` (13:55:30.509) ≈ **2.4 с**, `OnFirstScreenPaint` ≈ 4.3 с; (3) **FAIL** — «ОДИНОЧНАЯ ИГРА» даёт экран LOADING дольше 9.5 минут (прерван пользователем): рендерер ArkWeb (pid 46086) активно считал — utime вырос с ~114 до ~200 с CPU за последние ~6 мин наблюдения, прогресс-бар почти не двигался; `rawfile miss` / `blocked foreign url` в hilog отсутствуют, сеть не трогалась; (4)–(6) не подтверждены — заблокированы пунктом 3 (ходы, автосейв, Continue); (7) частично — на титуле HAP «МУЛЬТИПЛЕЕР» затемнён с подписью «В этой версии нет игры по сети» (скриншот; клик в пункте не проверялся — до него не дошли); (8) частично — за наблюдение ни одного `rawfile miss`/`blocked`, сетевых ошибок нет, но полной проверки без старта партии не выходит; (9) список визуальных проблем ниже.

Правки на планшете ради прогона: HAP пересобран с текущим rawfile/web (1990 файлов, Ч-04) и мостом Ч-05; код страницы и оболочки не менялся. Диагностика: `Index.ets` консоль страницы в hilog не пересылает (только probe-мост) — для Ч-16 стоит добавить `onConsoleMessage` → hilog, чтобы видеть ошибки JS в живом HAP.

Визуальные замечания для этапа 5 (Ч-11): совет на экране LOADING — английский («Reaching the VP target is only the start: …»); приложение открывается плавающим окном поверх рабочего стола, не в полный экран (закрыто замечанием Ч-Р2); окно в оконном режиме сжало игровой viewport до ~1300×800 физ. px — титул и меню читаются, про карту/панели данных нет (партия не стартовала). Прогресс-бар LOADING визуально почти неподвижен — в Ч-16 оценить, показывает ли он реальный прогресс.

Коммита нет; `uninstall` не делался; UDID и секреты не записывались; скриншоты — вне git (`%TEMP%/ch06/`).

Завершение 2026-12-26 после фикса Ч-16 (все прогоны на QXS-W00, скриншоты в игнорируемом `release/`): пункт 3 перестал воспроизводиться (экран настройки открывается сразу после «ОДИНОЧНАЯ ИГРА», генерация 147 мс); (4) PASS — «Начать партию» (6 империй) → карта, ход игрока и ходы ИИ до хода 3 (3794 до н.э.), город Bern, панели на русском; (5) PASS — автосейв пережил `aa force-stop`; (6) PASS — перезапуск открыл ту же партию (ход 3, Bern, The Reserve 62/5000); (7) PASS — «МУЛЬТИПЛЕЕР» затемнён с подписью «В этой версии нет игры по сети» (как в Ч-06 утром); (8) PASS — за всю сессию `blocked foreign url` = 0, единственный `rawfile miss` — фильм открытия (`cinematics/opening/…mp4`, фильмов в бандле нет — ожидаемо, карточка эпохи); (9) визуальные замечания выше — за Ч-11. Диагностика Ч-16 (`console` → hilog через `onConsole`, метки `[CH16]`) осталась в оболочке и бандле — пригодится Ч-08.

### Отчёт Ч-Р1 (2026-12-26): сейв без «Загрузок», выход в меню и закрытие приложения

Сценарий «Загрузок» найден по коду: автосейв всегда писал тихо в IndexedDB `legatum-autosave-v1` и ничего не скачивал; системное меню «Загрузки» открывала только явная кнопка «Сохранить в файл» (`platform/files.ts`: share при отказе падает в `<a download>` с blob-URL — в ArkWeb это системная закачка поверх игры). Правки: в HAP (`inHarmonyApp()`) меню партии прячет «Сохранить в файл»/«Загрузить из файла» (файловый мост — этап 4, Ч-09) и показывает «Сохранить партию» — немедленная запись автосейва через новый `store.ts::saveNow()`; то же в телефонном `MenuSheet` (строка «Загрузить из файла» скрыта) и в уведомлениях о неудачном автосейве (`SaveNotice.tsx`, `Notices.tsx` — без кнопки скачивания). Строка «На титульный экран» (была и раньше в меню-гамбургере TopBar — игрок её не нашёл) теперь сперва пишет автосейв. Новая строка «Выход из игры» — только в HAP: подтверждение, затем `legatumHarmony.exit()` → `terminateSelf()`; в `Index.ets` добавлен только метод `exit` + `methodList` (правка поверх версии с `onConsoleMessage` от Ч-16, её загрузочная логика не тронута). Строки: `ui.menu.saveGame` / `ui.menu.exitApp` / `ui.menu.exitAppConfirm` в `l10n/en` и `l10n/ru`.

Подтверждено командами на машине сборки: `npx tsc --noEmit` чисто; `check-missing` — `9005 keys match`; `npx vitest run` по `GameMenu.*`, `GameMenu.harmony.test.tsx` (новый, 4 теста: в HAP без файловых строк, в браузере без «Выхода», confirm → `exit()`, выход на титул), `platform/app.test.ts`, `files.test.ts`, `menuRows.test.ts` — 49/49; `npm run build` прошёл. Playwright-прогон `app/dist` в Edge с подставленным `window.legatumHarmony` (`node tools/harmonyos/check-ch-r1.mjs`, новый): новая партия → «Сохранить партию» пишет автосейв ход 1 в IndexedDB → «На титульный экран» → «Вернуться» открывает партию → «Выход из игры» спросил подтверждение и вызвал `exit()`; ни одного события download, ни одного `openExternal`, ошибок страницы нет. Изменённые файлы: `app/src/store.ts`, `app/src/platform/app.ts`, `app/src/ui/GameMenu.tsx`, `app/src/ui/GameMenu.harmony.test.tsx` (новый), `app/src/ui/SaveNotice.tsx`, `app/src/mobile/sheets/MenuSheet.tsx`, `app/src/mobile/shell/Notices.tsx`, `harmony/entry/src/main/ets/pages/Index.ets`, `l10n/en/ui.json`, `l10n/ru/ui.json`, `tools/harmonyos/check-ch-r1.mjs` (новый). Не делалось: живой прогон на QXS-W00 (планшет занят Ч-16) — передано Ч-06/Ч-07; явный экспорт сейва на устройство — Ч-09. Коммита нет; `.snap`-файлы, `harmony/build-profile.json5` и мусорные файлы не тронуты.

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
- 2026-12-25–26: сделан промежуточный релиз для Windows (этап W) до продолжения портирования HAP.
- 2026-12-26: этот чат — план. Под каждый пункт очереди запускается новый чат; `plan.md` — единственный источник статуса.

## Фактическое состояние

Пометки те же, что в [docs/AUDIT.md](docs/AUDIT.md): **подтверждено**, **предположение**, **требует проверки**. Сверка 2026-12-24 после `git fetch origin`, `git fetch upstream` и `git ls-remote`.

**подтверждено:**

- Локальный checkout `g:\Prodjekt\legatum-on-HarmonyOS` сейчас на ветке `harmonyos`, база `e80b3f096460d15b094448a5026175e255296845` (1707 коммитов). Fast-forward `master` с `5199a511` выполнен 2026-12-24 по решению пользователя.
- `origin` = `Zabovsky/legatum-on-HarmonyOS`, `upstream` = `samcorcos/legatum`.
- Live `origin/master` на GitHub пока `5199a511e547e1db2d031b4e418a16736412f7fe`: локальный `master` впереди `origin/master` на 6 коммитов. Пуш не делался.
- Live `upstream/master` = тот же SHA, что локальный HEAD. Подробности: [docs/UPSTREAM-COMPARISON.md](docs/UPSTREAM-COMPARISON.md).
- `RULES_VERSION` и `saveVersion` на текущем HEAD равны 166.
- `git fetch` в этой сверке прошёл. В первой сессии аудита fetch зависал; стабильность на длинной дистанции **требует проверки**.
- В рабочей копии есть каталог `harmony/` с probe-оболочкой ArkWeb. 2026-12-26 (Ч-02): собран и подписан `entry-default-signed.hap`, пакет установлен на планшет и запускается (оболочка открывается; capability probe ещё не гонялся). Игровой стек репозитория по-прежнему полный upstream: Rust, WASM, React UI, Capacitor iPhone, Electron desktop.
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
- На машине: DevEco Studio **6.1.1.300** / SDK API 24 (6.1.1.125, openharmony + hms; дубликат `C:\deveco-sdk` тоже API 24), hvigor 6.24.4, hdc 3.2.0d, Node системный v25.7.0 (у hvigor свой v18.20.1), Python 3.10.11 (в PATH — заглушка WindowsApps), rustc/cargo 1.98.1, wasm-pack 0.15.2, Git Bash 5.2.37 (сверка Ч-01 2026-12-26). Планшет уже на API 26; набор **нужно обновить** до линейки 26 (DevEco Studio 26.0.0 — загрузка под Huawei ID + лицензия в SDK Manager). Сборка HAP не запускалась.

## Автономность

Для соло уже почти всё локально, если собрать как установленное приложение:

- шрифты: `@fontsource`, не CDN;
- обязательны: файлы игры, WASM, IndexedDB;
- необязательны: relay, games upload, accounts, cinematic CDN на сайте, `versions.json` (падает в `null`);
- service worker нет.

Офлайн-сборка HarmonyOS выключает upload/accounts/relay. Подробности: [docs/OFFLINE-MODE.md](docs/OFFLINE-MODE.md).

## Русификация

Своя тонкая i18n уже в дереве: каталоги `l10n/en` и `l10n/ru`, runtime `t()`, `html lang="ru"` по умолчанию, кириллические и latin-ext subset тех же OFL-шрифтов, `Intl.PluralRules('ru')`, числа через `app/src/l10n/numbers.ts`. Движок остаётся на английских ключах; переводится слой UI. После каждого upstream sync — проверка пропущенных ключей.

Сделаны display-имена, переключатель языка и все текстовые контуры частей 6.1–6.24: титул, хром партии, город, юнит, исследование, отказы, дипломатия, карта, карточки, Guide, advisor, листы народов, отчёт по категориям, моменты, конец партии. Осталась проверка 6.23. Этап 6. Первый HAP от русского UI как критерия готовности не зависит, но с 2026-12-24 русификация идёт до продолжения портирования HAP. Имена городов остаются как в движке. В Settings — переключатель языка. Подробности: [docs/RUSSIAN-LOCALIZATION.md](docs/RUSSIAN-LOCALIZATION.md).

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
W. Промежуточный релиз для Windows (сделан, не был в исходном плане).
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
- [ ] Обновить DevEco Studio и SDK до линейки, которая умеет `compileSdkVersion` 26.0.0. Сверка Ч-01 2026-12-26: стоит DevEco Studio **6.1.1.300**, SDK в `sdk/default/{openharmony,hms}` — **только API 24** (6.1.1.125, `oh-uni-package.json` / `uni-package.json`); дубликат в `C:\deveco-sdk` — тоже API 24. API 26 — линейка **DevEco Studio 26.0.0** (Huawei перешла на SemVer; HarmonyOS 7 beta = API 26). SDK встроен в DevEco и ставится через SDK Manager: нужна загрузка установщика с developer.huawei.com **под Huawei ID** и принятие лицензии в GUI. Без логина и лицензии не ставится — действия за пользователем, см. отчёт Ч-01
- [x] Поставить `wasm-pack`: на машине `wasm-pack 0.15.2` (сверка 2026-12-26). Windows-релиз собрал им движок
- [ ] Выровнять Node на 22, как `.nvmrc`. Ч-01 2026-12-26: факты — системный Node **v25.7.0**; у hvigor свой v18.20.1 (сборке HAP не мешает); в `release/windows/Legatum/runtime/node.exe` теперь тоже **v25.7.0** (запись про 22.16 устарела — свежая сборка релиза положила туда свой Node). Проверка на Node 25: `npm run build` в `app` прошёл; полный `npm test` — 270 упавших тестов, но все три класса падений от версии Node не зависят: (1) тесты, строящие путь через `new URL(...).pathname` (`unitArt.alpha.test.ts` и др.) — ломаются на любом Node в Windows (`G:\G:\…`), (2) контентные расхождения английских строк после волн русификации (например `barbarians.test.ts`: `cleared a barbarian camp at this tile:  (+50 Food)` с двойным пробелом против старой регулярки) — это работа Ч-10/6.23, (3) возможно несвежий `wasm-pkg`. Предложение: ничего глобально не менять; если Node 22 понадобится — поставить portable-архив node 22 LTS в отдельный каталог (например `tools/node22/`, вне PATH) и звать по полному пути, либо nvm-windows. Не блокирует этапы 1–2 HAP. Решение за пользователем
- [x] Подтвердить рабочий Python 3, если скрипты репозитория его требуют. Ч-01 2026-12-26: рабочий `Python 3.10.11` подтверждён (`C:\Users\reper\AppData\Local\Programs\Python\Python310\python.exe --version`). Сами build/release-скрипты репозитория (`tools/release/*.mjs`, `scripts/`) — на Node; Python нужен только `tools/gates/*.py` и CI (`python3` в GitHub Actions, там свой интерпретатор). В Git Bash `python`/`python3` из PATH — заглушка WindowsApps (`python --version` печатает `Python` без версии, exit 49); если понадобится локально, звать по полному пути или исключить WindowsApps из PATH — глобально ничего не менялось
- [x] Проверить Git Bash: `C:\Program Files\Git\bin\bash.exe` отвечает, GNU bash 5.2.37. Прогон `app-dist.sh` этим bash ещё не делался
- [x] Выбрать постоянный `bundleName` один раз до первой установки: `com.zabovsky.legatum` (`harmony/AppScope/app.json5`)
- [x] Режим разработчика и USB-отладка: `hdc list targets` видит устройство (2026-12-24)
- [x] Снять UDID в профиль подписи; хранить UDID вне git. Локальный debug-профиль лежит вне репозитория; UDID в документы не записан
- [x] Подготовить debug-подпись и профиль с UDID; `.p12` / `.p7b` / пароли не коммитить. 2026-12-26 (Ч-02): рабочий материал — AGC debug-набор для `com.zabovsky.legatum` с UDID планшета, выпущен под Huawei ID через автоподпись DevEco Studio (файлы в `C:\Users\reper\.ohos\config\default_harmony_…`, вне репозитория). Прошлый локальный OpenHarmony-PKI набор (`.ohos\legatum-harmony`) остаётся запасным: профиль корректен, но у ключа `legatum-debug` свой пароль, а CLI `sign-app` падал из-за неверных имён параметров (`-keyStoreFile` вместо `-keystoreFile` — даёт `11011005 Param is not trusted`) и незнания пароля ключа. `signingConfigs`, которые DevEco вписал в `harmony/build-profile.json5`, в git не коммитить

Каркас:

- [x] Создать ветку `harmonyos` (документы и оболочка живут здесь, не на зеркале `master`)
- [x] Создать `harmony/`: Stage model, модуль `entry`, одна Ability с компонентом `Web`
- [x] Зафиксировать origin `https://legatum.local/` и больше его не менять
- [x] Отдавать файлы из rawfile через `onInterceptRequest` (или сразу `WebSchemeHandler`, если цельный ответ не потянет крупные файлы). В исходниках есть; на устройстве не проверялось
- [x] Выставить MIME: `.html`, `.js`/`.mjs`, `.css`, `.wasm` → `application/wasm`, `.json`, изображения, шрифты. В исходниках есть
- [x] Чужой host → 404, не `return null`. В исходниках перехватчик отвечает 404
- [x] Включить `javaScriptAccess(true)`, `domStorageAccess(true)`
- [x] Не вызывать `enableAdvancedSecurityMode` с `disableWebAssembly: true`. В `harmony/` такого вызова нет
- [x] Собрать и подписать probe-HAP (`hvigorw assembleHap` или актуальный аналог). 2026-12-26 (Ч-02): `hvigorw assembleHap --mode module -p product=default -p buildMode=debug --no-daemon` прошёл (`BUILD SUCCESSFUL`, задача `SignHap` выполнена), получен `harmony/entry/build/default/outputs/default/entry-default-signed.hap`
- [x] Поставить probe через `hdc install`. 2026-12-26 (Ч-02): `hdc install -r entry-default-signed.hap` → `install bundle successfully`; `hdc shell aa start -b com.zabovsky.legatum -a EntryAbility` → `start ability successfully`; hilog показывает отрисовку ArkWeb (`OnFirstScreenPaint`, FMP 579 ms). Полный capability probe — Ч-03

Probe, каждый пункт отдельно pass/fail (прогон Ч-03 2026-12-26 на QXS-W00, вывод в hilog `LegatumProbe`; таблица с деталями — [docs/HARMONYOS-PORTING.md](docs/HARMONYOS-PORTING.md), раздел 2026-12-26):

- [x] Страница `https://legatum.local/index.html` открывается из rawfile — `PROBE page PASS`
- [x] JavaScript исполняется — `PROBE javascript PASS`
- [x] Module Worker стартует — `PROBE moduleWorker PASS {"ok":true,"worker":"module"}`
- [x] `WebAssembly.instantiate` проходит — `PROBE webassembly PASS add(2,40)=42 mime=application/wasm`
- [x] Canvas 2D рисует — `PROBE canvas2d PASS filled 32x32`
- [x] `localStorage` пишет и читает — `PROBE localStorage PASS ok`
- [x] IndexedDB пишет — `PROBE indexedDB.write PASS t1798280911382`
- [x] Запись IndexedDB читается после убийства приложения — `aa force-stop com.zabovsky.legatum`, `pidof` пуст, перезапуск: `PROBE indexedDB.readAfterKill PASS found token t1798280911382`
- [x] Запрос на чужой host не уходит в сеть — hilog `blocked foreign url https://example.com/`, fetch получил отказ, сеть не задействована
- [x] Зафиксировать CSS viewport и `devicePixelRatio` в ArkWeb — 1101×697, dpr 1.899999976158142
- [x] Проверить, нужен ли `ohos.permission.INTERNET`, если все файлы локальные — НЕ нужен: в `module.json5` нет `requestPermissions`, `bm dump` даёт `permissions: []`, всё probe-функциональное работает без него; чужой host перехватывается до сети
- [x] Ядро ArkWeb и спец-API — UA `…Chrome/144.0.0.0 … ArkWeb/7.0.0.117` (M144); `WebAssembly` PASS, **`SharedArrayBuffer` FAIL (`typeof=undefined`, `crossOriginIsolated=false`)** — многопоточный WASM недоступен, для однопоточного Legatum WASM не блокер; `OffscreenCanvas` PASS

Выход этапа:

- [x] Таблица pass/fail сохранена в документах форка — [docs/HARMONYOS-PORTING.md](docs/HARMONYOS-PORTING.md), раздел 2026-12-26
- [x] При провале WASM или Worker не маскировать: WASM и Worker PASS — вход в этап 8 не открыт; единственный FAIL — `SharedArrayBuffer` (многопоточность), записан как факт

Блокер: SDK 26, debug-подпись, живой планшет.

### Этап 2. Упаковать существующий `app/dist`

Цель: HAP несёт текущую веб-сборку, соло и локальный ИИ. Русификация — этап 6, не работа этапа 2. Если к упаковке этап 6 уже дал русский UI, HAP показывает его. Узкий мост packaged-app нужен уже здесь: без него фильмы уйдут на CDN.

Сборка:

- [x] Собрать WASM (`scripts/build-wasm.sh`). 2026-12-26 (Ч-04): wasm-pack собрал `crates/wasm` → `app/src/wasm-pkg` (шаг 3 `node tools/harmonyos/build-dist.mjs`)
- [x] Собрать автономный `app/dist`: без relay, с пустыми games/accounts. 2026-12-26 (Ч-04): так же, как Windows-релиз (`tools/release/windows/build.mjs`) — `VITE_LEGATUM_RELAY_URL`/`VITE_LEGATUM_GAMES_URL`/`VITE_LEGATUM_ACCOUNTS_URL` не заданы, задан `VITE_LEGATUM_PACKAGED=1`; плюс `app-config.json` и `versions.json` с пустыми URL
- [x] Прогнать `tools/release/bundle-films.mjs` / `tools/release/app-dist.sh` (на Windows — через выбранную оболочку этапа 1). 2026-12-26 (Ч-04): шаг фильмов в `build-dist.mjs`; первый ролик ответил HTTP 200, но загрузка оборвалась (`terminated`) — CDN с этой машины файлы целиком не отдаёт; запасной путь принят как факт: собрано без фильмов, игра идёт на карточках эпох. Повторить при живом CDN
- [x] Проверить бандл: нет live relay URL, нет games/accounts URL. 2026-12-26 (Ч-04): шаг 11 `build-dist.mjs` — в текстовых файлах rawfile/web нет `relay.playlegatum.com`, `games.playlegatum.com`, `accounts.playlegatum.com`; в бандле остаётся только манифест фильмов с CDN-URL (ожидаемо, `filmManifest.ts`); проверка — заготовка `test-offline` этапа 7
- [x] Скопировать `app/dist` в rawfile модуля. 2026-12-26 (Ч-04): `rawfile/web/` — 1990 файлов, 310 МБ (`node tools/harmonyos/build-dist.mjs`); START_URL в `Index.ets` переведён на `https://legatum.local/web/index.html`; `rawfile/web/` в `.gitignore`. Риск снят (Ч-16): ~2000 файлов через `onInterceptRequest` не тормозят — холодный старт ~8 с до полного арта, генерация 147 мс; `WebSchemeHandler` не понадобился. Замер детальный — Ч-08
- [x] Положить в пакет `LICENSE`, `LICENSE-ART`, `THIRD_PARTY_LICENSES.txt`, тексты OFL, `audio/CREDITS.md`. 2026-12-26 (Ч-04): в `rawfile/web/` — LICENSE, LICENSE-ART, THIRD_PARTY_NOTICES.md, THIRD_PARTY_LICENSES.txt (текст OFL шрифтов внутри, шаг 9 проверяет), `audio/CREDITS.md` и `audio/licenses/`; экран показа — Ч-09

Мост и запуск внутри WebView:

- [x] Узкий `window.legatumHarmony` по образцу `legatumDesktop`. 2026-12-26 (Ч-05): имя зафиксировано; страница — `app/src/platform/app.ts` + новый `externalLinks.ts`, оболочка — `javaScriptProxy` в `harmony/entry/src/main/ets/pages/Index.ets` с одним методом `openExternal`; юнит-тесты зелёные
- [x] `inPackagedApp()` истинно в HAP. 2026-12-26 (Ч-05): при мосте и при `VITE_LEGATUM_PACKAGED=1`; подтверждено юнит-тестом и Playwright-прогоном `dist` с подставленным мостом; в живом HAP — Ч-06
- [x] Фильмы читаются из локального `cinematics/…`, не с `cinematics.playlegatum.com`. 2026-12-26 (Ч-05): `filmManifest.ts` при `inPackagedApp()` отдаёт `BASE_URL/cinematics/<id>/<sha256>.mp4`, тест зелёный; в бандле Ч-04 фильмов нет — на планшете фильм ведёт на карточки
- [x] Титульный экран открывается. 2026-12-26 (Ч-06): внутри HAP на QXS-W00 — русский титул, скриншот; от `aa start` до `OnFirstMeaningfulPaint` ~2.4 с
- [x] New Game → соло против ИИ. 2026-12-26 (Ч-16): PASS на QXS-W00 — «ОДИНОЧНАЯ ИГРА» → экран настройки сразу, «Начать партию» → карта; утренний fail (LOADING >9.5 мин) был вызван `onlineImageAccess(false)` в оболочке — см. отчёт Ч-16
- [x] Ход игрока и ход ИИ. 2026-12-26 (Ч-06, после Ч-16): PASS — соло-партия с 6 империями, ходы игрока и ИИ до хода 3 на планшете
- [x] Автосейв пишется в IndexedDB `legatum-autosave-v1`. 2026-12-26 (Ч-06): PASS — автосейв пережил `aa force-stop`
- [x] Continue после перезапуска открывает ту же партию. 2026-12-26 (Ч-06): PASS — после kill+перезапуска открылась та же партия (ход 3)
- [x] Multiplayer скрыт или отказан без ожидания relay. 2026-12-26 (Ч-05): `RELAY_URL=null` → кнопка неактивна с подписью «В этой версии нет игры по сети», подтверждено smoke-прогоном; в живом HAP (Ч-06) кнопка видна затемнённой с той же подписью на титуле — скриншот
- [x] Не вести русификацию как работу этапа 2; если этап 6 уже дал русский UI, упаковать его. 2026-12-26 (Ч-05): собранный `dist` показывает русский титул; `check-missing` — `9002 keys match`. Ч-06: титул в HAP русский; совет на экране LOADING — английский (замечание для Ч-11)

Выход этапа: **достигнут 2026-12-26** — партия стартует и играется внутри HAP (Ч-06 после фикса Ч-16); автосейв и Continue подтверждены. Дальше — этап 3 (Ч-07).

### Ч-16. Ускорение загрузки партии в HAP (закрыто 2026-12-26)

Причина (доказано замером на QXS-W00, не догадкой): `.onlineImageAccess(false)` в `Index.ets`. ArkWeb считает `<img>` с перехваченного `https://legatum.local` «сетевыми» картинками и с `false` **не запрашивает их вовсе** — в hilog не появилось ни одного запроса `web/terrain/*`, при этом js/css/wasm/woff2 через `onInterceptRequest` уходили нормально. Из-за этого `terrainSpritesReady()` (арт местности, который грузится за титулом и на котором держатся все экраны с картой) не завершался никогда: LOADING после «ОДИНОЧНАЯ ИГРА» — это Suspense-фолбэк, ждущий terrain + чанк `LobbyScreen`; WASM и генерация тут ни при чём (`startGame` даже не начинался). На ПК-браузере и эмуляторе origin другой (localhost/http), поэтому там всё «мгновенно» — это и был эффект «на эмуляторе стартует моментально». «Активный CPU» из Ч-06 — фоновая работа рендерера под анимацией LOADING, а не вычисления партии.

Как найдено: `onConsole` → hilog в `Index.ets` (рекомендация отчёта Ч-06) + метки `[CH16]` в `terrainVariant.ts`, `App.tsx`, `store.ts`, `wasmClient.ts`, `wasmWorker.ts`; лог каждого перехваченного пути в `Index.ets`. Диагностика показала: WASM инстанцируется за ~0.2 с, меток terrain нет и запросов картинок нет ноль — дальше только код оболочки.

Фикс: `onlineImageAccess(true)` в `harmony/entry/src/main/ets/pages/Index.ets` (с комментарием; чужой host по-прежнему перехватывается до сети, `blocked foreign url` работает — проверено). `WebSchemeHandler` не понадобился: ~2000 файлов через `onInterceptRequest` скорость не портит (холодный старт ~8 с до полного арта, тёплый 321 мс).

Числа до/после (QXS-W00, логи hilog):

- до: LOADING >9.5 мин, пользователь прерывал; 0 запросов картинок через перехватчик
- после, холодный старт: WASM 229 мс; terrain-арт готов за 8.2 с (ground 0.8 с, library 1.4 с, хвосты ленивых наборов до 8.2 с); титул с живописным фоном
- после: клик «ОДИНОЧНАЯ ИГРА» → экран настройки мгновенно; «Начать партию» → `startGame` 116 мс до клиента, **newGame (генерация карты) 147 мс**, afterLoad 220 мс, автосейв начат на 229 мс, Worker WASM 169 мс
- тёплый рестарт: terrain 321 мс, WASM 377 мс; Continue открыл ту же партию

Архитектурных последствий для этапа 8 нет: WASM в ArkWeb быстрый, нативный движок не нужен. Пункты 4–9 Ч-06 закрыты этим же прогоном (см. отчёт Ч-06). Диагностические метки `[CH16]` и мост `console`→hilog оставлены — пригодятся Ч-07/Ч-08. `WebAssembly.instantiateStreaming` падает на MIME (Chromium warning «Falling back… slower») — WASM всё равно стартует за 0.2 с; заметка для Ч-08, не чинилось. Коммита нет.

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

### Замечания игрока 2026-12-26 (после первого запуска игры на планшете)

Ч-Р1. Сохранение и выход (относится к этапам 2 и 4) — сделано в браузере на машине сборки 2026-12-26; живой прогон в HAP передан Ч-06/Ч-07:

- [x] Сохранение партии в HAP больше не проходит как «загрузка файла»: сценарий найден по коду — только явные кнопки «Сохранить в файл» / «Загрузить из файла» (`platform/files.ts`, `<a download>`/share); автосейв и так пишет тихо в IndexedDB `legatum-autosave-v1`. В HAP (`inHarmonyApp()`) меню партии (`ui/GameMenu.tsx`, `mobile/sheets/MenuSheet.tsx`) прячет обе файловые строки и показывает «Сохранить партию» — запись автосейва сейчас (`store.ts` `saveNow()`); в браузере и других оболочках файловые строки остаются. Уведомление о неудачном автосейве (`ui/SaveNotice.tsx`, `mobile/shell/Notices.tsx`) в HAP без кнопки скачивания. Явный экспорт на устройство — нативный file picker, остаётся на Ч-09 (этап 4)
- [x] Выяснить, какой именно сценарий уходит в загрузку: подтверждено кодом и прогоном (`tools/harmonyos/check-ch-r1.mjs`) — автосейв не скачивает ничего; скачивание давала только кнопка «Сохранить в файл». hilog на устройстве не нужен
- [x] Кнопка «В главное меню» есть: существующая строка меню «На титульный экран» (`ui.menu.exit`, десктоп и телефон) теперь сперва пишет автосейв (`saveNow()`), затем `goto('title')`; на титуле «Продолжить»/«Вернуться» открывает партию. Подтверждено прогоном
- [x] «Выход из игры» закрывает приложение: новая строка меню в HAP (`ui.menu.exitApp`), `window.confirm` с текстом про автосохранение, затем мост `legatumHarmony.exit()` → `terminateSelf()` в `harmony/entry/src/main/ets/pages/Index.ets` (только добавление метода, загрузочная логика Ч-16 не тронута). Вне HAP строка не показывается. Автосейв пишется до подтверждения, закрытие его не теряет
- [x] Строки — через `t()` в `l10n/en` и `l10n/ru` (`ui.menu.saveGame`, `ui.menu.exitApp`, `ui.menu.exitAppConfirm`); `check-missing` — `9005 keys match`
- [x] Прогон в живом HAP на QXS-W00 (Ч-Р3, 2026-12-26, сборка 45e8d73 + Ч-Р3): меню без файловых строк с «Сохранить партию» и «Выход из игры» — скриншоты в игнорируемом `release/ch-r3/`; «Сохранить партию» пишет автосейв без «Загрузок» (PASS, меню закрылось, бандл `45e8d73-121474`); «На титульный экран» → титул с «Вернуться · Швеция · ход 3» (PASS); «Продолжить»/«Вернуться» открывает ту же партию — Bern, ход 3, 3794 до н.э., The Reserve 62/5000 (PASS, и после титула, и после закрытия приложения). Единственная правка Ч-Р3 коснулась оболочки: до её фикса «Выход из игры» не срабатывал именно из-за `window.confirm` (см. Ч-Р3 ниже)

Ч-Р3. Правка игрока: кнопка «Выход из игры» не закрывает приложение — закрыто 2026-12-26:

- Причина (доказана прогоном на QXS-W00, не догадкой): страница вызывает `window.confirm(t('ui.menu.exitAppConfirm'))` перед `legatumHarmony.exit()` (`GameMenu.tsx`, `MenuSheet.tsx`), но ArkWeb без зарегистрированного обработчика `onConfirm` **не показывает** диалог подтверждения и молча возвращает `false`. Доказательство: после клика по «Выход из игры» меню осталось открытым, в hilog нет строки `LegatumProbe: exit` (мост не вызывался), процесс жив (`pidof` 18309), диалога на скриншоте нет; при этом соседняя строка «Сохранить партию» без confirm сработала — клики в меню доходили. Ч-Р1 на машине сборки это не мог увидеть: там браузер показывает системный confirm
- Что изменено: только `harmony/entry/src/main/ets/pages/Index.ets` — добавлен `.onConfirm` на `Web`: показывает системный `AlertDialog` с текстом из страницы (`event.message`, он уже локализован `t()`) и кнопками «Выйти»/«Отмена», завершая ожидающий `confirm()` через `event.result.handleConfirm()`/`handleCancel()`; возврат `true` (диалог обработан оболочкой). Загрузочная логика Ч-16 и мост не тронуты; `app/src` не менялся (0 правок игры), строки l10n не добавлялись (`check-missing` 9005). Нюанс: подписи кнопок диалога — единственные русские литералы в ArkTS, осознанно (сам текст приходит локализованным со страницы)
- [x] «Выход из игры» закрывает приложение: PASS — confirm-диалог виден на скриншоте, клик «Выйти» → hilog `12-26 15:05:27.704 … LegatumProbe: exit` без `exit failed`, `hdc shell pidof com.zabovsky.legatum` после — пусто (`NO-PROCESS`)
- [x] Закрытие не теряет автосейв: PASS — перезапуск после закрытия, «Продолжить» открыл ту же партию (Bern, ход 3, 3794 до н.э., The Reserve 62/5000)
- [x] «Сохранить партию» — PASS (живой прогон, см. Ч-Р1 выше); «На титульный экран» → «Вернуться» — PASS
- [x] Побочное: подтверждённые раньше запреты не нарушены — коммита нет, `uninstall` не делался, `signingConfigs`/UDID не записывались; скриншоты и hilog в игнорируемом `release/ch-r3/`
- [x] Повторный прогон на сборке Ч-Р2 (2026-12-26, свежий бандл + immersive-оболочка): PASS — меню → «Выход из игры» → системный диалог «Выйти/Отмена» (скриншот `release/ch-r2/r2-exit-confirm.jpeg`), «Выйти» → `LegatumProbe: exit`, `pidof` пуст

Ч-Р4. Правка игрока: подпись «купить за N монет» вылезает за кнопку — закрыто на машине сборки 2026-12-26:

- Какие кнопки: единственные кнопки с ценой золота в городе — «КУПИТЬ» (`btn-buy`) в колонке `production-secondary` каждой карточки производства (юниты и постройки, включая отключённые и выбранную покупку), кнопка «Купить клетку» (`CityBorders`), чип цены (`CostChip`). Кнопок с ценой в экране исследования нет (в `TechPanel`/`TechDetail` цена золота — только текст, проверено кодом и скриншотом); мобильные листы (`BuildDetail` и др.) на планшете не показываются — desktop-layout при 1101 CSS px
- Причина (воспроизведена прогоном, не догадкой): `.production-secondary .btn-buy` был `flex-wrap: nowrap` — рассчитан на короткое английское «BUY»; русское «КУПИТЬ» + чип «−N (иконка золота)» не помещались в колонку 92px (`grid-template-columns: minmax(0,1fr) 92px` у `.production-choice`), чип обрезался с обеих сторон (замер: переполнение 3–6px при трёхзначной цене, у четырёхзначной хуже); у отключённой «Купить клетку» текст обрезался слева из-за `white-space: nowrap` базового `.btn`
- Что изменено (только CSS, механика и тексты не тронуты, `crates/*` не тронуты): `app/src/ui/CostChip.css` — в `.production-secondary .btn-buy` перенос разрешён во всех состояниях (обычная, выбранная, отключённая): чип цены падает под «КУПИТЬ» на вторую строку по центру, паддинг сжат до 2px, чипу задан `max-width:100%`, длинная строка остатка казны переносится; `app/src/ui/CityBorders.css` — `.city-borders-button` разрешён перенос (`white-space: normal`) с центрированием. Файлы Ч-Р3 (`Index.ets`, `platform/app.ts`, `GameMenu.tsx`, `MenuSheet.tsx`) не затронуты
- Чем подтверждено: автопрогон `tools/harmonyos/check-ch-r4.mjs` (новый; Edge/Playwright, viewport 1101×697, dpr 1.9, coarse pointer, русский): замер переполнения (`scrollWidth > clientWidth`) по всем кнопкам — до: 5 кнопок «КУПИТЬ» с переполнением; после: 0 (остались 2 переполнения вне темы — «Следующее решение» 22px и «Закончить ход» 2px, отнести к Ч-Р2/Ч-11). Состояния сняты скриншотами «до/после» в игнорируемом `release/ch-r4/`: обычная кнопка, выбранная покупка (✓ −87 · 97 → 10 внутри), ход 24 с трёхзначными ценами, «Купить клетку», английский контроль (`BUY −105` остался в одну строку, переполнений 0)
- Проверки: `npx tsc --noEmit` чисто; `check-missing` — `9005 keys match`; `npx vitest run` по `CityPanel.test.tsx` + `UnitPanel.test.tsx` — 147/147 (CSS-раскладку jsdom не меряет — автотест на переполнение невозможен, замер делает автопрогон); офлайн-сборка `npm run build` (`LEGATUM_RELAY_URL=none`, `VITE_LEGATUM_PACKAGED=1`) прошла. Коммита нет
- [x] Прогон на планшете QXS-W00 в живом HAP (кнопки «КУПИТЬ» юнитов/построек и «Купить клетку» внутри кнопки): подтверждён 2026-12-26 в чате Ч-Р2 на сборке с бандлом 15:43 (скриншоты `release/ch-r2/r2-city-panel.jpeg`, кроп `r2-city-buy-crop.png`) — «КУПИТЬ КЛЕТКУ · ОТ 50» в одну строку целиком; «КУПИТЬ −105» на карточке юнита — цена на второй строке внутри кнопки, за края не выходит (PASS). Новое замечание — визуальная теснота самой карточки юнита в списке покупки (см. список для Ч-11 ниже)

Ч-Р2. Режим «как приложение» на MatePad Edge (относится к этапу 5) — закрыто 2026-12-26, отчёт ниже:

- [x] Определить устройство: оболочка (`EntryAbility.ets`) пишет в hilog факты `deviceInfo` + `display.getDefaultDisplaySync()`; на QXS-W00 снято: `model=QXS-W00 market=HUAWEI MatePad Edge type=tablet sw=QXS-W00 api=26 screen=3120x2080 dpi=304 rot=3`. В страницу факт передаётся мостом: новый метод `legatumHarmony.device()` — один JSON-блоб, читается один раз в `app/src/platform/app.ts::harmonyDevice()` (кэш, null вне HAP); решение — generic-планшет по `deviceType === 'tablet'`, без хардкода модели. Класс `legatum-harmony` на `<html>` ставится в `main.tsx` при `inHarmonyApp()` — точка для HAP-специфичного CSS; сайт и Windows-релиз не тронуты
- [x] Полный экран «как приложение»: `EntryAbility.onWindowStageCreate` → `win.maximize(ENTER_IMMERSIVE)` (FOLLOW_APP_IMMERSIVE_SETTING оставлял заголовок и док), `setWindowLayoutFullScreen(true)`, `setWindowSystemBarEnable([])`, `setPreferredOrientation(LANDSCAPE)` — ориентация зафиксирована альбомной (desktop-layout игра; портрет не даёт ничего, решено не оставлять пересборку окна на каждый переворот). Стартовое окно — то же окно, полос нет. Системный жест «домой» остался доступен. Физический поворот через USB неэмулируем (сенсора нет, `uinput` экран не вращает) — портретный вьюпорт проверяется в браузере за Ч-11
- [x] Замер после полного экрана: CSS viewport **1643×1095 при dpr 1.899999976** (было 1101×697 @ 1.9 — оконный режим). Лог при старте и на каждом resize: `[CH-R2] viewport …` в hilog через `onConsole`. dpr не изменился — физический размер элементов тот же, площадь удвоилась; отдельный масштаб не нужен
- [x] Подстройка под 3120×2080: правок CSS не потребовалось — карта и панели desktop-layout масштабируются сами, титул/карта/город/Настройки/меню проверены скриншотами (ниже). Попутно закрыта жалоба игрока: кнопка «На весь экран» в Настройках (браузерный Fullscreen API) в HAP ломала игру и ничего не делала — `fullscreenSupported()` теперь false при `inHarmonyApp()`, строка в Настройках не показывается (`platform/display.ts`); подтверждено на устройстве — строки нет. Найденные наезды записаны для Ч-11 (список в отчёте)
- [x] Скриншоты «до/после» с устройства — `release/ch-r2/`: `r2-before-title.jpeg` (плавающее окно, полосы на месте), `r2-fullscreen-title.jpeg` (титул 3120×2080 без полос), `r2-game-map.jpeg`, `r2-city-panel.jpeg`, кроп `r2-city-buy-crop.png`, `r2-settings.jpeg` (без «На весь экран»), `r2-exit-confirm.jpeg`, `r2-menu.jpeg`

### Отчёт Ч-Р2 (2026-12-26): полный экран и определение устройства

Оболочка: `harmony/entry/src/main/ets/entryability/EntryAbility.ets` — после `loadContent` берётся главное окно: `maximize(window.MaximizePresentation.ENTER_IMMERSIVE)` (без него окно максимизируется, но с заголовком и доком), `setWindowLayoutFullScreen(true)`, `setWindowSystemBarEnable([])`, `setPreferredOrientation(window.Orientation.LANDSCAPE)`; каждый вызов best-effort с логом отказа. В hilog — одна строка фактов устройства. Мост: `Index.ets::HarmonyBridge` собирает JSON (`productModel/marketName/deviceType/sdkApiVersion/screenWidth/screenHeight/densityDPI`) в `init()`, новый метод `device()` (methodList дополнен), лог `LegatumProbe: device …` подтверждён на устройстве. Страница: `app/src/platform/app.ts` — `HarmonyDeviceInfo`, `harmonyDevice()` с кэшем и отказом на битом JSON; `main.tsx` — класс `legatum-harmony` на `<html>` и лог `[CH-R2] viewport WxH dpr D` на старте и resize. Тесты: `platform/app.test.ts` (+2: device-факты читаются, null/битый JSON вне HAP), `platform/display.test.ts` (+1: в HAP `fullscreenSupported()` false). `npx tsc --noEmit` чисто, `check-missing` 9005, сборка бандла (354 с) и HAP (`BUILD SUCCESSFUL`), установка `hdc install -r` и прогон на QXS-W00 — PASS.

Числа: до — плавающее окно, viewport 1101×697 @ dpr 1.9; после — immersive 3120×2080 физ., viewport **1643×1095** @ dpr 1.899999976. Замер из hilog: `console [CH-R2] viewport 1643x1095 dpr 1.899999976158142`. WMS-лог подтверждает `MaximizeWithOptions: presentation: 2` и `SetLayoutFullScreenByApiVersion: status 1`.

Живые проверки за этим же прогоном: Ч-Р3 повторно PASS на свежей сборке (меню → «Выход из игры» → системный диалог «Выйти/Отмена» (скриншот) → «Выйти» → `LegatumProbe: exit` в hilog, `pidof` пуст); Ч-Р4 PASS (кнопки с ценой целиком внутри кнопок); Настройки в HAP без строки «На весь экран» (фикс жалобы игрока), диалог Настроек без обрезок.

Осталось для Ч-11 (не закрыто сознательно, точечные CSS-правки следующего прохода):

- В нижнем правом доке хода кнопки «Следующее решение» и «Закончить ход» слипаются без зазора и режутся правым краем экрана (скриншоты карты) — это же переполнение 22px из автопрогона Ч-Р4
- Карточка юнита в списке покупки города: заголовок «Разведчик» и кнопка покупки визуально тесно стоят (кроп `r2-city-buy-crop.png`) — проверить раскладку `.production` ряда на 1643px
- Портретный вьюпорт (1095×1643) не проверен на устройстве (физический поворот через USB неэмулируем) — проверить в браузере/эмуляторе, что desktop-layout не ломается при высоте больше ширины
- Английские строки вне перевода («Keep 5,000 Gold…», «Score ledger», совет на LOADING) — хвост 6.23 (Ч-10), на экране видны

### Этап 6. Русификация

Цель: русский UI форка по умолчанию. Этап идёт сейчас и больше не ждёт играбельный HAP; портирование HAP продолжается после русского UI. Первый играбельный HAP по-прежнему не зависит от русского интерфейса как критерия готовности. Движок и формат сейва остаются на английских ключах. Имена городов на экране остаются как в движке. В Settings — переключатель **Русский** / **English**.

Как продолжить: [docs/STAGE-6-PLAN.md](docs/STAGE-6-PLAN.md). Тексты частей 6.1–6.22 закрыты (последний — K2 `98bd49ec4`). Открыта финальная проверка **6.23** и сверка документов **6.24** — чат Ч-10. С 2026-12-25 остаток этапа шёл волнами по 4–5 маленьких чатов в одном дереве с проверкой на ключевых пунктах К1, К2.

Где остановились 2026-12-25: в дереве display-имена по id, переключатель языка, проход меню, титула, Settings и отказов сейвов и части 6.1–6.3 (коммит `91802aca7`): аккаунт, лобби, настройка партии, оболочка партии, город. `node tools/l10n/check-missing.mjs` дал `2585 keys match`. Сборка `app` прошла. Целевые тесты титула, меню, Settings, сейвов и частей 6.1–6.3 зелёные на английском setup; русские отказы сейва, часы 1 / 2 / 5 / 21 и переключатель языка покрыты отдельно. Каталоги на 2026-12-26: `l10n/ru` — `ui`, `names`, `guide`, `advisor`, `advisorTips`, `advisorWar`, `alarms`, `endgame`, `moments`, `postgame`, `report`, `reportCity`, `reportCombat`, `reportDiplo`, `reportShell`, `factions` (16 файлов, 9002 ключа). Все контуры 6.1–6.22 переведены. Игра на HarmonyOS не запускалась.

Пункты К1 (2026-12-25, `294353d50`) и К2 (`98bd49ec4`): чаты частей оставляли после себя поломки — на К1 исправлены пять незакрытых скобок в `GameReportPage.tsx`, сломанный импорт в `factionSheets.ts`, двойной импорт `t` в `format.ts`, десять неверных обращений `RESOURCE_INFO.*`, три ошибки типов. Вывод для следующих чатов: после каждой волны прогонять сборку и l10n-тесты, а не только `check-missing`.

Известный хвост за пределами частей (английские литералы вне переведённых файлов), закрывать по находкам в Ч-10: `unitOrbs.ts`, «Choose» в `PromotionTray.tsx`, ярлыки коалиции в `rivalWin.ts`, `advisorAim.ts`, строки блица `blitzRuleLines()` в `app/src/score.ts`, `WonderHistory`.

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

Уже закрытые проходы текстов:

- [x] Display-имена юнитов, зданий, технологий, местности и народов читать из каталога по id, не из сырого `RULES`
- [x] Меню, титул, настройки, отказы сейвов; в том же проходе строка языка в Settings

Оставшиеся тексты — отдельными частями. Каждая часть закрывает один игровой контур, свой кусок каталога и `check-missing`. Английский каталог копирует текущие литералы; русский — вычитанный текст. Существующие тесты остаются на `lang=en`. Парсеры английских префиксов движка не переводить.

Хвост титула и хром партии:

- [x] 6.1 Аккаунт, лобби, настройка партии: `AccountDialog`, `AccountPage`, лобби, `GameRoom`, `SoloSetup`, `FactionPicker`, `JoinScreen`
- [x] 6.2 Оболочка партии: `TopBar`, `SeatBar`, `ObserverBar`, `GameScreen`, mobile HUD, `ThisTurnSheet`, «Закончить ход»

Ход партии:

- [x] 6.3 Город: `CityPanel`, `CityPage`, лотки, `cityCards`, обзор городов, покупка клетки
- [x] 6.4 Юнит, плитка, прогноз боя, промоушен, авиация
- [x] 6.5 Исследование: дерево, панель, unlock hover; разбор английского эффекта технологии оставить на английском источнике — `9283a7351`
- [x] 6.6 Отказы приказов: `plainOrderError` и видимые отказы; регулярки движка не трогать — `ae404920a`
- [x] 6.7a Дипломатия; падежи народов обязательны — `ae404920a`
- [x] 6.7b Гонка VP — `ae404920a`
- [x] 6.8 Карта, ресурсы, чудеса; ресурсы в `names.json` — `ae404920a`
- [x] 6.9 Тексты карточек в `data.ts`: `itemCardText`, blurbs, улучшения — `c2fee5af4`, `cc50e18e8`

Guide, advisor, листы народов:

- [x] 6.10 Guide: разделы `start` и `turns` — `cc50e18e8`
- [x] 6.11 Guide: разделы `cities` и `combat` — `6ca2f26b1`
- [x] 6.12 Guide: `victory`, `factions`, `controls`, `credits` и оболочка Guide — `65faf8ce6`, `9f59a750b`
- [x] 6.13 Advisor: шаги первого хода, `advisorModel`, `advisorDiscovery`, хром — `4912761dd`, `f41a70bde`
- [x] 6.14 Advisor: советы войны и обороны — волна 2, пункт К1
- [x] 6.15 Advisor: экономика, цели, договоры, кампании — `advisorTips.json`, K2 `98bd49ec4`
- [x] 6.16 Faction sheets и `FACTION_INFO` — волна 1, пункт К1

Отчёт хода и моменты:

- [x] 6.17 Оболочка отчёта: категории, фильтры, пустые состояния — волна 1, пункт К1
- [x] 6.18 Отчёт: бой, потери, движение — волна 2, пункт К1
- [x] 6.19 Отчёт: города, наука, экономика — `reportCity.json`, K2 `98bd49ec4`
- [x] 6.20 Отчёт: дипломатия, победа, приказы; русская ветка `keepTurns` — `reportDiplo.json`, K2 `98bd49ec4`
- [x] 6.21 Моменты: карточки наград, эпоха, VP, потери; один словарь с отчётом — `moments.json`, K2 `98bd49ec4`
- [x] 6.22 Тревоги и конец партии — `alarms.json` (K1 `294353d50`), `endgame.json` / `postgame.json` (K2 `98bd49ec4`)

На всём этапе не делать:

- Имена городов на экране не переводить и не транслитерировать
- Не переводить `RULES_VERSION`, ключи сейва, id приказов
- Не держать русский текст только в ArkTS-оболочке
- Не принимать машинный перевод без вычитки

Проверка:

- [x] Скрипт missing-keys: `node tools/l10n/check-missing.mjs` — `9002 keys match` (2026-12-26, после K2)
- [x] Склонения на 1 / 2 / 5 / 21 и падеж «с Римом» — unit-тесты `plural.test.ts` зелёные (2026-12-24)
- [x] Переключатель в Settings меняет язык сразу; после перезапуска выбор на месте; `?lang=` перекрывает сохранённый выбор только на этот запуск
- [x] Сейв не содержит язык UI; загрузка не зависит от каталога
- [ ] 6.23 Кириллица на титуле, в городе, в отчёте хода и на карте; имена городов остаются латиницей из движка
- [ ] 6.23 Длинные русские строки не ломают главную кнопку экрана
- [ ] 6.23 Сейв русской сборки открывается английской того же `RULES_VERSION` и наоборот
- [ ] 6.23 Полный `npm test` и сборка `app` после проходов текстов. Ч-01 2026-12-26 прогнал полный `npm test` на Node 25 (Windows): **270 упало / 5495 прошло** (33–34 файла). Классы: (1) тесты с путём через `new URL(...).pathname` — `unitArt.alpha.test.ts`, `wonderArt.alpha.test.ts` и др., ломаются на любом Node в Windows (`G:\G:\…`) — чинить через `fileURLToPath`; (2) английские строки против старых ожиданий тестов после волн русификации (`barbarians.test.ts`: двойной пробел в `cleared a barbarian camp at this tile:  (+50 Food)`); (3) падения `*.wasm.test.ts` на сверке с TypeScript — проверить свежесть `wasm-pkg`. `npm run build` прошёл. Разбор и починка — здесь, в Ч-10
- [ ] 6.23 После каждого upstream sync — повторная проверка missing-keys
- [ ] 6.23 и хвост: в браузере на русском пройти титул, карту, город, отчёт хода, Guide, advisor и конец партии; найденные английские строки отнести к частям и закрыть. Ч-10
- [ ] 6.24 Обновить [docs/STAGE-6-PLAN.md](docs/STAGE-6-PLAN.md) и [docs/RUSSIAN-LOCALIZATION.md](docs/RUSSIAN-LOCALIZATION.md) по этой разбивке, а также строку статуса в `README.md`. Ч-10

Подробности: [docs/RUSSIAN-LOCALIZATION.md](docs/RUSSIAN-LOCALIZATION.md). План работ: [docs/STAGE-6-PLAN.md](docs/STAGE-6-PLAN.md).

### Этап W. Промежуточный релиз для Windows

Цель: портативная сборка для Windows 10/11 x64 — папка, локальный сервер `127.0.0.1:48612`, окно Edge в режиме приложения. Сделан 2026-12-25–26 вне исходного плана. Описание: [RELEASE-WINDOWS.md](RELEASE-WINDOWS.md). Коммиты `c036ec0d0`, `703c7f79b`, `b5427cca7`, `ac63425c3`.

Сделано:

- [x] `build-release.bat` + `tools/release/windows/build.mjs`: проверка инструментов, WASM, офлайн-флаги, фильмы, папка релиза с `node.exe`. Полный прогон на машине сборки, повторный прогон пересобирает с нуля
- [x] `server.cjs` с `Content-Security-Policy` (`connect-src 'self'`), `Legatum.vbs` / `.cmd` / ярлык
- [x] «На весь экран» в Настройках, выбор помнится в релизе (`app/src/platform/display.ts`)
- [x] Батник сам ставит wasm-pack, wasm-target, Git и Node (через winget)
- [x] `check-release.mjs`: новая партия, три хода, автосейв хода 4, перезапуск и «Продолжить», переключатель языка, все запросы только `127.0.0.1` — `OK` на машине сборки

Ещё открыто (чат Ч-14):

- [ ] Проигрывание упакованных фильмов: с машины сборки CDN `cinematics.playlegatum.com` недоступен, релиз собран без фильмов
- [ ] Сборка на чистом ПК без установленных инструментов
- [ ] Диалоги ошибок: порт занят, браузер не найден
- [ ] Реальный сенсорный экран (проверялась только эмуляция касаний)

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
4. [x] Capability probe на реальном планшете. 2026-12-26 (Ч-03): 11/12 PASS на QXS-W00; единственный FAIL — `SharedArrayBuffer` (многопоточный WASM не нужен первому HAP). Таблица — [docs/HARMONYOS-PORTING.md](docs/HARMONYOS-PORTING.md), раздел 2026-12-26
5. [x] CORS / локальная загрузка WASM и Worker. 2026-12-26 (Ч-03): origin `https://legatum.local/` через `onInterceptRequest` — WASM (`application/wasm`) инстанцируется, module Worker стартует, чужой host перехватывается до сети
6. [x] IndexedDB persistence после убийства приложения. 2026-12-26 (Ч-03): токен, записанный до `aa force-stop`, прочитан после перезапуска
7. [x] Подпись HAP и hdc. 2026-12-26 (Ч-02): AGC debug-подпись, `hdc install` и запуск `EntryAbility` подтверждены командами
8. [x] Мост packaged-app и офлайн-флаги. Офлайн-флаги закрыты 2026-12-26 (Ч-04): офлайн-сборка в rawfile/web без relay/games/accounts, проверка шагом 11 `tools/harmonyos/build-dist.mjs`. Мост закрыт 2026-12-26 (Ч-05): `window.legatumHarmony` + `inPackagedApp()`, подтверждено юнит-тестами и Playwright-прогоном `dist`; живой HAP — Ч-06
9. [x] Лицензионные notices в пакете. 2026-12-26 (Ч-04): LICENSE, LICENSE-ART, THIRD_PARTY_NOTICES.md, THIRD_PARTY_LICENSES.txt (с OFL), audio/CREDITS.md и audio/licenses — в rawfile/web (`build-dist.mjs`, шаг 9)

### Вне скоупа первого играбельного HAP

Эти пункты не отмечать как долг этапа 3:

- русский UI как условие готовности этапа 3 (сам этап 6 с 2026-12-24 идёт раньше продолжения портирования HAP)
- онлайн, аккаунты, выгрузка партий
- Secure Shield
- нативный ARM64-движок (только этап 8)
- магазин AppGallery и самообновление HAP
- публикация и раздача третьим лицам
- игровые миграции сейвов
