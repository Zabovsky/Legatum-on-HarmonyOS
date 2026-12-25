// @vitest-environment happy-dom
// The Guide pass (6.10) keeps engine numbers as they are, while start and turns read the catalog.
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

const chapter = (section: 'start' | 'turns') => renderToStaticMarkup(createElement(GuideContent, { section }));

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
