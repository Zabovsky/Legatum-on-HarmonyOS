import { afterEach, describe, expect, it } from 'vitest';
import { setLanguage } from './l10n';
import { difficultyInfo, empiresLabel, gameLine, levelLabel, mapSizeLabel, newLobby, notes, setSlot } from './lobby';
import { savedDay } from './platform/accountFlow';

afterEach(() => setLanguage('en', { persist: false }));

describe('Russian setup and lobby words', () => {
  it('reads the catalog without translating the lobby keys', () => {
    setLanguage('ru', { persist: false });
    const lobby = newLobby('solo', '12345');
    expect(mapSizeLabel('Standard')).toBe('Стандартная');
    expect(empiresLabel(6)).toBe('6 империй');
    expect(levelLabel('Hard')).toBe('Сложный');
    expect(difficultyInfo('Normal')).toBe('Обычный ИИ.');
    expect(gameLine({ ...lobby, blitz: true })).toBe('40 ходов. Побеждает наибольший счёт.');
    let crowded = newLobby('solo', '12345');
    for (let i = 5; i >= 4; i--) crowded = setSlot(crowded, i, { kind: 'closed' });
    expect(notes(crowded)[0]).toContain('Рекомендуется');
    expect(savedDay(new Date(2026, 11, 17, 1).toISOString(), new Date(2026, 11, 17, 15))).toBe('Сегодня');
    expect(savedDay(new Date(2026, 11, 16, 23).toISOString(), new Date(2026, 11, 17, 15))).toBe('Вчера');
  });
});
