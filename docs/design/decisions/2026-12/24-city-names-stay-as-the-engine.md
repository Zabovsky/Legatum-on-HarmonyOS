# City names on screen stay as the engine writes them (2026-12-24)

**Decision:** On the map and in the UI, city names stay as the engine gives them (`Bern`, `Zürich`, `Karakorum`). The HarmonyOS fork keeps those engine names. Saves and game state are unchanged. City names belong to the faction lists and the displayed state, beside the rest of the game data.

**Why:** The user decided this for stage 6 of the HarmonyOS fork (russification of the web UI). Translating cities would mix presentation with save state and make an English build and a Russian build of the same `RULES_VERSION` show different names for the same city. The localization layer still translates peoples, units, buildings, technologies, eras and terrain by stable id. Order ids, `RULES_VERSION` and save keys stay English.

**Supersedes:** the open question in `docs/RUSSIAN-LOCALIZATION.md` (2026-12-24 audit) that left city translation or transliteration for a later localization-stage choice.

Issue/PR: HarmonyOS fork stage 6.
