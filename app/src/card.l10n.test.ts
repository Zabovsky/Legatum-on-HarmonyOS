// The card-text pass (6.9a) keeps engine ids while itemCardText and itemDescription read the catalog.
import { afterEach, describe, expect, it } from 'vitest';
import { setLanguage } from './l10n';
import {
  BUILDING_KINDS, BUILDING_STATS, FACTION_INFO, FACTION_PIECES, FACTIONS, UNIT_KINDS, UNIT_STATS,
  itemCardText, itemDescription,
} from './data';

afterEach(() => setLanguage('en', { persist: false }));

describe('Russian card text (6.9a)', () => {
  it('speaks unit, building and improvement cards in Russian', () => {
    setLanguage('ru', { persist: false });
    expect(itemDescription({ kind: 'Unit', unit: 'Archer' })).toBe(
      '8 сила, 15 стрельба · дальность 2, ходов: 2. Бьёт с 2 клеток, и цель не может ответить.',
    );
    expect(itemDescription({ kind: 'Building', building: 'University' }, 'India')).toBe(
      '+4 Наука. Улучшает вашу постройку: Библиотека. Нужно население: 5.',
    );
    expect(itemDescription({ kind: 'Building', building: 'Granary' })).toBe(
      '+2 Еда. Затем с технологией Феодализм улучшается: Мельница.',
    );
    expect(itemDescription({ kind: 'Improvement', improvement: 'Farm', tile: { q: 0, r: 0 } })).toBe(
      'Улучшает обрабатываемую клетку этого города. Затем с технологией Севооборот сама становится: Орошаемая ферма.',
    );
    expect(itemCardText({ kind: 'Unit', unit: 'Cataphract' }, 'Mongols')).toBe(
      'Ещё и стреляет на дальность 2, цель не отвечает; выстрел не берёт город. Заменяет Катафрактария.',
    );
  });

  it('keeps English card lines byte-for-byte for the existing tests', () => {
    expect(itemDescription({ kind: 'Building', building: 'University' }, 'Byzantium')).toBe(
      '+4 Science. Upgrades your Library. Needs 5 population.',
    );
    expect(itemCardText({ kind: 'Unit', unit: 'Cataphract' }, 'Mongols')).toBe(
      'Also shoots, at range 2 with no return fire; a shot cannot take a city. Replaces Cataphract.',
    );
    for (const unit of UNIT_KINDS) {
      expect(itemDescription({ kind: 'Unit', unit })).toContain(UNIT_STATS[unit].blurb);
    }
    for (const building of BUILDING_KINDS) {
      expect(itemDescription({ kind: 'Building', building })).toContain(BUILDING_STATS[building].blurb);
    }
    for (const faction of FACTIONS) {
      const piece = FACTION_PIECES[faction];
      if (!piece || !FACTION_INFO[faction].unique || faction === 'Inca') continue;
      expect(itemDescription(piece.item, faction)).toBe(FACTION_INFO[faction].unique);
    }
  });

  it('switches back to English at once', () => {
    setLanguage('ru', { persist: false });
    expect(itemDescription({ kind: 'Building', building: 'Granary' })).toMatch(/Еда/);
    setLanguage('en', { persist: false });
    expect(itemDescription({ kind: 'Building', building: 'Granary' })).toBe('+2 Food. Upgrades to the Mill with Feudalism.');
  });
});
