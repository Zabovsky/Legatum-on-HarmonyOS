# Catalog lookups split on every dot

2026-12-25. `t()` and `catalogText()` split a key on `.`. A JSON key that itself contains a dot (`"u.Cataphract"`) is not found: the lookup walks `u` then `Cataphract`. Nest those ids (`"u": { "Cataphract": "…" }`) so the path `ui.card.short.Mongols.u.Cataphract` matches.
