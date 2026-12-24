import { type ReactNode } from 'react';
import { useGame } from '../../store';
import { factionColor } from '../../theme';
import { FactionPicker } from '../../ui/FactionPicker';
import { OpenSeatButton } from '../../ui/OpenSeatButton';
import { RemoveSeatButton } from '../../ui/RemoveSeatButton';
import { Icon } from '../../ui/bits';
import { Tip } from '../../ui/Tip';
import { MAX_PLAYERS } from '../../gameSetup';
import { activeCount, addSlot, lockedFor, slotColorFactions, removeSlot, setSlot, slotKinds, type FactionChoice, type Lobby, type LobbyMode, type Slot, type SlotKind } from '../../lobby';
import type { StagingState } from '../../staging';
import { t } from '../../l10n';
import { useLanguage } from '../../l10n/useLanguage';

function kindLabel(k: SlotKind): string {
  if (k === 'you') return t('ui.lobby.kindYou');
  if (k === 'human') return t('ui.lobby.kindHuman');
  if (k === 'ai') return t('ui.lobby.kindAi');
  return t('ui.lobby.kindClosed');
}

/** The staging room as seen from one browser. */
export interface RoomView {
  state: StagingState;
  /** A network player's view (read-only settings) rather than the host's. */
  guest: boolean;
  /** Guest: the seat this browser holds. */
  mySeat?: number | null;
  /** Guest: what to show in an open seat's name cell (a Take seat button, or your own controls). */
  renderOpen?: (seat: number) => ReactNode;
  /** Guest: pick the faction of the seat this browser holds, in that seat's own row. */
  onMyFaction?: (faction: FactionChoice) => void;
}

/** The seats table. Without `onChange` it's read-only. */
export function SeatsTable({
  lobby,
  shown = lobby,
  onChange,
  room,
}: {
  lobby: Lobby;
  /** The seats as displayed, when they differ from the edited lobby (network players' own picks). */
  shown?: Lobby;
  onChange?: (l: Lobby) => void;
  room?: RoomView;
}) {
  useLanguage();
  const colored = slotColorFactions(lobby);
  // Single Player: only your own seat has a name, so it sits beside "You" and the faction gets the width.
  const compact = lobby.mode === 'solo';
  return (
    <section className="lobby-card lobby-seats">
      <div className="lobby-card-head">
        <h3>{t('ui.lobby.empires')}</h3>
        <span className="muted">
          {t('ui.lobby.seatsCount', { n: activeCount(lobby), max: MAX_PLAYERS })}
        </span>
      </div>
      <div className={`seat-table ${compact ? 'compact' : ''}`} role="table" aria-label={t('ui.lobby.seats')}>
        <div className="seat-row head" role="row">
          <span />
          <span className="lbl">{t('ui.lobby.seatCol')}</span>
          {!compact && <span className="lbl">{room ? t('ui.lobby.playerCol') : t('ui.lobby.nameCol')}</span>}
          <span className="lbl">{t('ui.lobby.factionCol')}</span>
          <span className="lbl">{t('ui.lobby.teamCol')}</span>
          <span />
        </div>
        {lobby.slots.map((s, i) => (
          <SeatRow
            key={i}
            index={i}
            slot={shown.slots[i] ?? s}
            mode={lobby.mode}
            color={colored[i] == null ? '#3a3f47' : factionColor(colored[i]!)}
            canRemove={!!onChange && i > 0 && lobby.slots.length > 2}
            onChange={onChange ? (patch) => onChange(setSlot(lobby, i, patch)) : undefined}
            onRemove={() => onChange?.(removeSlot(lobby, i))}
            room={room}
            compact={compact}
          />
        ))}
      </div>
      {onChange && lobby.slots.length < MAX_PLAYERS && (
        <button className="btn add-seat" onClick={() => onChange(addSlot(lobby))}>
          + {t('ui.lobby.addAiEmpire')}
        </button>
      )}
    </section>
  );
}

function Occupancy({ room, seat }: { room: RoomView; seat: number }) {
  const local = useGame((s) => s.net?.status.is_local);
  const mySeat = useGame((s) => s.stagingSeat);
  const busy = useGame((s) => s.busy);
  const releaseSeat = useGame((s) => s.releaseStagingSeat);
  const removePlayer = useGame((s) => s.removeStagingPlayer);
  const o = room.state.occupants[seat];
  if (!o) return <span className="occupant empty">{t('ui.lobby.openWaiting')}</span>;
  const status = !o.connected ? t('ui.lobby.statusDisconnected') : o.is_host ? t('ui.lobby.statusHost') : o.ready ? t('ui.lobby.statusReady') : t('ui.lobby.statusNotReady');
  return (
    <span className={`occupant ${o.ready || o.is_host ? 'ready' : ''}`}>
      <span className="occupant-name">{o.name}</span>
      <span className="occupant-status">
        {o.ready && !o.is_host && <><Icon name="ui-check" size={12} className="ui-mark" /> </>}
        {status}
      </span>
      {!room.guest && local && seat !== mySeat && !o.is_host && !o.connected && (
        <OpenSeatButton name={o.name} disabled={!!busy} onOpen={() => releaseSeat(seat)} />
      )}
      {!room.guest && local && seat !== mySeat && !o.is_host && o.connected && (
        <RemoveSeatButton name={o.name} disabled={!!busy} onRemove={() => removePlayer(seat)} />
      )}
    </span>
  );
}

function SeatRow({
  index,
  slot,
  mode,
  color,
  canRemove,
  onChange,
  onRemove,
  room,
  compact = false,
}: {
  index: number;
  slot: Slot;
  mode: LobbyMode;
  color: string;
  canRemove: boolean;
  onChange?: (patch: Partial<Slot>) => void;
  onRemove: () => void;
  room?: RoomView;
  compact?: boolean;
}) {
  const closed = slot.kind === 'closed';
  const kinds = slotKinds(mode);
  const labelFor = (k: SlotKind) => (mode === 'host' && k === 'human' ? t('ui.lobby.kindOnlinePlayer') : kindLabel(k));
  const readOnly = !onChange;
  const networkSeat = !!room && (slot.kind === 'human' || slot.kind === 'you');
  const youLabel = room?.guest ? t('ui.lobby.host') : mode === 'host' ? t('ui.lobby.youHost') : t('ui.lobby.kindYou');
  const mine = room?.guest && room.mySeat === index;

  let nameCell: ReactNode = null;
  // An AI empire is known by its people in the game, so its seat has no name to set.
  if (closed || slot.kind === 'ai') nameCell = null;
  else if (room?.guest && slot.kind === 'human' && room.renderOpen) nameCell = room.renderOpen(index);
  else if (networkSeat && slot.kind === 'human') nameCell = <Occupancy room={room!} seat={index} />;
  else if (readOnly) nameCell = <span className="seat-text">{slot.name}</span>;
  else
    nameCell = (
      <input
        className="lobby-input"
        value={slot.name}
        maxLength={24}
        aria-label={t('ui.lobby.seatNameAria', { n: index + 1 })}
        placeholder={t('ui.lobby.namePlaceholder')}
        onChange={(e) => onChange?.({ name: e.target.value })}
      />
    );

  return (
    <div className={`seat-row ${closed ? 'closed' : ''} ${mine ? 'mine' : ''}`} role="row" style={{ ['--pc' as string]: color }}>
      <span className="seat-swatch" aria-hidden />
      <span className={compact ? 'seat-who' : undefined}>
        {mine ? (
          <span className="seat-you">{t('ui.lobby.kindYou')}</span>
        ) : !readOnly && mode === 'solo' && index === 0 ? (
          <select
            className="lobby-select"
            value={slot.kind}
            aria-label={t('ui.lobby.seatTypeAria', { n: 1 })}
            onChange={(e) => onChange?.({ kind: e.target.value as SlotKind })}
          >
            <option value="you">{youLabel}</option>
            <option value="ai">{labelFor('ai')}</option>
          </select>
        ) : slot.kind === 'you' ? (
          <span className="seat-you">{youLabel}</span>
        ) : readOnly || index === 0 || kinds.length < 2 ? (
          // A Single Player rival seat is always an AI: the × removes it, so there is nothing to choose.
          <span className="seat-text muted">{labelFor(slot.kind)}</span>
        ) : (
          <select
            className="lobby-select"
            value={slot.kind}
            aria-label={t('ui.lobby.seatTypeAria', { n: index + 1 })}
            onChange={(e) => onChange?.({ kind: e.target.value as SlotKind })}
          >
            {kinds.map((k) => (
              <option key={k} value={k}>
                {labelFor(k)}
              </option>
            ))}
          </select>
        )}
        {compact && nameCell}
      </span>
      {!compact && <span>{nameCell}</span>}
      <span>
        {/* Every player picks their faction in their own seat's row; everyone else sees it there. */}
        {!closed && (mine && room?.onMyFaction ? (
          <FactionPicker value={slot.faction} label={t('ui.lobby.yourFaction')} onChange={room.onMyFaction} locked={lockedFor(slot)} />
        ) : (
          // Online players pick their own faction; the greyed-out picker says so on hover or tap.
          <Tip content={!readOnly && networkSeat && slot.kind === 'human' ? t('ui.lobby.eachOnlinePicks') : null}>
            <FactionPicker
              value={slot.faction}
              label={t('ui.lobby.seatFactionAria', { n: index + 1 })}
              locked={lockedFor(slot)}
              disabled={readOnly || (networkSeat && slot.kind === 'human')}
              onChange={(faction) => onChange?.({ faction })}
            />
          </Tip>
        ))}
      </span>
      <span>
        {!closed &&
          (readOnly ? (
            <span className="seat-text">{t('ui.lobby.team', { n: slot.team + 1 })}</span>
          ) : (
            <select
              className="lobby-select"
              value={slot.team}
              aria-label={t('ui.lobby.seatTeamAria', { n: index + 1 })}
              onChange={(e) => onChange?.({ team: Number(e.target.value) })}
            >
              {Array.from({ length: MAX_PLAYERS }, (_, team) => (
                <option key={team} value={team}>
                  {t('ui.lobby.team', { n: team + 1 })}
                </option>
              ))}
            </select>
          ))}
      </span>
      <span>
        {canRemove && (
          <button className="x seat-remove" onClick={onRemove} title={t('ui.lobby.removeSeatTitle')} aria-label={t('ui.lobby.removeSeatAria', { n: index + 1 })}>
            <Icon name="ui-cross" size={11} />
          </button>
        )}
      </span>
    </div>
  );
}
