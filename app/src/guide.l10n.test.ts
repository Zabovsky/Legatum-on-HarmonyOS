// @vitest-environment happy-dom
// The Guide pass (6.10–6.11) keeps engine numbers as they are, while start, turns, cities and combat read the catalog.
import { createElement, act } from 'react';
import { createRoot } from 'react-dom/client';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it } from 'vitest';
import { setLanguage, t } from './l10n';
import { GUIDE_SECTIONS, GuideContent } from './ui/GuideContent';
import { GuideDialog } from './ui/GuideDialog';
import { treatyDefinition } from './treaties';
import { treatyLabel } from './diplomacy';
import { giftArrivesText } from './deals';
import { RULES } from './data';
import { allianceTerms } from './treaties';
import { HOLD_TURNS } from './victoryHold';
import { useGame } from './store';
import type { PlayerView } from './types';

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

describe('Russian Guide victory and factions (6.12-a)', () => {
  const rest = (section: 'victory' | 'factions', extra: { phone?: boolean; native?: boolean } = {}) =>
    renderToStaticMarkup(createElement(GuideContent, { section, ...extra }));

  it('speaks the victory and factions chapters in Russian', () => {
    setLanguage('ru', { persist: false });
    expect(GUIDE_SECTIONS.find((s) => s.id === 'victory')!.label).toBe('Гонка победы');
    expect(GUIDE_SECTIONS.find((s) => s.id === 'factions')!.label).toBe('Народы');
    for (const native of [false, true]) {
      const text = rest('victory', { phone: native, native });
      expect(text).not.toContain('guide.victory.');
      expect(text).toContain('Достичь цели мало');
      expect(text).toContain(`удерживает</b> цель в конце ${HOLD_TURNS} ходов подряд`);
      expect(text).toContain('Одна карта на эпоху.');
      expect(text).toContain('Карты эпох — Античности, Средневековья');
      expect(text).toContain('Смирение гордецов.');
      expect(text).toContain('исходную столицу нельзя, даже Кельтов');
      expect(text).toContain('Завод Форда в Хайленд-Парке (Конвейер, +3 Производство)');
      expect(text).toContain('Постройте Налоговую палату в каждом своём городе');
    }
    expect(rest('victory')).toContain('Нажмите «Оплатить» на карте в гонке VP');
    expect(rest('victory', { phone: true, native: true })).toContain('<b>Карта эпохи</b> под своей строкой');
    // Decadence is an opted-in rule: with it on, its paragraph is Russian too (the store is read live, so a DOM render).
    const { views, seat } = useGame.getState();
    useGame.setState({ seat: 0, views: [{ rule_experiments: { decadence_slope: 45 } } as PlayerView] });
    const host = document.body.appendChild(document.createElement('div'));
    const root = createRoot(host);
    act(() => root.render(createElement(GuideContent, { section: 'victory' })));
    const decadence = host.innerHTML;
    act(() => root.unmount());
    host.remove();
    useGame.setState({ views, seat });
    expect(decadence).toContain('<b>Упадок.</b>');
    expect(decadence).toContain('Сам по себе Упадок юнитов не заставляет дезертировать');
    expect(decadence).toContain('например из процентов Швейцарии');
    const factions = rest('factions');
    expect(factions).toContain('<h3>Рим</h3>');
    expect(factions).toContain('<b>Сила:</b>');
    expect(factions).toContain('<b>Цена:</b>');
    expect(factions).toContain('Каждая цель народа даёт');
  });

  it('keeps English victory and factions text for the existing Guide tests', () => {
    for (const native of [false, true]) {
      const text = rest('victory', { phone: native, native });
      expect(text).toContain('Reaching the target is not enough');
      expect(text).toContain('<b>holds</b> its target at the end of');
      expect(text).toContain('One card per Age.');
      expect(text).toContain('The last surviving team also wins.');
    }
    expect(rest('victory')).toContain('Press G to open an available goal action.');
    expect(rest('factions')).toContain('<b>Strength:</b>');
    expect(GUIDE_SECTIONS.find((s) => s.id === 'victory')!.label).toBe('The victory race');
  });
});

describe('Russian Guide controls, credits and shell (6.12-b)', () => {
  const part = (section: 'controls' | 'credits', extra: { phone?: boolean; native?: boolean } = {}) =>
    renderToStaticMarkup(createElement(GuideContent, { section, ...extra }));

  it('speaks the controls and credits chapters in Russian', () => {
    setLanguage('ru', { persist: false });
    expect(GUIDE_SECTIONS.map((s) => s.label)).toEqual(['Начните поход', 'Первые ходы', 'Города и исследования', 'Одновременный бой', 'Гонка победы', 'Народы', 'Управление и сохранения', 'Титры']);
    for (const native of [false, true]) {
      const controls = part('controls', { phone: native, native });
      expect(controls).not.toContain('guide.');
      expect(controls).toContain('<dt>Escape</dt>');
      expect(controls).toContain('Закрывает панель, отменяет выбор цели или снимает выделение.');
      expect(controls).toContain('«Меню → Сохранить в файл»');
      expect(controls).toContain('<h3>Помощь, когда она нужна</h3>');
    }
    expect(part('controls')).toContain('<dt>Коснитесь, затем ещё раз</dt>');
    expect(part('controls', { phone: true, native: true })).toContain('<dt>Карта мира</dt>');
    const credits = part('credits');
    expect(credits).not.toContain('guide.');
    expect(credits).toContain('<h3>Графика</h3>');
    expect(credits).toContain('<h3>Музыка</h3>');
    expect(credits).toContain('переработано для Legatum');
    expect(credits).toContain('>Источник</a>');
    expect(credits).toContain('<summary>Полные титры звуков</summary>');
  });

  it('speaks the Guide dialog shell in Russian', () => {
    setLanguage('ru', { persist: false });
    const dialog = renderToStaticMarkup(createElement(GuideDialog, {})).replace(/<!-- -->/g, '');
    expect(dialog).toContain('<h1 id="guide-title">Как играть</h1>');
    expect(dialog).toContain('aria-label="Закрыть «Как играть»"');
    expect(dialog).toContain('Содержание');
    expect(dialog).toContain('Титры');
    expect(dialog).not.toContain('How to Play');
    expect(dialog).not.toContain('Contents');
  });

  it('keeps English controls, credits and shell text for the existing Guide tests', () => {
    for (const native of [false, true]) {
      const controls = part('controls', { phone: native, native });
      expect(controls).toContain('Online games cannot go back.');
    }
    expect(part('controls')).toContain('The advisor stays off because spectators give no orders.');
    expect(part('controls')).toContain('<dt>Tap, then tap again</dt>');
    expect(part('controls', { phone: true, native: true })).toContain('<dt>World map</dt>');
    expect(part('controls')).toContain('<kbd>[</kbd> and <kbd>]</kbd>');
    expect(part('credits')).toContain('<h3>Artwork</h3>');
    expect(part('credits')).toContain('>Source</a>');
    const dialog = renderToStaticMarkup(createElement(GuideDialog, {})).replace(/<!-- -->/g, '');
    expect(dialog).toContain('<h1 id="guide-title">How to Play</h1>');
    expect(dialog).toContain('aria-label="How to Play chapters"');
    expect(dialog).toContain('<div class="guide-label">Contents</div>');
    expect(dialog).toMatch(/How to Play\s+<kbd>Esc<\/kbd>\s+Return/);
    expect(GUIDE_SECTIONS.find((s) => s.id === 'controls')!.label).toBe('Controls & saves');
  });
});

