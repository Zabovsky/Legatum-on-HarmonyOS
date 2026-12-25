# 2026-12-25: paint order refusals after the English parse

- Cause: core still returns English refusal strings. Unit supply UI (`improvementReason`) compares those English lines to the English catalog. Painting a siege blocker to Russian before that comparison would miss the supply rewrite and leave a half-translated card.
- Evidence: `app/src/ui/UnitImprovements.tsx` `improvementReason` reads `catalogIn('en', …)` and matches the engine text; `knownReason` now calls `paintRefusal` only after that English match. Toast and city-panel refusals go through `plainOrderError` / `refusalLine`, which keep the English regexes and paint the parsed phrase.
- Change: keep engine English as the parse and match source. Translate only the already-parsed sentence. Do not translate `AUTOMATION_NO_CHOICE`: later screens still find the choice by that English sentence, and `automationNoChoiceText()` is what the player reads.
