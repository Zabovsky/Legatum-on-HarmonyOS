// The game room on a phone (docs/design/phone-native/02-spec.md, section 14): the invite band first (the private
// code if the game has one, Copy invite link), the seats as rows with a ready check, the settings in one line, and Ready or
// Start in the dock. The host edits the room through the desktop lobby's own state and rules (lobbyFlow.ts, lobby.ts);
// a guest's seat, name and Ready go through the store as on desktop (StagingScreen).
import { useEffect, useState, type ReactNode } from 'react';
import { FACTION_INFO } from '../../data';
import { touchHaptic } from '../../feel/haptics';
import { MAX_PLAYERS } from '../../gameSetup';
import { leaderPortraitUrl } from '../../brand/ornaments';
import { addSlot, empiresLabel, levelLabel, levelOf, lockedFor, mapSizeLabel, mapSizeName, MAP_SIZES, offeredLevels, setDifficulty, setMapSize, setSlot, type Lobby, type MapSizeId, type Slot, type SlotKind } from '../../lobby';
import { useLobbyFlow } from '../../lobbyFlow';
import { teamLabels } from '../../lobbySeats';
import { hostedJoinCode, hostedRoomId } from '../../net/hosting';
import { inviteLink } from '../../net/invite';
import { JOIN_CODE_MAX, typedJoinCode } from '../../net/joinCode';
import { listedRoomName } from '../../net/roomName';
import { rememberPlayerName, savedPlayerName } from '../../platform/online';
import { connectionFirst, HOST_AWAY } from '../../platform/relayLobby';
import { canTakeSeat, everyoneReady, lobbyFromStaging, type StagingState } from '../../staging';
import { useGame } from '../../store';
import { Icon } from '../../ui/index';
import { Page, Portrait } from '../kit/Page';
import { PeopleRoster } from './PeopleRoster';
import { t } from '../../l10n';
import { useLanguage } from '../../l10n/useLanguage';
import { pluralWord } from '../../plural';
import './pregame.css';

const TIMERS = [0, 60, 120, 300, 600];
const timerText = (s: number) => s === 0 ? t('ui.setup.timerNone') : s < 60 ? t('ui.setup.timerSecondsTurns', { n: s }) : t('ui.setup.timerMinutesTurns', { n: s / 60 });
const timerShort = (s: number) => s === 0 ? t('ui.common.off') : s < 60 ? t('ui.setup.timerSecondsShort', { n: s }) : t('ui.setup.timerMinutesShort', { n: s / 60 });
/** The room's settings in one line: "Standard map · Hard AI · no turn timer". */
const settingsLine = (l: Lobby) => t('ui.setup.settingsLine', {
  map: mapSizeLabel(l.mapSize),
  level: levelLabel(levelOf(l)),
  timer: timerText(l.turnTimerSeconds ?? 0),
});
const people = (s: Slot) => s.faction === 'Random' ? t('ui.setup.randomPeople') : FACTION_INFO[s.faction].name;
const art = (s: Slot) => s.faction === 'Random' ? null : leaderPortraitUrl(s.faction, true);
const displayError = (error: string) => error === HOST_AWAY ? t('ui.lobby.hostAway') : error;
type Occupant = StagingState['occupants'][number];

/** One seat, worded the same for the host and a guest: an online seat nobody holds yet is an open seat with a dashed
 * portrait, never a people (whoever takes it picks their own). `mine`: the viewer's own seat. */
function seatText(s: Slot, o: Occupant | undefined, i: number, mine: boolean): { title: string; who: string; open: boolean } {
  if (s.kind === 'closed') return { title: t('ui.setup.closedSeat'), who: t('ui.setup.closed'), open: false };
  const open = s.kind === 'human' && !o && !mine;
  const who = mine ? (i === 0 ? t('ui.setup.youHostRole') : t('ui.setup.youRoleShort'))
    : i === 0 ? t('ui.setup.hostRole', { name: o?.name ?? t('ui.setup.theHost') })
    : s.kind === 'ai' ? t('ui.setup.aiRole')
    : o ? (o.connected ? o.name : t('ui.setup.reservedName', { name: o.name })) : t('ui.setup.waitingPlayer');
  return { title: open ? t('ui.setup.openSeat') : people(s), who, open };
}

/** The host's room: every seat and setting is theirs to change. */
export function HostRoom() {
  useLanguage();
  const { lobby, setLobby, shown, staging, blockers, busy, error, back, start } = useLobbyFlow();
  const [seat, setSeat] = useState<number | null>(null);
  const [picking, setPicking] = useState<number | null>(null);
  const [settings, setSettings] = useState(false);
  const room = hostedRoomId();
  if (!lobby || !shown) {
    return <Page title={t('ui.lobby.roomTitle')} onBack={() => void back()} className="m-room" testid="game-room">
      <p className="m-empty" role="status">{t('ui.lobby.restoringRoom')}</p>
    </Page>;
  }
  if (picking !== null) {
    return <PeopleRoster value={lobby.slots[picking]!.faction} seat={{ title: picking === 0 ? t('ui.setup.yourPeople') : t('ui.setup.chooseEmpire'), own: picking === 0, locked: lockedFor(lobby.slots[picking]!) }}
      onPick={(faction) => { setLobby(setSlot(lobby, picking, { faction })); setPicking(null); }} onClose={() => setPicking(null)} />;
  }
  const label = teamLabels(lobby);
  const open = shown.slots.filter((s) => s.kind === 'human').length;
  const ready = staging ? staging.config.seats.filter((s, i) => s.kind === 'open' && staging.occupants[i]?.ready && staging.occupants[i]?.connected).length : 0;
  const problem = blockers[0];
  return (
    <Page title={room ? listedRoomName(room) : t('ui.lobby.roomTitle')} onBack={() => void back()} className="m-room" testid="game-room"
      over={<>
        {seat !== null && <SeatSheet lobby={lobby} shown={shown} staging={staging} seat={seat} label={label} onChange={setLobby} onPeople={() => { setPicking(seat); setSeat(null); }} onClose={() => setSeat(null)} />}
        {settings && <SettingsSheet lobby={lobby} onChange={setLobby} onClose={() => setSettings(false)} />}
      </>}
      dock={<>
        {problem && <p className="m-dock-note" role="status">{problem}</p>}
        <button type="button" className="m-go" disabled={!!busy || blockers.length > 0} data-testid="room-start" onClick={() => { touchHaptic('commit'); start(); }}>
          {busy ?? (room ? t('ui.lobby.startGame') : t('ui.lobby.hostTheGame'))}<small>{t('ui.lobby.dockSub', {
            blitz: '',
            empires: empiresLabel(shown.slots.filter((s) => s.kind !== 'closed').length),
            map: mapSizeLabel(lobby.mapSize).toLowerCase(),
          })}</small>
        </button>
      </>}>
      {error && <p className={`m-alert${error === HOST_AWAY ? ' info' : ''}`} role="alert">{displayError(error)}</p>}
      {room && staging && <InviteBand room={room} code={hostedJoinCode()} />}
      <h2 className="m-sec">{t('ui.lobby.seats')}{open > 0 && <small>{t('ui.setup.readyCount', {
        ready,
        open,
        players: pluralWord(open, t('ui.setup.playerOne'), t('ui.setup.playerMany'), t('ui.setup.playerFew')),
      })}</small>}</h2>
      <ul className="m-rows" data-testid="room-seats">
        {shown.slots.map((s, i) => {
          const o = staging?.occupants[i] ?? undefined;
          const seat = seatText(s, o, i, s.kind === 'you');
          return <li key={i}>
            <button type="button" className={`m-row${s.kind === 'closed' ? ' quiet' : ''}`} data-testid="room-seat" onClick={() => { touchHaptic('select'); if (i === 0) setPicking(0); else setSeat(i); }}>
              <Portrait url={s.kind === 'closed' || seat.open ? null : art(s)} large={s.faction === 'Random' || seat.open ? null : leaderPortraitUrl(s.faction)} size={40} />
              <span className="m-row-text"><span className="m-row-line"><b>{seat.title}</b></span>
                <small>{seat.who}{s.kind !== 'closed' && ` · ${t('ui.setup.teamInline', { n: label(s.team) })}`}</small></span>
              {o?.ready && o.connected ? <Icon name="ui-check" size={18} className="m-good" /> : null}
              <Icon name="ui-chevron-down" size={14} className="m-chev" />
            </button>
          </li>;
        })}
        {lobby.slots.length < MAX_PLAYERS && <li><button type="button" className="m-row quiet" onClick={() => { touchHaptic('select'); setLobby(addSlot(lobby)); }}>
          <span className="m-row-art m-emblem">+</span><span className="m-row-text"><span className="m-row-line">{t('ui.lobby.addAiEmpire')}</span></span>
        </button></li>}
      </ul>
      <ul className="m-rows">
        <li><button type="button" className="m-row" data-testid="room-settings" onClick={() => { touchHaptic('select'); setSettings(true); }}>
          <span className="m-row-text"><span className="m-row-line">{settingsLine(lobby)}</span></span>
          <Icon name="ui-chevron-down" size={14} className="m-chev" />
        </button></li>
      </ul>
    </Page>
  );
}

/** How friends find the game: the private code if it has one, and a link to send. The page title already says the
 * game's listed name, so a game without a code shows the link button alone. */
function InviteBand({ room, code }: { room: string; code: string | null }) {
  const [copy, setCopy] = useState<'idle' | 'copied' | 'failed'>('idle');
  useEffect(() => { if (copy !== 'copied') return; const timer = setTimeout(() => setCopy('idle'), 4000); return () => clearTimeout(timer); }, [copy]);
  const link = inviteLink(room);
  return (
    <section className={`m-invite${code ? '' : ' bare'}`} aria-label={t('ui.lobby.inviteAria')} data-testid="room-invite">
      {code && <div className="m-grow"><small>{t('ui.lobby.privateCode')}</small><b className="m-code">{code}</b></div>}
      <button type="button" className="m-btn" onClick={async () => { touchHaptic('select'); try { await navigator.clipboard.writeText(link); setCopy('copied'); } catch { setCopy('failed'); } }}>
        {copy === 'copied' ? t('ui.lobby.linkCopied') : t('ui.lobby.copyInvite')}
      </button>
      {copy === 'failed' && <input className="m-input m-invite-link" readOnly value={link} aria-label={t('ui.lobby.inviteLinkAria')} onFocus={(e) => e.currentTarget.select()} />}
    </section>
  );
}

function kindWord(kind: SlotKind): string {
  if (kind === 'human') return t('ui.lobby.kindOnlinePlayer');
  if (kind === 'ai') return t('ui.lobby.kindAi');
  return t('ui.lobby.kindClosed');
}

/** One seat: who plays it, its people and its team. */
function SeatSheet({ lobby, shown, staging, seat, label, onChange, onPeople, onClose }: { lobby: Lobby; shown: Lobby; staging: StagingState | null; seat: number; label: (t: number) => number; onChange: (l: Lobby) => void; onPeople: () => void; onClose: () => void }) {
  const s = lobby.slots[seat]!;
  const o = staging?.occupants[seat];
  const busy = useGame((st) => st.busy);
  const g = useGame.getState;
  const teams = [...new Set(lobby.slots.map((x) => x.team))];
  let fresh = 0;
  while (teams.includes(fresh)) fresh++;
  return <Sheet title={t('ui.lobby.seat', { n: seat + 1 })} onClose={onClose}>
    <div className="m-sec">{t('ui.setup.whoPlays')}</div>
    <div className="m-seg" role="radiogroup" aria-label={t('ui.setup.whoPlays')}>
      {(['human', 'ai', 'closed'] as const).map((k) => <button key={k} type="button" role="radio" aria-checked={s.kind === k} className={s.kind === k ? 'on' : ''}
        onClick={() => { touchHaptic('select'); onChange(setSlot(lobby, seat, { kind: k })); }}>{kindWord(k)}</button>)}
    </div>
    {s.kind !== 'closed' && <ul className="m-rows">
      <li><button type="button" className="m-row" disabled={s.kind === 'human'} onClick={onPeople}>
        <Portrait url={art(shown.slots[seat]!)} size={40} />
        <span className="m-row-text"><span className="m-row-line"><b>{people(shown.slots[seat]!)}</b></span>
          <small>{s.kind === 'human' ? t('ui.setup.eachOnlinePicksOwn') : t('ui.setup.change')}</small></span>
        {s.kind !== 'human' && <Icon name="ui-chevron-down" size={14} className="m-chev" />}
      </button></li>
    </ul>}
    {s.kind !== 'closed' && <>
      <div className="m-sec">{t('ui.lobby.teamLabel')}<small>{t('ui.setup.shareVisionShort')}</small></div>
      <div className="m-seg m-seg-wrap" role="radiogroup" aria-label={t('ui.lobby.teamLabel')}>
        {[...teams, ...(fresh < MAX_PLAYERS ? [fresh] : [])].map((team) => <button key={team} type="button" role="radio" aria-checked={s.team === team} className={s.team === team ? 'on' : ''}
          onClick={() => { touchHaptic('select'); onChange(setSlot(lobby, seat, { team })); }}>{teams.includes(team) ? t('ui.lobby.team', { n: label(team) }) : t('ui.setup.newTeam')}</button>)}
      </div>
    </>}
    {o && !o.is_host && <button type="button" className="m-link m-danger" disabled={!!busy}
      onClick={() => { if (o.connected) g().removeStagingPlayer(seat); else g().releaseStagingSeat(seat); onClose(); }}>
      {o.connected ? t('ui.setup.removeFromGame', { name: o.name }) : t('ui.setup.openNameSeat', { name: o.name })}
    </button>}
  </Sheet>;
}

/** The room's settings: map size, AI level, turn timer. */
function SettingsSheet({ lobby, onChange, onClose }: { lobby: Lobby; onChange: (l: Lobby) => void; onClose: () => void }) {
  const size = typeof lobby.mapSize === 'string' ? lobby.mapSize : null;
  const level = levelOf(lobby);
  const timer = lobby.turnTimerSeconds ?? 0;
  return <Sheet title={t('ui.lobby.gameSettings')} onClose={onClose}>
    <div className="m-sec">{t('ui.setup.map')}</div>
    <div className="m-seg" role="radiogroup" aria-label={t('ui.setup.mapSizeAria')}>
      {(Object.keys(MAP_SIZES) as MapSizeId[]).map((id) => <button key={id} type="button" role="radio" aria-checked={size === id} className={size === id ? 'on' : ''}
        onClick={() => { touchHaptic('select'); onChange(setMapSize(lobby, id)); }}>{mapSizeName(id)}</button>)}
    </div>
    {lobby.slots.some((s) => s.kind === 'ai') && <>
      <div className="m-sec">{t('ui.lobby.aiLevel')}</div>
      <div className="m-seg" role="radiogroup" aria-label={t('ui.lobby.aiLevel')}>
        {offeredLevels().map((d) => <button key={d} type="button" role="radio" aria-checked={level === d} className={level === d ? 'on' : ''}
          onClick={() => { touchHaptic('select'); onChange(setDifficulty(lobby, d)); }}>{levelLabel(d)}</button>)}
      </div>
    </>}
    <div className="m-sec">{t('ui.lobby.turnTimer')}</div>
    <div className="m-seg" role="radiogroup" aria-label={t('ui.lobby.turnTimer')}>
      {[...new Set([...TIMERS, timer])].sort((a, b) => a - b).map((seconds) => <button key={seconds} type="button" role="radio" aria-checked={timer === seconds} className={timer === seconds ? 'on' : ''}
        onClick={() => { touchHaptic('select'); onChange({ ...lobby, turnTimerSeconds: seconds }); }}>{timerShort(seconds)}</button>)}
    </div>
    <p className="m-hint">{t('ui.setup.timerHint')}</p>
  </Sheet>;
}

function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const close = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, [onClose]);
  return <>
    <div className="m-dim" aria-hidden="true" onClick={onClose} />
    <section className="m-fl m-sheet m-room-sheet" role="dialog" aria-label={title}>
      <header className="m-sh"><h2>{title}</h2><span className="m-grow" />
        <button type="button" className="m-x" aria-label={t('ui.common.close')} onClick={onClose}><Icon name="ui-cross" size={16} /></button></header>
      <div className="m-sheet-body">{children}</div>
    </section>
  </>;
}

/** A guest's view of the host's room: take a seat, set your name and people, Ready up, wait for the host. */
export function GuestRoom() {
  useLanguage();
  const staging = useGame((s) => s.staging);
  const mySeat = useGame((s) => s.stagingSeat);
  const connected = useGame((s) => s.stagingConnected);
  const leaving = useGame((s) => s.stagingLeaving);
  const error = useGame((s) => s.error);
  const locked = useGame((s) => !!s.net?.locked);
  const codeText = useGame((s) => s.joinCodeText);
  const rejected = useGame((s) => s.joinCodeRejected);
  const lockout = useGame((s) => s.joinCodeLockout);
  const g = useGame.getState;
  const [name, setName] = useState(() => savedPlayerName()?.slice(0, 24) || 'Player');
  const [picking, setPicking] = useState(false);
  useEffect(() => { if (mySeat !== null && staging?.occupants[mySeat]) setName(staging.occupants[mySeat]!.name); }, [mySeat, staging?.room_id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { g().enterStaging(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const back = () => { g().exitStaging(); g().goto('title'); };

  if (!staging) {
    return <Page title={t('ui.lobby.roomTitle')} onBack={back} className="m-room" testid="game-room">
      {error && <p className={`m-alert${error === HOST_AWAY ? ' info' : ''}`} role="alert">{displayError(error)}</p>}
      <p className="m-empty" role="status" data-state="waiting">{t('ui.lobby.waitingHostOpen')}</p>
    </Page>;
  }
  const lobby = lobbyFromStaging(staging);
  const me = mySeat !== null ? staging.occupants[mySeat] : null;
  if (picking && mySeat !== null && me) {
    return <PeopleRoster value={me.faction} seat={{ title: t('ui.setup.yourPeople'), own: true, locked: lockedFor({ kind: 'human' }) }}
      onPick={(faction) => { g().updateStagingSeat({ faction }); setPicking(false); }} onClose={() => setPicking(false)} />;
  }
  const label = teamLabels(lobby);
  const allReady = everyoneReady(staging);
  const leaveReason = !connected ? connectionFirst('leave') : leaving ? t('ui.lobby.leavingSeat') : null;
  const wrong = rejected !== null && codeText === rejected;
  // Once you hold a seat, Ready and its sub-line say what to do and what you wait for: no note above them.
  const readySub = !me?.ready ? t('ui.setup.readySubLock') : allReady ? t('ui.setup.readySubAll') : t('ui.setup.readySubWait');
  const needCode = locked && mySeat === null;
  // One filled button: the first open seat's Take seat.
  const firstOpen = mySeat === null ? lobby.slots.findIndex((s, i) => s.kind !== 'closed' && canTakeSeat(staging, i)) : -1;

  return (
    <Page title={t('ui.lobby.roomTitle')} onBack={back} className="m-room" testid="game-room"
      dock={<>
        {mySeat === null && <p className="m-dock-note" role="status">{t('ui.lobby.takeOpenSeat')}</p>}
        {mySeat !== null && me && <div className="m-dock-row">
          <button type="button" className="m-btn" disabled={!!leaveReason} onClick={() => { touchHaptic('select'); g().leaveStagingSeat(); }}>{t('ui.lobby.leaveSeat')}</button>
          <button type="button" className={`m-go${me.ready ? ' quiet' : ''}`} data-testid="room-ready" onClick={() => { touchHaptic(me.ready ? 'select' : 'commit'); g().setStagingReady(!me.ready); }}>
            {me.ready ? t('ui.setup.readyCheck') : t('ui.setup.ready')}<small role="status">{readySub}</small>
          </button>
        </div>}
        {leaveReason && mySeat !== null && <p className="m-dock-note">{leaveReason}</p>}
      </>}>
      {error && <p className={`m-alert${error === HOST_AWAY ? ' info' : ''}`} role="alert">{displayError(error)}</p>}
      {needCode && <>
        <label className="m-label" htmlFor="m-room-code">{t('ui.lobby.privateCode')}</label>
        <div className="m-field"><input id="m-room-code" className="m-input" value={codeText} maxLength={JOIN_CODE_MAX} autoComplete="off" autoCapitalize="off" spellCheck={false}
          aria-invalid={wrong} onChange={(e) => g().setJoinCodeText(typedJoinCode(e.target.value))} /></div>
        <p className={`m-hint${wrong ? ' bad' : ''}`} role={wrong ? 'alert' : undefined}>{wrong ? lockout ?? t('ui.lobby.wrongCode') : codeText ? t('ui.setup.codeNowTake') : t('ui.setup.codeType')}</p>
      </>}
      <h2 className="m-sec">{t('ui.lobby.seats')}</h2>
      <ul className="m-rows" data-testid="room-seats">
        {lobby.slots.map((s, i) => {
          if (s.kind === 'closed') return null;
          const o = staging.occupants[i] ?? undefined;
          const mine = i === mySeat;
          const takeable = mySeat === null && canTakeSeat(staging, i);
          const seat = seatText(s, o, i, mine);
          return <li key={i}>
            <div className={`m-row${mine ? ' mine' : ''}`} data-testid="room-seat">
              <Portrait url={seat.open ? null : art(s)} large={s.faction === 'Random' || seat.open ? null : leaderPortraitUrl(s.faction)} size={40} />
              <span className="m-row-text"><span className="m-row-line"><b>{seat.title}</b></span><small>{seat.who} · {t('ui.setup.teamInline', { n: label(s.team) })}</small></span>
              {mine ? <button type="button" className="m-btn" onClick={() => { touchHaptic('select'); setPicking(true); }}>{t('ui.setup.change')}</button>
                : takeable ? <button type="button" className={`m-btn${i === firstOpen ? ' pri' : ''}`} disabled={needCode && !codeText} data-testid="room-take"
                  onClick={() => { touchHaptic('commit'); g().takeStagingSeat(i, name.trim() || 'Player'); }}>{t('ui.lobby.takeSeat')}</button>
                : (o?.ready || o?.is_host) && o.connected ? <Icon name="ui-check" size={18} className="m-good" /> : null}
            </div>
          </li>;
        })}
      </ul>
      <ul className="m-rows"><li><div className="m-row"><span className="m-row-text"><span className="m-row-line m-mut">{settingsLine(lobby)}</span><small>{t('ui.setup.hostSetsStart')}</small></span></div></li></ul>
      <label className="m-label" htmlFor="m-room-name">{t('ui.title.yourName')}</label>
      <div className="m-field"><input id="m-room-name" className="m-input" value={name} maxLength={24} autoComplete="nickname"
        onChange={(e) => { setName(e.target.value); rememberPlayerName(e.target.value); if (mySeat !== null) g().updateStagingSeat({ name: e.target.value }); }} /></div>
    </Page>
  );
}
