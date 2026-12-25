# 2026-12-25: tech-card parsers keep English family names; display uses the catalog

- Cause: effect lines such as `+1 Food for each Granary and Mill` are built from family names. After `familyNames` started reading `ui.tech.family.*`, a parser that still called `familyNames` would look for Russian names in the English engine line and fail to rewrite it.
- Evidence: `factionEffectLabel` in `app/src/data.ts` must emit the English family (`engineFamilyNames`) so `techCardEffectsFor` stays the English source. The UI then translates the finished English line through `effectText`. Upgrade regexes also need a known English unit word, or a line like `Each Biplane can upgrade to either one, your choice` is treated as a unit upgrade.
- Change: parsers keep `engineFamilyNames` / `ENGINE_*`. Player text goes through `familyNames`, `effectText`, `unlockCardLine`. JSON catalogs cannot nest a `.card` suffix on a slug key, so short card wording lives under `ui.tech.fxCard.<slug>`.
