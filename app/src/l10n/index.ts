// Thin catalog runtime for the HarmonyOS fork. Engine keys and save JSON stay English;
// only the strings the player sees go through t(). No i18next.
// Language names on the Settings switch stay in their own language (Русский, English).

export type Lang = 'en' | 'ru';

export const LANG_STORAGE_KEY = 'legatum.lang.v1';
export const DEFAULT_LANG: Lang = 'ru';

type CatalogTree = { readonly [key: string]: string | CatalogTree };
type CatalogFile = Record<string, CatalogTree | string>;

// Every `l10n/<lang>/<area>.json` is one catalog area named after its file, so separate parts of the
// localization each own a file and never edit the same one.
const EN_FILES = import.meta.glob<CatalogFile>('../../../l10n/en/*.json', { eager: true, import: 'default' });
const RU_FILES = import.meta.glob<CatalogFile>('../../../l10n/ru/*.json', { eager: true, import: 'default' });

function areas(files: Record<string, CatalogFile>): Record<string, CatalogTree> {
  const out: Record<string, CatalogTree> = {};
  for (const [path, data] of Object.entries(files)) {
    out[path.slice(path.lastIndexOf('/') + 1, -'.json'.length)] = data;
  }
  return out;
}

const CATALOGS: Record<Lang, Record<string, CatalogTree>> = {
  en: areas(EN_FILES),
  ru: areas(RU_FILES),
};

const listeners = new Set<() => void>();

let current: Lang = DEFAULT_LANG;

function isLang(value: string | null | undefined): value is Lang {
  return value === 'en' || value === 'ru';
}

function readQueryLang(): Lang | null {
  if (typeof window === 'undefined') return null;
  try {
    const value = new URLSearchParams(window.location.search).get('lang');
    return isLang(value) ? value : null;
  } catch {
    return null;
  }
}

function readStoredLang(): Lang | null {
  try {
    const value = globalThis.localStorage?.getItem(LANG_STORAGE_KEY);
    return isLang(value) ? value : null;
  } catch {
    return null;
  }
}

function applyDocumentLang(lang: Lang): void {
  // Tests may stub `document` without a root element (archive export). Skip rather than throw.
  const root = typeof document === 'undefined' ? undefined : document.documentElement;
  if (!root) return;
  root.lang = lang;
}

function notify(): void {
  for (const listener of listeners) listener();
}

function lookup(tree: CatalogTree | string | undefined, parts: string[]): string | undefined {
  let node: CatalogTree | string | undefined = tree;
  for (const part of parts) {
    if (!node || typeof node === 'string') return undefined;
    node = node[part];
  }
  return typeof node === 'string' ? node : undefined;
}

function lookupKey(lang: Lang, key: string): string | undefined {
  const parts = key.split('.');
  if (parts.length < 2 || parts.some((part) => !part)) return undefined;
  const [area, ...rest] = parts;
  return lookup(CATALOGS[lang][area], rest);
}

/** Values that fill a catalog string's `{name}` placeholders; an absent one leaves the placeholder, a null one leaves nothing. */
export type CatalogVars = Record<string, string | number | null | undefined>;

function applyVars(template: string, vars?: CatalogVars): string {
  if (!vars) return template;
  return template.replace(/\{([A-Za-z_][A-Za-z0-9_]*)\}/g, (whole, name: string) => {
    const value = vars[name];
    return value === undefined ? whole : String(value ?? '');
  });
}

/** Query `?lang=` wins for this launch, then the saved Settings choice, then Russian. */
export function initLanguage(): Lang {
  current = readQueryLang() ?? readStoredLang() ?? DEFAULT_LANG;
  applyDocumentLang(current);
  notify();
  return current;
}

export function getLanguage(): Lang {
  return current;
}

export function subscribeLanguage(onStoreChange: () => void): () => void {
  listeners.add(onStoreChange);
  return () => {
    listeners.delete(onStoreChange);
  };
}

/** Settings writes the choice here. Pass `{ persist: false }` in tests so later cases stay isolated. */
export function setLanguage(lang: Lang, opts?: { persist?: boolean }): void {
  if (!isLang(lang)) return;
  current = lang;
  if (opts?.persist !== false) {
    try {
      globalThis.localStorage?.setItem(LANG_STORAGE_KEY, lang);
    } catch {
      /* storage blocked: the session still switches */
    }
  }
  applyDocumentLang(current);
  notify();
}

/**
 * Look up `area.key` (for example `ui.lang.english`) and fill `{name}` placeholders.
 * A missing key is the key itself in a dev build, so a hole is obvious. A production
 * build falls back to English, then to the key.
 */
export function t(key: string, vars?: CatalogVars): string {
  const found = lookupKey(current, key);
  if (found !== undefined) return applyVars(found, vars);
  if (import.meta.env.DEV) return key;
  const fallback = current === 'en' ? undefined : lookupKey('en', key);
  return applyVars(fallback ?? key, vars);
}

/** Like `t()`, but a missing key is `undefined` so optional names (faction replacements) stay optional. */
export function catalogText(key: string): string | undefined {
  const found = lookupKey(current, key);
  if (found !== undefined) return found;
  return current === 'en' ? undefined : lookupKey('en', key);
}

/** Read a catalog string in one language, independent of the current UI language; `vars` fill its placeholders. */
export function catalogIn(lang: Lang, key: string, vars?: CatalogVars): string | undefined {
  const found = lookupKey(lang, key);
  return found === undefined ? undefined : applyVars(found, vars);
}

initLanguage();
