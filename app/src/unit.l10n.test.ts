// The unit pass (6.4) keeps engine ids, city names and the engine's English refusals as they are, while the unit's own words come from the catalog.
import { afterEach, describe, expect, it } from 'vitest';
import { setLanguage, t } from './l10n';
import { counted } from './plural';
import { disbandTip } from './ui/UnitPanel';
import { constantinopleWallsLine, tileDefenceText } from './ui/TileCard';
import { improvementReason, upgradeCheck } from './ui/UnitImprovements';
import { shareLabel } from './ui/ForecastCard';
import type { PlayerView, UnitView } from './types';

afterEach(() => setLanguage('en', { persist: false }));

const NO_IRON = 'No Iron to spare: all 6 of your Iron are in use. Bring another Iron deposit inside your borders, or build a Mine on one for +1 Iron.';

/** A Spearman on its owner's tile, with six Iron all in use and Mathematics known. */
function spearman(): { view: PlayerView; unit: UnitView } {
  const view = {
    me: 0, players: [{ id: 0, faction: 'Greece', name: 'Ada', team: 0 }], width: 1, height: 1,
    tiles: [{ q: 0, r: 0, terrain: 'Grassland', owner: 0 }],
    cities: [], units: [], research: { known: ['Mathematics'] },
    supply: [{ resource: 'Iron', revealed: true, spare: 0, supplied: { total: 6 }, used: { total: 6 }, idle: [], held: [] }],
  } as unknown as PlayerView;
  const unit = { id: 7, kind: 'Spearman', owner: 0, pos: { q: 0, r: 0 }, military: true, upgrade_to: 'Phalangite', upgrade_need: 'Iron', upgrade_cost: 60, upgrade_breakdown: { total: 60, parts: [] } } as unknown as UnitView;
  return { view, unit };
}

describe('Russian unit UI (6.4)', () => {
  it('speaks the orders and the tile in Russian', () => {
    setLanguage('ru', { persist: false });
    expect(disbandTip(undefined)).toBe('Расформировать юнит навсегда.');
    expect(disbandTip(3)).toBe('Расформировать юнит навсегда. Экономит 3 золота за ход.');
    expect(t('ui.unit.panel.fortifyTip', { how: t('ui.unit.panel.fortifyHow'), coast: '', closed: '', wait: '' })).toBe(
      'Стоять здесь, лечась и укрепляясь, пока не прикажете иное или в радиусе ходов юнита не появится новый вражеский военный юнит. Враги, уже стоявшие так близко при этом приказе, юнита не будят.');
    expect(tileDefenceText(5)).toBe('+5 к обороне');
    expect(t('ui.unit.tile.costs', { n: counted(2, 'ход', 'ходов', 'хода') })).toBe('Стоит 2 хода');
  });

  it('reads the engine\'s English refusal and answers in Russian, ids intact', () => {
    setLanguage('ru', { persist: false });
    expect(improvementReason(NO_IRON, 'Iron', spearman().view)).toBe(
      'Улучшение: нужно 1 Железо. Все ваши 6 Железо заняты: заведите на своей территории ещё одно месторождение Железо или постройте на нём Рудник (+1 Железо).');
    expect(improvementReason(`Siege: ${NO_IRON[0].toLowerCase()}${NO_IRON.slice(1)}`, 'Iron', spearman().view)).toMatch(/^Осада: нужно 1 Железо\. /);
    const { view, unit } = spearman();
    const check = upgradeCheck(unit, view, 500)!;
    // The technology and the resource are display names; the id stays on the unit.
    expect(check.needs.map((n) => n.label)).toEqual(['Математика', 'на своей территории', '60 золота', 'поставка Железо: нужна 1 свободная, у вас нет']);
    expect(unit.upgrade_need).toBe('Iron');
    expect(shareLabel(view, { unit: 7, kind: 'Spearman' }, 7, { q: 0, r: 0 })).toMatch(/^Этот юнит: /);
  });

  it('switches back to English at once', () => {
    setLanguage('ru', { persist: false });
    expect(disbandTip(undefined)).toBe('Расформировать юнит навсегда.');
    setLanguage('en', { persist: false });
    expect(disbandTip(undefined)).toBe('Remove this unit permanently.');
    expect(improvementReason(NO_IRON, 'Iron', spearman().view)).toBe(
      'Upgrade needs 1 Iron. Your 6 Iron are all in use: bring another Iron deposit inside your borders, or build a Mine on one (+1 Iron).');
    expect(shareLabel(spearman().view, { unit: 7, kind: 'Spearman' }, 7, { q: 0, r: 0 })).toBe('This Spearman');
    expect(constantinopleWallsLine({ me: 0 } as unknown as PlayerView, { owner: 0 })).toMatch(/^Walls of Constantinople: \d+ VP while they stand\. Lose the city and they are destroyed$/);
  });
});
