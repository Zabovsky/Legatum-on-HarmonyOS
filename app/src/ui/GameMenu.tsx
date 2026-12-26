import { useEffect, useRef, useState } from 'react';
import { currentCampaign, hostedSaveText, isReadOnlyObserver, saveFile, useGame, type SaveFile } from '../store';
import { EarlierTurnDialog } from './EarlierTurnDialog';
import { openGuide } from './guideState';
import { SettingsDialog } from './SettingsDialog';
import { AccountDialog } from './AccountDialog';
import { accountRow, keptLine } from '../mobile/sheets/menuRows';
import { accountsEnabled, getCampaignOwner, useAccount } from '../platform/accounts';
import { shownSync } from '../platform/accountFlow';
import { loadFromFile, saveToFile } from '../platform/files';
import { harmonyBridge, inHarmonyApp } from '../platform/app';
import { checkSaveText } from '../platform/saveLimits';
import { hostedRoomId } from '../net/hosting';
import { listedRoomName } from '../net/roomName';
import { currentGameUnchanged, loadErrorMessage, parseSaveFile } from '../saveErrors';
import { exportRetainedHistories } from '../platform/archive';
import { onlinePlayTimeKey, startActivePlayClock } from '../activePlayTime';
import { RemoteClient } from '../remote';
import { speechRecognitionSupported } from '../liveFeedback';
import { t } from '../l10n';
import { useLanguage } from '../l10n/useLanguage';

export function saveGameToFile() {
  const { client, views } = useGame.getState();
  if (!client || !views) return;
  try {
    const s = saveFile(client, views);
    // Serialize the envelope only; s.game stays an opaque string.
    Promise.resolve(saveToFile(JSON.stringify(s), s.turn)).catch((e: unknown) => useGame.getState().set({ error: String(e) }));
  } catch (e) {
    useGame.getState().set({ error: String(e) });
  }
}

/** The online host's "Save to file…": the game as the host engine holds it now, so it can be hosted again. */
export async function saveHostedGameToFile() {
  const { set, views } = useGame.getState();
  try {
    const text = hostedSaveText();
    const firstView = views?.[0];
    if (!text || !firstView) return set({ error: t('ui.save.noGameYet') });
    await saveToFile(text, firstView.turn);
  } catch (e) {
    set({ error: String(e) });
  }
}

export async function pickSaveFile(onLoad: (s: SaveFile) => void | Promise<void>, onError: (msg: string) => void) {
  try {
    const contents = await loadFromFile();
    if (contents === null) return;
    checkSaveText(contents);
    const s = parseSaveFile(contents);
    await onLoad(s);
  } catch (e) {
    onError(loadErrorMessage(e));
  }
}


/** The active-play clock feeds each turn's recorded play time (store.ts) and the post-game report; whichever menu the
 * game screen shows runs it (this one, or the phone shell's menu sheet), and shows none of it. */
export function useActivePlayClock() {
  const kind = useGame((s) => s.client?.kind);
  const playClock = useRef<ReturnType<typeof startActivePlayClock> | null>(null);
  const onlineKey = useGame((s) => s.client instanceof RemoteClient && s.client.gameId !== null
    ? onlinePlayTimeKey(s.client.gameId, s.client.seat) : undefined);
  const onlineConnected = useGame((s) => s.net?.conn === 'open');
  useEffect(() => {
    if (kind === 'remote' && !onlineKey) return;
    const clock = startActivePlayClock(onlineKey);
    playClock.current = clock;
    return () => {
      clock.dispose();
      playClock.current = null;
    };
  }, [kind, onlineKey]);
  useEffect(() => {
    if (onlineKey) playClock.current?.setPlaying(onlineConnected);
  }, [onlineKey, onlineConnected]);
}

export function GameMenu() {
  useLanguage();
  const [open, setOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [earlier, setEarlier] = useState(false);
  const accountNow = useAccount();
  const { session } = accountNow;
  const syncState = shownSync(accountNow);
  const signedIn = !!session && accountsEnabled();
  // The phone's menu says the same (mobile/sheets/MenuSheet.tsx).
  const owned = getCampaignOwner(currentCampaign()) === session?.account.id;
  const account = accountRow(signedIn, owned, syncState);
  const ref = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const loadSave = useGame((s) => s.loadSave);
  const set = useGame((s) => s.set);
  const goto = useGame((s) => s.goto);
  const hash = useGame((s) => s.lastHash);
  const kind = useGame((s) => s.client?.kind);
  const leaveOnline = useGame((s) => s.leaveOnline);
  const hostHere = useGame((s) => !!s.net?.status.is_local);
  const turn = useGame((s) => s.views?.[s.seat]?.turn);
  // God view hides the top bar's Research slot (and T), so the menu is its way into the read-only tree.
  const godView = useGame((s) => s.observer.active && s.observer.perspective === 'god');
  const readOnly = useGame(isReadOnlyObserver);
  const liveFeedbackEnabled = useGame((s) => s.liveFeedbackEnabled);
  const setLiveFeedbackEnabled = useGame((s) => s.setLiveFeedbackEnabled);
  const inOnlineGame = useGame((s) => s.client?.kind === 'remote' || s.net !== null);
  // In the HarmonyOS app a file save is a system download (the shell's Downloads sheet opens over the game); the
  // game keeps saves in its own storage instead, and the native file bridge is stage 4 (plan.md Ч-09).
  const harmony = inHarmonyApp();
  const saveNow = useGame((s) => s.saveNow);
  useActivePlayClock();
  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener('pointerdown', close);
    ref.current?.querySelector<HTMLElement>('.menu-pop button')?.focus();
    return () => window.removeEventListener('pointerdown', close);
  }, [open]);
  return (
    <div className="menu" ref={ref} data-game-overlay={open ? '' : undefined}
      onKeyDown={(e) => {
        if (!open) return;
        e.stopPropagation();
        if (e.key === 'Escape') {
          e.preventDefault();
          setOpen(false);
          trigger.current?.focus();
        }
      }}
      onBlur={(e) => {
        // Safari and other WebKit views do not focus a <button> on click: mousedown moves focus
        // from the previously focused element to <body>, so blur fires with relatedTarget null in the
        // middle of every click on a menu item. Closing on that blur (even after a rAF check of
        // activeElement) unmounts the item before mouseup and the click never fires. Only keyboard
        // focus moving to a real element outside the menu closes it here; a mouse press outside is the
        // window pointerdown listener, and Escape is above.
        const to = e.relatedTarget;
        if (to instanceof Node && !e.currentTarget.contains(to)) setOpen(false);
      }}
    >
      <button ref={trigger} className="icon-btn" onClick={() => setOpen(!open)} aria-label={t('ui.common.menu')} title={t('ui.common.menu')} aria-expanded={open} aria-controls={open ? 'game-menu' : undefined}>
        <svg width="18" height="18" viewBox="0 0 18 18">
          <path d="M3 5h12M3 9h12M3 13h12" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      </button>
      {earlier && turn !== undefined && <EarlierTurnDialog campaign={currentCampaign()} current={turn} onClose={() => { setEarlier(false); trigger.current?.focus(); }} />}
      {open && (
        <div className="menu-pop" id="game-menu">
          {kind !== 'remote' && (
            <>
              {harmony ? (
                <button onClick={() => (saveNow(), setOpen(false))}>{t('ui.menu.saveGame')}</button>
              ) : (
                <>
                  <button onClick={() => (saveGameToFile(), setOpen(false))}>{t('ui.menu.saveToFile')}</button>
                  <button
                    onClick={() => {
                      setOpen(false);
                      pickSaveFile((save) => loadSave(save, true), (m) => set({ error: currentGameUnchanged(m) }));
                    }}
                  >
                    {t('ui.menu.loadFromFile')}
                  </button>
                </>
              )}
              {/* Going back is for games on this screen only: an online game's host would rewind everyone. */}
              {kind === 'wasm' && turn !== undefined && turn > 1 &&
                <button onClick={() => (setOpen(false), setEarlier(true))}>{t('ui.menu.earlier')}</button>}
              <hr />
            </>
          )}
          {kind === 'remote' && hostHere && (
            <>
              <button onClick={() => (saveHostedGameToFile(), setOpen(false))}>{t('ui.menu.saveToFile')}</button>
              <hr />
            </>
          )}
          {accountsEnabled() && (
            <button onClick={() => (setOpen(false), setAccountOpen(true))}>
              {signedIn ? [account.label, account.sub].filter(Boolean).join(' · ') : t('ui.menu.signIn')}
            </button>
          )}
          <button onClick={() => (setOpen(false), setSettingsOpen(true))}>{t('ui.menu.settings')}</button>
          {!readOnly && !inOnlineGame && speechRecognitionSupported() && (
            <button
              role="menuitemcheckbox"
              aria-checked={liveFeedbackEnabled}
              data-testid="menu-live-feedback"
              onClick={() => { setLiveFeedbackEnabled(!liveFeedbackEnabled); setOpen(false); }}
            >
              {t('ui.menu.liveFeedback', { state: liveFeedbackEnabled ? t('ui.common.on') : t('ui.common.off') })}
            </button>
          )}
          <button onClick={() => (trigger.current?.focus(), setOpen(false), openGuide())}>{t('ui.menu.howToPlay')} <span className="menu-key">(?)</span></button>
          {godView && <button onClick={() => (trigger.current?.focus(), set({ techOpen: true }), setOpen(false))}>{t('ui.menu.research')}</button>}
          <hr />
          {kind === 'remote' ? (
            hostHere ? (
              <button onClick={() => {
                setOpen(false);
                if (window.confirm(t('ui.menu.endConfirm'))) leaveOnline();
              }}>{t('ui.menu.endEveryone')}</button>
            ) : (
              <button onClick={() => (leaveOnline(), setOpen(false))}>{t('ui.menu.leaveFree')}</button>
            )
          ) : (
            <>
              <button onClick={() => (saveNow(), goto('title'), setOpen(false))}>{t('ui.menu.exit')}</button>
              {harmony && (
                <button onClick={() => {
                  // The autosave runs every turn and saveNow() runs on the way out, so quitting never loses the game.
                  saveNow();
                  if (window.confirm(t('ui.menu.exitAppConfirm'))) {
                    setOpen(false);
                    harmonyBridge()?.exit?.();
                  }
                }}>{t('ui.menu.exitApp')}</button>
              )}
            </>
          )}
          <div className="menu-foot">
            {kind !== 'remote'
              ? keptLine(kind, false, signedIn, owned, syncState)
              : hostHere
                ? t('ui.menu.hostKeepsTab')
                : t('ui.menu.guestKeeps')}
          </div>
          {kind === 'remote' && hostHere && hostedRoomId() && (
            <div className="menu-foot menu-listed">{t('ui.menu.listed', { name: listedRoomName(hostedRoomId()!) })}</div>
          )}
          {/* Troubleshooting only: reachable, but out of the player's way. */}
          <details className="menu-advanced">
            <summary>{t('ui.menu.advanced')}</summary>
            {kind === 'wasm' && <>
              <button onClick={() => {
                setOpen(false);
                void exportRetainedHistories(useGame.getState().client?.archive?.()).catch((e) => set({ error: String(e) }));
              }}>{t('ui.menu.exportHistory')}</button>
            </>}
            <div className="menu-foot">
              {kind === 'remote' && t('ui.menu.onlinePlayer')}
              {hash && <div className="mono">{t('ui.menu.state', { hash: hash.slice(0, 10) })}</div>}
            </div>
          </details>
        </div>
      )}
      {settingsOpen && <SettingsDialog onClose={() => { setSettingsOpen(false); trigger.current?.focus(); }} />}
      {accountOpen && <AccountDialog onClose={() => { setAccountOpen(false); trigger.current?.focus(); }} />}
    </div>
  );
}
