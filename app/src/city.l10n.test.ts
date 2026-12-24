// The city pass (6.3) keeps engine ids and city names English while the player's city words come from the catalog.
import { afterEach, describe, expect, it } from 'vitest';
import { setLanguage, t } from './l10n';
import { shortBuyWhy, shortWhy, splitWallsName } from './mobile/trays/cityCards';
import { itemName, wallsUpgradeName } from './data';
import { projectRate } from './cityProgress';
import { plainReason, shortReason, turnsWord } from './whereToBuild';

afterEach(() => setLanguage('en', { persist: false }));

describe('Russian city UI (6.3)', () => {
  it('speaks the production, queue and buy words in Russian', () => {
    setLanguage('ru', { persist: false });
    expect(shortWhy('Settler needs population 2 (currently 1)')).toBe('Нужно население: 2');
    expect(shortWhy('Requires Library')).toBe('Нужно: Library');
    expect(shortBuyWhy('Costs 120 Gold. You have 60.', 120, 60)).toBe('Не хватает 60 золота');
    expect(shortReason('This city\'s Forge is idle (no Iron)', 'Iron')).toBe('Бездействует: Forge (нет ресурса Iron)');
    expect(plainReason('Requires population 3 (currently 2)')).toBe('Нужно население 3 (сейчас 2)');
    expect(turnsWord(2)).toBe('2 хода');
    const gold = { food: 0, production: 0, gold: 3, science: 0 };
    expect(projectRate('Gold', { total: gold, sources: [{ label: 'Gold project (50% of 6)', yields: gold }] }, 'Rome', 1, { growth_threshold: 10, food_stored: 0 })).toBe('+3 Золото/ход');
  });

  it('localizes walls while keeping city names as the engine writes them', () => {
    setLanguage('ru', { persist: false });
    const walls = itemName({ kind: 'Building', building: 'Walls' });
    expect(wallsUpgradeName(0, walls)).toBe('Улучшить Стены (+10%)');
    expect(splitWallsName(wallsUpgradeName(0, walls))).toEqual({ name: 'Улучшить Стены', note: '+10% к здоровью: Стены' });
    expect(t('ui.city.common.closeNamed', { name: 'Bern' })).toBe('Закрыть: Bern');
  });

  it('switches back to English at once', () => {
    setLanguage('ru', { persist: false });
    expect(shortWhy('The hangar is full')).toBe('Ангар заполнен');
    setLanguage('en', { persist: false });
    expect(shortWhy('The hangar is full')).toBe('Hangar full');
  });
});
