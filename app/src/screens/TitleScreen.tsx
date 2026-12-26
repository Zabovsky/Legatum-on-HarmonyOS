import { calendarLabel, calendarNote, FACTION_INFO, factionName } from '../data';
import type { Faction } from '../types';
import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { currentCampaign, needsOnlineHost, parseAutosave, useGame, type SaveFile } from '../store';
import { listAutosaves, type AutosaveRecord } from '../platform/autosaveStore';
import { accountsEnabled, getKnownCloudRevision, playedAt, refreshCloudSaves, setRecordBaseRevision, useAccount, type CloudSaveSummary } from '../platform/accounts';
import { shownSync, syncStatusLabel } from '../platform/accountFlow';
import { resumeCloudSave } from '../platform/cloudResume';
import { AccountDialog } from '../ui/AccountDialog';
import { ReplaceGameDialog } from '../ui/ReplaceGameDialog';
import { pickSaveFile } from '../ui/GameMenu';
import { Fan, Wordmark } from '../brand/ornaments';
import { openGuide } from '../ui/guideState';
import { SettingsDialog } from '../ui/SettingsDialog';
import { JOIN_CODE_MAX, joinCodeProblem, typedJoinCode } from '../net/joinCode';
import { retryLine, retryWouldFail } from '../net/browserHost';
import { MAX_PLAYER_NAME, rememberPlayerName, savedPlayerName } from '../platform/online';
import { TitleArt } from './TitleArt';
import { buildLabel } from '../buildLabel';
import { buildTime } from '../buildTime';
import { browserNote } from '../platform/browser';
import { isAstraPlaytestPage, PRIVACY_URL, uploadsGames } from '../platform/gameUpload';
import { isOlderVersionMessage, loadErrorMessage, olderAutosaveMessage, parseSaveFile, saveHasCurrentRules, saveRulesVersion } from '../saveErrors';
import { buildForSave, isBehind, navigate, newestUrl, pageLaunch, takeHandedOffEntry } from '../platform/versions';
import { useSiteBuilds } from '../ui/useSiteBuilds';
import { OpenGamesList } from '../ui/OpenGamesList';
import { MIN_SEATS } from '../lobby';
import { MAX_PLAYERS } from '../gameSetup';
import { touchHaptic } from '../feel/haptics';
import { harmonyBridge, inHarmonyApp } from '../platform/app';
import { slowEngineNotice, useEngineRunsSlow } from '../platform/slowEngine';
import { formatDateTime } from '../l10n/numbers';
import { t } from '../l10n';
import { useLanguage } from '../l10n/useLanguage';


/** Autosaves (by save time) that failed to open as an older version's save, so Continue can't repeat the failure. */
const olderAutosaves = new Set<string>();
const unreadableAutosaves = new Set<string>();
/** Cloud save entries that would not open in this session, so Continue offers another game. */
const unopenableCloudSaves = new Set<string>();
const cloudEntryKey = (s: CloudSaveSummary) => `${s.campaignId}:${s.turn}:${s.savedAt}`;

const defaultPlayerName = () => t('ui.title.defaultName');
const otherPlayersOffline = () => t('ui.title.otherPlayersOffline');
const buildFoot = () => (buildTime ? `${buildLabel} · ${t('ui.common.lastUpdated', { time: buildTime })}` : buildLabel);

/** The launch another build opened this page with (platform/versions.ts) is acted on once. */
let launchHandled = false;
/** The title's arrival plays once per launch; coming back to it from another screen is a plain fade. */
let titleArrived = false;

// The phone-native pages the title opens (mobile/): loaded when first opened, never with the title.
const SettingsPage = lazy(() => import('../mobile/pages/SettingsPage').then((m) => ({ default: m.SettingsPage })));
const AccountPage = lazy(() => import('../mobile/pages/AccountPage').then((m) => ({ default: m.AccountPage })));
const MultiplayerHome = lazy(() => import('../mobile/pregame/MultiplayerHome').then((m) => ({ default: m.MultiplayerHome })));

/** Main menu: Single Player, online Multiplayer, Continue, Load Game. `phone`: a phone-sized window (App.tsx asks): the
 * same title with the phone spec's changes (02-spec.md, section 14): New game, Multiplayer, Load game and How to Play as
 * rows, sign-in in Settings, and the phone pages (mobile/) behind them. */
export function TitleScreen({ phone = false }: { phone?: boolean }) {
  useLanguage();
  const [menu, setMenu] = useState<'main' | 'multi' | 'host'>(() => {
    const launch = pageLaunch();
    return useGame.getState().titleMenu ?? (launch?.kind === 'menu' && launch.menu === 'multi' ? 'multi' : 'main');
  });
  // Asked for once: the next visit to the title opens the main menu again.
  useEffect(() => { useGame.setState({ titleMenu: null }); }, []);
  // A save with more than one human player (an old hot-seat game) chosen from the main menu: it opens
  // Multiplayer with that save ready to host, so the player never picks the file twice.
  const [hostSave, setHostSave] = useState<SaveFile | null>(null);
  // The main menu's notice speaks about its Continue, so it goes when that menu does.
  const openMulti = (save: SaveFile | null) => { useGame.setState({ error: null }); setHostSave(save); setMenu('multi'); };
  const note = browserNote();
  // On a phone the painting is the screen: no build line over it (Settings shows the version), and Settings is a
  // gear in the corner, as in a native game.
  const [first] = useState(() => !titleArrived);
  useEffect(() => { titleArrived = true; }, []);
  // On a phone the menu reaches the foot, so a browser note follows it in the scroll, never over a row.
  const footInFlow = phone;
  const foot = phone && !note ? null : <div className={`title-foot${footInFlow ? ' in-flow' : ''}`}>
    {!phone && <span>{buildFoot()}</span>}
    {note && <span className="title-foot-note" data-testid="browser-note">{note}</span>}
  </div>;
  if (phone && menu !== 'main') {
    return <Suspense fallback={null}><MultiplayerHome hostSave={hostSave} onBack={() => { setHostSave(null); setMenu('main'); }} pickSave={(onSave, onError) => void pickSaveFile(onSave, onError)} /></Suspense>;
  }
  return (
    // One haptic per menu press, haptic only (menu taps make no sound): the primary action lands firmer than a row.
    <div className={`title-screen${menu === 'main' ? ' title-main' : ''}${first ? ' title-first' : ''}`} onClickCapture={(e) => {
      const button = (e.target as Element).closest?.('button');
      if (button && !button.disabled && !button.closest('dialog')) touchHaptic(button.classList.contains('primary') ? 'commit' : 'select');
    }}>
      <TitleArt />
      <div className="title-frame" aria-hidden>
        <i />
        <i />
        <i />
        <i />
      </div>
      <div className="title-inner">
        <Fan width={112} />
        <h1 className="title-logo">
          <Wordmark height={112} />
        </h1>
        <div className="title-menu">
          {menu === 'main'
            ? <MainMenu phone={phone} onMultiplayer={() => openMulti(null)} onHostSave={openMulti} />
            : <MultiplayerMenu hostSave={hostSave} hostFirst={menu === 'host'} onBack={() => { setHostSave(null); setMenu('main'); }} />}
        </div>
        {footInFlow && foot}
      </div>
      {!footInFlow && foot}
      {/* Sign-in lives in Settings on the phone-native title (02-spec.md, decision 5). */}
      {menu === 'main' && accountsEnabled() && !phone && <AccountButton onHostSave={openMulti} />}
      {phone && menu === 'main' && <Settings gear onHostSave={openMulti} />}
    </div>
  );
}

/** A message about the last action (an older save that won't open, a failed load), in the menu's
 * flow above the buttons so nothing overlaps it, in plain body text. */
function TitleNotice({ error, info }: { error: string | null; info?: string | null }) {
  if (error) return <p className="title-notice" role="alert">{error}</p>;
  if (info) return <p className="title-notice info" role="status">{info}</p>;
  return null;
}

/** The human players' peoples, e.g. "Rome & Egypt": what a game is called on the menu. Names are a fallback for
 * older autosaves, which recorded no faction. */
function peoplesLabel(faction: string | undefined, names: string[]): string {
  const peoples = (faction ?? '').split(' & ').filter((f): f is Faction => f in FACTION_INFO);
  return shortList(peoples.length ? peoples.map(factionName) : names);
}

/** A year such as "4000 BC" never breaks across lines. */
const noBreak = (text: string) => text.replace(/ /g, '\u00a0');

/** At most two names, then "+N", so an eight-seat game still fits the menu on one line. */
function shortList(names: string[]): string {
  return names.length > 2 ? `${names.slice(0, 2).join(', ')} +${names.length - 2}` : names.join(t('names.teamJoin'));
}

function ResumeButton() {
  const goto = useGame((s) => s.goto);
  const views = useGame((s) => s.views);
  const firstView = views?.[0];
  if (!firstView) return null;
  const peoples = shortList([...new Set(firstView.players.filter((p) => p.is_human).map((p) => p.faction))].map(factionName));
  return (
    <button className="btn big primary title-resume" onClick={() => goto('game')}>
      {t('ui.title.resume')}
      <span className="btn-sub" title={calendarNote()}>{peoples
        ? t('ui.title.resumeLine', { peoples, turn: firstView.turn, year: noBreak(calendarLabel(firstView.turn)) })
        : t('ui.title.resumeLineNoPeoples', { turn: firstView.turn, year: noBreak(calendarLabel(firstView.turn)) })}</span>
    </button>
  );
}

function MainMenu({ phone, onMultiplayer, onHostSave }: { phone: boolean; onMultiplayer: () => void; onHostSave: (save: SaveFile) => void }) {
  const online = useGame((s) => s.online);
  const openSetup = useGame((s) => s.openSetup);
  const loadSave = useGame((s) => s.loadSave);
  const set = useGame((s) => s.set);
  const error = useGame((s) => s.error);
  const slow = useEngineRunsSlow();
  const busy = useGame((s) => s.busy);
  const views = useGame((s) => s.views);
  const continueAutosave = useGame((s) => s.continueAutosave);
  const { session, cloudSaves } = useAccount();
  const [records, setRecords] = useState<AutosaveRecord[] | null>(null);
  const [loadingCloud, setLoadingCloud] = useState(false);
  // A failed download keeps the same game in Continue, to try again (localTakesOver).
  const [failedDownloads, setFailedDownloads] = useState(0);
  // A message about a synced game that never arrived: Continue stays the way forward.
  const [keepsContinue, setKeepsContinue] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    void listAutosaves().then((list) => { if (live) setRecords(list); });
    return () => { live = false; };
  }, []);
  useEffect(() => {
    if (!accountsEnabled() || !session) return;
    // Signed in again, so a message that asked for it is answered.
    if (keepsContinue && useGame.getState().error === keepsContinue) set({ error: null });
    void refreshCloudSaves();
  }, [session?.account.id]);
  const [, refresh] = useState(0);
  // Newest first. A turn that will not open is skipped, so Continue offers the turn before it, never a dead end.
  const slots = (records ?? []).map((record) => ({ record, save: parseAutosave(record.text) }));
  const usable = slots.filter((slot) => slot.save && !unreadableAutosaves.has(slot.record.id));
  const firstSlot = slots[0];
  const firstUsable = usable[0];
  const auto = firstUsable?.save ?? null;
  const builds = useSiteBuilds();
  // An autosave made with other rules continues in the build that made it, while the site still serves it.
  const elsewhere = auto && !saveHasCurrentRules(auto.game) ? buildForSave(builds, saveRulesVersion(auto.game), auto.build) : null;
  const olderAuto = !!auto && !elsewhere && (!saveHasCurrentRules(auto.game) || olderAutosaves.has(auto.savedAt));
  // A game with other players carries on only as an online host: Continue takes it there.
  const autoNeedsHost = !!auto && needsOnlineHost(auto);
  const autoBlocked = autoNeedsHost && !online?.relay;
  // After two failed downloads this device's save takes over, if it can be continued at all.
  const localTakesOver = (failures: number) => failures >= 2 && !!auto && !olderAuto && !autoBlocked;
  // If signed in and a cloud save is newer than the newest local autosave (or no local save exists), offer it in Continue.
  // Entries that would not open are skipped.
  const newestCloud: CloudSaveSummary | null = (() => {
    if (!accountsEnabled() || !session || cloudSaves.length === 0) return null;
    if (localTakesOver(failedDownloads)) return null;
    const top = cloudSaves.find((s) => !unopenableCloudSaves.has(cloudEntryKey(s)));
    if (!top) return null;
    if (!firstUsable) return top;
    const cloudMs = playedAt(top);
    const localMs = Date.parse(firstUsable.record.savedAt) || 0;
    if (top.campaignId === firstUsable.record.campaign) {
      const knownRev = getKnownCloudRevision(top.campaignId);
      if (typeof top.revision === 'number' && knownRev !== null && top.revision > knownRev) return top;
      return top.turn > firstUsable.record.turn || (top.turn === firstUsable.record.turn && cloudMs > localMs) ? top : null;
    }
    return cloudMs > localMs ? top : null;
  })();
  const continueCloud = async (summary: CloudSaveSummary) => {
    setLoadingCloud(true);
    set({ error: null });
    const result = await resumeCloudSave(summary, {
      onHostSave,
      hostUnavailableError: otherPlayersOffline(),
    });
    setLoadingCloud(false);
    if (!result.ok) {
      if (result.downloadFailed) setFailedDownloads((n) => n + 1);
      else if (!result.signedOut) unopenableCloudSaves.add(cloudEntryKey(summary));
      const message = result.downloadFailed && localTakesOver(failedDownloads + 1)
        ? t('ui.title.downloadLocal')
        // A phone's title has no Sign in button: it is in Settings.
        : result.signedOut && phone ? t('ui.title.signedOutPhone') : result.error;
      setKeepsContinue(result.downloadFailed || result.signedOut ? message : null);
      set({ error: message });
      refresh((n) => n + 1);
    }
  };
  const skipped = auto && firstSlot && firstUsable && firstSlot.record !== firstUsable.record ? firstSlot.record.turn : null;
  // New games start on the newest version; this tab may be an older one (finishing a game, or open since a deploy).
  const behind = !views && isBehind(builds);
  const startSolo = () => (behind ? navigate(newestUrl({ menu: 'solo' })) : openSetup('solo'));
  const openMultiplayer = () => (behind ? navigate(newestUrl({ menu: 'multi' })) : onMultiplayer());
  const unreadableAuto = slots.length > 0 && !auto;
  // While a game is open, Resume returns to it. Continue shows beside it only for a different saved game.
  const client = useGame((s) => s.client);
  const autoIsOpen = !!views && (!firstSlot || client?.kind !== 'remote' && firstSlot.record.campaign === currentCampaign());
  const continueAuto = async (record: AutosaveRecord, save: SaveFile) => {
    if (needsOnlineHost(save) && online?.relay) return onHostSave(save);
    await continueAutosave(record, save);
    const failure = useGame.getState().error;
    if (isOlderVersionMessage(failure)) olderAutosaves.add(save.savedAt);
    else if (failure && !needsOnlineHost(save)) {
      unreadableAutosaves.add(record.id);
      if (slots.some((slot) => slot.save && !unreadableAutosaves.has(slot.record.id))) set({ error: null });
    }
    if (failure) refresh((n) => n + 1);
  };
  // A page another build opened: continue its autosave, open the save it handed over, or start what was asked.
  useEffect(() => {
    const launch = pageLaunch();
    if (!launch || launchHandled || launch.kind === 'menu' && launch.menu === 'multi') return;
    if (launch.kind === 'continue') {
      if (records === null) return;
      launchHandled = true;
      const slot = usable.find((s) => s.record.campaign === launch.campaign);
      if (slot?.save) void continueAuto(slot.record, slot.save);
    } else if (launch.kind === 'open') {
      launchHandled = true;
      void takeHandedOffEntry().then((entry) => {
        if (!entry) return;
        try {
          const save = parseSaveFile(entry.text);
          if (entry.campaign) {
            if (typeof entry.baseRevision === 'number') {
              setRecordBaseRevision(entry.campaign, save.turn, save.savedAt, entry.baseRevision);
            }
            void continueAutosave(
              {
                id: `${entry.campaign}:${save.turn}`,
                campaign: entry.campaign,
                turn: save.turn,
                savedAt: save.savedAt,
                label: save.names.join(' & '),
                text: entry.text,
              },
              save,
            );
          } else {
            void loadSave(save, true);
          }
        } catch (e) {
          set({ error: loadErrorMessage(e) });
        }
      });
    } else if (launch.kind === 'join') {
      if (!online?.relay) return;
      launchHandled = true;
      void useGame.getState().joinOnline(online.relay, launch.room).then((problem) => { if (problem) set({ error: problem }); });
    } else {
      // Never sent on again from here: the page that asked already chose this version.
      launchHandled = true;
      openSetup('solo');
    }
  });
  // A file chosen with Load Game replaces the saved game, so it asks first, like a new game does.
  const [chosen, setChosen] = useState<{ save: SaveFile; saved: { label: string; turn: number } } | null>(null);
  const askThenLoad = async (save: SaveFile) => {
    if (needsOnlineHost(save)) {
      if (online?.relay) onHostSave(save);
      else set({ error: otherPlayersOffline() });
      return;
    }
    const [newest] = await listAutosaves();
    if (newest) setChosen({ save, saved: { label: newest.faction || newest.label, turn: newest.turn } });
    else await loadSave(save, true);
  };
  // While a message shows, starting a new game is the way forward, so it takes the primary slot.
  // After a failed download or an expired sign-in, Continue stays primary: the message is no reason to start a new game.
  const hasContinue = !!auto || !!newestCloud;
  const newGameNext = !!error && error !== keepsContinue;
  const newGamePrimary = !views && records !== null && (!hasContinue || newGameNext || (!newestCloud && (olderAuto || unreadableAuto || autoBlocked)));
  const continuePrimary = !views && hasContinue && !newGameNext && (!!newestCloud || (!olderAuto && !unreadableAuto && !autoBlocked));
  // Carrying on a game has one place: the top of the menu, as Resume or as the primary Continue.
  // With no saved game at all, Continue is a dead row: a phone leaves it out.
  const noSave = records !== null && slots.length === 0 && !newestCloud;
  const continueButton = autoIsOpen ? null : newestCloud ? (
    <button
      className={`btn big ${continuePrimary ? 'primary' : ''}`}
      disabled={!!busy || loadingCloud}
      onClick={() => void continueCloud(newestCloud)}
      data-testid="continue-cloud"
    >
      {loadingCloud ? t('ui.title.loadingSynced') : t('ui.title.continue')}
      <span className="btn-sub">
        {t('ui.title.continueSynced', {
          peoples: peoplesLabel(newestCloud.faction, [newestCloud.label]),
          turn: newestCloud.turn,
          year: noBreak(calendarLabel(newestCloud.turn)),
          when: formatDateTime(newestCloud.savedAt),
        })}
      </span>
    </button>
  ) : (
    <button className={`btn big ${continuePrimary ? 'primary' : ''}${noSave ? ' title-no-save' : ''}`} disabled={!auto || !!busy || olderAuto || unreadableAuto || autoBlocked} onClick={() => auto && usable[0] && continueAuto(usable[0].record, auto)}>
      {olderAuto ? t('ui.title.savedOlder') : unreadableAuto ? t('ui.title.savedUnreadable') : t('ui.title.continue')}
      <span className="btn-sub">
        {olderAuto ? t('ui.title.cannotContinueRules') : unreadableAuto ? t('ui.title.damaged')
          // The reason (online play is unavailable) is said once, under Multiplayer.
          : autoBlocked ? t('ui.title.hasOtherPlayers')
          : auto && firstUsable && autoNeedsHost ? t('ui.title.continueHost', { peoples: peoplesLabel(firstUsable.record.faction, auto.names), turn: auto.turn })
          : auto && firstUsable && elsewhere ? t('ui.title.continueElsewhere', { peoples: peoplesLabel(firstUsable.record.faction, auto.names), turn: auto.turn })
          : auto && firstUsable ? t('ui.title.continueLine', { peoples: peoplesLabel(firstUsable.record.faction, auto.names), turn: auto.turn, year: noBreak(calendarLabel(auto.turn)), when: formatDateTime(auto.savedAt) }) : records === null ? t('ui.title.lookingForGame') : t('ui.title.noAutosave')}
      </span>
    </button>
  );
  return (
    <>
      {chosen && <ReplaceGameDialog file saved={chosen.saved} onCancel={() => setChosen(null)}
        onStart={() => { const { save } = chosen; setChosen(null); void loadSave(save, true); }} />}
      <TitleNotice error={error ?? (olderAuto ? olderAutosaveMessage(auto?.playtest) : skipped !== null ? t('ui.title.skippedSave', { skipped, keep: auto?.turn ?? '' }) : null)} info={slow ? slowEngineNotice() : null} />
      <div className="title-actions">
        <ResumeButton />
        {continuePrimary && continueButton}
        {/* Phone-native: the doors are serif rows with no second line; a line stays only where it says something new. */}
        <button className={`btn big ${newGamePrimary ? 'primary' : ''}`} onClick={startSolo}>
          {phone ? t('ui.title.newGame') : t('ui.title.singlePlayer')}
          {(!phone || behind) && <span className="btn-sub">{behind ? t('ui.title.newestVersion') : t('ui.title.soloSub', { min: MIN_SEATS - 1, max: MAX_PLAYERS - 1 })}</span>}
        </button>
        <button className="btn big" disabled={!online?.relay} onClick={openMultiplayer}>
          {t('ui.title.multiplayer')}
          {(!phone || !online?.relay) && <span className="btn-sub">{online?.relay ? t('ui.title.mpSub') : t('ui.title.onlineUnavailable')}</span>}
        </button>
        {!continuePrimary && continueButton}
        {/* Phone-native keeps Load Game: a phone player with a saved file has no other way to open it. */}
        <button className="btn big quiet" onClick={() => pickSaveFile(askThenLoad, (m) => set({ error: m }))}>
          {phone ? t('ui.title.loadGamePhone') : t('ui.title.loadGame')}
        </button>
        <button className="btn big quiet" onClick={openGuide}>{t('ui.title.howToPlay')}</button>
        {!phone && <Settings />}
        {/* The HarmonyOS app has no window close control, so the title offers the same quit the in-game menu does
          (ui/GameMenu.tsx): confirm first, then the shell closes (platform/app.ts). Nowhere else. */}
        {!phone && inHarmonyApp() && (
          <button className="btn big quiet" data-testid="title-quit" onClick={() => {
            if (window.confirm(t('ui.menu.exitAppConfirm'))) harmonyBridge()?.exit?.();
          }}>{t('ui.menu.exitApp')}</button>
        )}
      </div>
      {uploadsGames() && !isAstraPlaytestPage() && (
        <p className="title-hosted-note title-upload-note">
          {t('ui.title.uploadNote')}{' '}
          <a href={PRIVACY_URL} target="_blank" rel="noreferrer">{t('ui.title.privacy')}</a>
        </p>
      )}
    </>
  );
}

function MultiplayerMenu({ hostSave, hostFirst, onBack }: { hostSave: SaveFile | null; hostFirst: boolean; onBack: () => void }) {
  const views = useGame((s) => s.views);
  const goto = useGame((s) => s.goto);
  const error = useGame((s) => s.error);
  const online = useGame((s) => s.online);
  const refusal = useGame((s) => s.hostRefusal);
  // Host Game runs the game in this tab and opens its online room.
  const [hosting, setHosting] = useState<'idle' | 'starting' | 'failed'>('idle');
  // Host from a save has its own busy and failed state, so a retry stays on the button the player pressed.
  const [resuming, setResuming] = useState<'idle' | 'starting' | 'failed'>('idle');
  const busy = hosting === 'starting' || resuming === 'starting';
  const [hostError, setHostError] = useState<string | null>(null);
  const [name, setName] = useState(() => savedPlayerName() ?? defaultPlayerName());
  // An optional code that locks the game: guests type it once to take a seat. It stays in this tab.
  const [code, setCode] = useState('');
  const codeNote = joinCodeProblem(code);
  // How many games the Join door's list found, so its button can say how many more there are.
  const [openGames, setOpenGames] = useState<number | null>(null);
  // How many of the games it shows can be joined from here (not full, same version).
  // After a refusal that pressing Host Game again cannot fix, Host Game is not the next action: Join Game is.
  const hostCannotRetry = hosting === 'failed' && !!refusal && retryWouldFail(refusal.kind);
  const hostPrimary = (hosting === 'failed' || hostFirst) && !views && !hostCannotRetry;
  // A save brought from the main menu makes hosting it the next action.
  const savePrimary = !views && (!!hostSave || resuming === 'failed') && !hostPrimary;
  // The doors are equal until the game knows which one this player needs: Host after "Host a game" on Hosted games,
  // Join after a refusal Host Game cannot fix.
  const joinPrimary = !views && !busy && !savePrimary && hostCannotRetry;
  const hostOnline = async () => {
    if (codeNote) return;
    const who = name.trim().slice(0, MAX_PLAYER_NAME) || defaultPlayerName();
    rememberPlayerName(who);
    setHosting('starting');
    setResuming('idle');
    setHostError(null);
    const failure = await useGame.getState().hostOnline(who, code || undefined);
    if (failure) {
      setHostError(failure);
      setHosting('failed');
    }
  };

  const hostFromSave = () => {
    if (codeNote) return;
    const who = name.trim().slice(0, MAX_PLAYER_NAME) || defaultPlayerName();
    rememberPlayerName(who);
    setHostError(null);
    setHosting('idle');
    const host = async (save: SaveFile) => {
      setResuming('starting');
      const failure = await useGame.getState().hostOnlineFromSave(who, save, code || undefined);
      if (failure) {
        setHostError(failure);
        setResuming('failed');
      }
    };
    // The save chosen on the main menu is hosted as it is; otherwise pick the file here.
    if (hostSave) void host(hostSave);
    else void pickSaveFile(host, (message) => { setHostError(message); setResuming('failed'); });
  };

  return (
    <>
      <div className="title-actions">
        {/* A notice and Resume share one row when both show, so the doors and Back still fit at 1000x600. */}
        <div className="mp-top">
          <TitleNotice error={error ?? hostError} />
          <ResumeButton />
        </div>
        {online?.relay ? (
          <>
            <label className="mp-name">
              <span className="mp-label">{t('ui.title.yourName')}</span>
              <input
                className="lobby-input"
                aria-label={t('ui.title.yourName')}
                value={name}
                maxLength={MAX_PLAYER_NAME}
                disabled={busy}
                onChange={(e) => { setName(e.target.value); rememberPlayerName(e.target.value); }}
              />
            </label>
            {/* Two doors of the same size, side by side: one player hosts, the others join. */}
            <div className="mp-doors">
              <section className="mp-door" aria-labelledby="mp-host-head">
                <DoorHead id="mp-host-head" kind="host" title={t('ui.title.host')} lede={t('ui.title.hostLede')} />
                <label className={`mp-field ${codeNote ? 'wrong' : ''}`}>
                  <span className="mp-label">{t('ui.title.privateCode')}</span>
                  <input
                    className="lobby-input"
                    aria-label={t('ui.title.privateCodeAria')}
                    aria-invalid={codeNote ? true : undefined}
                    placeholder={t('ui.title.codePlaceholder')}
                    value={code}
                    maxLength={JOIN_CODE_MAX}
                    autoComplete="off"
                    autoCapitalize="off"
                    spellCheck={false}
                    disabled={busy}
                    onChange={(e) => setCode(typedJoinCode(e.target.value))}
                    onKeyDown={(e) => {
                      if (e.key !== 'Enter' || busy || codeNote) return;
                      e.preventDefault();
                      // Enter presses the door's main button: Host this save when a save was brought here.
                      if (hostSave) hostFromSave();
                      else void hostOnline();
                    }}
                  />
                  <span className="mp-hint">{codeNote ?? (code ? t('ui.title.codeFriends') : t('ui.title.codeLock'))}</span>
                </label>
                <div className="mp-door-fill" />
                {hostSave ? (
                  <button className={`btn big mp-door-main ${savePrimary ? 'primary' : ''}`} disabled={busy || !!codeNote} onClick={hostFromSave}>
                    {t('ui.title.hostThisSave')}
                    <span className="btn-sub">
                      {resuming === 'starting' ? <><span className="spinner" /> {t('ui.title.openingGame')}</>
                        : resuming === 'failed' ? t('ui.common.tryAgain')
                        : t('ui.title.hostSaveLine', { peoples: peoplesLabel(undefined, hostSave.names), turn: hostSave.turn })}
                    </span>
                  </button>
                ) : (
                  <button className={`btn big mp-door-main ${hostPrimary ? 'primary' : ''}`} disabled={busy || !!codeNote} onClick={hostOnline}>
                    {t('ui.title.hostGame')}
                    <span className="btn-sub">
                      {hosting === 'starting' ? <><span className="spinner" /> {t('ui.title.openingGame')}</>
                        : hosting === 'failed' ? (refusal ? retryLine(refusal.kind, refusal.retryAfterS) : t('ui.common.tryAgain')) : t('ui.title.startNewGame')}
                    </span>
                  </button>
                )}
                {hostSave ? (
                  <button className="mp-door-link" disabled={busy || !!codeNote} onClick={hostOnline}>
                    {hosting === 'starting' ? <><span className="spinner" /> {t('ui.title.openingGame')}</>
                      : t('ui.title.hostNewInstead')}
                  </button>
                ) : (
                  <button className="mp-door-link" disabled={busy || !!codeNote} onClick={hostFromSave}>
                    {resuming === 'starting' ? <><span className="spinner" /> {t('ui.title.openingSaved')}</>
                      : t('ui.title.hostSaved')}
                  </button>
                )}
              </section>
              <section className="mp-door" aria-labelledby="mp-join-head">
                <DoorHead id="mp-join-head" kind="join" title={t('ui.title.join')} lede={t('ui.title.joinLede')} />
                <div className="mp-field">
                  <span className="mp-label">{t('ui.title.hostedGames')}</span>
                  <OpenGamesList limit={JOIN_DOOR_GAMES} onCount={setOpenGames} />
                </div>
                <div className="mp-door-fill" />
                <button className={`btn big mp-door-main ${joinPrimary ? 'primary' : ''}`} disabled={busy} onClick={() => goto('online')}>
                  {t('ui.title.joinGame')}
                  <span className="btn-sub">{openGames !== null && openGames > JOIN_DOOR_GAMES ? t('ui.title.seeAllHosted', { n: openGames }) : t('ui.title.pickSeat')}</span>
                </button>
                <p className="mp-door-foot">{t('ui.title.inviteLink')}</p>
              </section>
            </div>
          </>
        ) : (
          <p className="title-hosted-note">{t('ui.title.onlineUnavailable')}</p>
        )}
        <button className="btn quiet" onClick={onBack}>
          {t('ui.title.backArrow')}
        </button>
      </div>
    </>
  );
}

/** The games the Join door lists before its Join Game button opens the full list. */
const JOIN_DOOR_GAMES = 2;

/** A door's heading: a ringed mark (a banner to host, an arrow to join), the name and one line on what it does. */
function DoorHead({ id, kind, title, lede }: { id: string; kind: 'host' | 'join'; title: string; lede: string }) {
  return (
    <header className="mp-door-top">
      <svg className="mp-seal" viewBox="0 0 40 40" aria-hidden focusable="false">
        <circle cx="20" cy="20" r="18.5" fill="none" stroke="var(--ink)" />
        <circle cx="20" cy="20" r="15.5" fill="none" stroke="var(--rule-2)" />
        <path d={kind === 'host' ? 'M14.5 29V12.5l11.5 4-11.5 4' : 'M12 20h15M22 15l5 5-5 5'} fill="none" stroke="var(--ink)" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <div>
        <h3 id={id} className="mp-door-head">{title}</h3>
        <p className="mp-door-lede">{lede}</p>
      </div>
    </header>
  );
}

/** Settings open in a modal over the title, so the menu never changes size. On a phone the trigger is a gear in the
 * top corner, clear of the menu. */
function Settings({ gear = false, onHostSave }: { gear?: boolean; onHostSave?: (save: SaveFile) => void }) {
  const [open, setOpen] = useState(false);
  const [account, setAccount] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const close = () => {
    setOpen(false);
    trigger.current?.focus({ preventScroll: true });
  };
  if (gear) {
    return (
      <>
        <button ref={trigger} className="title-gear" style={open ? { visibility: 'hidden' } : undefined} onClick={() => setOpen(true)} aria-label={t('ui.title.settings')} aria-haspopup="dialog" aria-expanded={open}>
          <GearIcon />
        </button>
        {/* The phone-native Settings page: sign-in is a row in it (02-spec.md, section 13). */}
        {open && <Suspense fallback={null}><SettingsPage onClose={close} onAccount={() => setAccount(true)} /></Suspense>}
        {/* Its Account row opens the phone Account page over it, Back returns to Settings. */}
        {account && <Suspense fallback={null}><AccountPage onClose={() => setAccount(false)} onHostSave={(save) => { setAccount(false); setOpen(false); onHostSave?.(save); }} /></Suspense>}
      </>
    );
  }
  return (
    <div className="title-settings">
      <button ref={trigger} className="btn big quiet title-divided" onClick={() => setOpen(true)} aria-haspopup="dialog" aria-expanded={open}>
        {t('ui.title.settings')}
      </button>
      {open && <SettingsDialog onClose={close} />}
    </div>
  );
}

/** Account trigger in the top corner of the title screen: sign in or manage synced games without crowding the menu. */
function AccountButton({ onHostSave }: { onHostSave: (save: SaveFile) => void }) {
  const accountNow = useAccount();
  const { session } = accountNow;
  const sync = shownSync(accountNow);
  // Only bad news is said here. A long email takes the ellipsis; the status is never cut.
  const status = session && (sync === 'offline' || sync === 'refused' || sync === 'unsent') ? syncStatusLabel(sync) : null;
  // Also the spoken name: a screen reader joins the two parts with no space.
  const full = session && status ? `${session.account.email} · ${status}` : undefined;
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const close = () => {
    setOpen(false);
    trigger.current?.focus({ preventScroll: true });
  };
  return (
    <>
      <button
        ref={trigger}
        className="title-account-trigger"
        data-testid="title-account-btn"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        aria-expanded={open}
        title={full}
        aria-label={full}
      >
        <span>{session ? session.account.email : t('ui.title.signIn')}</span>
        {status && <span className="title-account-status">· {status}</span>}
      </button>
      {open && <AccountDialog onClose={close} onHostSave={onHostSave} />}
    </>
  );
}

/** A fine-lined gear in the house ink: eight square teeth round a ring. */
function GearIcon() {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden focusable="false">
      <path d="M10.3 2.5h3.4l.5 2.6 1.6.7 2.2-1.5 2.4 2.4-1.5 2.2.7 1.6 2.6.5v3.4l-2.6.5-.7 1.6 1.5 2.2-2.4 2.4-2.2-1.5-1.6.7-.5 2.6h-3.4l-.5-2.6-1.6-.7-2.2 1.5-2.4-2.4 1.5-2.2-.7-1.6-2.6-.5v-3.4l2.6-.5.7-1.6-1.5-2.2 2.4-2.4 2.2 1.5 1.6-.7z" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" />
      <circle cx="12" cy="12" r="3.2" fill="none" stroke="currentColor" strokeWidth="1.3" />
    </svg>
  );
}
