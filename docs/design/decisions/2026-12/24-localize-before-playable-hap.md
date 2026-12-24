# Russify the fork UI now; HAP porting continues after Russian UI (2026-12-24)

**Decision:** Stage 6 (Russian UI of the HarmonyOS fork) starts now. It no longer waits for a playable HAP on the tablet. After the Russian UI is in place, HAP porting (signing, `hdc`, capability probe, packaged-app bridge) continues. Russian is the fork's default UI language. The English catalog stays, so upstream sync and the existing tests still have an English source. `?lang=en` and the test setup keep English. First playable HAP readiness still does not require Russian: a HAP that already shows the Russian UI is allowed; the stage-3 checklist remains about launch, saves and offline play.

**Why:** The user decided this on 2026-12-24, reversing the earlier fork plan that kept russification after a solo game ran on the tablet. The personal build is meant to be played in Russian; waiting for a signed HAP would leave that work blocked on DevEco, signature and device probe. Engine keys, save format and ArkTS probe strings stay out of this stage. HAP still shows the web UI, not a second ArkTS copy of the game text.

**Supersedes:** the 2026-12-24 fork schedule in `plan.md` and `docs/ROADMAP.md` that placed russification after a solo launch on the tablet. First playable HAP readiness still does not depend on Russian.

Issue/PR: HarmonyOS fork stage 6.
