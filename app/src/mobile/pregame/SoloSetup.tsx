// Single Player setup on a phone (docs/design/phone-native/02-spec.md, section 14; decision 2026-12/18):
// one scrolling page with Start game in a sticky dock. Your empire is one card (painting above, caption on paper
// below), Game and Map are two-line segments, Opponents is a count stepper plus one summary row that opens the
// Opponents page, and AI level is stacked radio rows so every option's meaning is visible before tapping.
// The lobby, its rules and Start are the desktop lobby's own (lobbyFlow.ts, lobby.ts, lobbySeats.ts).
import { useEffect, useState } from 'react';
import { FACTION_INFO } from '../../data';
import { touchHaptic } from '../../feel/haptics';
import { MAX_PLAYERS } from '../../gameSetup';
import { RANDOM_PORTRAIT_URL, largePortraitUrl, leaderPortraitUrl } from '../../brand/ornaments';
import { activeCount, addSlot, difficultyInfo, empiresLabel, gameLine, levelLabel, levelOf, lockedFor, MAP_SIZES, mapSizeLabel, mapSizeName, MIN_SEATS, notes, offeredLevels, removeSlot, setBlitz, setDifficulty, setMapSize, setSlot, type AiLevel, type FactionChoice, type Lobby, type MapSizeId } from '../../lobby';
import { randomSeed, useLobbyFlow } from '../../lobbyFlow';
import { sharedTeams, watchingAll } from '../../lobbySeats';
import { blitzCardLines } from '../../score';
import { speechRecognitionSupported } from '../../liveFeedback';
import { Icon } from '../../ui/index';
import { Page, SwitchRow } from '../kit/Page';
import { OpponentsPage, opponentsSummary } from './OpponentsPage';
import { PeopleRoster } from './PeopleRoster';
import { peopleCard } from './peopleCard';
import { t } from '../../l10n';
import { useLanguage } from '../../l10n/useLanguage';
import './pregame.css';

function levelLine(level: AiLevel): string {
  if (level === 'Easy') return t('ui.lobby.levelLineEasy');
  if (level === 'Normal') return t('ui.lobby.levelLineNormal');
  if (level === 'Hard') return t('ui.lobby.levelLineHard');
  return t('ui.lobby.levelLineTraining');
}

const mapEmpires = (id: MapSizeId): string => {
  const { min, max } = MAP_SIZES[id];
  return t('ui.setup.mapEmpires', { range: min === max ? `${min}` : `${min}–${max}` });
};

export function SoloSetup() {
  useLanguage();
  const flow = useLobbyFlow();
  const { lobby, setLobby, blockers, busy, error, back, start, replacing, confirmReplace, cancelReplace } = flow;
  const [pickingYou, setPickingYou] = useState(false);
  const [opponentsOpen, setOpponentsOpen] = useState(false);
  const [more, setMore] = useState(false);
  const [howBlitz, setHowBlitz] = useState(false);
  const [teamsOn, setTeamsOn] = useState(() => !!lobby && sharedTeams(lobby));
  // Teams can't be switched off while two empires share one: that would hide a choice that still applies.
  useEffect(() => { if (lobby && sharedTeams(lobby)) setTeamsOn(true); }, [lobby]);
  // Tap again to replace the saved game: the second tap must come soon, or the button goes back to Start game.
  useEffect(() => { if (!replacing) return; const t = window.setTimeout(cancelReplace, 5000); return () => window.clearTimeout(t); }, [replacing]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!lobby) return null;

  const watching = watchingAll(lobby);
  const you = lobby.slots[0]!;
  const rivals = lobby.slots.length - 1;
  const level = levelOf(lobby);
  const size: MapSizeId | null = typeof lobby.mapSize === 'string' ? lobby.mapSize : null;
  const step = (by: 1 | -1) => {
    const next = by > 0 ? addSlot(lobby) : removeSlot(lobby, lobby.slots.length - 1);
    if (next === lobby) return;
    touchHaptic('select');
    setLobby(next);
  };
  const toggleTeams = (on: boolean) => {
    // Off means everyone for themselves: every empire back on its own team.
    if (!on) setLobby({ ...lobby, slots: lobby.slots.map((s, i) => ({ ...s, team: i })) });
    setTeamsOn(on);
  };
  const pickYou = (faction: FactionChoice) => { setLobby(setSlot(lobby, 0, { faction })); setPickingYou(false); };
  const goLabel = busy ? busy : replacing ? t('ui.setup.tapAgainReplace') : lobby.observer ? t('ui.lobby.watchAi') : t('ui.lobby.startGame');
  const goSub = replacing
    ? t('ui.setup.replacesSaved', { label: replacing.label, turn: replacing.turn })
    : t('ui.lobby.dockSub', {
      blitz: lobby.blitz ? t('ui.lobby.blitzPrefix') : '',
      empires: empiresLabel(activeCount(lobby)),
      map: mapSizeLabel(lobby.mapSize).toLowerCase(),
    });
  const problem = blockers[0];

  if (pickingYou) {
    return (
      <PeopleRoster
        value={you.faction}
        seat={{ title: watching ? t('ui.setup.chooseEmpire') : t('ui.setup.yourPeople'), own: !watching, locked: !watching ? lockedFor(you) : undefined }}
        onPick={pickYou}
        onClose={() => setPickingYou(false)}
      />
    );
  }

  if (opponentsOpen) {
    return (
      <OpponentsPage
        lobby={lobby}
        teamsOn={teamsOn}
        onToggleTeams={toggleTeams}
        onChange={setLobby}
        onClose={() => setOpponentsOpen(false)}
      />
    );
  }

  const youArt = you.faction === 'Random' ? RANDOM_PORTRAIT_URL : largePortraitUrl(you.faction) ?? leaderPortraitUrl(you.faction);
  const youName = you.faction === 'Random' ? t('ui.setup.randomPeople') : FACTION_INFO[you.faction].name;
  const youIdentity = peopleCard(you.faction).identity;
  const standardSub = gameLine({ ...lobby, blitz: false });
  const blitzSub = gameLine({ ...lobby, blitz: true });
  const kicker = watching ? t('ui.setup.aiPlaysEmpire') : t('ui.setup.youPlay');

  return (
    <Page title={t('ui.title.newGame')} onBack={() => void back()} className="m-setup" testid="solo-setup"
      dock={<>
        {problem && <p className="m-dock-note bad" role="status">{problem}</p>}
        <button type="button" className={`m-go${replacing ? ' armed' : ''}`} disabled={!!busy || blockers.length > 0} data-testid="setup-start"
          onClick={() => { touchHaptic('commit'); if (replacing) confirmReplace(); else start(); }}>
          {goLabel}<small>{goSub}</small>
        </button>
      </>}>
      {error && <p className="m-alert" role="alert">{error}</p>}

      <button type="button" className="m-hero-card" data-testid="setup-hero"
        aria-label={t('ui.setup.heroAria', { who: watching ? t('ui.setup.empireRole', { n: 1 }) : t('ui.setup.youPlay'), name: youName, identity: youIdentity })}
        onClick={() => { touchHaptic('select'); setPickingYou(true); }}>
        <span className="m-hero-art" aria-hidden="true">
          {youArt && <img src={youArt} alt="" loading="eager" draggable={false} />}
        </span>
        <span className="m-hero-caption">
          <span className="m-hero-copy">
            <span className="m-kick">{kicker}</span>
            <span className="m-hero-name">{youName}</span>
            <span className="m-hero-motto">{youIdentity}</span>
          </span>
          <Icon name="ui-chevron-down" size={16} className="m-chev" />
        </span>
      </button>

      <div className="m-sec">{t('ui.setup.game')}</div>
      <div className="m-seg m-seg-2" role="radiogroup" aria-label={t('ui.setup.game')}>
        <button type="button" role="radio" aria-checked={!lobby.blitz} className={!lobby.blitz ? 'on' : ''}
          onClick={() => { touchHaptic('select'); setLobby(setBlitz(lobby, false)); }}>
          <b>{t('ui.setup.standard')}</b><small>{standardSub}</small>
        </button>
        <button type="button" role="radio" aria-checked={!!lobby.blitz} className={lobby.blitz ? 'on' : ''}
          onClick={() => { touchHaptic('select'); setLobby(setBlitz(lobby, true)); }}>
          <b>{t('ui.setup.blitz')}</b><small>{blitzSub}</small>
        </button>
      </div>
      {lobby.blitz && <ul className="m-rows m-setup-more">
        <li><button type="button" className="m-row quiet" aria-expanded={howBlitz} onClick={() => { touchHaptic('select'); setHowBlitz(!howBlitz); }} data-testid="setup-how-blitz">
          <span className="m-row-text"><span className="m-row-line">{t('ui.setup.howBlitzWorks')}</span></span>
          <Icon name={howBlitz ? 'ui-chevron-up' : 'ui-chevron-down'} size={14} className="m-chev-v" />
        </button></li>
      </ul>}
      {lobby.blitz && howBlitz && blitzCardLines().map((line) => <p key={line} className="m-hint">{line}</p>)}

      <div className="m-sec" id="m-rivals">
        {watching ? t('ui.setup.otherEmpires') : t('ui.setup.opponents')}
        <span className="m-grow" />
        <span className="m-stepper-pill" role="group" aria-labelledby="m-rivals">
          <button type="button" aria-label={watching ? t('ui.setup.oneFewerEmpire') : t('ui.setup.oneFewerOpponent')} disabled={lobby.slots.length <= MIN_SEATS} onClick={() => step(-1)}>−</button>
          <output aria-live="polite" aria-label={watching ? t('ui.setup.otherEmpiresCount', { n: rivals }) : t('ui.setup.opponentsCount', { n: rivals })}>{rivals}</output>
          <button type="button" aria-label={watching ? t('ui.setup.oneMoreEmpire') : t('ui.setup.oneMoreOpponent')} disabled={lobby.slots.length >= MAX_PLAYERS} onClick={() => step(1)}>+</button>
        </span>
      </div>
      <ul className="m-rows m-setup-opps">
        <li>
          <button type="button" className="m-row" data-testid="setup-opponents"
            onClick={() => { touchHaptic('select'); setOpponentsOpen(true); }}>
            <span className="m-row-text">
              <span className="m-row-line">{opponentsSummary(lobby)}</span>
            </span>
            <Icon name="ui-chevron-down" size={14} className="m-chev" />
          </button>
        </li>
      </ul>

      <div className="m-sec" id="m-ai-level">{t('ui.setup.aiLevel')}</div>
      <ul className="m-rows m-radio-rows" role="radiogroup" aria-labelledby="m-ai-level" data-testid="setup-ai-level">
        {offeredLevels().map((d) => {
          const on = level === d;
          return (
            <li key={d}>
              <button type="button" role="radio" aria-checked={on} className={`m-row m-radio-row${on ? ' on' : ''}`}
                onClick={() => { touchHaptic('select'); setLobby(setDifficulty(lobby, d)); }}>
                <span className="m-radio-dot" aria-hidden="true" />
                <span className="m-row-text">
                  <span className="m-row-line"><b>{levelLabel(d)}</b></span>
                  <small>{levelLine(d)}</small>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      {level === 'Training' && <p className="m-hint" data-testid="setup-level-note">{difficultyInfo(level)}</p>}

      <div className="m-sec">{t('ui.setup.map')}</div>
      <div className="m-seg m-seg-2" role="radiogroup" aria-label={t('ui.setup.mapSizeAria')}>
        {(Object.keys(MAP_SIZES) as MapSizeId[]).map((id) => (
          <button key={id} type="button" role="radio" aria-checked={size === id} className={size === id ? 'on' : ''}
            onClick={() => { touchHaptic('select'); setLobby(setMapSize(lobby, id)); }}>
            <b>{mapSizeName(id)}</b><small>{mapEmpires(id)}</small>
          </button>
        ))}
      </div>
      {notes(lobby).map((n) => <p key={n} className="m-hint">{n}</p>)}

      <ul className="m-rows m-setup-more">
        <li><button type="button" className="m-row quiet" aria-expanded={more} onClick={() => { touchHaptic('select'); setMore(!more); }} data-testid="setup-more">
          <span className="m-row-text"><span className="m-row-line">{t('ui.setup.moreOptions')}</span><small>{watching ? t('ui.setup.watchingEveryAi') : lobby.liveFeedback ? t('ui.setup.liveFeedbackOn') : t('ui.setup.moreOptionsSub')}</small></span>
          <Icon name={more ? 'ui-chevron-up' : 'ui-chevron-down'} size={14} className="m-chev-v" />
        </button></li>
      </ul>
      {more && <MoreOptions lobby={lobby} onChange={setLobby} />}
    </Page>
  );
}

/** Rarely needed: who plays the first seat, the map seed, and opt-in voice feedback. */
function MoreOptions({ lobby, onChange }: { lobby: Lobby; onChange: (l: Lobby) => void }) {
  const seedOk = /^\d{1,20}$/.test(lobby.seed);
  const watching = lobby.slots[0]?.kind === 'ai';
  const speechSupported = speechRecognitionSupported();
  return (
    <div className="m-more-opts" data-testid="setup-more-options">
      {/* Reachable while watching too, so nothing here says "your" (legatum-ui). */}
      <div className="m-sec">{t('ui.setup.firstEmpire')}<small>{watching ? t('ui.setup.everyEmpireAi') : t('ui.setup.youLeadIt')}</small></div>
      <div className="m-seg" role="radiogroup" aria-label={t('ui.setup.firstEmpireAria')}>
        {(['Play', 'Watch'] as const).map((v) => <button key={v} type="button" role="radio" aria-checked={(v === 'Watch') === watching} className={(v === 'Watch') === watching ? 'on' : ''}
          onClick={() => { touchHaptic('select'); onChange(setSlot(lobby, 0, { kind: v === 'Watch' ? 'ai' : 'you' })); }}>{v === 'Watch' ? t('ui.setup.watch') : t('ui.setup.play')}</button>)}
      </div>
      {!watching && <>
        <ul className="m-rows m-setup-teams">
          <li><SwitchRow label={t('ui.setup.liveFeedback')} on={Boolean(lobby.liveFeedback && speechSupported)} disabled={!speechSupported} testid="setup-live-feedback"
            sub={speechSupported ? t('ui.lobby.dictateThoughts') : t('ui.lobby.needsSpeech')}
            onChange={(on) => onChange({ ...lobby, liveFeedback: on && speechSupported })} /></li>
        </ul>
        {lobby.liveFeedback && speechSupported && (
          <p className="m-hint" data-testid="live-feedback-note">{t('ui.lobby.liveConsentPhone')}</p>
        )}
      </>}
      <div className="m-sec">{t('ui.setup.mapSeed')}</div>
      <div className="m-field">
        <input className="m-input" inputMode="numeric" value={lobby.seed} aria-label={t('ui.setup.mapSeed')} aria-invalid={!seedOk} spellCheck={false} autoComplete="off"
          onChange={(e) => onChange({ ...lobby, seed: e.target.value.trim() })} />
        <button type="button" className="m-btn" onClick={() => { touchHaptic('select'); onChange({ ...lobby, seed: randomSeed() }); }}>{t('ui.setup.newMap')}</button>
      </div>
      {!seedOk && <p className="m-hint bad">{t('ui.setup.seedWholeNumber')}</p>}
    </div>
  );
}
