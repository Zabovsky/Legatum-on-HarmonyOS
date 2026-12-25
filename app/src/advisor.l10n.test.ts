// The advisor pass (6.13) keeps city names and the Hard plan's ids as they are, while the advisor's own words come from the catalog.
import { afterEach, describe, expect, it } from 'vitest';
import { setLanguage, t } from './l10n';
import { pluralWord } from './plural';
import { advisorTemplate, advisorText, advisorWhy } from './ui/advisorModel';
import { stepInstruction } from './ui/Advisor';
import type { Order, PlayerView } from './types';

afterEach(() => setLanguage('en', { persist: false }));

const VIEW = { me: 0 } as unknown as PlayerView;

describe('Russian advisor UI (6.13)', () => {
  it('speaks the advice and the steps in Russian', () => {
    setLanguage('ru', { persist: false });
    expect(advisorWhy({ type: 'FoundCity' } as Order, VIEW)).toBe('Новый город даст империи простор для роста.');
    expect(advisorWhy({ type: 'SetAutomation', automation: 'Explore' } as Order, VIEW)).toBe('Разведка находит места для городов, руины и соперников.');
    expect(advisorWhy({ type: 'Pillage', unit: 1 } as unknown as Order, VIEW)).toBe('Грабёж лишает вражескую клетку бонуса, пока её не починят.');
    expect(advisorWhy({ type: 'SleepUnit', unit: 1 } as unknown as Order, VIEW)).toBe('Сон оставит юнита на месте. Близкий враг может его разбудить.');
    expect(t('advisor.model.why.ratio', {
      units: 2, unitWord: pluralWord(2, 'военный юнит', 'военных юнитов', 'военных юнита'),
      cities: 2, cityWord: pluralWord(2, 'город', 'городов', 'города'),
    })).toBe('У вас 2 военных юнита на 2 города.');
    // The step keeps pointing at its control after the shell's chrome re-points it.
    const queueStep = { instruction: advisorText('advisor.model.researchSteps.queueNext', { press: 'Коснитесь', tech: 'Математика' }), target: null };
    expect(stepInstruction(queueStep, 'tech-queue')).toBe('Коснитесь «В очередь».');
    expect(advisorTemplate(queueStep.instruction)?.key).toBe('advisor.model.researchSteps.queueNext');
  });

  it('switches back to English at once, literals intact', () => {
    setLanguage('ru', { persist: false });
    expect(advisorWhy({ type: 'FoundCity' } as Order, VIEW)).toBe('Новый город даст империи простор для роста.');
    setLanguage('en', { persist: false });
    expect(advisorWhy({ type: 'FoundCity' } as Order, VIEW)).toBe('A new city gives your empire more room to grow.');
    expect(advisorWhy({ type: 'SetAutomation', automation: 'Explore' } as Order, VIEW)).toBe('Exploring finds city sites, ruins and rivals.');
    expect(advisorWhy({ type: 'Pillage', unit: 1 } as unknown as Order, VIEW)).toBe('Pillaging stops the enemy tile’s improvement bonus until repaired.');
    expect(t('advisor.model.win.why', { target: 10, team: '', n: 6, limit: 40 }))
      .toBe('Get 10 victory points (VP) and keep them for 6 turns. If nobody does by turn 40, the most VP then wins.');
    const queueStep = { instruction: advisorText('advisor.model.researchSteps.queueNext', { press: 'Tap', tech: 'Mathematics' }), target: null };
    expect(stepInstruction(queueStep, 'tech-queue')).toBe('Tap + Queue.');
  });
});
