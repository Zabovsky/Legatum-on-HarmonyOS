// Existing unit tests assert exact English UI text. Force English here so the fork's
// Russian default does not rewrite those strings. Runtime tests that need Russian
// call setLanguage / initLanguage themselves after this hook.
// Set English at load, not only in beforeEach: some display strings (Switzerland's
// Reserve line) are composed when data.ts is first imported, before any test runs.
import { beforeEach } from 'vitest';
import { LANG_STORAGE_KEY, setLanguage } from '../l10n';

function forceEnglish(): void {
  try {
    globalThis.localStorage?.removeItem(LANG_STORAGE_KEY);
  } catch {
    /* no storage in this environment */
  }
  setLanguage('en', { persist: false });
}

forceEnglish();

beforeEach(() => {
  forceEnglish();
});
