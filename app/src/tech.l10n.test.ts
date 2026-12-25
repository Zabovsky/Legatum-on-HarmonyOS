// The research pass (6.5) keeps engine ids and the English effect lines as they are, while the player's research words come from the catalog.
import { afterEach, describe, expect, it } from 'vitest';
import { setLanguage, t } from './l10n';
import { FACTIONS, TECHS, familyNames, techCardEffectsFor } from './data';
import { arrivalText, treatiseNotice, turnsText } from './ui/eraResearch';
import { effectText, lockedText, unlockCardLine, type TechCardUnlock } from './ui/techCardUnlocks';
import { dockLines, queuedWords } from './mobile/pages/research/researchCards';
import { techCount } from './goalActions';
import type { ResearchView } from './types';

afterEach(() => setLanguage('en', { persist: false }));

const effect = (label: string): TechCardUnlock => ({
  label, key: null, icon: 'effect-insight', kind: 'Effect', yields: [], strength: null, upgradeFrom: null, notes: [], upgrades: [], unlock: null, locked: null, wonder: false, tech: 'Irrigation',
});

describe('Russian research UI (6.5)', () => {
  it('speaks the tree, the queue and the treatise in Russian', () => {
    setLanguage('ru', { persist: false });
    expect(t('ui.tech.panel.title')).toBe('Исследование');
    expect(t('ui.tech.clickTech')).toBe('Нажмите технологию, чтобы изучить её.');
    expect(turnsText(2)).toBe('2 хода');
    expect(arrivalText(12, 500)).toBe('готово на ходу 12');
    expect(techCount(3)).toBe('3 технологии');
    expect(queuedWords(2)).toBe('В очереди: второй');
    expect(dockLines([], [], 300)).toEqual({ head: 'Очередь пуста', names: '' });
    expect(familyNames('India', 'Library')).toBe('Библиотека, Университет и Исследовательская лаборатория');
  });

  it('reads the engine\'s English effect line and answers in Russian', () => {
    setLanguage('ru', { persist: false });
    expect(effectText('+1 Food in every city', 'India')).toBe('+1 Еда в каждом городе');
    expect(effectText('Spearmen can upgrade to Phalangites', 'India')).toBe('Копейщики улучшаются: Фалангиты');
    expect(effectText('Reveals Iron on the map', 'India')).toBe('Открывает Железо на карте');
    expect(unlockCardLine(effect('Land units cost 10% less Production'), 'India')).toBe('Сухопутные юниты на 10% дешевле');
    expect(lockedText({ locked: 'Pyramids was completed by Rome; only one can stand in the world.', unlock: null } as TechCardUnlock)).toMatch(/Рим/);
    expect(t('ui.tech.page.ofKnown', { known: 3, total: 12 })).toBe('3 из 12');
    const view = { me: 0, players: [{ id: 0, treatise: { price: 100, paid: 0 } }], turn: 10, research: { progress: 0 } as ResearchView, economy: { science_per_turn: { total: 10 } } };
    expect(treatiseNotice(view)).toMatch(/трактат/);
    for (const faction of FACTIONS) for (const tech of TECHS) for (const label of techCardEffectsFor(faction, tech)) {
      expect(effectText(label, faction), `${faction} ${tech}: ${label}`).not.toBe(label);
    }
  });

  it('switches back to English at once', () => {
    setLanguage('ru', { persist: false });
    expect(t('ui.tech.panel.title')).toBe('Исследование');
    setLanguage('en', { persist: false });
    expect(t('ui.tech.panel.title')).toBe('Research');
    expect(effectText('+1 Food in every city', 'India')).toBe('+1 Food in every city');
    expect(queuedWords(1)).toBe('Researching now');
  });
});
