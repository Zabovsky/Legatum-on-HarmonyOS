# Сравнение с upstream `samcorcos/legatum`

Дата: 2026-12-24. Пометки те же, что в [AUDIT.md](AUDIT.md).

## Текущее отличие

**подтверждено** повторной сверкой 2026-12-24 после `git fetch origin`, `git fetch upstream` и `git ls-remote`.

| Ref | SHA |
| --- | --- |
| Локальный закоммиченный `HEAD` / live `upstream/master` | `e80b3f096460d15b094448a5026175e255296845` |
| Live `origin/master` | `5199a511e547e1db2d031b4e418a16736412f7fe` |

В первой записи этого файла `git fetch` завис, live SHA снимали через GitHub API, и тогда upstream стоял на `3c733263`. Повторная сверка того же дня прошла через fetch. Позже 2026-12-24 пользователь выбрал обновить зеркало: локальный `master` сделан fast-forward с `5199a511` на `e80b3f09`. Пуш на GitHub не делался.

`git rev-list --left-right --count HEAD...upstream/master` → `0 0`. Локальный `master` впереди `origin/master` на 6 коммитов.

`git log --oneline 5199a511..HEAD` (коммиты, которые вошли в локальное зеркало):

```
e80b3f09 Phone: queued Walls upgrades say the level they reach, and blocked Walls work reads the same everywhere (#2893)
aef5ad00 Race alarms: your own near-victory alarm no longer tells you to take rivals' VP (#2894)
abcb2678 Online: a guest whose seat is lost during a game goes to Choose your seat (#2898)
3c733263 Coalition lines count the empires you haven't met instead of repeating them (#2892)
5af5aeed perf(core,ai): speed up 6-player census simulations ~14-19% (round 2) (#2879)
78d5b9c4 Settle map: the site card no longer ends up under the advisor (#2891)
```

`git log --oneline upstream/master..HEAD` пуст: на закоммиченном локальном `master` форка нет своих коммитов.

### Что меняют шесть коммитов

**подтверждено** по `git diff --name-only 5199a511 HEAD`. `RULES_VERSION` на текущем HEAD = 166. `saveVersion` = 166.

| Коммит | Затронутые области |
| --- | --- |
| #2891 | `app/src/map/settleInspector.ts` и тест; learning `docs/learnings/2026-12/23-resize-observer-misses-a-move.md` |
| #2879 | `crates/core/src/*` (включая `lib.rs` — только re-export, `RULES_VERSION` тот же), `crates/ai/src/*`; learning `docs/learnings/2026-12/23-sim-speed-round2.md` |
| #2892 | UI/client коалиций: `app/src/empires.ts`, `quickTrade.ts`, `rivalWin.ts`, `ui/RivalWin.tsx`, `crates/client/src/coalition.rs`, `deals.rs`, `crates/native/src/rivals.rs` |
| #2898 | онлайн: потерянное место гостя; `app/src/screens/GameScreen.tsx`, `SeatRecovery.test.ts`, `store.ts`; rules reference, learning, `plans/lan-protocol.md` |
| #2894 | тревоги гонки VP: `app/src/celebrate/alarms.ts`, `format.ts`, мобильный `AlarmPlate.tsx`; rules reference |
| #2893 | телефонные подписи стен: `app/src/mobile/pages/CityPage.tsx`, trays, тест advisor |

Полный список файлов:

```
.claude/skills/legatum-rules/references/turn-and-orders.md
.claude/skills/legatum-rules/references/victory-and-scoring.md
app/src/celebrate/alarms.test.ts
app/src/celebrate/alarms.ts
app/src/empires.ts
app/src/format.ts
app/src/map/settleInspector.test.tsx
app/src/map/settleInspector.ts
app/src/mobile/pages/CityPage.tsx
app/src/mobile/pages/race/AlarmPlate.tsx
app/src/mobile/trays/BuildDetail.test.tsx
app/src/mobile/trays/BuildDetail.tsx
app/src/mobile/trays/CityTray.tsx
app/src/mobile/trays/cityCards.test.ts
app/src/mobile/trays/cityCards.ts
app/src/quickTrade.ts
app/src/rivalWin.test.ts
app/src/rivalWin.ts
app/src/screens/GameScreen.tsx
app/src/screens/SeatRecovery.test.ts
app/src/store.ts
app/src/ui/RivalWin.tsx
crates/ai/src/air.rs
crates/ai/src/air/coverage.rs
crates/ai/src/analysis.rs
crates/ai/src/breach.rs
crates/ai/src/city_assault.rs
crates/ai/src/civilians.rs
crates/ai/src/conquest.rs
crates/ai/src/decisive_buy.rs
crates/ai/src/door.rs
crates/ai/src/focus.rs
crates/ai/src/hard_defense.rs
crates/ai/src/military.rs
crates/ai/src/opportunity.rs
crates/ai/src/production.rs
crates/ai/src/purchase_defense.rs
crates/ai/src/scripted.rs
crates/ai/src/search/joint_tactics.rs
crates/ai/src/tactics.rs
crates/ai/src/winchance.rs
crates/client/src/coalition.rs
crates/client/src/deal_tests.rs
crates/client/src/deals.rs
crates/client/src/tests/advisor.rs
crates/core/src/combat.rs
crates/core/src/forecast.rs
crates/core/src/improvements.rs
crates/core/src/lib.rs
crates/core/src/path.rs
crates/core/src/resources.rs
crates/core/src/rules/battle.rs
crates/core/src/rules/movement.rs
crates/core/src/rules/units.rs
crates/core/src/settlement.rs
crates/core/src/state.rs
crates/core/src/view.rs
crates/core/src/visibility.rs
crates/native/src/rivals.rs
docs/learnings/2026-12/23-a-lost-seat-left-the-game-open.md
docs/learnings/2026-12/23-resize-observer-misses-a-move.md
docs/learnings/2026-12/23-sim-speed-round2.md
plans/lan-protocol.md
```

Игровой код, UI, WASM, iPhone и desktop на закоммиченном локальном `master` форка совпадают с upstream на `e80b3f09`. Отличий HarmonyOS в коммитах нет, потому что HarmonyOS-работы ещё нет.

### Рабочая копия

**подтверждено.** `git status` на 2026-12-24 не чистый. Изменены `README.md`, `docs/README.md` и `.gitignore`; не отслеживаются документы форка (`plan.md`, `docs/AUDIT.md` и соседние файлы плана). `.hvigor/` закрыт локальным `.gitignore` и в status не виден. Коммита нет. GitHub `origin/master` остаётся `5199a511`, пока нет явной просьбы запушить.

## Чего сравнение не утверждает

- Шесть upstream-коммитов вошли в локальный `master`, но на этой машине не гонялись. Их безопасность для будущего HAP неизвестна.
- Live `origin/master` с live upstream не совпадает: `origin/master` = `5199a511`, локальный HEAD = `upstream/master` = `e80b3f09`.
- Нет тегов ни на этом checkout, ни на GitHub у форка и у upstream (`/tags` API в первой записи аудита вернул пустые списки).
- Равенство `RULES_VERSION` не означает, что перф-правки `crates/core` можно игнорировать: они меняют скорость и внутренности, даже если номер правил тот же.

## Как сравнивать дальше

Цель: видеть три разных расхождения и не смешивать их.

1. **Зеркало upstream.** Ветка `master` форка должна оставаться равной `upstream/master` и не содержать HarmonyOS-работы. Проверка: `git fetch upstream && git rev-parse master upstream/master`. Локальный `master` сейчас равен `e80b3f09`. GitHub `origin/master` ещё `5199a511`.
2. **Интеграция.** Ветка `harmonyos` (ещё не создана) будет содержать оболочку, l10n и узкие правки платформы. Сравнение с зеркалом: `git log master..harmonyos` и `git diff master...harmonyos`.
3. **Кандидат sync.** После нового upstream: ветка `harmonyos-sync/<shortsha>`, отчёт конфликтов, прогон web/WASM. В стабильную `harmonyos` — только после ручной проверки. Процесс: [UPSTREAM-SYNC.md](UPSTREAM-SYNC.md).

Команды для отчёта (после fetch):

```sh
git fetch origin upstream
git rev-parse HEAD origin/master upstream/master
git log --oneline origin/master..upstream/master
git log --oneline upstream/master..origin/master
git diff --stat upstream/master...HEAD
git status --porcelain
```

Если `git fetch` зависает, live SHA можно снять так:

```sh
# GitHub API
# GET https://api.github.com/repos/Zabovsky/legatum-on-HarmonyOS/commits/master
# GET https://api.github.com/repos/samcorcos/legatum/commits/master
```

Игровые правила сравнивать по `RULES_VERSION` (`crates/core/src/lib.rs`) и `saveVersion` (`app/src/rules.generated.json`). Если upstream поднял версию правил, старые сейвы форка этой сборкой не откроются — это ожидаемое поведение upstream, не баг HarmonyOS-слоя. См. [SAVES-COMPATIBILITY.md](SAVES-COMPATIBILITY.md).

## Что не считать «отличием форка»

Файлы upstream, которые форк только читает: `CLAUDE.md`, `AGENTS.md`, `.github/workflows/*`, `crates/*`, `app/*`. Пока HarmonyOS-правки не начаты, любой diff игрового кода относительно локального `e80b3f09` — это незакоммиченная локальная работа. Относительно GitHub `origin/master` (`5199a511`) игровой diff — это ещё не запушенный fast-forward.

Документы этого аудита описывают форк. Они не заменяют дизайн-док и rules reference upstream.
