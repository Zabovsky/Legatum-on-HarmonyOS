# 2026-12-24: `setLanguage` must tolerate a stubbed `document`

- Cause: Vitest setup forces English before every test (`setupL10n.ts`). `archive.test.ts` then stubs `document` as `{ createElement }` for downloads, so the next `beforeEach` finds `document` without `documentElement`.
- Evidence: `applyDocumentLang` threw `Cannot set properties of undefined (setting 'lang')` in `src/platform/archive.test.ts`.
- What changed: `applyDocumentLang` returns when there is no root element. The language still switches in memory.
