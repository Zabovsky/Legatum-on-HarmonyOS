import { getLanguage, type Lang } from './index';

/** BCP 47 tag for the UI language. English keeps the old `en-US` grouping so existing tests stay put. */
export function localeTag(lang: Lang = getLanguage()): string {
  return lang === 'ru' ? 'ru-RU' : 'en-US';
}

/** Grouped display number for the current UI language: `1,234` in English, `1 234` in Russian. */
export function formatNumber(n: number): string {
  return n.toLocaleString(localeTag());
}

/** Autosave and cloud-save stamps follow the UI language, not the browser locale. */
export function formatDateTime(value: Date | string | number): string {
  return new Date(value).toLocaleString(localeTag(), { dateStyle: 'short', timeStyle: 'short' });
}
