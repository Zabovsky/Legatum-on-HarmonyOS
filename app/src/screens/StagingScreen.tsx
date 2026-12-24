// A network player's view of the host's staging room: take an open seat, pick your name and
// faction in that seat's own row, Ready up from the dock, and wait for the host to start.
import { useEffect, useState } from 'react';
import { useGame } from '../store';
import { Icon } from '../ui/bits';
import { JoinCodeField } from '../ui/JoinCodeField';
import { connectionFirst } from '../platform/relayLobby';
import { rememberPlayerName, savedPlayerName } from '../platform/online';
import { canTakeSeat, everyoneReady, lobbyFromStaging } from '../staging';
import { LobbyFrame, Victory } from './LobbyScreen';
import { SeatsTable } from './lobby/SeatsTable';
import { Settings } from './lobby/Settings';
import { t } from '../l10n';
import { useLanguage } from '../l10n/useLanguage';

export function StagingScreen() {
  useLanguage();
  const staging = useGame((s) => s.staging);
  const mySeat = useGame((s) => s.stagingSeat);
  const connected = useGame((s) => s.stagingConnected);
  const leaving = useGame((s) => s.stagingLeaving);
  const error = useGame((s) => s.error);
  const locked = useGame((s) => !!s.net?.locked);
  const codeText = useGame((s) => s.joinCodeText);
  const g = useGame.getState;
  // The name typed on the Multiplayer menu is the name this player sits down with.
  const [name, setName] = useState(() => savedPlayerName()?.slice(0, 24) || 'Player');
  useEffect(() => {
    if (mySeat !== null && staging?.occupants[mySeat]) setName(staging.occupants[mySeat]!.name);
  }, [mySeat, staging?.room_id]);

  useEffect(() => {
    useGame.getState().enterStaging();
  }, []);

  const back = () => {
    g().exitStaging();
    g().goto('title');
  };

  if (!staging) {
    return (
      <LobbyFrame title={t('ui.lobby.roomTitle')} onBack={back} error={error}>
        <div className="waiting-host staging-wait">
          <div className="spinner" />
          {t('ui.lobby.waitingHostOpen')}
        </div>
      </LobbyFrame>
    );
  }

  const lobby = lobbyFromStaging(staging);
  const me = mySeat !== null ? staging.occupants[mySeat] : null;
  const allReady = everyoneReady(staging);
  const host = staging.occupants[0]?.name;
  const leaveReason = !connected ? connectionFirst('leave')
    : leaving ? t('ui.lobby.leavingSeat') : null;

  const renderOpen = (seat: number) => {
    const o = staging.occupants[seat];
    if (seat === mySeat) {
      return (
        <span className="my-seat">
          <input
            className="lobby-input"
            value={name}
            maxLength={24}
            aria-label={t('ui.title.yourName')}
            onChange={(e) => {
              setName(e.target.value);
              rememberPlayerName(e.target.value);
              g().updateStagingSeat({ name: e.target.value });
            }}
          />
        </span>
      );
    }
    if (o && !canTakeSeat(staging, seat)) {
      return (
        <span className={`occupant ${o.ready ? 'ready' : ''}`}>
          <span className="occupant-name">{o.name}</span>
          <span className="occupant-status">{!o.connected ? t('ui.lobby.reservedAskHost') : o.ready ? <><Icon name="ui-check" size={12} className="ui-mark" /> {t('ui.lobby.statusReady')}</> : t('ui.lobby.statusNotReady')}</span>
        </span>
      );
    }
    return (
      <button className="btn primary take-seat" disabled={mySeat !== null || (locked && !codeText)} onClick={() => g().takeStagingSeat(seat, name.trim() || 'Player')}>
        {t('ui.lobby.takeSeat')}
      </button>
    );
  };

  // The dock holds the one action this player owes: take a seat, then Ready.
  const dock = (
    <>
      <div className="lobby-dock-status" role="status">
        <div className="lobby-dock-note">
          {mySeat === null
            ? t('ui.lobby.takeOpenSeat')
            : allReady
              ? t('ui.lobby.everyoneReadyWaitHost')
              : me?.ready
                ? t('ui.lobby.waitingOthersReady')
                : t('ui.lobby.chooseFactionReady')}
        </div>
        {leaveReason && <div id="leave-seat-reason">{leaveReason}</div>}
      </div>
      {mySeat !== null && me && (
        <>
          <button className="btn quiet" disabled={!!leaveReason} aria-describedby={leaveReason ? 'leave-seat-reason' : undefined} onClick={() => g().leaveStagingSeat()}>
            {t('ui.lobby.leaveSeat')}
          </button>
          <button className={`btn big lobby-go ${me.ready ? '' : 'primary needs-ready'}`} onClick={() => g().setStagingReady(!me.ready)}>
            {me.ready ? <><Icon name="ui-check" size={14} className="ui-mark" /> {t('ui.lobby.statusReady')}</> : t('ui.lobby.statusReady')}
            <span className="btn-sub">{me.ready ? t('ui.lobby.clickChangeMind') : t('ui.lobby.lockInTeam')}</span>
          </button>
        </>
      )}
    </>
  );

  return (
    <LobbyFrame title={t('ui.lobby.roomTitle')} subtitle={`${host ? t('ui.lobby.hostedBy', { host }) : t('ui.lobby.youJoined')}. ${t('ui.lobby.hostSetsMap')}`} onBack={back} error={error} dock={dock}>
      {locked && mySeat === null && <JoinCodeField />}
      <div className="lobby-body">
        <SeatsTable
          lobby={lobby}
          room={{ state: staging, guest: true, mySeat, renderOpen, onMyFaction: (faction) => g().updateStagingSeat({ faction }) }}
        />
        <aside className="lobby-side">
          <Settings lobby={lobby} />
          <Victory lobby={lobby} />
        </aside>
      </div>
    </LobbyFrame>
  );
}
