// Online: the other human players whose computers are not connected right now. Their seats do not hold
// up the turn (the host ends it without them: a Hard AI plays an absent player's empire, and an empire
// with nobody to come back, or with orders already queued, gets no new orders), so the game says who is
// away and asks before a Ready that would end the turn without them.
import type { State } from './store';
import { empireOfPlayer, unmetPlayer } from './empires';
import { factionName } from './data';
import { t } from './l10n';

export interface AwayPlayer {
  /** The seat name, e.g. "Alice". */
  name: string;
  /** The empire, named by its faction, e.g. "India"; "Alice's empire" before this seat has met it. */
  empire: string;
  /** A Hard AI plays this empire's turn until the player rejoins. */
  standIn: boolean;
}

export function awayPlayers(s: Pick<State, 'client' | 'net' | 'views' | 'seat'>): AwayPlayer[] {
  if (s.client?.kind !== 'remote' || !s.net || s.net.conn !== 'open') return [];
  const view = s.views?.[s.seat];
  return s.net.seats
    .filter((st) => st.seat !== s.net!.mySeat && !st.connected)
    .filter((st) => view?.players.find((p) => p.id === st.player)?.alive !== false)
    .map((st) => {
      const name = st.name || t('ui.game.common.aPlayer');
      return {
        name,
        empire: !view?.players.some((p) => p.id === st.player) ? factionName(st.faction)
          : unmetPlayer(view, st.player) ? t('ui.game.common.empireOfPlayer', { name }) : empireOfPlayer(view, st.player),
        standIn: !!st.stand_in,
      };
    });
}

/** "Alice", "Alice and Bo", "Alice, Bo and Cy". */
export function namesList(names: string[]): string {
  return names.length <= 1 ? (names[0] ?? '') : t('ui.game.common.namesList', { list: names.slice(0, -1).join(', '), last: names[names.length - 1] });
}

/** One line on who is away and what that means for their empires. */
export function awayLine(away: AwayPlayer[], when: 'until' | 'turn'): string {
  const line = (group: AwayPlayer[], standIn: boolean): string => {
    if (!group.length) return '';
    const one = group.length === 1;
    const who = namesList(group.map((a) => a.name));
    const empires = namesList(group.map((a) => a.empire));
    if (when === 'turn') {
      if (standIn) return t(one ? 'ui.game.away.turnAiOne' : 'ui.game.away.turnAiMany', { who, empires });
      return t(one ? 'ui.game.away.turnOne' : 'ui.game.away.turnMany', { who, empires });
    }
    if (standIn) return t(one ? 'ui.game.away.untilAiOne' : 'ui.game.away.untilAiMany', { who, empires });
    return t(one ? 'ui.game.away.untilOne' : 'ui.game.away.untilMany', { who, empires });
  };
  return [line(away.filter((a) => a.standIn), true), line(away.filter((a) => !a.standIn), false)].filter(Boolean).join(' ');
}
