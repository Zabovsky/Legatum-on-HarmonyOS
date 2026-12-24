# 2026-12-24: older-save notices must be recognised in both UI languages

- Cause: `isOlderVersionMessage` used to match the English prefix `This game was saved by `. After save refusals moved to `t()`, a Russian notice starts with `Эта партия сохранена: `. A check against only the current language, or only English, would miss a notice produced before a Settings language switch, and Continue would not remember that the autosave is from older rules.
- Evidence: `app/src/saveErrors.ts` `isOlderVersionMessage` reads `ui.save.savedByPrefix` from both `en` and `ru` via `catalogIn`. `app/src/saveErrors.test.ts` builds a Russian older-save line, switches back to English, and still recognises it.
- Change: compare against every catalog prefix, not the current `t()` string. Keep the prefix as its own catalog key so the full sentence can change without breaking the check.
