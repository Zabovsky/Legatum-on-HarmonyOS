import { hostedRoomId } from './net/hosting';
import { listedRoomName } from './net/roomName';
import type { ConnState } from './remote';
import type { NetState } from './store';
import { t } from './l10n';

/** The connection in a word or two. `closed` is over: nothing retries until the player rejoins. */
export function connectionWord(conn: ConnState): string {
  switch (conn) {
    case 'open': return t('ui.game.connection.online');
    case 'taken': return t('ui.game.connection.seatTaken');
    case 'closed': return t('ui.game.connection.disconnected');
    default: return t('ui.game.connection.reconnecting');
  }
}

/** Why the turn can't be ended while the connection is down. */
export function noConnectionReason(conn: ConnState | undefined): string {
  return conn === 'closed' || conn === 'taken'
    ? t('ui.game.connection.noConnectionClosed')
    : t('ui.game.connection.noConnectionReconnecting');
}

/** The host's tip: keep the tab open, and the game's name in the public list so friends can find it. */
function hostTip(roomId: string | null): string {
  const keep = t('ui.game.connection.hostKeep');
  return roomId ? t('ui.game.connection.hostListed', { keep, name: listedRoomName(roomId) }) : keep;
}

/** The connection in a sentence, for every state: a crowded bar shows only its mark. */
export function connectionTip(net: Pick<NetState, 'conn' | 'status'>): string {
  switch (net.conn) {
    case 'open': return net.status.is_local ? hostTip(hostedRoomId()) : t('ui.game.connection.connectedHost');
    case 'taken': return t('ui.game.shell.seatTaken');
    case 'closed': return t('ui.game.connection.disconnectedGame');
    default: return t('ui.game.connection.lostReconnecting');
  }
}
