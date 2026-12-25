// The map pass (6.8) keeps engine ids and city names as the engine writes them, while map, resource and wonder words come from the catalog.
import { afterEach, describe, expect, it } from 'vitest';
import { setLanguage, t } from './l10n';
import { displayName } from './l10n/display';
import { placeName } from './empires';
import { engineFixClause, ENGINE_RESOURCE_NAME, fixClause, resourceName, RESOURCE_INFO } from './resources';
import { ENGINE_WONDER_NAME, WONDER_INFO, wonderOfLabel } from './wonders';
import { splitAmounts } from './ui/amountParts';
import { fromOffset } from './hex';
import type { PlayerView } from './types';

afterEach(() => setLanguage('en', { persist: false }));

describe('Russian map UI (6.8)', () => {
  it('names resources and wonders in Russian and keeps city names as the engine writes them', () => {
    setLanguage('ru', { persist: false });
    expect(resourceName('Wheat')).toBe('Пшеница');
    expect(RESOURCE_INFO.Iron.name).toBe('Железо');
    expect(WONDER_INFO.GrandCanyon.name).toBe('Гранд-Каньон');
    expect(displayName('wonder', 'MountFuji')).toBe('Фудзи');
    const view = { cities: [{ name: 'Bern', pos: fromOffset(5, 5) }] } as unknown as PlayerView;
    expect(placeName(view, fromOffset(5, 5))).toBe('Bern');
    expect(placeName(view, fromOffset(7, 5))).toBe('2 клетки В от Bern');
    expect(t('ui.map.cards.foundCity')).toBe('Основать город');
    expect(t('ui.map.mini.aria')).toBe('Миникарта');
    expect(t('ui.map.lensUi.bestSpot')).toBe('Лучшее место');
    expect(t('ui.map.aria')).toMatch(/^Карта мира\./);
  });

  it('keeps engine resource phrases English for parsers while the player reads Russian', () => {
    setLanguage('ru', { persist: false });
    expect(ENGINE_RESOURCE_NAME.Iron).toBe('Iron');
    expect(engineFixClause('Iron', true)).toBe('Bring another Iron deposit inside your borders, or build a Mine on one for +1 Iron.');
    expect(fixClause('Iron', true)).toMatch(/железа/);
    expect(wonderOfLabel('Grand Canyon (+25%)')).toBe('GrandCanyon');
    expect(ENGINE_WONDER_NAME.GrandCanyon).toBe('Grand Canyon');
    expect(splitAmounts('нужно 1 Железо').some((s) => 'amount' in s && s.amount.unit === 'Iron')).toBe(true);
  });

  it('switches back to English at once', () => {
    setLanguage('ru', { persist: false });
    expect(resourceName('Iron')).toBe('Железо');
    setLanguage('en', { persist: false });
    expect(resourceName('Iron')).toBe('Iron');
    expect(WONDER_INFO.Uluru.name).toBe('Uluru');
    expect(fixClause('Coal', false)).toBe('Bring a Coal deposit inside your borders.');
  });
});
