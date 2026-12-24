// The game-shell pass (6.2) keeps its engine keys and reads its words from the catalogs.
import { afterEach, describe, expect, it } from 'vitest';
import { setLanguage, t } from './l10n';
import { counted } from './plural';
import { connectionTip, connectionWord, noConnectionReason } from './connectionWords';
import { awayLine, namesList } from './awayPlayers';
import { seatConnText, seatStatusText } from './onlineSeats';
import { endTurnPrimaryLabel } from './ui/EndTurnConfirmation';
import { holdWhen, holdWords } from './raceView';
import type { SeatRow } from './onlineSeats';
import type { NetState } from './store';
import type { VpRow } from './vpModel';

afterEach(() => setLanguage('en', { persist: false }));

describe('Russian game shell (6.2)', () => {
  it('names the connection, away seats and seat rows in Russian', () => {
    setLanguage('ru', { persist: false });
    expect(connectionWord('open')).toBe('В сети');
    expect(connectionWord('closed')).toBe('Отключено');
    expect(noConnectionReason('reconnecting')).toContain('Переподключаемся');
    const tip = connectionTip({ conn: 'open', status: { is_local: true } } as unknown as Pick<NetState, 'conn' | 'status'>);
    expect(tip).toContain('не закрывайте');
    expect(awayLine([{ name: 'Alice', empire: 'Византия', standIn: false }], 'until'))
      .toBe('Alice не на связи, поэтому Византия не получает новых приказов.');
    expect(namesList(['Alice', 'Bo', 'Cy'])).toBe('Alice, Bo и Cy');
    expect(seatStatusText('Away · AI plays' as SeatRow['status'])).toBe('Не на связи · играет ИИ');
    expect(seatConnText('not connected')).toBe('не на связи');
  });

  it('reads the turn controls, counters and end-turn labels from the Russian catalog', () => {
    setLanguage('ru', { persist: false });
    expect(t('ui.game.common.endTurn')).toBe('Закончить ход');
    expect(t('ui.game.seatbar.turnDetails', {
      orders: counted(2, t('ui.game.counts.orderOne'), t('ui.game.counts.orderMany'), t('ui.game.counts.orderFew')),
    })).toBe('Детали хода · 2 приказа');
    expect(t('ui.game.seatbar.turnDetails', {
      orders: counted(5, t('ui.game.counts.orderOne'), t('ui.game.counts.orderMany'), t('ui.game.counts.orderFew')),
    })).toBe('Детали хода · 5 приказов');
    expect(t('ui.game.topbar.turnLimitVp', {
      left: counted(2, t('names.counted.turn.one'), t('names.counted.turn.many'), t('names.counted.turn.few')),
      last: 40,
      note: '',
    })).toContain('2 хода до хода 40');
    expect(endTurnPrimaryLabel({ kind: 'city', id: 1, label: 'Choose what Bern builds' }, [])).toBe('Выберите производство');
    expect(endTurnPrimaryLabel(null, [{ name: 'Alice' }])).toBe('Ждать: Alice');
    expect(kindLabel('promotion', 'Promote Crossbowman: choose a veteran specialization')).toBe('Повысить: Crossbowman');
  });

  it('declines and holds turns with Russian plurals, and switches back at once', () => {
    setLanguage('ru', { persist: false });
    expect([0, 1, 2, 5, 21].map(holdWhen)).toEqual(['в этом ходу', 'через 1 ход', 'через 2 хода', 'через 5 ходов', 'через 21 ход']);
    const mine = { isMine: true, members: [{}], hold: { left: 2 }, unmet: false, label: 'You' } as unknown as VpRow;
    expect(holdWords(mine)).toBe('Вы побеждаете через 2 хода');
    setLanguage('en', { persist: false });
    expect(t('ui.game.common.endTurn')).toBe('End turn');
    expect(holdWhen(2)).toBe('in 2 turns');
  });
});

function kindLabel(kind: 'promotion', label: string): string {
  return endTurnPrimaryLabel({ kind, id: 1, label } as Parameters<typeof endTurnPrimaryLabel>[0], []);
}
