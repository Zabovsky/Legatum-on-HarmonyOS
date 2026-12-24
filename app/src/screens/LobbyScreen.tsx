// The game lobby: a staging room like any 4X's. A seats table (who plays, which
// faction, which team, how hard each AI plays), game settings and the victory targets beside it.
// Hosting a network game, the same screen is the room: every edit is
// sent to the server, and network players take the open seats and Ready up before the host starts.
import type { ReactNode } from 'react';
import { ReplaceGameDialog } from '../ui/ReplaceGameDialog';
import { factionColor } from '../theme';
import { Tip } from '../ui/Tip';
import { HexBackdrop } from './HexBackdrop';
import { activeCount, empiresLabel, mapSizeLabel, slotColorFactions, teams, type Lobby } from '../lobby';
import { useLobbyFlow } from '../lobbyFlow';
import { RULES } from '../data';
import { blitzCardLines } from '../score';
import { HOLD_TURNS, turnsWord } from '../victoryHold';
import { Amount } from '../ui/Amounts';
import { Icon } from '../ui/bits';
import { SeatsTable } from './lobby/SeatsTable';
import { Settings } from './lobby/Settings';
import { HOST_AWAY } from '../platform/relayLobby';
import { hostedJoinCode, hostedRoomId } from '../net/hosting';
import { InviteCard } from '../ui/InviteCard';
import { t } from '../l10n';
import { useLanguage } from '../l10n/useLanguage';
import '../lobby.css';

/** The desktop setup and game room (a phone has its own: mobile/pregame/, chosen in App.tsx). */
export function LobbyScreen() {
  useLanguage();
  const { mode, lobby, setLobby, shown, staging, room, blockers, busy, error, back, start, replacing, confirmReplace, cancelReplace } = useLobbyFlow();
  const title = mode === 'solo' ? t('ui.title.singlePlayer') : t('ui.lobby.roomTitle');

  if (!lobby || !shown) {
    return (
      <LobbyFrame title={title} onBack={back} backDisabled={!!busy} error={error}>
        <div className="waiting-host staging-wait">
          <div className="spinner" />
          {t('ui.lobby.restoringRoom')}
        </div>
      </LobbyFrame>
    );
  }

  // The Start button lives in a dock below the scrolling lobby, never on top of its settings.
  const dock = (
    <>
      <div className="lobby-dock-status" role="status">
        {blockers.map((p) => (
          <div key={p} className="lobby-problem">
            {p}
          </div>
        ))}
      </div>
      <button className="btn big primary lobby-go" disabled={blockers.length > 0 || !!busy} onClick={start}>
        {busy ? busy : mode === 'host' && !room ? t('ui.lobby.hostTheGame') : lobby.observer ? t('ui.lobby.watchAi') : t('ui.lobby.startGame')}
        <span className="btn-sub">
          {t('ui.lobby.dockSub', {
            blitz: lobby.blitz ? t('ui.lobby.blitzPrefix') : '',
            empires: empiresLabel(activeCount(lobby)),
            map: mapSizeLabel(lobby.mapSize).toLowerCase(),
          })}
        </span>
      </button>
      {replacing && <ReplaceGameDialog saved={replacing} onCancel={cancelReplace} onStart={confirmReplace} />}
    </>
  );

  const invite = mode === 'host' && room && staging ? hostedRoomId() : null;
  return (
    <LobbyFrame
      title={title}
      subtitle={mode === 'host' ? t('ui.lobby.hostLede') : undefined}
      onBack={back} backDisabled={!!busy} error={error} dock={dock}
    >
      {/* Once the host's room is open, the first thing under the title is how friends find it, at every window size. */}
      {invite && <InviteCard room={invite} code={hostedJoinCode()} />}
      <div className="lobby-body">
        <SeatsTable lobby={lobby} shown={shown} onChange={setLobby} room={staging ? { state: staging, guest: false } : undefined} />
        <aside className="lobby-side">
          <Settings lobby={lobby} onChange={setLobby} />
          <Victory lobby={shown} />
        </aside>
      </div>
    </LobbyFrame>
  );
}

export function LobbyFrame({ title, subtitle, onBack, backDisabled = false, error, dock, children }: { title: string; subtitle?: string; onBack: () => void; backDisabled?: boolean; error: string | null; dock?: ReactNode; children: ReactNode }) {
  useLanguage();
  return (
    <div className="setup-screen lobby-screen">
      <HexBackdrop />
      <div className="lobby-inner">
        <div className="setup-top">
          <button className="btn quiet" onClick={onBack} disabled={backDisabled}>
            {t('ui.title.backArrow')}
          </button>
          <h2>{title}</h2>
          <div />
        </div>
        {subtitle && <p className="setup-lede lobby-role">{subtitle}</p>}
        {error === HOST_AWAY ? (
          <div className="toast bad inline host-away" role="status">
            <div>{t('ui.lobby.hostAway')}</div>
            <div className="host-away-wait"><span className="spinner" /> {t('ui.lobby.waitingHostBack')}</div>
          </div>
        ) : error && <div className="toast bad inline" role="alert">{error}</div>}
        {children}
      </div>
      {dock && (
        <footer className="lobby-dock">
          <div className="lobby-dock-inner">{dock}</div>
        </footer>
      )}
    </div>
  );
}


export function Victory({ lobby }: { lobby: Lobby }) {
  useLanguage();
  const ts = teams(lobby);
  const colored = slotColorFactions(lobby);
  const firstTeam = ts[0];
  const uniform = !!firstTeam && ts.every((t) => t.target === firstTeam.target);
  const holds = turnsWord(HOLD_TURNS);
  if (lobby.blitz) {
    const icons = ['vp', 'unit-settler'] as const;
    return (
      <section className="lobby-card">
        <div className="lobby-card-head"><h3>{t('ui.lobby.victory')}</h3></div>
        <ul className="lobby-blitz-rows">
          {blitzCardLines().map((line, i) => (
            <li key={line} className="lobby-blitz-row">
              <Icon name={icons[i] ?? 'vp'} size={16} className="lobby-blitz-icon" />
              <span>{line}</span>
            </li>
          ))}
        </ul>
      </section>
    );
  }
  const lastTurn = RULES.defaultTurnLimit;
  return (
    <section className="lobby-card">
      <div className="lobby-card-head">
        <h3>{t('ui.lobby.victory')}</h3>
      </div>
      {/* Equal targets (every team the same size) make the per-team list a copy of the seats table: one line says it. */}
      {uniform && firstTeam ? (
        <p className="lobby-victory-lede">
          {t('ui.lobby.victoryReachLead')}<Amount n={firstTeam.target} unit="VP" />{t('ui.lobby.victoryReachTail', { holds, last: lastTurn })}
        </p>
      ) : <>
      <p className="lobby-victory-lede">
        {t('ui.lobby.victoryTarget', { holds, last: lastTurn })}
      </p>
      <div className="team-targets">
        {ts.map((team) => (
          <div key={team.lobbyTeam} className="team-target">
            <span className="team-name">{t('ui.lobby.team', { n: team.lobbyTeam + 1 })}</span>
            <span className="team-members">
              {team.slots.map((s) => (
                <span key={s} className="team-member" style={{ ['--pc' as string]: colored[s] ? factionColor(colored[s]!) : '#3a3f47' }}>
                  {lobby.slots[s]?.name || t('ui.lobby.seat', { n: s + 1 })}
                </span>
              ))}
            </span>
            <Tip content={team.slots.length === 1
              ? t('ui.lobby.teamTipOne', { holds })
              : t('ui.lobby.teamTipMany', { n: team.slots.length, target: team.target, holds })}>
              <b className="team-vp"><Amount n={team.target} unit="VP" /></b>
            </Tip>
          </div>
        ))}
      </div>
      </>}
    </section>
  );
}
