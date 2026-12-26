// @vitest-environment happy-dom
import { fireEvent, render, screen, type RenderResult } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { useGame } from '../store';
import { GameMenu } from './GameMenu';

// The HarmonyOS app's menu (GameMenu.tsx): file saves become system downloads there, so the menu keeps the
// autosave instead and gains a Quit row over the shell bridge (harmony/entry/src/main/ets, plan.md Ч-Р1).
const exit = vi.fn();
let harmony = true;
vi.mock('../platform/app', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../platform/app')>()),
  inHarmonyApp: () => harmony,
  harmonyBridge: () => (harmony ? { exit } : null),
}));

const client = { kind: 'wasm', save: () => '{}' } as never;

let view: RenderResult | null = null;

beforeEach(() => {
  vi.clearAllMocks();
  useGame.setState(useGame.getInitialState(), true);
  useGame.setState({ client, views: [{ turn: 3, me: 0, players: [{ id: 0, name: 'Sam' }] }] as never });
});
afterEach(() => {
  harmony = true;
  view?.unmount();
  view = null;
  vi.unstubAllGlobals();
  useGame.setState(useGame.getInitialState(), true);
});

const openMenu = () => {
  view = render(<GameMenu />);
  fireEvent.click(screen.getByRole('button', { name: 'Menu' }));
};

it('keeps the file rows out of the HarmonyOS menu and offers a quiet save instead', () => {
  openMenu();
  expect(screen.queryByRole('button', { name: 'Save to file…' })).toBeNull();
  expect(screen.queryByRole('button', { name: 'Load from file…' })).toBeNull();
  expect(screen.getByRole('button', { name: 'Save game' })).toBeTruthy();
});

it('the browser keeps the file rows and gains no Quit row', () => {
  harmony = false;
  openMenu();
  expect(screen.getByRole('button', { name: 'Save to file…' })).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Quit Legatum' })).toBeNull();
});

it('Quit asks first and closes the app only on confirmation', () => {
  openMenu();
  vi.stubGlobal('confirm', () => false);
  fireEvent.click(screen.getByRole('button', { name: 'Quit Legatum' }));
  expect(exit).not.toHaveBeenCalled();
  vi.stubGlobal('confirm', () => true);
  fireEvent.click(screen.getByRole('button', { name: 'Quit Legatum' }));
  expect(exit).toHaveBeenCalledOnce();
});

it('Exit to title returns to the title screen', () => {
  openMenu();
  fireEvent.click(screen.getByRole('button', { name: 'Exit to title' }));
  expect(useGame.getState().screen).toBe('title');
});
