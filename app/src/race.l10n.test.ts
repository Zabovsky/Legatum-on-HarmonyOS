// The Victory-race pass (6.7b) keeps engine ids and city names as they are, while the race words come from the catalog.
import { afterEach, describe, expect, it } from 'vitest';
import { setLanguage, t } from './l10n';
import { describeLocation } from './empires';
import { holdRule, turnsWord } from './victoryHold';
import { cappedGoalLabel } from './ui/goalText';
import { holdWhen, holdWords } from './raceView';
import { ledgerName, ordinal, partLabel } from './score';
import { cityWord, empiresCounted, empiresNotMet, treatyWord } from './raceCopy';
import type { VpRow } from './vpModel';

afterEach(() => setLanguage('en', { persist: false }));

const row = (label: string, over: Partial<VpRow> = {}): VpRow =>
  ({ team: 1, label, members: [{}], vp: 10, target: 10, rank: 1, isMine: false, unmet: false, tokens: [], pendingGoals: [], capitalStands: true, hold: { left: 4 }, ...over }) as unknown as VpRow;

describe('Russian Victory race (6.7b)', () => {
  it('speaks the hold rule, ranks and score parts in Russian', () => {
    setLanguage('ru', { persist: false });
    expect(turnsWord(10)).toBe('10 ходов');
    expect(holdRule(12, 10)).toBe('Наберите 12 VP и удерживайте их 10 ходов, чтобы победить. Если на конец хода VP станет меньше 12, счёт обнуляется.');
    expect(ordinal(1)).toBe('1-е');
    expect(ordinal(3)).toBe('3-е');
    expect(partLabel('Cities', 1)).toBe('1 город');
    expect(partLabel('Cities', 2)).toBe('2 города');
    expect(partLabel('Cities', 5)).toBe('5 городов');
    expect(ledgerName({ players: [] })).toBe('Ведомость счёта');
    expect(treatyWord('OpenBorders')).toBe('Открытые границы');
    expect(cityWord(2)).toBe('Города');
    expect(empiresCounted(2)).toBe('2 империи');
    expect(empiresNotMet(2)).toBe('2 империи ещё не встречены');
  });

  it('keeps city names and caps a Russian goal count the same way as English', () => {
    setLanguage('ru', { persist: false });
    expect(cappedGoalLabel('7 из 5')).toBe('5 из 5');
    expect(cappedGoalLabel('3 из 5')).toBe('3 из 5');
    expect(describeLocation({ at: { q: 0, r: 0 }, kind: 'city', name: 'Harmonia', tiles: 4, direction: 'E', from: 'Astra' }))
      .toBe('Ближайший город Harmonia примерно в 4 клетках E от Astra');
    expect(describeLocation(null, true)).toBe('Место неизвестно: города или юнита не видно');
    expect(t('ui.race.you')).toBe('Вы');
    expect(t('ui.race.page.title')).toBe('Гонка VP');
    expect(t('ui.race.empire.giveGold')).toBe('Дать золото');
  });

  it('agrees the hold countdown with the empire name in Russian', () => {
    setLanguage('ru', { persist: false });
    expect(holdWhen(0)).toBe('в этом ходу');
    expect(holdWhen(4)).toBe('через 4 хода');
    expect(holdWords(row('Rome'))).toMatch(/побеждает через 4 хода/);
    expect(holdWords(row('Mongols'))).toMatch(/побеждают через 4 хода/);
  });

  it('switches back to English at once', () => {
    setLanguage('ru', { persist: false });
    expect(holdRule(12, 10)).toMatch(/Наберите/);
    setLanguage('en', { persist: false });
    expect(holdRule(12, 10)).toBe('Reach 12 VP and hold it for 10 turns to win. Falling below 12 VP at any turn end resets the count to zero.');
    expect(cappedGoalLabel('7 of 5')).toBe('5 of 5');
    expect(ordinal(1)).toBe('1st');
    expect(partLabel('Cities', 2)).toBe('2 cities');
    expect(describeLocation(null)).toBe('Location unknown: not met yet');
    expect(treatyWord('Alliance')).toBe('Alliance');
  });
});
