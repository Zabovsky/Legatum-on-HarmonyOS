// @vitest-environment happy-dom
import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  DEFAULT_LANG,
  LANG_STORAGE_KEY,
  getLanguage,
  initLanguage,
  setLanguage,
  t,
} from './index';

// happy-dom makes import.meta.url a non-file URL, so resolve from the app cwd (`npm test`).
const checkMissing = resolve(process.cwd(), '../tools/l10n/check-missing.mjs');

afterEach(() => {
  localStorage.removeItem(LANG_STORAGE_KEY);
  history.replaceState({}, '', '/');
  setLanguage('en', { persist: false });
});

describe('l10n catalogs', () => {
  it('keeps every English key in Russian and rejects extras', () => {
    const result = spawnSync(process.execPath, [checkMissing], { encoding: 'utf8' });
    expect(result.stderr, result.stdout).toBe('');
    expect(result.status).toBe(0);
  });
});

describe('language choice', () => {
  it('defaults to Russian when nothing is saved and the URL has no lang', () => {
    localStorage.removeItem(LANG_STORAGE_KEY);
    history.replaceState({}, '', '/');
    expect(initLanguage()).toBe(DEFAULT_LANG);
    expect(getLanguage()).toBe('ru');
    expect(document.documentElement.lang).toBe('ru');
  });

  it('reads a saved choice when the URL has no lang', () => {
    localStorage.setItem(LANG_STORAGE_KEY, 'en');
    history.replaceState({}, '', '/');
    expect(initLanguage()).toBe('en');
  });

  it('lets ?lang= override the saved choice for this launch only', () => {
    localStorage.setItem(LANG_STORAGE_KEY, 'ru');
    history.replaceState({}, '', '/?lang=en');
    expect(initLanguage()).toBe('en');
    expect(localStorage.getItem(LANG_STORAGE_KEY)).toBe('ru');
  });

  it('writes the Settings choice to localStorage and html lang', () => {
    setLanguage('ru');
    expect(getLanguage()).toBe('ru');
    expect(localStorage.getItem(LANG_STORAGE_KEY)).toBe('ru');
    expect(document.documentElement.lang).toBe('ru');
    setLanguage('en');
    expect(localStorage.getItem(LANG_STORAGE_KEY)).toBe('en');
    expect(document.documentElement.lang).toBe('en');
  });

  it('still switches when a test stubs document without a root element', () => {
    const stub = { createElement: () => ({}) };
    const previous = globalThis.document;
    Object.defineProperty(globalThis, 'document', { configurable: true, value: stub });
    try {
      setLanguage('ru', { persist: false });
      expect(getLanguage()).toBe('ru');
    } finally {
      Object.defineProperty(globalThis, 'document', { configurable: true, value: previous });
    }
  });
});

describe('t()', () => {
  it('reads the English catalog and fills {name}', () => {
    setLanguage('en', { persist: false });
    expect(t('ui.lang.english')).toBe('English');
    expect(t('ui.hello', { name: 'Rome' })).toBe('Hello, Rome');
  });

  it('reads the Russian catalog, including the native language names', () => {
    setLanguage('ru', { persist: false });
    expect(t('ui.lang.russian')).toBe('Русский');
    expect(t('ui.lang.english')).toBe('English');
    expect(t('ui.hello', { name: 'Рим' })).toBe('Здравствуйте, Рим');
  });

  it('shows a missing key as the key itself in a dev build', () => {
    setLanguage('en', { persist: false });
    expect(t('ui.does.not.exist')).toBe('ui.does.not.exist');
  });
});
