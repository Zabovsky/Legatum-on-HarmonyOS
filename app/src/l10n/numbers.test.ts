import { afterEach, expect, it } from 'vitest';
import { calendarLabel } from '../data';
import { setLanguage } from './index';
import { formatDateTime, formatNumber, localeTag } from './numbers';

afterEach(() => {
  setLanguage('en', { persist: false });
});

it('groups English numbers with a comma', () => {
  setLanguage('en', { persist: false });
  expect(localeTag()).toBe('en-US');
  expect(formatNumber(1234)).toBe('1,234');
});

it('groups Russian numbers with the ru-RU separator', () => {
  setLanguage('ru', { persist: false });
  expect(localeTag()).toBe('ru-RU');
  expect(formatNumber(1234)).toBe((1234).toLocaleString('ru-RU'));
  expect(formatNumber(1234)).not.toBe('1,234');
});

it('prints a save stamp in the UI language', () => {
  const stamp = '2026-12-24T12:34:00.000Z';
  setLanguage('en', { persist: false });
  const english = formatDateTime(stamp);
  setLanguage('ru', { persist: false });
  const russian = formatDateTime(stamp);
  expect(english).toBe(new Date(stamp).toLocaleString('en-US', { dateStyle: 'short', timeStyle: 'short' }));
  expect(russian).toBe(new Date(stamp).toLocaleString('ru-RU', { dateStyle: 'short', timeStyle: 'short' }));
});

it('shows the calendar year through the catalog', () => {
  setLanguage('en', { persist: false });
  expect(calendarLabel(1)).toBe('4000 BC');
  expect(calendarLabel(100)).toBe('1500 AD');
  setLanguage('ru', { persist: false });
  expect(calendarLabel(1)).toBe('4000 до н. э.');
  expect(calendarLabel(100)).toBe('1500 н. э.');
});
