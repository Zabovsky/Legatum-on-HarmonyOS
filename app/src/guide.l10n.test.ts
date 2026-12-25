// @vitest-environment happy-dom
// The Guide pass (6.10–6.11) keeps engine numbers as they are, while start, turns, cities and combat read the catalog.
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it } from 'vitest';
import { setLanguage, t } from './l10n';
import { GUIDE_SECTIONS, GuideContent } from './ui/GuideContent';
import { treatyDefinition } from './treaties';
import { treatyLabel } from './diplomacy';
import { giftArrivesText } from './deals';
import { RULES } from './data';
import { allianceTerms } from './treaties';

afterEach(() => setLanguage('en', { persist: false }));

const chapter = (section: 'start' | 'turns' | 'cities' | 'combat', extra: { phone?: boolean; native?: boolean } = {}) =>
  renderToStaticMarkup(createElement(GuideContent, { section, ...extra }));

describe('Russian Guide start and turns (6.10)', () => {
  it('speaks the first two chapters in Russian', () => {
    setLanguage('ru', { persist: false });
    expect(GUIDE_SECTIONS.find((s) => s.id === 'start')!.label).toBe('Начните поход');
    expect(GUIDE_SECTIONS.find((s) => s.id === 'turns')!.label).toBe('Первые ходы');
    const start = chapter('start');
    const turns = chapter('turns');
    expect(start).toContain('Ведите империю, исследуйте руины');
    expect(start).toContain('Другие команды начинают в Мире, с закрытыми границами');
    expect(start).toContain(`Обычная партия кончается на ходе ${RULES.defaultTurnLimit}`);
    expect(turns).toContain('Столица уже стоит');
    expect(turns).toContain('Выберите, что она строит на ходе 1');
    expect(turns).toContain('не могут атаковать юниты или города другой империи, пока одна сторона не объявит войну');
    expect(turns).toContain('Дипломатия: Мир, Союз или Война');
    expect(turns).toContain(`<b>${treatyLabel('Peace')}</b> ${treatyDefinition('Peace')}`);
    expect(turns).toContain('Объявить Войну в Мире — внезапная война');
    expect(turns).toContain(`Каждая империя платит ${allianceTerms().upkeep} Золото за каждый свой город каждый ход`);
    expect(turns).toContain('Когда половина знает Сталеварение');
    expect(turns).toContain(giftArrivesText());
    expect(t('guide.start.soloTitle')).toBe('Одиночная игра');
  });

  it('keeps English chapter text for the existing Guide tests', () => {
    const start = chapter('start');
    const turns = chapter('turns');
    expect(start).toContain('Other teams start at Peace, with closed borders');
    expect(turns).toContain('Choose what it builds on turn 1');
    expect(turns).toContain('can’t attack another empire’s units or cities until one side declares War');
    expect(turns).toContain('Diplomacy: Peace, Alliance or War');
    expect(turns).toContain('Coming from other 4X games');
    expect(turns).toContain('Once half know Steel, their Howitzers and later guns fire over hills, forests and mountains at units they can see, like yours.');
  });

  it('switches the Guide chapters back to English at once', () => {
    setLanguage('ru', { persist: false });
    expect(chapter('start')).toMatch(/империю/);
    setLanguage('en', { persist: false });
    expect(chapter('start')).toContain('Lead an empire, explore ruins');
  });
});

describe('Russian Guide cities and combat (6.11)', () => {
  it('speaks the cities and combat chapters in Russian', () => {
    setLanguage('ru', { persist: false });
    expect(GUIDE_SECTIONS.find((s) => s.id === 'cities')!.label).toBe('Города и исследования');
    expect(GUIDE_SECTIONS.find((s) => s.id === 'combat')!.label).toBe('Одновременный бой');
    const cities = chapter('cities');
    const combat = chapter('combat');
    expect(cities).toContain('Население — это земля');
    expect(cities).toContain('Каждая единица населения съедает 2 Еда за ход');
    expect(cities).toContain('Свод законов делает ещё один город бесплатным');
    expect(cities).toContain('Выберите город, выберите «Купить клетку», затем нажмите выделенную клетку на карте');
    expect(cities).toContain('Индия может основывать их в трёх клетках');
    expect(cities).toContain('Когда вы знаете Образование, технология, которую знает другая империя, стоит ещё на 5% меньше');
    expect(cities).toContain('Письменность (Библиотека для Науки)');
    expect(cities).toContain('спартанскую Агогэ');
    expect(combat).toContain(`Линия ближнего боя становится примерно на ${RULES.eraCurve.stepPercent[0]}% сильнее каждую эпоху`);
    expect(combat).toContain('Щёлкните врага в радиусе правой кнопкой, чтобы выстрелить, или выберите «Дальний бой»');
    expect(combat).toContain('Монголы никогда не строят и не улучшают Стены');
    expect(combat).toContain('Замок оккупации');
    expect(t('guide.cities.growthTitle')).toBe('Рост и производство');
    expect(t('guide.combat.fightTitle')).toBe('Деритесь на своих условиях');
  });

  it('keeps English cities and combat text for the existing Guide tests', () => {
    const cities = chapter('cities');
    const combat = chapter('combat');
    expect(cities).toContain('Population is territory');
    expect(cities).toContain('Each point of population eats 2 Food a turn');
    expect(cities).toContain('Select a city, choose Buy a tile, then click a highlighted tile on the map');
    expect(cities).toContain('Once you know Education, a technology another empire knows costs a further 5% less.');
    expect(combat).toContain('The melee line grows about');
    expect(combat).toContain('The Mongols never build or upgrade Walls, in any era');
    expect(combat).toContain('Occupation lock.');
  });

  it('switches the cities and combat chapters back to English at once', () => {
    setLanguage('ru', { persist: false });
    expect(chapter('cities')).toMatch(/Население/);
    expect(chapter('combat')).toMatch(/ближнем бою/);
    setLanguage('en', { persist: false });
    expect(chapter('cities')).toContain('Population is territory');
    expect(chapter('combat')).toContain('Order a military unit into an enemy unit or city');
  });
});

