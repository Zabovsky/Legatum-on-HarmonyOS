// The setup screen's state and actions, shared by the desktop lobby (screens/LobbyScreen.tsx) and the phone's
// Single Player setup and game room (mobile/pregame/): the lobby draft, the host's staging room kept in sync with the
// relay, what blocks Start, Back (closing an open room first), and Start (asking before a saved game is replaced).
// No JSX: each side draws it in its own way.
import { useEffect, useMemo, useRef, useState } from 'react';
import { useGame } from './store';
import { listAutosaves } from './platform/autosaveStore';
import { rememberedSeat, rememberSeat } from './remote';
import { buildSetup, newLobby, problems, rememberDifficulty, levelOf, setSlot, type Lobby, type LobbyMode } from './lobby';
import { closeStaging, configFromLobby, everyoneReady, lobbyFromStaging, withOccupants, stagingEnabled, startStaging, settingsAcknowledged, StagingSettingsWriter, type StagingConfig } from './staging';
import { randomSeed } from './screens/lobby/randomSeed';
import { t } from './l10n';
import { FACTION_INFO } from './data';
import type { Faction } from './types';

export { randomSeed };
import { rememberPlayerName, savedPlayerName } from './platform/online';

function forgetHostRoom(roomId: string | undefined) {
  const saved = rememberedSeat();
  if (roomId && saved?.seat === 0 && saved.roomId === roomId) rememberSeat(null);
}

/** An online host's first seat carries the player's saved name. */
function hostNamed(lobby: Lobby, mode: LobbyMode): Lobby {
  const name = mode === 'host' ? savedPlayerName() : null;
  return name ? setSlot(lobby, 0, { name }) : lobby;
}

/** The saved game a new game would replace: asked about before Start goes ahead. */
export interface Replacing { label: string; turn: number }

function replacingPeoples(faction: string | undefined): string | null {
  const names = (faction ?? '').split(' & ').filter((f): f is Faction => f in FACTION_INFO).map((f) => FACTION_INFO[f].name);
  if (!names.length) return null;
  return names.length > 2 ? `${names.slice(0, 2).join(', ')} +${names.length - 2}` : names.join(t('names.teamJoin'));
}

export function useLobbyFlow() {
  const mode = useGame((s) => s.setupMode);
  const status = useGame((s) => s.net?.status);
  const startGame = useGame((s) => s.startGame);
  const hostNewGame = useGame((s) => s.hostNewGame);
  const goto = useGame((s) => s.goto);
  const set = useGame((s) => s.set);
  const busy = useGame((s) => s.busy);
  const error = useGame((s) => s.error);
  const [replacing, setReplacing] = useState<Replacing | null>(null);
  const checking = useRef(false);
  const [restoringRoomId, setRestoringRoomId] = useState(() => {
    const saved = rememberedSeat();
    return mode === 'host' && status?.is_local && saved?.seat === 0 && saved.token ? saved.roomId : undefined;
  });
  const room = mode === 'host' && (!!restoringRoomId || stagingEnabled(status));
  const [draft, setDraft] = useState<{ lobby: Lobby | null; writeSettings: boolean }>(() => ({
    lobby: restoringRoomId ? null : hostNamed(newLobby(mode, randomSeed()), mode),
    writeSettings: !restoringRoomId,
  }));
  const { lobby, writeSettings } = draft;
  const setLobby = (next: Lobby) => {
    // The host's own name is the one offered next time.
    if (mode === 'host' && next.slots[0]?.name !== lobby?.slots[0]?.name) rememberPlayerName(next.slots[0]?.name ?? '');
    const changedLevel = lobby && levelOf(next) !== levelOf(lobby);
    if (!rememberDifficulty(next) && changedLevel) set({ error: t('ui.lobby.aiLevelNotSaved') });
    setDraft({
      lobby: next,
      writeSettings: writeSettings || JSON.stringify(configFromLobby(next)) !== JSON.stringify(lobby && configFromLobby(lobby)),
    });
  };
  const { staging, synced, stop } = useStagingHost(room, lobby, writeSettings);
  useEffect(() => {
    if (lobby || !restoringRoomId) return;
    if (staging?.room_id === restoringRoomId && staging.seed !== undefined) {
      // Wait for the host-only snapshot. Posting public settings or new defaults would
      // replace the seed; copying guests' choices into config would reset their Ready flags.
      setDraft({ lobby: lobbyFromStaging(staging, false), writeSettings: false });
    } else if (!staging && status && !status.staging &&
      // A room may have started during reload. Let its credential recover that handoff;
      // staging_closed/no_room clears the credential if there is no game seat to recover.
      (!status.has_game || rememberedSeat()?.roomId !== restoringRoomId)) {
      forgetHostRoom(restoringRoomId);
      // Discard the client's in-memory credential too, before claiming a new host seat.
      useGame.getState().exitStaging();
      if (stagingEnabled(status)) useGame.getState().enterStaging(true);
      setRestoringRoomId(undefined);
      setDraft({ lobby: hostNamed(newLobby(mode, randomSeed()), mode), writeSettings: true });
      set({ error: null });
    }
  }, [lobby, mode, restoringRoomId, staging, status, set]);

  const back = async () => {
    // Read the live state so repeated clicks cannot queue another room deletion.
    if (useGame.getState().busy) return;
    if (room) {
      const closingRoomId = useGame.getState().staging?.room_id ?? restoringRoomId ?? rememberedSeat()?.roomId;
      set({ busy: t('ui.lobby.closingRoom'), error: null });
      useGame.getState().exitStaging();
      // Drain settings and close before showing Host Game again: a delayed DELETE would
      // otherwise close the next room. Keep the existing best-effort handling of close errors.
      await stop().then(() => closeStaging()).then(() => forgetHostRoom(closingRoomId)).catch(() => {});
      set({ busy: null });
    }
    goto('title');
  };

  // What everyone sees: network players' own names and factions in their seats.
  const shown = lobby && staging ? withOccupants(lobby, staging) : lobby;
  const blockers = lobby ? problems(lobby) : [];
  if (room && !staging) blockers.push(t('ui.lobby.openingRoom'));
  else if (room && !synced) blockers.push(t('ui.lobby.savingSettings'));
  else if (room && staging && !everyoneReady(staging)) blockers.push(t('ui.lobby.waitingOnlineReady'));

  const begin = (l: Lobby) => startGame(buildSetup(l), { liveFeedback: l.liveFeedback === true });
  const start = () => {
    if (!lobby || blockers.length || busy) return;
    if (room) {
      set({ busy: t('ui.lobby.starting'), error: null });
      startStaging().catch((e) => set({ busy: null, error: t('ui.lobby.couldNotStart', { detail: e instanceof Error ? e.message : String(e) }) }));
      return;
    }
    const setup = buildSetup(lobby);
    if (mode === 'host') { hostNewGame(setup); return; }
    // Observer games do not overwrite the player's human autosave, so start immediately.
    if (lobby.observer) { startGame(setup, { liveFeedback: false }); return; }
    // A saved game is only replaced after asking; the new game's first save is what replaces it.
    if (checking.current) return;
    checking.current = true;
    void listAutosaves().then(([newest]) => {
      checking.current = false;
      if (newest) setReplacing({ label: replacingPeoples(newest.faction) ?? newest.label, turn: newest.turn });
      else begin(lobby);
    });
  };
  /** The player agreed to replace the saved game. */
  const confirmReplace = () => { setReplacing(null); if (lobby) begin(lobby); };
  const cancelReplace = () => setReplacing(null);

  return { mode, lobby, setLobby, shown, staging, room, blockers, busy, error, back, start, replacing, confirmReplace, cancelReplace };
}

/** Host side of the staging room: open it, keep its settings in sync, and sit in the host seat. */
function useStagingHost(room: boolean, lobby: Lobby | null, writeSettings: boolean) {
  const staging = useGame((s) => s.staging);
  const mySeat = useGame((s) => s.stagingSeat);
  const config = useMemo(() => lobby ? configFromLobby(lobby) : null, [lobby]);
  const [acknowledged, setAcknowledged] = useState<StagingConfig | null>(null);
  const writer = useRef<StagingSettingsWriter | null>(null);
  useEffect(() => {
    if (!room) return;
    useGame.getState().enterStaging(true);
    writer.current = new StagingSettingsWriter((saved) => {
      const me = saved.seats[0];
      const g = useGame.getState();
      if (me) {
        if (g.stagingSeat !== 0) g.takeStagingSeat(0, me.name);
        g.updateStagingSeat({ name: me.name, faction: me.faction });
      }
      setAcknowledged(saved);
      g.set({ error: null });
    }, (e) => useGame.getState().set({ error: t('ui.lobby.couldNotOpenRoom', { detail: e instanceof Error ? e.message : String(e) }) }));
    return () => { void writer.current?.stop(); };
  }, [room]);
  useEffect(() => {
    if (!room || !config) return;
    // A private snapshot is already saved. Only new rooms and host edits need a POST.
    if (writeSettings) writer.current?.update(config);
    else {
      // A reload can land after the settings POST but before the host's seat update.
      // Reconcile only our reservation; reposting config would reset guests' readiness.
      const host = useGame.getState().staging?.occupants[0];
      const me = config.seats[0];
      if (host && me && (host.name !== (me.name.trim() || 'Player') || host.faction !== me.faction)) {
        useGame.getState().updateStagingSeat({ name: me.name, faction: me.faction });
      }
      setAcknowledged(config);
    }
  }, [room, config, writeSettings]);
  return {
    staging: room && mySeat === 0 ? staging : null,
    synced: !!config && settingsAcknowledged(config, acknowledged, staging),
    stop: () => writer.current?.stop() ?? Promise.resolve(),
  };
}
