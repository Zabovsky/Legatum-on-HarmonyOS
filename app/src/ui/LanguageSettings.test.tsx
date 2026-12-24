// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { SettingsPage } from '../mobile/pages/SettingsPage';
import { LANG_STORAGE_KEY, getLanguage, initLanguage, setLanguage } from '../l10n';
import { parseSaveFile } from '../saveErrors';
import { saveFile, useGame } from '../store';
import type { GameClient } from '../client';
import { RULES } from '../data';
import { SettingsDialog } from './SettingsDialog';

beforeEach(() => {
  HTMLDialogElement.prototype.showModal ??= function showModal(this: HTMLDialogElement) { this.setAttribute('open', ''); };
  HTMLDialogElement.prototype.close ??= function close(this: HTMLDialogElement) { this.removeAttribute('open'); };
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
});

afterEach(() => {
  cleanup();
  localStorage.removeItem(LANG_STORAGE_KEY);
  history.replaceState({}, '', '/');
  setLanguage('en', { persist: false });
  useGame.setState(useGame.getInitialState(), true);
  vi.unstubAllGlobals();
});

it('switches the desktop Settings language at once, without a reload, and keeps the choice', () => {
  const reload = vi.fn();
  vi.stubGlobal('location', { ...window.location, reload, search: '' });
  render(<SettingsDialog onClose={() => undefined} />);
  const group = screen.getByTestId('settings-language');
  expect(screen.getByText('Language')).toBeTruthy();
  expect(screen.getByRole('heading', { name: 'Settings' })).toBeTruthy();
  expect(group.querySelector('button.on')?.textContent).toBe('English');
  expect(screen.getByRole('button', { name: 'Русский' })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'English' })).toBeTruthy();

  fireEvent.click(screen.getByRole('button', { name: 'Русский' }));
  expect(getLanguage()).toBe('ru');
  expect(localStorage.getItem(LANG_STORAGE_KEY)).toBe('ru');
  expect(document.documentElement.lang).toBe('ru');
  expect(screen.getByText('Язык')).toBeTruthy();
  expect(screen.getByRole('heading', { name: 'Настройки' })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Русский' }).getAttribute('aria-pressed')).toBe('true');
  expect(reload).not.toHaveBeenCalled();

  cleanup();
  history.replaceState({}, '', '/');
  expect(initLanguage()).toBe('ru');
});

it('lets ?lang= override the Settings choice for this launch only', () => {
  render(<SettingsDialog onClose={() => undefined} />);
  fireEvent.click(screen.getByRole('button', { name: 'Русский' }));
  expect(localStorage.getItem(LANG_STORAGE_KEY)).toBe('ru');
  cleanup();
  history.replaceState({}, '', '/?lang=en');
  expect(initLanguage()).toBe('en');
  expect(localStorage.getItem(LANG_STORAGE_KEY)).toBe('ru');
});

it('switches the phone Settings language the same way', () => {
  render(<SettingsPage onClose={() => undefined} />);
  expect(screen.getByRole('heading', { name: 'Language' })).toBeTruthy();
  expect(screen.getByRole('heading', { name: 'Settings' })).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Русский' }));
  expect(getLanguage()).toBe('ru');
  expect(localStorage.getItem(LANG_STORAGE_KEY)).toBe('ru');
  expect(screen.getByRole('heading', { name: 'Язык' })).toBeTruthy();
  expect(screen.getByRole('heading', { name: 'Настройки' })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Русский' }).getAttribute('aria-pressed')).toBe('true');
});

it('keeps the UI language out of the save, and load does not read the catalog', () => {
  setLanguage('ru');
  const client = { kind: 'wasm', save: () => `{"save_version":${RULES.saveVersion},"turn":3}` } as GameClient;
  const file = saveFile(client, []);
  const text = JSON.stringify(file);
  expect(text).not.toContain(LANG_STORAGE_KEY);
  expect(text).not.toMatch(/"lang"|uiLanguage|"language"/);
  setLanguage('en', { persist: false });
  expect(parseSaveFile(text).game).toBe(file.game);
});
