# Card tables freeze language unless blurbs are getters

2026-12-25. `UNIT_STATS` and `BUILDING_STATS` are built when `data.ts` loads. A blurb or summary copied in as a string stays in the language of that first import, so a Settings switch leaves unit panels and the native build-line snapshot on the old language. The player-facing fields need getters that call `t()` on every read, the same way `UNIT_NAME` uses `liveNames`. `IMPROVEMENT_INFO.name` stays the English engine string: refusal parsers match it, and display titles read `names.improvement` instead.
