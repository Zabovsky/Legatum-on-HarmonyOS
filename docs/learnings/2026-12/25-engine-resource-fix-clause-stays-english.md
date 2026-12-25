# 2026-12-25: Resource display names leave the engine fix clause English

- Cause: `improvementReason` rebuilds the core's English shortage line (`No Iron to spare… Bring another Iron deposit…`) and then paints a Russian sentence. `RESOURCE_INFO.name` and `fixClause` now follow the UI language, so a Russian `fixClause` no longer equals the engine string and the parser misses the refusal.
- Evidence: the unit 6.4 fixture still feeds `No Iron to spare: all 6 of your Iron are in use. Bring another Iron deposit inside your borders, or build a Mine on one for +1 Iron.` After resource names moved to `names.json`, that parse has to keep reading `ENGINE_RESOURCE_NAME` and `engineFixClause`.
- Change: keep `ENGINE_RESOURCE_NAME` / `engineFixClause` / `ENGINE_WONDER_NAME` for parsers of engine phrases; show `resourceName` / wonder display names to the player. Amounts also match the Russian resource words (`Железо` and the others) because JavaScript `\b` does not see Cyrillic.
