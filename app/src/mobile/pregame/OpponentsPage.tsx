// Opponents page on a phone (docs/design/phone-native/02-spec.md, section 14; decision 2026-12/18):
// a Teams switch at the top, one labelled row per opponent (plus your own empire first when Teams is on),
// and Done in the dock. Tapping a seat opens the people roster for that seat.
import { useState } from 'react';
import { FACTION_INFO } from '../../data';
import { touchHaptic } from '../../feel/haptics';
import { leaderPortraitUrl } from '../../brand/ornaments';
import { lockedFor, setSlot, type FactionChoice, type Lobby } from '../../lobby';
import { seatLabel, seatName, sharedTeams, teamCount, teamLabels, watchingAll } from '../../lobbySeats';
import { Icon } from '../../ui/index';
import { Page, Portrait, SwitchRow } from '../kit/Page';
import { PeopleRoster } from './PeopleRoster';
import { TeamSheet } from './TeamSheet';
import { t } from '../../l10n';
import { useLanguage } from '../../l10n/useLanguage';
import { counted } from '../../plural';
import './pregame.css';

const randomPeoples = (n: number) => counted(n, t('ui.setup.randomPeopleOne'), t('ui.setup.randomPeopleMany'), t('ui.setup.randomPeopleFew'));
const teamsCount = (n: number) => counted(n, t('ui.setup.teamOne'), t('ui.setup.teamMany'), t('ui.setup.teamFew'));

/** One-line summary of the opponent seats for SoloSetup's summary row (e.g. "5 random peoples",
 * "Sparta, Rome and 3 random", with " · 3 teams" when teams are shared). */
export function opponentsSummary(lobby: Lobby): string {
  const rivals = lobby.slots.slice(1);
  const named: string[] = [];
  let rand = 0;
  for (const s of rivals) {
    if (s.faction === 'Random') rand++;
    else named.push(FACTION_INFO[s.faction].name);
  }
  let base: string;
  if (named.length === 0) {
    base = randomPeoples(rand);
  } else if (rand === 0) {
    base = named.length === 1
      ? named[0]!
      : t('ui.setup.andList', { list: named.slice(0, -1).join(', '), last: named[named.length - 1] });
  } else {
    base = t('ui.setup.listAndRandom', { list: named.join(', '), n: rand });
  }
  if (sharedTeams(lobby)) {
    const tc = teamCount(lobby);
    return `${base} · ${teamsCount(tc)}`;
  }
  return base;
}

export function OpponentsPage({ lobby, teamsOn, onToggleTeams, onChange, onClose }: {
  lobby: Lobby;
  teamsOn: boolean;
  onToggleTeams: (on: boolean) => void;
  onChange: (l: Lobby) => void;
  onClose: () => void;
}) {
  useLanguage();
  const [picking, setPicking] = useState<number | null>(null);
  const [teamFor, setTeamFor] = useState<number | null>(null);
  const watching = watchingAll(lobby);
  const label = teamLabels(lobby);
  const you = lobby.slots[0]!;

  if (picking !== null) {
    const seatTitle = picking === 0
      ? (watching ? t('ui.setup.chooseEmpire') : t('ui.setup.yourPeople'))
      : watching ? t('ui.setup.chooseEmpire') : t('ui.setup.chooseOpponent');
    return (
      <PeopleRoster
        value={lobby.slots[picking]!.faction}
        seat={{ title: seatTitle, own: picking === 0 && !watching, locked: picking === 0 && !watching ? lockedFor(you) : undefined }}
        onPick={(faction: FactionChoice) => { onChange(setSlot(lobby, picking, { faction })); setPicking(null); }}
        onClose={() => setPicking(null)}
      />
    );
  }

  const indices = teamsOn ? lobby.slots.map((_, i) => i) : lobby.slots.slice(1).map((_, k) => k + 1);

  return (
    <Page
      title={watching ? t('ui.setup.otherEmpires') : t('ui.setup.opponents')}
      onBack={onClose}
      className="m-opponents"
      testid="opponents-page"
      over={teamFor !== null && (
        <TeamSheet
          lobby={lobby}
          seat={teamFor}
          who={seatName(lobby, teamFor)}
          label={label}
          onClose={() => setTeamFor(null)}
          onPick={(team) => { touchHaptic('select'); onChange(setSlot(lobby, teamFor, { team })); setTeamFor(null); }}
        />
      )}
      dock={
        <button type="button" className="m-go" data-testid="opponents-done" onClick={() => { touchHaptic('select'); onClose(); }}>
          {t('ui.setup.done')}
        </button>
      }
    >
      <ul className="m-rows m-opp-teams">
        <li>
          <SwitchRow
            label={t('ui.setup.teams')}
            on={teamsOn}
            testid="setup-teams"
            sub={!teamsOn
              ? t('ui.setup.everyoneForThemselves')
              : sharedTeams(lobby)
                ? t('ui.setup.teamsShare', { teams: teamsCount(teamCount(lobby)) })
                : t('ui.setup.tapTeamChip')}
            onChange={onToggleTeams}
          />
        </li>
      </ul>
      <ul className="m-rows m-opp-list" data-testid="opponents-list">
        {indices.map((i) => {
          const s = lobby.slots[i]!;
          const peopleName = s.faction === 'Random' ? t('ui.setup.randomPeople') : FACTION_INFO[s.faction].name;
          const roleLine = i === 0
            ? (watching ? t('ui.setup.empireRole', { n: 1 }) : t('ui.setup.youRole'))
            : (watching ? t('ui.setup.empireRole', { n: i + 1 }) : t('ui.setup.opponentRole', { n: i }));
          return (
            <li key={i} className="m-opp-item" data-testid="opponent-row">
              <button
                type="button"
                className="m-row m-opp-pick"
                aria-label={t('ui.setup.factionAria', { seat: seatLabel(lobby, i), people: s.faction === 'Random' ? t('ui.setup.randomPeople') : FACTION_INFO[s.faction].name })}
                onClick={() => { touchHaptic('select'); setPicking(i); }}
              >
                <Portrait
                  url={s.faction === 'Random' ? null : leaderPortraitUrl(s.faction, true)}
                  large={s.faction === 'Random' ? null : leaderPortraitUrl(s.faction)}
                  size={40}
                />
                <span className="m-row-text">
                  <span className="m-row-line"><b>{peopleName}</b></span>
                  <small>{roleLine}</small>
                </span>
                <Icon name="ui-chevron-down" size={14} className="m-chev" />
              </button>
              {teamsOn && (
                <button
                  type="button"
                  className="m-team-chip"
                  aria-label={t('ui.setup.teamAria', { seat: seatLabel(lobby, i), n: label(s.team) })}
                  data-testid="team-chip"
                  onClick={() => { touchHaptic('select'); setTeamFor(i); }}
                >
                  {t('ui.setup.teamChip', { n: label(s.team) })}<Icon name="ui-chevron-down" size={10} />
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </Page>
  );
}
