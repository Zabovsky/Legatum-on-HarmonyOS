// The diplomacy pass (6.7a) keeps engine ids, resource ids and city names as they are, while the player reads the catalog.
import { afterEach, describe, expect, it } from 'vitest';
import { setLanguage, t } from './l10n';
import { incomingOfferHeadline, offerGoldForecast, sentOfferGold, giftShort } from './deals';
import { notMetText, treatyLabel } from './diplomacy';
import { treatyDefinition } from './treaties';
import { dealName, dealSubject } from './dealDraft';
import { goalDialogHeading } from './goalActionModel';
import { peopleInSentence, treatyWord, withPeople } from './diploL10n';
import type { PlayerView } from './types';

afterEach(() => setLanguage('en', { persist: false }));

const view = {
  me: 0, team: 0,
  players: [
    { id: 0, faction: 'Rome', name: 'Ada', team: 0 },
    { id: 1, faction: 'Sparta', name: 'AI', team: 1 },
    { id: 2, faction: 'Aztecs', name: 'AI', team: 2 },
  ],
} as unknown as PlayerView;

describe('Russian diplomacy (6.7a)', () => {
  it('speaks treaties, offers and gifts in Russian and keeps city names', () => {
    setLanguage('ru', { persist: false });
    expect(treatyLabel('OpenBorders')).toBe('Открытые границы');
    expect(treatyWord('Alliance')).toBe('Союз');
    expect(treatyDefinition('OpenBorders')).toBe('Ваши юниты могут входить на землю друг друга. Любая сторона может закрыть границы бесплатно.');
    expect(incomingOfferHeadline('Sparta', { kind: 'Peace', gold: 40 })).toBe('Sparta предлагает Мир и 40 Золото');
    expect(incomingOfferHeadline('Aztecs', { kind: 'Alliance' })).toBe('Aztecs предлагают союз');
    expect(sentOfferGold({ gold: 40 })).toBe('Вы платите 40 Золото, если они согласятся.');
    expect(offerGoldForecast({ ...view, economy: { gold: 120, gold_per_turn: { total: 15, parts: [] } } } as unknown as PlayerView, 40, []))
      .toEqual({ tone: 'cost', text: 'Вы платите 40 Золото, когда они согласятся.' });
    expect(giftShort({ promised: 50, arrives: 0 })).toBe('Сначала идут другие ваши платежи, поэтому для этого дара золота не остаётся.');
    expect(notMetText("You haven't met this empire yet: India", 'Индия')).toBe('Вы ещё не встретили Индия: India');
    expect(t('ui.diplo.panel.makeDeal')).toBe('Заключить сделку');
    expect(t('ui.diplo.deal.propose')).toBe('Предложить сделку');
    expect(t('ui.diplo.deal.goldLess', { n: 10 })).toBe('на 10 Золото меньше');
    expect(t('ui.diplo.goal.headingSwarm')).toBe('Зажечь Новый огонь?');
    expect(goalDialogHeading(view, 'Swarm')).toBe('Зажечь Новый огонь?');
    expect(t('ui.diplo.goal.tombHeldLine', { city: 'Harmonia' })).toBe('Стоит в Harmonia');
    expect(t('ui.diplo.panel.emblem', { kind: treatyWord('OpenBorders') })).toBe('эмблема: Открытые границы');
  });

  it('uses people cases for deal names and keeps engine ids as parse keys', () => {
    setLanguage('ru', { persist: false });
    expect(dealName(view, 1)).toBe('Спарта');
    expect(dealSubject(view, 2)).toBe('Ацтеки');
    expect(withPeople('Sparta')).toBe('со Спартой');
    expect(peopleInSentence('Aztecs')).toBe('Ацтеки');
    expect(t('ui.diplo.trade.atWar')).toBe('Война: сначала заключите мир.');
    expect(t('ui.diplo.panel.protectedPrefix')).toBe('Защищены до хода');
  });

  it('switches back to English at once', () => {
    setLanguage('ru', { persist: false });
    expect(treatyLabel('OpenBorders')).toMatch(/Открытые границы/);
    setLanguage('en', { persist: false });
    expect(treatyLabel('OpenBorders')).toBe('Open Borders');
    expect(incomingOfferHeadline('Sparta', { kind: 'Peace', gold: 40 })).toBe('Sparta offers Peace and 40 Gold');
    expect(incomingOfferHeadline('Sparta', { kind: 'Alliance' })).toBe('Sparta offers an Alliance');
    expect(sentOfferGold({ gold: 40 })).toBe('You pay 40 Gold if they accept.');
    expect(t('ui.diplo.panel.makeDeal')).toBe('Make a deal');
    expect(t('ui.diplo.deal.propose')).toBe('Propose deal');
    expect(goalDialogHeading(view, 'Swarm')).toBe('Kindle the New Fire?');
    expect(t('ui.diplo.panel.emblem', { kind: 'Open Borders' })).toBe('Open Borders emblem');
  });
});
