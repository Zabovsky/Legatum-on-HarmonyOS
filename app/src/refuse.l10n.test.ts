// The refusal pass (6.6) keeps engine English as the parse source, while the player reads the catalog.
import { afterEach, describe, expect, it } from 'vitest';
import { setLanguage } from './l10n';
import { plainOrderError } from './format';
import { refusalLine, shortRefusal } from './orders';
import { foundCityBlocker, foundCityUnitBlocker, registerLiveView } from './settlement';
import { STOP_REASON, automationNoChoiceText } from './automation';
import { localizeCoreRefusal } from './orderRefuse';
import type { PlayerView, UnitView } from './types';

afterEach(() => setLanguage('en', { persist: false }));

describe('Russian order refusals (6.6)', () => {
  it('rewrites a parsed production refusal in Russian and keeps the city name', () => {
    setLanguage('ru', { persist: false });
    expect(plainOrderError('Bern cannot produce Field Cannon: Field Cannon needs population 4 (currently 2)'))
      .toBe('Bern: Полевая пушка, нужно население 4 (есть 2).');
    expect(plainOrderError('Queue item 2: Bern cannot produce Settler: Requires population 2 (currently 1)'))
      .toBe('Bern: Поселенец, нужно население 2 (есть 1).');
    expect(plainOrderError("Thun cannot produce Castle: Build Upgrade Walls instead."))
      .toBe('Thun: нельзя построить Castle. Вместо этого улучшите Стены.');
    expect(plainOrderError('War with Sparta starts next turn. You can attack then.'))
      .toBe('Война со Спартой начнётся в следующий ход. Атаковать можно тогда.');
    expect(plainOrderError('No route to that tile.')).toBe('Нет пути к этой клетке.');
    expect(plainOrderError('you are not at War with its owner; declare War first to attack there'))
      .toBe('вы не воюете с владельцем; сначала объявите войну');
  });

  it('reads the engine refusal on the city panel in Russian', () => {
    setLanguage('ru', { persist: false });
    expect(refusalLine('Queue item 1: Thun cannot produce Musketman: Requires Gunpowder'))
      .toBe('Thun: нельзя построить Мушкетёр. Нужно: Порох.');
    expect(shortRefusal('Hamburg cannot start Musketman: No Niter to spare: all 4 of your Niter are in use.'))
      .toBe('Мушкетёр: нельзя начать. Нет свободного Niter');
    expect(localizeCoreRefusal('Only one world wonder can be queued per empire'))
      .toBe('В очередь можно поставить только одно чудо света на империю');
    expect(localizeCoreRefusal('Your Musketman already has an order this turn (one per unit)'))
      .toBe('У Мушкетёр уже есть приказ на этот ход (один на юнит)');
    expect(localizeCoreRefusal('Cannot found a city on Mountains'))
      .toBe('Здесь нельзя основать город: Горы');
  });

  it('speaks founding and automation refusals in Russian', () => {
    setLanguage('ru', { persist: false });
    const view = {
      me: 0, width: 4, height: 4, team: 0,
      players: [{ id: 0, faction: 'Rome', name: 'Ada', team: 0 }, { id: 1, faction: 'Switzerland', name: 'AI', team: 1 }],
      diplomacy: { met: [], relations: [] },
      tiles: Array.from({ length: 16 }, (_, i) => ({ q: i % 4, r: Math.floor(i / 4), terrain: 'Plains' })),
      cities: [], units: [],
    } as unknown as PlayerView;
    registerLiveView(view, 0, { player_site_blockers: () => JSON.stringify(Array(16).fill({ Foreign: 1 })) } as never, () => true);
    expect(foundCityBlocker(view, { q: 0, r: 0 }, true)).toBe('Эта клетка принадлежит неизвестной империи');
    const settler = { id: 1, kind: 'Settler', owner: 0, pos: { q: 0, r: 0 }, hp: 100 } as unknown as UnitView;
    expect(foundCityUnitBlocker(view, { ...settler, kind: 'Archer' } as UnitView)).toBe(
      'Города основывают только поселенцы и римские ветераны ближнего боя.',
    );
    expect(STOP_REASON.Complete).toBe('исследовать больше нечего');
    expect(automationNoChoiceText()).toBe('Нет доступной экономической постройки. Выберите постройку на этот ход.');
  });

  it('switches back to English at once', () => {
    setLanguage('ru', { persist: false });
    expect(plainOrderError('Bern cannot produce Field Cannon: Field Cannon needs population 4 (currently 2)'))
      .toMatch(/Полевая пушка/);
    setLanguage('en', { persist: false });
    expect(plainOrderError('Bern cannot produce Field Cannon: Field Cannon needs population 4 (currently 2)'))
      .toBe('Bern needs 4 population for Field Cannon (has 2).');
    expect(refusalLine('Queue item 1: Thun cannot produce Musketman: Requires Gunpowder'))
      .toBe('Thun cannot produce Musketman: Requires Gunpowder.');
    expect(STOP_REASON.Damaged).toBe('health below 60');
  });
});
