// Rows This turn adds under the decisions (docs/design/phone-native/02-spec.md, section 9): the faction goal's action and,
// online, each player's seat. Each is the spec's row: a picture, three to six words with the subject in bold, a second
// line with where or the one fact that matters. The rules are shared with desktop (goalActionModel.ts, onlineSeats.ts).
import { leaderPortraitUrl } from '../../brand/ornaments';
import { awayLine, awayPlayers, type AwayPlayer } from '../../awayPlayers';
import { empireOfPlayer, unmetPlayer } from '../../empires';
import { feel } from '../../feel';
import { clearAction } from '../../goalActions';
import { goalRow } from '../../goalActionModel';
import { seatConnText, seatRows, seatStatusText, type SeatRow } from '../../onlineSeats';
import { counted } from '../../plural';
import { t } from '../../l10n';
import { useLanguage } from '../../l10n/useLanguage';
import { useGame } from '../../store';
import type { PendingDecision } from '../../turnFlow';
import type { PlayerView } from '../../types';
import { Icon } from '../../ui/index';
import { Portrait } from '../kit/Page';
import { useTwoTap } from '../kit/useTwoTap';
import './turn.css';

const Emblem = ({ icon, done }: { icon: string; done?: boolean }) =>
  <span className={`m-row-art m-emblem${done ? ' good' : ''}`}><Icon name={icon} size={22} /></span>;

/**
 * The faction goal's one-time action as one row: a tap opens its plate (mobile/sheets/GoalPlate.tsx), where it is
 * ordered. Hidden while the goal is a decision row above it (the same tap, said once).
 */
export function GoalTurnRow({ view, decisions, onLeave }: { view: PlayerView; decisions: readonly PendingDecision[]; onLeave: () => void }) {
  useLanguage();
  const orders = useGame((s) => s.orders[s.seat]);
  const busy = useGame((s) => !!s.busy || !!s.ready[s.seat]);
  const row = goalRow(view, orders ?? []);
  if (!row || decisions.some((d) => d.kind === 'goal' && d.action !== 'Colonia')) return null;
  const seen = () => ({ goalDecisionSeen: { ...useGame.getState().goalDecisionSeen, [view.me]: true } });
  const vp = <span className="m-row-vp"> · +{row.vp} VP</span>;
  if (row.type === 'standing') {
    return <li data-testid="goal-row" data-goal-row="standing">
      <button type="button" className="m-row" onClick={() => { onLeave(); useGame.getState().jumpTo(row.at, true); feel.select(); }}>
        <Emblem icon={row.icon} done={row.held} />
        <span className="m-row-text"><span className="m-row-line"><b>{row.goalName}</b>{vp}</span><small>{row.line}</small></span>
        <Icon name="ui-chevron-down" size={14} className="m-chev" />
      </button>
    </li>;
  }
  if (row.type === 'retire') {
    const label = row.again ? t('ui.game.turnExtras.retireAnother') : t('ui.game.turnExtras.retireOne');
    const sub = row.why ?? t('ui.game.turnExtras.veteransRetired', { done: row.retired, target: row.target });
    if (row.unit === null) return <li data-testid="goal-row" data-goal-row="retire">
      <div className="m-row"><Emblem icon={row.icon} /><span className="m-row-text"><span className="m-row-line"><b>{row.goalName}</b>{vp}</span><small>{sub}</small></span></div>
    </li>;
    const unit = row.unit;
    return <li data-testid="goal-row" data-goal-row="retire">
      <button type="button" className="m-row" disabled={busy} onClick={() => { onLeave(); useGame.getState().set({ ...seen(), goalDialog: 'RetireVeteran', goalDialogUnit: unit }); feel.select(); }}>
        <Emblem icon={row.icon} />
        <span className="m-row-text"><span className="m-row-line"><b>{label}</b>{vp}</span><small>{t('ui.game.turnExtras.veteransRetired', { done: row.retired, target: row.target })}</small></span>
        <Icon name="ui-chevron-down" size={14} className="m-chev" />
      </button>
    </li>;
  }
  if (row.ordered) {
    return <li data-testid="goal-row" data-goal-row="ordered">
      <div className="m-row">
        <Emblem icon={row.icon} done />
        <span className="m-row-text"><span className="m-row-line"><b>{t('ui.game.turnExtras.ordered', { label: row.label })}</b></span><small>{t('ui.game.turnExtras.happensWhenTurnEnds')}</small></span>
        <button type="button" className="m-x" aria-label={t('ui.game.turnExtras.cancelOrder')} disabled={busy}
          onClick={() => { useGame.getState().editOrders((o) => clearAction(o, row.kind)); feel.select(); }}><Icon name="ui-cross" size={14} /></button>
      </div>
    </li>;
  }
  const scores = row.scores ? vp : null;
  if (row.why) {
    return <li data-testid="goal-row" data-goal-row="blocked">
      <div className="m-row"><Emblem icon={row.icon} /><span className="m-row-text"><span className="m-row-line"><b>{row.label}</b>{scores}</span><small>{row.why}</small></span></div>
    </li>;
  }
  return <li data-testid="goal-row" data-goal-row="action">
    <button type="button" className="m-row" disabled={busy} onClick={() => { onLeave(); useGame.getState().set({ ...seen(), goalDialog: row.dialog }); feel.select(); }}>
      <Emblem icon={row.icon} />
      <span className="m-row-text"><span className="m-row-line"><b>{row.label}</b>{scores}</span><small>{goalProgress(view, row.kind) ?? row.progress ?? t('ui.game.turnExtras.goalFallback', { goal: row.goalName })}</small></span>
      <Icon name="ui-chevron-down" size={14} className="m-chev" />
    </button>
  </li>;
}

/** The Royal Tomb's row says how far its work is (the shared line is the desktop goal panel's sentence). */
function goalProgress(view: PlayerView, kind: string): string | null {
  const tomb = view.actions?.tomb;
  if (kind !== 'Tomb' || !tomb) return null;
  return tomb.turns > 0
    ? t('ui.game.turnExtras.tombTurnsDone', { done: tomb.turns, target: tomb.target })
    : t('ui.game.turnExtras.tombNotStarted', { turns: counted(tomb.target, t('names.counted.turn.one'), t('names.counted.turn.many'), t('names.counted.turn.few')) });
}

/** A seat's second line: its empire, its connection and its orders this turn; your own row names only your empire. */
export function seatLine(row: SeatRow, view: PlayerView): string {
  const empire = !view.players.some((p) => p.id === row.player) ? null : unmetPlayer(view, row.player) ? t('ui.game.common.unknownEmpire') : empireOfPlayer(view, row.player);
  if (row.me) return empire ?? row.ownName ?? '';
  return [empire, seatConnText(row.conn), counted(row.orders, t('ui.game.counts.orderOne'), t('ui.game.counts.orderMany'), t('ui.game.counts.orderFew'))].filter(Boolean).join(' · ');
}

/** What the second tap on a seat's action does, said on the row while it is armed. */
const seatArmedLine = (row: SeatRow) => row.canOpen ? t('ui.game.turnExtras.openSeatArmed', { name: row.name }) : t('ui.game.turnExtras.removeArmed', { name: row.name });

/** One seat. The host's Open seat or Remove is asked by a second tap: the first arms it and the row says what the second does. */
function Seat({ row, view, disabled, onDo }: { row: SeatRow; view: PlayerView; disabled: boolean; onDo: () => void }) {
  const two = useTwoTap();
  const armed = two.armed !== null;
  const away = row.status.startsWith('Away');
  const free = !row.me && !row.connected && row.conn === 'open';
  const status = free ? t('ui.game.turnExtras.freeSeat') : seatStatusText(row.status);
  const open = row.canOpen;
  return <li data-testid={`online-seat-${row.seat}`} data-away={away && !free ? '' : undefined}>
    <div className={`m-row m-seat${row.me ? ' me' : ''}${armed ? ' armed' : ''}`}>
      <Portrait url={row.faction ? leaderPortraitUrl(row.faction) : null} size={40} className="m-row-art" />
      <span className="m-row-text">
        <span className="m-row-line"><b>{row.me ? t('ui.game.status.you') : row.name}</b> <span className={`m-seat-status${row.ready ? ' ready' : ''}${away && !free ? ' away' : ''}`}>{row.ready && <Icon name="ui-check" size={12} />}{status}</span></span>
        <small>{armed ? seatArmedLine(row) : seatLine(row, view)}</small>
      </span>
      {(row.canOpen || row.canRemove) && <button type="button" className={`m-link m-seat-act${open ? '' : ' m-danger'}${armed ? ' armed' : ''}`} disabled={disabled}
        aria-label={armed ? seatArmedLine(row) : open ? t('ui.game.turnExtras.openSeatAria', { name: row.name }) : t('ui.lobby.removeAria', { name: row.name })}
        onClick={() => { if (!two.tap(true)) return; onDo(); feel.commit(); }}>{open ? t('ui.lobby.openSeat') : t('ui.lobby.removePlayer')}</button>}
    </div>
  </li>;
}

/** Online: every player's seat, yours first as the relay lists them, with whether each is ready or away. */
export function SeatRows({ view }: { view: PlayerView }) {
  useLanguage();
  const net = useGame((s) => (s.client?.kind === 'remote' ? s.net : null));
  const ready = useGame((s) => !!s.ready[s.seat]);
  const orders = useGame((s) => s.orders[s.seat]?.length ?? 0);
  if (!net) return null;
  const rows = seatRows(net, view, ready, orders);
  if (!rows.length) return null;
  const s = useGame.getState();
  return <>
    <h3 className="m-sec" data-seats-heading="">{t('ui.game.turnExtras.players')}</h3>
    <ul className="m-rows" aria-label={t('ui.game.turnExtras.players')} data-seats="">{rows.map((r) =>
      <Seat key={r.seat} row={r} view={view} disabled={net.conn !== 'open'} onDo={() => (r.canOpen ? s.releaseOnlineSeat(r.seat) : s.removeOnlinePlayer(r.seat))} />)}</ul>
  </>;
}

/**
 * Online: who is away, as a plaque on the supply rail (the map is never silent about a player who dropped). A tap opens
 * This turn scrolled to the away seat's row. The desktop's floating banner does not fit a phone.
 */
export function AwayPlaque({ onOpen }: { onOpen: () => void }) {
  useLanguage();
  const key = useGame((s) => JSON.stringify(awayPlayers(s)));
  const away = JSON.parse(key) as AwayPlayer[];
  if (!away.length) return null;
  const label = away.length === 1 ? t('ui.game.turnExtras.awayOne', { name: away[0]!.name })
    : t('ui.game.turnExtras.awayPlayers', { count: counted(away.length, t('ui.game.counts.playerOne'), t('ui.game.counts.playerMany'), t('ui.game.counts.playerFew')) });
  return <button type="button" className="m-fl m-plq m-readout m-away" data-testid="away-plaque" aria-label={t('ui.game.turnExtras.awayPlaqueAria', { line: awayLine(away, 'until') })}
    onClick={() => { onOpen(); feel.select(); }}>
    <i className="m-away-dot" aria-hidden="true" />{label}
  </button>;
}
