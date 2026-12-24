# Settings can switch the fork UI between Russian and English (2026-12-24)

**Decision:** Settings has a language switch: **Русский** and **English**. The choice is remembered between launches (`localStorage`, not the save), takes effect at once without a reload, and is not part of game state. Language names on the switch always appear in their own language, so the player can get back even when the current UI language is foreign. `?lang=en` or `?lang=ru` overrides the saved choice for that launch only. The test setup still forces English, and the Settings switch must not break that.

**Why:** The user decided this for stage 6 of the HarmonyOS fork. The default is Russian; English remains available for upstream comparison, existing tests, and anyone who wants the original UI. Putting the language in the save would make a Russian-build save fail to open in an English build of the same `RULES_VERSION`. A reload would interrupt a game in progress.

**Supersedes:** the 2026-12-24 localization plan, which named Russian as the default after localization and kept an English catalog, but did not yet require an in-game switch.

Issue/PR: HarmonyOS fork stage 6.
