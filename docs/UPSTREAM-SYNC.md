# Синхронизация с upstream

Статус на 2026-12-24: локальная ветка `harmonyos` есть, `harmonyos-sync/*` нет. Скриптов `tools/harmonyos/` нет. Каталог `harmony/` входит в коммит ветки `harmonyos`. Игра на HarmonyOS не запускалась. Текущее расхождение с `samcorcos/legatum` — [UPSTREAM-COMPARISON.md](UPSTREAM-COMPARISON.md). Факты checkout — [AUDIT.md](AUDIT.md).

Пометки:

- **подтверждено** — проверено в этом аудите по файлам, git или локальным командам;
- **предположение** — вывод из документации или аналогии, на устройстве не проверялся;
- **требует проверки** — нельзя считать фактом до измерения или прогона.

Связанные документы: [HARMONYOS-PORTING.md](HARMONYOS-PORTING.md), [OFFLINE-MODE.md](OFFLINE-MODE.md), [SAVES-COMPATIBILITY.md](SAVES-COMPATIBILITY.md), [BUILD-AND-TESTING.md](BUILD-AND-TESTING.md), [RUSSIAN-LOCALIZATION.md](RUSSIAN-LOCALIZATION.md), [ROADMAP.md](ROADMAP.md). Корневой [ARCHITECTURE.md](../ARCHITECTURE.md) описывает движок игры и здесь не заменяется.

## Зачем отдельная модель веток

Форк должен забирать новые правила, ИИ и UI с `samcorcos/legatum` и при этом держать оболочку HarmonyOS, документы форка и узкие правки платформы отдельно от зеркала.

Чужой коммит upstream может:

- поднять `RULES_VERSION` — тогда сейвы предыдущей HarmonyOS-сборки этой новой сборкой не откроются ([SAVES-COMPATIBILITY.md](SAVES-COMPATIBILITY.md));
- изменить дефолты web-сборки так, что HAP снова начнёт ходить в сеть ([OFFLINE-MODE.md](OFFLINE-MODE.md));
- задеть `app/src/platform/app.ts`, `files.ts` или выбор движка в `app/src/wasmClient.ts`;
- добавить строки UI, которые после этапа русификации нужно сверить с каталогом ([RUSSIAN-LOCALIZATION.md](RUSSIAN-LOCALIZATION.md)).

Поэтому upstream сначала попадает на кандидата. В ветку, с которой уже ставится HAP, он входит только после ручной проверки.

Альтернатива «вечные патчи поверх устаревшего снимка» для этого форка не выбрана: игровой код живёт в upstream, форк держит свои деревья и узкий набор правок.

## Текущее состояние git

**подтверждено** 2026-12-24 повторной сверкой (локальный git после `git fetch`, `git ls-remote`, [AUDIT.md](AUDIT.md)):

| Поле | Значение |
| --- | --- |
| Локальная ветка | `master`, единственная |
| Закоммиченный локальный HEAD | `e80b3f096460d15b094448a5026175e255296845` |
| `origin` | `https://github.com/Zabovsky/legatum-on-HarmonyOS.git` |
| `upstream` | `https://github.com/samcorcos/legatum.git` |
| Tracking-refs | `origin/master`, `upstream/master` |
| Live `origin/master` | `5199a511e547e1db2d031b4e418a16736412f7fe` (локальный `master` впереди на 6; пуш не делался) |
| Live `upstream/master` | `e80b3f096460d15b094448a5026175e255296845` |
| Расхождение с upstream | `git rev-list --left-right --count HEAD...upstream/master` → `0 0` |
| Свои игровые коммиты на `master` | нет (`git log upstream/master..HEAD` пуст) |
| Теги | нет |

В первой сессии аудита `git fetch` завис, live SHA снимали через GitHub API, upstream тогда был `3c733263`. Повторная сверка того же дня прошла через fetch. 2026-12-24 пользователь выбрал обновить зеркало: локальный `master` сделан fast-forward. Шесть коммитов, которые вошли в локальное зеркало:

1. `78d5b9c4` Settle map: the site card no longer ends up under the advisor (#2891)
2. `5af5aeed` perf(core,ai): speed up 6-player census simulations ~14-19% (round 2) (#2879)
3. `3c733263` Coalition lines count the empires you haven't met instead of repeating them (#2892)
4. `abcb2678` Online: a guest whose seat is lost during a game goes to Choose your seat (#2898)
5. `aef5ad00` Race alarms: your own near-victory alarm no longer tells you to take rivals' VP (#2894)
6. `e80b3f09` Phone: queued Walls upgrades say the level they reach, and blocked Walls work reads the same everywhere (#2893)

`RULES_VERSION` на обоих SHA равен 166 (`crates/core/src/lib.rs:167`). Среди 63 файлов шести коммитов есть `crates/core/*` и `crates/ai/*` (перф #2879). Равенство номера правил не означает, что эти правки можно пропустить: они меняют скорость и внутренности ([UPSTREAM-COMPARISON.md](UPSTREAM-COMPARISON.md)).

Рабочая копия **не чистая**: незакоммиченные `README.md`, `docs/README.md` и `.gitignore`, незакоммиченные документы форка (`plan.md`, `docs/AUDIT.md` и соседние файлы). `.hvigor/` закрыт локальным `.gitignore`. Коммита нет. GitHub `origin/master` остаётся `5199a511`, пока нет явной просьбы запушить.

Локальное зеркало 2026-12-24 обновлено fast-forward до `e80b3f09`. Пуш на `origin` не выполнялся.

## Ветки

Пока ветки `harmonyos` нет, документы аудита живут в рабочей копии на `master`. Коммит — только по явной просьбе. После появления интеграционной ветки документы форка логично держать на `harmonyos`, не на зеркале `master`.

| Ветка | Роль | Что в ней нельзя |
| --- | --- | --- |
| `master` | зеркало `upstream/master` | HarmonyOS-код, `l10n/`, правки README форка, документы этого плана после появления `harmonyos` |
| `harmonyos` | стабильная интеграция: оболочка, мост, документы форка | непроверенный upstream |
| `harmonyos-sync/<shortsha>` | кандидат после fetch | считать эту ветку уже стабильной для установки на планшет |

```mermaid
flowchart LR
  upstream["upstream/master samcorcos/legatum"]
  mirror["master форка зеркало"]
  candidate["harmonyos-sync/sha"]
  stable["harmonyos стабильная"]
  hap["HAP на планшете"]
  upstream -->|"fast-forward"| mirror
  stable --> candidate
  mirror -->|"слияние вручную"| candidate
  candidate -->|"после проверки"| stable
  stable --> hap
```

Имя `<shortsha>` — короткий SHA того `upstream/master`, который вливают в кандидата. Одна открытая ветка-кандидат на один sync.

Проверки трёх расхождений, которые нельзя смешивать:

1. Зеркало: `git fetch upstream && git rev-parse master upstream/master`.
2. Интеграция: `git log master..harmonyos` и `git diff master...harmonyos`.
3. Кандидат: `git log harmonyos..harmonyos-sync/<sha>` после слияния зеркала.

Сейчас существует только пункт про зеркало. Локальный `master` равен `upstream/master`. GitHub `origin/master` ещё на 6 коммитов позади.

## Изоляция своих файлов

Чтобы следующий sync оставался механическим:

- свои деревья, которых нет в upstream: `harmony/`, `l10n/`, `tools/harmonyos/`, документы `docs/AUDIT.md` и соседние файлы этого плана, `plan.md`;
- узкие правки upstream-файлов: `app/src/platform/app.ts` (метка packaged), при необходимости `app/src/platform/files.ts`, флаги офлайн-сборки;
- `crates/core` ради оболочки не форкать: правила остаются в одном движке ([ARCHITECTURE.md](ARCHITECTURE.md));
- `apply-patches.sh` — только для неизбежных правок upstream-файлов, не как основной способ хранения форка. Файла `apply-patches.sh` в репозитории нет.

**подтверждено.** `inPackagedApp()` сейчас истинно только для Capacitor и Electron (`app/src/platform/app.ts:22-25`). Desktop помечает страницу узким `window.legatumDesktop`. Без HarmonyOS-метки `filmUrl()` возвращает CDN-URL манифеста и только при `inPackagedApp()` переписывает его на локальный `cinematics/…` (`app/src/celebrate/filmManifest.ts:9-13`, [OFFLINE-MODE.md](OFFLINE-MODE.md)). Эта правка обязательна для автономного HAP и должна оставаться узкой.

Чем меньше diff в `app/src` вне `platform/`, тем проще следующий sync. Русификация, когда до неё дойдёт этап 6, тоже должна жить в каталогах `l10n/`, а не в россыпи правок каждой строки `app/src` ([RUSSIAN-LOCALIZATION.md](RUSSIAN-LOCALIZATION.md)).

Файлы upstream, которые форк по-прежнему не должен править ради оболочки без нужды: `CLAUDE.md`, `AGENTS.md`, `.github/workflows/*`, `crates/*`, `app/*`. Любой diff игрового кода относительно локального `e80b3f09` сейчас — незакоммиченная локальная работа. Относительно GitHub `origin/master` игровой diff — ещё не запушенный fast-forward.

## Запрет автослияния

Запрещено:

- `git merge upstream/master` прямо в `harmonyos` без ветки-кандидата;
- fast-forward или merge непроверенного кандидата в `harmonyos`;
- force-push в `master` или `harmonyos`;
- пуш HarmonyOS-работы в зеркало `master`;
- считать кнопку Merge на GitHub достаточным ревью, если кандидат поднял `RULES_VERSION`;
- класть секреты подписи HAP в репозиторий.

Разрешено после fetch:

1. обновить зеркало `master` до `upstream/master` (fast-forward, без своих коммитов);
2. открыть `harmonyos-sync/<sha>` от текущей `harmonyos`;
3. влить зеркало в кандидата;
4. разобрать конфликты вручную;
5. прогнать проверки кандидата;
6. только затем fast-forward `harmonyos`.

Зеркало `master` обновлять можно сразу после fetch: на нём нет HarmonyOS-работы. Стабильную `harmonyos` это обновление само по себе не трогает.

## Ручные команды, пока скриптов нет

Пока `tools/harmonyos/sync-upstream` нет, sync — эти команды. Их ещё не гоняли как процедуру форка.

Отчёт после fetch (тот же набор, что в [UPSTREAM-COMPARISON.md](UPSTREAM-COMPARISON.md)):

```sh
git fetch origin upstream
git rev-parse HEAD origin/master upstream/master
git log --oneline origin/master..upstream/master
git log --oneline upstream/master..origin/master
git diff --stat upstream/master...HEAD
git status --porcelain
```

Если `git fetch` зависает, live SHA можно снять так:

```text
GET https://api.github.com/repos/Zabovsky/legatum-on-HarmonyOS/commits/master
GET https://api.github.com/repos/samcorcos/legatum/commits/master
```

Зеркало, только если `master` форка не содержит своих коммитов:

```sh
git checkout master
git merge --ff-only upstream/master
```

Кандидат, когда уже есть `harmonyos`:

```sh
git fetch upstream
git checkout -b harmonyos-sync/<shortsha> harmonyos
git merge master
```

Конфликты разбирать вручную. Автоматический `-X theirs` / `-X ours` для игрового кода не использовать: можно молча выкинуть мост HarmonyOS или, наоборот, затереть правку upstream.

Правила сравнивать по `RULES_VERSION` в `crates/core/src/lib.rs` и `saveVersion` в `app/src/rules.generated.json`. Если upstream поднял версию, старые сейвы форка этой сборкой не откроются. Это поведение upstream, не дефект HarmonyOS-слоя ([SAVES-COMPATIBILITY.md](SAVES-COMPATIBILITY.md)).

## Скрипты

Имена рабочие. Файлов `tools/harmonyos/` на 2026-12-24 нет (**подтверждено**: glob `tools/harmonyos/**` пуст). Каталог `harmony/` в рабочей копии есть.

| Скрипт | Делает | Сейчас |
| --- | --- | --- |
| `scripts/build-wasm.sh` | WASM → `app/src/wasm-pkg` | есть |
| `scripts/build-web.sh` | hosted/web `app/dist` | есть |
| `tools/release/app-dist.sh` | `app/dist` для установленных приложений, фильмы внутри | есть |
| `tools/release/bundle-films.mjs` | кладёт mp4 в `app/dist/cinematics/` | есть |
| `tools/harmonyos/sync-upstream` | fetch, отчёт `master` vs `upstream`, создание `harmonyos-sync/<sha>` | нет |
| `tools/harmonyos/build-hap` | web → rawfile → hvigor → подписанный HAP | нет |
| `tools/harmonyos/install-hdc` | `hdc list targets` + `hdc install -r` | нет |
| `tools/harmonyos/test-offline` | в бандле нет live relay / games / accounts URL и CDN-фильмов как единственного источника | нет |
| проверка l10n | missing keys после sync | нет |

Целевой конвейер HAP описан в [BUILD-AND-TESTING.md](BUILD-AND-TESTING.md). Офлайн-сборка обязана вызывать уже существующие скрипты с `LEGATUM_RELAY_URL=none` и пустыми `LEGATUM_GAMES_URL` / `LEGATUM_ACCOUNTS_URL` (`scripts/build-web.sh:49-63`, [OFFLINE-MODE.md](OFFLINE-MODE.md)). Дефолт `scripts/build-web.sh` включает live relay `https://relay.playlegatum.com`.

Игровые скрипты сейчас bash. Обёртка HAP на Windows должна явно вызывать Git Bash, WSL или эквивалент. Наличие этих оболочек в аудите **требует проверки** ([BUILD-AND-TESTING.md](BUILD-AND-TESTING.md)).

На этой машине 2026-12-24: Rust 1.98.1, Node v25.7.0 при `.nvmrc` 22, `wasm-pack` нет в `PATH`, DevEco 6.1.1.300 / SDK API 24 при цели API 26. Полная web-сборка и сборка HAP в аудите не запускались.

## Что проверять на кандидате

Обязательно, даже если конфликтов не было. Ни один пункт ниже ещё не закрыт прогоном HarmonyOS-сборки: самой сборки нет.

1. `RULES_VERSION` и `saveVersion` совпадают друг с другом. Иначе сборка отвергнет свои же сейвы (`.claude/skills/legatum-workflow/SKILL.md`, UI review PR #58).
2. Если версия правил выросла: сейвы предыдущей HarmonyOS-сборки этой новой сборкой не откроются. Нужны экспорт старых партий и запись в заметках сборки. Форк миграции игровых сейвов не добавляет.
3. Офлайн-флаги сборки на месте: нет live relay, пустые games/accounts URL.
4. Мост `inPackagedApp()` / HarmonyOS-метка на месте, если этап 2 уже сделан.
5. `app/src/wasmClient.ts` по-прежнему выбирает движок в одном месте (`createWasmClient`, строки 145-157; module Worker, если страница не помечена нативным движком, `:154`).
6. Origin WebView остаётся тем же (`https://legatum.local/` в плане). Смена origin выглядит для игрока как пропажа сейвов.
7. `bundleName` не менялся.
8. Web-тесты и WASM-сборка проходят на машине сборки, когда среда будет готова. Сейчас wasm-pack на этой машине нет.
9. После этапа l10n — нет пропущенных ключей ([RUSSIAN-LOCALIZATION.md](RUSSIAN-LOCALIZATION.md)).
10. Лицензии в пакете на месте, если HAP уже собирается.

HAP кандидата на планшет ставить можно как пробный, не удаляя предыдущий экспорт сейвов. Перед установкой обновления — [SAVES-COMPATIBILITY.md](SAVES-COMPATIBILITY.md) и [HARMONYOS-PORTING.md](HARMONYOS-PORTING.md).

Полный планшетный чеклист — хотя бы на сборках, которые ставятся пользователю как обновление ([BUILD-AND-TESTING.md](BUILD-AND-TESTING.md)).

## GitHub Actions форка

**подтверждено.** В `.github/workflows/` лежат workflow upstream, в том числе `ci.yml`, `deploy-web.yml`, `desktop.yml`, `ios-testflight.yml`, `ai-bench.yml`. Они проверяют игру, не HAP.

Имеет смысл проверять на hosted runner форка: WASM, web, офлайн-флаги бандла, позже missing keys. Это будущая работа этапа 7 ([ROADMAP.md](ROADMAP.md)).

Полная сборка HAP на GitHub-hosted runner **не обещается**: нужны HarmonyOS SDK, лицензии SDK и подпись. Обычный путь — локальный Windows + DevEco. Секреты подписи в публичный репозиторий не класть.

Workflow upstream форк может оставить как есть. Менять `.github/workflows/` без нужды не следует: это лишний конфликт при каждом sync. Hosted deploy сайта, TestFlight и AI-bench — инфраструктура upstream; личный HAP ими не пользуется.

Пока HarmonyOS-правок нет, CI форка на `master` должен вести себя как CI того же SHA upstream. Это **предположение** по равенству деревьев; прогон Actions форка в этом аудите не снимался.

## Первый sync перед реализацией

Перед этапом 1 roadmap:

1. `git fetch upstream` (или снять live SHA через GitHub API, если fetch снова зависнет);
2. решить, зеркалить ли шесть новых коммитов (`78d5b9c4` … `e80b3f09`) в `master` форка;
3. начинать `harmony/` на устаревшем снимке только явным решением остаться на `5199a511`.

2026-12-24 пользователь выбрал обновить зеркало. Локальный `master` сделан fast-forward до `e80b3f09`. GitHub `origin/master` ещё `5199a511`: пуш только по явной просьбе. Перед следующим обновлением зеркала снова снимать live SHA: за одну сверку 2026-12-24 `upstream/master` успел уйти с `3c733263` на `e80b3f09`.

Шесть коммитов сами по себе `RULES_VERSION` не поднимают. Перф #2879 меняет `crates/core` и `crates/ai`. Их влияние на будущий WASM-HAP неизвестно: в локальный `master` они вошли, но на этой машине не гонялись.

## Чего этот документ не утверждает

- HarmonyOS-слой, ветка `harmonyos` и скрипты sync существуют.
- Шесть новых upstream-коммитов безопасны для будущего HAP.
- `git fetch` на этой машине стабильно работает на длинной дистанции. В повторной сверке 2026-12-24 fetch прошёл.
- Overlay-установка HAP сохраняет IndexedDB. Это **требует проверки** на QXS-W00.
- GitHub Actions форка уже гонялись.
