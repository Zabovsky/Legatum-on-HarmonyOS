import { useEffect } from 'react';
import { phaseText, seatsText } from '../platform/relayLobby';
import { useOpenGames } from '../net/openGames';
import { useGame } from '../store';
import { t } from '../l10n';
import { useLanguage } from '../l10n/useLanguage';

/**
 * The games other players are hosting, each with its own Join button. The list refreshes by itself while it is shown.
 * The Hosted games screen shows every game; the Multiplayer menu's Join door shows the first few (`limit`) in a
 * compact form and reports how many there are, so its Join Game button can say so.
 */
export function OpenGamesList({ limit, onCount }: { limit?: number; onCount?: (n: number | null) => void }) {
  useLanguage();
  const { online, relay, load, rowFor, join, joining } = useOpenGames();
  const openMultiplayer = useGame((s) => s.openMultiplayer);
  const compact = limit !== undefined;
  const count = load.kind === 'ready' ? load.rooms.length : null;
  useEffect(() => { onCount?.(count); }, [count, onCount]);
  const shown = load.kind === 'ready' ? (compact ? load.rooms.slice(0, limit) : load.rooms) : [];
  const rows = shown.map(rowFor);

  if (!online || !relay) return null;
  return (
    <div className={`open-games ${compact ? 'compact' : ''}`}>
      {load.kind === 'loading' && (
        <div className="waiting-host" role="status">
          <div className="spinner" />
          {t('ui.title.lookingForGames')}
        </div>
      )}
      {load.kind === 'failed' && (
        <div className="online-empty" role="alert" data-state="error">
          <p>{t('ui.title.listFailed')}</p>
          <p className="online-empty-sub">
            <span className="spinner" /> {t('ui.title.tryingAgain')}
          </p>
        </div>
      )}
      {load.kind === 'ready' && load.rooms.length === 0 && (
        <div className="online-empty" data-state="empty">
          <p>{t('ui.title.noGames')}</p>
          <p className="online-empty-sub">{t('ui.title.hostOrAsk')}</p>
          {!compact && <button className="btn primary" onClick={() => openMultiplayer('host')}>{t('ui.title.hostAGame')}</button>}
        </div>
      )}
      {load.kind === 'ready' && load.rooms.length > 0 && (
        <ul className="online-rooms" aria-label={t('ui.title.hostedGames')}>
          {rows.map(({ room, mismatch, yours, full, note, noteIsInfo, verb }) => {
            return (
              <li key={room.room} className={`online-room ${mismatch ? 'blocked' : ''}`}>
                <div className="online-room-main">
                  {note && (
                    <div className="online-room-note" role={noteIsInfo ? 'status' : 'alert'}>
                      {noteIsInfo
                        ? <span className="online-room-mark info" aria-hidden>→</span>
                        : <span className="online-room-mark" aria-hidden>!</span>}
                      {note}
                    </div>
                  )}
                  <div className="online-room-name">{room.name || t('ui.title.unnamedGame')}</div>
                  <div className="online-room-meta">
                    <span>{seatsText(room)}</span>
                    {yours && <span className="online-room-yours">{t('ui.title.yourSeatHere')}</span>}
                    <span className="online-room-phase">{phaseText(room)}</span>
                    {room.locked && (
                      <span className="online-room-lock">
                        <svg viewBox="0 0 12 14" width="11" height="13" aria-hidden focusable="false">
                          <rect x="1.5" y="6" width="9" height="7" rx="1" fill="currentColor" />
                          <path d="M3.5 6V4a2.5 2.5 0 0 1 5 0v2" fill="none" stroke="currentColor" strokeWidth="1.6" />
                        </svg>
                        {t('ui.title.locked')}
                      </span>
                    )}
                  </div>
                </div>
                <button
                  className="btn primary online-join"
                  disabled={!!mismatch || full || !!joining}
                  onClick={() => void join(room)}
                  aria-label={joining === room.room ? undefined : `${verb} ${room.name || t('ui.title.thisGame')}`}
                >
                  {joining === room.room ? t('ui.title.joining') : verb}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
