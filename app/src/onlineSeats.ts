// Online: each seat's status as the seat list shows it (desktop ui/SeatBar.tsx::OnlineSeats, phone This turn rows in
// mobile/sheets/ThisTurnSheet.tsx). A human who is not connected reads "Away", or "Away · AI plays" while a Hard AI plays
// the seat, never "Planning" (legatum-ui, online lobby and dropped players).
import { unmetPlayer } from './empires';
import type { NetState } from './store';
import type { Faction, PlayerView } from './types';
import { t } from './l10n';

export interface SeatRow {
  seat: number;
  player: number;
  me: boolean;
  /** "You", or the seat's name. */
  name: string;
  /** The player's own name, for your own row's second line. */
  ownName: string | null;
  /** Null when unknown, or when this seat has not met the empire. */
  faction: Faction | null;
  /** Ready, Planning, Away, Away · AI plays, or Observing (an empire that fell). */
  status: 'Ready' | 'Planning' | 'Away' | 'Away · AI plays' | 'Observing';
  ready: boolean;
  connected: boolean;
  /** The connection in a word or two: online, offline, reconnecting…, open, not connected. */
  conn: string;
  orders: number;
  /** The host may let another device take this seat (the player is away and the seat still held for them). */
  canOpen: boolean;
  /** The host may take this player out of the seat. */
  canRemove: boolean;
}

/** The display words for a seat's status; the stored value stays English for the screens' checks. */
export function seatStatusText(status: SeatRow['status']): string {
  switch (status) {
    case 'Ready': return t('ui.game.status.ready');
    case 'Planning': return t('ui.game.status.planning');
    case 'Away': return t('ui.game.status.away');
    case 'Away · AI plays': return t('ui.game.status.awayAi');
    case 'Observing': return t('ui.game.status.observing');
  }
}

/** The connection in a word for the seat list; a player's own name passes through. */
export function seatConnText(conn: string): string {
  switch (conn) {
    case 'online': return t('ui.game.status.online');
    case 'reconnecting:': return t('ui.game.status.reconnecting');
    case 'offline': return t('ui.game.status.offline');
    case 'open': return t('ui.game.status.open');
    case 'not connected': return t('ui.game.status.notConnected');
    default: return conn;
  }
}

export function seatRows(net: Pick<NetState, 'seats' | 'mySeat' | 'conn' | 'status'>, view: PlayerView | null, myReady: boolean, myOrders: number): SeatRow[] {
  return net.seats.map((st) => {
    const p = view?.players.find((x) => x.id === st.player);
    const me = st.seat === net.mySeat;
    const ready = me ? myReady : !!st.ready;
    const connected = me ? net.conn === 'open' : !!st.connected;
    const status: SeatRow['status'] = p?.alive === false ? 'Observing' : !me && !connected ? (st.stand_in ? 'Away · AI plays' : 'Away') : ready ? 'Ready' : 'Planning';
    const conn = connected ? (me ? st.name ?? p?.name ?? '' : 'online') : me ? (net.conn === 'reconnecting' ? 'reconnecting…' : 'offline') : st.reserved === false ? 'open' : 'not connected';
    return {
      seat: st.seat, player: st.player, me, name: me ? 'You' : st.name ?? p?.name ?? 'Player', ownName: st.name ?? p?.name ?? null,
      faction: p && !unmetPlayer(view!, p.id) ? p.faction : null, status, ready, connected, conn, orders: me ? myOrders : st.orders ?? 0,
      canOpen: !!net.status.is_local && !me && !connected && st.reserved !== false,
      canRemove: !!net.status.is_local && !me && (connected || st.reserved === false),
    };
  });
}
