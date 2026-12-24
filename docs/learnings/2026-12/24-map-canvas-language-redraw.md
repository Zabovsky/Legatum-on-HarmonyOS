# 2026-12-24: the map canvas does not redraw just because React re-rendered

- Cause: `MapCanvas` paints in a `requestAnimationFrame` loop and only when `dirty` is set. A language switch re-renders React through `useLanguage()` in `App`, but that does not mark the canvas dirty. Cached sprites also key on `fontEpoch()`, which moves when fonts finish loading, not when the catalog language changes.
- Evidence: `app/src/map/MapCanvas.tsx` skips a frame when `dirty` is false; `app/src/brand/fonts.ts` reloads faces on `subscribeLanguage`, which may not fire `loadingdone` if the faces are already in memory.
- What changed: `MapCanvas` subscribes to language changes and sets `dirty`, so Canvas labels follow Settings without a reload.
