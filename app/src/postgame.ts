// The post-game report's model: the core's recorded history (`PlayerView.history`, present only once a game is
// finished) arranged for the charts, the timeline and the statistics table. Presentation only: every number is
// one the core recorded; this file only picks, sums, ranks and words them.
import { cardName, cardVp } from './ageCards';
import { gameWonReason } from './gameOutcome';
import { victorySuffix } from './victoryReason';
import { ageName, ERA_NAMES, eraWords, FACTION_GOAL, itemName, theName } from './data';
import { empireNameOf } from './empires';
import { playerInk } from './theme';
import { WONDER_INFO } from './wonders';
import { pluralName } from './plural';
import { isScoreGame, playerScore } from './score';
import { getLanguage, t } from './l10n';
import { peopleCase, peopleName, peopleWith } from './l10n/people';
import type { Chronicle, Faction, GameHistory, PlayerId, PlayerView, TeamId } from './types';

const isRu = () => getLanguage() === 'ru';
/** A name as the catalog reads it: English keeps "the Swiss"; Russian takes the people's nominative. */
const whoName = (name: string) => (isRu() ? peopleName(name.replace(/\bthe /g, '')) : name);
const YOU = () => t('postgame.you');
const YOUR_TEAM = () => t('postgame.yourTeam');
/** A past-tense verb for a subject: peoples and "You" take the plural form. */
const vb = (name: string, one: string, many: string) => t(name === YOU() || pluralName(name) ? many : one);
/** Like `vb`, but "Your team" takes a feminine form. */
const vbTeam = (name: string, one: string, many: string, fem: string) => t(name === YOU() ? many : name === YOUR_TEAM() ? fem : pluralName(name) ? many : one);
/** A name in the instrumental ("с Римом"); "You"/"Your team" come from the catalog. */
const insName = (name: string) => name === YOU() ? t('postgame.youIns') : name === YOUR_TEAM() ? t('postgame.yourTeamIns') : isRu() ? peopleCase(name, 'ins') : name;
/** A name in the genitive; "You"/"Your team" come from the catalog. */
const genName = (name: string) => name === YOU() ? t('postgame.youGen') : name === YOUR_TEAM() ? t('postgame.yourTeamGen') : isRu() ? peopleCase(name, 'gen') : name;

export type Metric = 'vp' | 'cities' | 'territory' | 'population' | 'production' | 'science' | 'techs' | 'gold' | 'army';

export const METRICS: Record<Metric, { label: string; short: string; icon: string; note: string }> = {
  vp: { icon: 'vp', get label() { return t('postgame.metrics.vp.label'); }, get short() { return t('postgame.metrics.vp.short'); }, get note() { return t('postgame.metrics.vp.note'); } },
  cities: { icon: 'city', get label() { return t('postgame.metrics.cities.label'); }, get short() { return t('postgame.metrics.cities.short'); }, get note() { return t('postgame.metrics.cities.note'); } },
  territory: { icon: 'improvement-pasture', get label() { return t('postgame.metrics.territory.label'); }, get short() { return t('postgame.metrics.territory.short'); }, get note() { return t('postgame.metrics.territory.note'); } },
  population: { icon: 'title-most-populous', get label() { return t('postgame.metrics.population.label'); }, get short() { return t('postgame.metrics.population.short'); }, get note() { return t('postgame.metrics.population.note'); } },
  production: { icon: 'yield-production', get label() { return t('postgame.metrics.production.label'); }, get short() { return t('postgame.metrics.production.short'); }, get note() { return t('postgame.metrics.production.note'); } },
  science: { icon: 'yield-science', get label() { return t('postgame.metrics.science.label'); }, get short() { return t('postgame.metrics.science.short'); }, get note() { return t('postgame.metrics.science.note'); } },
  techs: { icon: 'title-most-advanced', get label() { return t('postgame.metrics.techs.label'); }, get short() { return t('postgame.metrics.techs.short'); }, get note() { return t('postgame.metrics.techs.note'); } },
  gold: { icon: 'yield-gold', get label() { return t('postgame.metrics.gold.label'); }, get short() { return t('postgame.metrics.gold.short'); }, get note() { return t('postgame.metrics.gold.note'); } },
  army: { icon: 'title-strongest-army', get label() { return t('postgame.metrics.army.label'); }, get short() { return t('postgame.metrics.army.short'); }, get note() { return t('postgame.metrics.army.note'); } },
};
/** The "Empires over time" chart's choices, in the order its switcher lists them. */
export const GROWTH_METRICS: Metric[] = ['cities', 'territory', 'population', 'production', 'science', 'techs', 'gold', 'army'];

/** Whether the record holds a series at all: a game recorded before Production and Territory were kept has none. */
export function recorded(history: GameHistory, metric: Metric): boolean {
  return history.empires.some((e) => (e?.[metric]?.length ?? 0) > 0);
}

/** The chart's choices this record can draw. */
export function growthMetrics(history: GameHistory): Metric[] {
  return GROWTH_METRICS.filter((m) => recorded(history, m));
}

export interface ReportEmpire {
  id: PlayerId;
  team: TeamId;
  faction: Faction;
  /** The empire's name as every surface writes it ("Switzerland", or "Switzerland · AI 5" for a twin). */
  name: string;
  /** "You" for the viewer, else the name. */
  label: string;
  /** Parchment-safe seat ink for lines and marks. */
  ink: string;
  mine: boolean;
  winner: boolean;
  alive: boolean;
  /** The turn the empire fell, if it did. */
  fell?: number;
}

export interface EraBand {
  /** 1-based era (2 Classical .. 9 Future). */
  era: number;
  name: string;
  /** The turn the first empire entered it. */
  turn: number;
  by: PlayerId | null;
}

export type LaneKind = 'war' | 'capture';
export interface Marker {
  turn: number;
  lane: LaneKind;
  icon: string;
  text: string;
  /** Whose mark it is (its colour). */
  who: PlayerId | null;
  mine: boolean;
}

type Tone = 'mine' | 'against' | 'neutral';
export interface TimelineEntry {
  turn: number;
  kind: Chronicle['kind'];
  icon: string;
  text: string;
  /** Empires the line is about (their portraits lead the line). */
  who: PlayerId[];
  tone: Tone;
  /** Involves the viewer (or the viewer's team). */
  yours: boolean;
  /** A turning point of the whole game (shown in "Your story" even when it is not yours). */
  major: boolean;
  /** How big a moment it is: 0 the ending and the hold that won it, 1 what you won and lost, 2 your wars and the world's turning points, 3 the rest. */
  size: number;
}

/** The phone report's "Your story" is at most this many lines. */
const STORY = 8;

/**
 * "Your story" on the phone: the game's biggest moments about you or the whole game, in turn order. Among moments of one
 * size the first of each kind comes before any second (the first city taken before the fifth), then the earlier turn.
 */
export function storyOf(timeline: TimelineEntry[]): TimelineEntry[] {
  const seen = new Map<string, number>();
  return timeline.filter((t) => t.yours || t.major).map((entry, at) => {
    const kind = `${entry.kind} ${entry.tone}`, nth = seen.get(kind) ?? 0;
    seen.set(kind, nth + 1);
    return { entry, at, nth };
  }).sort((a, b) => a.entry.size - b.entry.size || a.nth - b.nth || a.at - b.at)
    .slice(0, STORY).sort((a, b) => a.at - b.at).map(({ entry }) => entry);
}

function sizeOf(c: Chronicle, yours: boolean, fellYou: boolean): number {
  if (c.kind === 'Won' || c.kind === 'Drawn' || fellYou) return 0;
  if (c.kind === 'Captured' || (c.kind === 'Razed' && !c.ordered) || c.kind === 'Objective' || MAJOR.has(c.kind)) return yours ? 1 : 2;
  return c.kind === 'War' || (c.kind === 'Era' && c.first) ? 2 : 3;
}

const MAJOR = new Set<Chronicle['kind']>(['Won', 'Drawn', 'Eliminated', 'HoldStarted', 'HoldBroken', 'GreatWork', 'Goal']);

export interface StatRow {
  empire: ReportEmpire;
  /** The final score (0 unless the game was decided on score). */
  score: number;
  vp: number;
  peakVp: number;
  cities: number;
  peakCities: number;
  population: number;
  /** Science produced over the whole game. */
  science: number;
  /** Production made over the whole game (0 when the record has none). */
  production: number;
  techs: number;
  peakArmy: number;
  founded: number;
  captured: number;
  lost: number;
  wars: number;
}

export interface PostGame {
  firstTurn: number;
  lastTurn: number;
  /** A score game (Blitz): empires rank by final score. */
  scored: boolean;
  /** The score decided it: false when a score game ended early (a VP hold, the last capital or the last team standing). */
  decidedOnScore: boolean;
  /** Ordered: winners first, then by final score in a score game, then by final VP, then (in a score game) by population, then seat. */
  empires: ReportEmpire[];
  /** The VP target the chart draws: null when the score decided the game, or when a team is more than one empire (its target means nothing over single empires' lines). */
  target: number | null;
  eras: EraBand[];
  markers: Marker[];
  timeline: TimelineEntry[];
  stats: StatRow[];
  /** Whether the record starts mid-game (a save from before history was kept). */
  partial: boolean;
  /** True in AI-vs-AI observer games where no seat is "You". */
  neutral: boolean;
}


/** One series of one empire, cut short after it fell (a fallen empire's line ends where it died). */
export function seriesOf(history: GameHistory, metric: Metric, id: PlayerId): number[] {
  return history.empires[id]?.[metric] ?? [];
}

/** The last index of a series to draw: an eliminated empire's line stops at the turn it fell. */
export function drawnLength(pg: PostGame, history: GameHistory, id: PlayerId): number {
  const n = seriesOf(history, 'vp', id).length;
  const e = pg.empires.find((x) => x.id === id);
  return e?.fell !== undefined ? Math.max(0, Math.min(n, e.fell - history.first_turn + 1)) : n;
}

export function postGame(view: PlayerView, { neutral = false }: { neutral?: boolean } = {}): PostGame | null {
  const h = view.history;
  if (!h || !h.empires.length || !h.empires[0]?.vp.length) return null;
  const n = h.empires[0].vp.length;
  const lastTurn = h.first_turn + n - 1;
  const chronicle = h.chronicle ?? [];
  const myTeam = view.team;
  const fell = new Map<PlayerId, number>();
  for (const c of chronicle) if (c.kind === 'Eliminated' && !fell.has(c.player)) fell.set(c.player, c.turn);
  const last = (id: PlayerId, m: Metric) => seriesOf(h, m, id).at(-1) ?? 0;
  const scored = isScoreGame(view);
  const decidedOnScore = scored && / has the highest score \(/.test(gameWonReason(view) ?? ' has the highest score (');
  const scores = new Map(view.players.map((p) => [p.id, playerScore(p)]));
  const empires: ReportEmpire[] = view.players.map((p) => {
    const name = whoName(empireNameOf([p], view.players));
    return {
      id: p.id, team: p.team, faction: p.faction, name,
      label: !neutral && p.id === view.me ? YOU() : name,
      ink: playerInk(p.id), mine: !neutral && p.team === myTeam, winner: view.winner !== null && p.team === view.winner,
      alive: p.alive, ...(fell.has(p.id) || !p.alive ? { fell: fell.get(p.id) ?? lastTurn } : {}),
    };
  });
  empires.sort((a, b) => Number(b.winner) - Number(a.winner) || scores.get(b.id)! - scores.get(a.id)! || last(b.id, 'vp') - last(a.id, 'vp') || (scored ? last(b.id, 'population') - last(a.id, 'population') : 0) || Number(b.alive) - Number(a.alive) || a.id - b.id);
  const byId = new Map(empires.map((e) => [e.id, e]));
  const nameOf = (id: PlayerId | null | undefined) => id === null || id === undefined ? t('postgame.nobody') : id >= 255 ? t('postgame.barbarians') : byId.get(id)?.label ?? t('postgame.empireN', { n: id + 1 });
  const teamName = (team: TeamId) => {
    const members = view.players.filter((p) => p.team === team);
    if (!neutral && team === myTeam) return members.length > 1 ? YOUR_TEAM() : YOU();
    return whoName(empireNameOf(members, view.players)) || t('postgame.teamN', { n: team });
  };
  const targets = new Set(view.standings.map((s) => s.target));
  const eras = eraBands(h, chronicle);
  // How a game won by a hold was won: the last hold its winner started is as big as the win.
  const won = chronicle.find((c) => c.kind === 'Won');
  const hold = won?.kind === 'Won' && / VP for \d+ turns?$/.test(won.reason) ? chronicle.findLast((c) => c.kind === 'HoldStarted' && c.team === won.team) : undefined;
  const markers: Marker[] = [];
  const timeline = chronicle.flatMap((c) => {
    const t = timelineEntry(c, view, nameOf, teamName, neutral);
    markers.push(...marker(c, t?.text ?? '', view, neutral));
    return t ? [{ ...t, major: MAJOR.has(c.kind) || (c.kind === 'Era' && c.first), size: c === hold ? 0 : sizeOf(c, t.yours, !neutral && c.kind === 'Eliminated' && c.player === view.me) }] : [];
  });
  return {
    firstTurn: h.first_turn, lastTurn, scored, decidedOnScore, empires,
    target: !decidedOnScore && targets.size === 1 && view.standings.every((s) => s.members.length === 1) ? [...targets][0] : null,
    eras, markers, timeline,
    stats: empires.map((e) => statRow(e, h, chronicle, scores.get(e.id)!)),
    partial: h.first_turn > 1,
    neutral,
  };
}

/** The turn report's words for how the game was won, with the target held in place of "11 of 10 VP". */
const howWon = (reason: string) => victorySuffix(reason).replace(/ holding \d+ of (\d+) VP /, ' holding the $1 VP target ');

/** The turn the first empire entered each era: from the era series, else the chronicle. */
export function eraBands(h: GameHistory, chronicle: Chronicle[]): EraBand[] {
  const bands = new Map<number, EraBand>();
  h.empires.forEach((e, id) => e.era?.forEach((era, i) => {
    const turn = h.first_turn + i;
    for (let x = 2; x <= era; x++) if (!bands.has(x) || bands.get(x)!.turn > turn) bands.set(x, { era: x, name: ERA_NAMES[x - 1] ?? t('postgame.eraN', { n: x }), turn, by: id });
  }));
  for (const c of chronicle) {
    if (c.kind !== 'Era' || bands.has(c.era)) continue;
    bands.set(c.era, { era: c.era, name: ERA_NAMES[c.era - 1] ?? t('postgame.eraN', { n: c.era }), turn: c.turn, by: c.player });
  }
  return [...bands.values()].sort((a, b) => a.era - b.era);
}

function timelineEntry(c: Chronicle, view: PlayerView, nameOf: (id: PlayerId | null | undefined) => string, teamName: (t: TeamId) => string, neutral: boolean): Omit<TimelineEntry, 'major' | 'size'> | null {
  const team = (id: PlayerId | null | undefined) => (id === null || id === undefined ? null : view.players.find((p) => p.id === id)?.team ?? null);
  const yoursP = (...ids: (PlayerId | null | undefined)[]) => !neutral && ids.some((id) => team(id) === view.team);
  const base = { turn: c.turn, kind: c.kind };
  // An empire is "You" only as the viewer's single seat; a self team of two is "Your team".
  const isSelfSingle = (id: PlayerId) => !neutral && id === view.me && view.players.filter((p) => p.team === view.team).length === 1;
  const isSelfTeam = (t: TeamId) => !neutral && t === view.team;
  switch (c.kind) {
    case 'Founded':
      return { ...base, icon: 'emblem-founded', text: t('postgame.tl.founded', { name: nameOf(c.player), city: c.city, verb: vb(nameOf(c.player), 'postgame.verbs.foundOne', 'postgame.verbs.foundMany') }), who: [c.player], tone: yoursP(c.player) ? 'mine' : 'neutral', yours: yoursP(c.player) };
    case 'Captured': {
      const lost = yoursP(c.from) && !yoursP(c.by);
      const from = isSelfSingle(c.from) ? t('postgame.youGen') : isRu() ? `у ${peopleCase(nameOf(c.from), 'gen')}` : nameOf(c.from);
      const text = t('postgame.tl.captured', { name: nameOf(c.by), city: c.city, from, verb: vb(nameOf(c.by), 'postgame.verbs.captureOne', 'postgame.verbs.captureMany') });
      return { ...base, icon: 'emblem-captured', text, who: [c.by, c.from].filter((x) => x < 255), tone: lost ? 'against' : yoursP(c.by) ? 'mine' : 'neutral', yours: yoursP(c.by, c.from) };
    }
    case 'Razed': {
      const lost = yoursP(c.from) && !yoursP(c.by);
      // A teammate's lost city is theirs, not yours.
      const own = !neutral && c.from === view.me;
      const from = genName(nameOf(c.from));
      const verb = vb(nameOf(c.by), 'postgame.verbs.bombOne', 'postgame.verbs.bombMany');
      const razeVerb = vb(nameOf(c.by), 'postgame.verbs.razeOne', 'postgame.verbs.razeMany');
      const sackVerb = vb(nameOf(c.by), 'postgame.verbs.sackOne', 'postgame.verbs.sackMany');
      const text = c.bombed ? own ? t('postgame.tl.bombedOwn', { name: nameOf(c.by), city: c.city, verb }) : t('postgame.tl.bombedOther', { name: nameOf(c.by), city: c.city, from, verb })
        : c.ordered ? t('postgame.tl.razed', { name: nameOf(c.by), city: c.city, verb: razeVerb })
        : own ? t('postgame.tl.sackedOwn', { name: nameOf(c.by), city: c.city, verb: sackVerb }) : t('postgame.tl.sackedOther', { name: nameOf(c.by), city: c.city, from, verb: sackVerb });
      return { ...base, icon: 'ui-alert', text, who: [c.by, c.from].filter((x) => x < 255), tone: lost ? 'against' : yoursP(c.by) ? 'mine' : 'neutral', yours: yoursP(c.by, c.from) };
    }
    case 'War': {
      const declarer = c.by ?? null;
      const other = declarer === c.a ? c.b : declarer === c.b ? c.a : null;
      const onYou = !neutral && other === view.team;
      const yours = !neutral && (c.a === view.team || c.b === view.team);
      const text = declarer !== null && other !== null
        ? t('postgame.tl.warDeclared', {
          who: teamName(declarer), verb: vbTeam(teamName(declarer), 'postgame.verbs.declareOne', 'postgame.verbs.declareMany', 'postgame.verbs.declareFem'),
          on: onYou ? (isSelfSingle(view.me) ? t('postgame.youAcc') : t('postgame.yourTeamAcc')) : isRu() ? peopleCase(teamName(other), 'acc') : teamName(other),
        })
        : (() => {
          const a = isSelfTeam(c.a) && teamName(c.a) === YOU() ? t('postgame.youLower') : teamName(c.a);
          const b = isSelfTeam(c.b) && teamName(c.b) === YOU() ? t('postgame.youLower') : teamName(c.b);
          return t('postgame.tl.warBetween', { a, b, aIns: insName(a), bIns: insName(b) });
        })();
      return { ...base, icon: 'unit-spearman', text, who: leaders(view, [c.a, c.b]), tone: yours ? (declarer === view.team ? 'mine' : 'against') : 'neutral', yours };
    }
    case 'Peace': {
      const yours = !neutral && (c.a === view.team || c.b === view.team);
      const [x, y] = !neutral && c.b === view.team ? [c.b, c.a] : [c.a, c.b];
      const yName = teamName(y);
      const yWith = isRu() ? (yName === YOU() ? t('postgame.youIns') : yName === YOUR_TEAM() ? t('postgame.yourTeamIns') : peopleWith(yName)) : yName;
      const selfX = !neutral && x === view.team;
      const xName = teamName(x);
      const text = selfX
        ? t(membersOf(view, x) > 1 ? 'postgame.tl.peaceMadeTeam' : 'postgame.tl.peaceMadeYou', { who: xName, y: yName, yWith })
        : t('postgame.tl.peaceBetween', { x: xName, y: yName, xIns: insName(xName), yIns: insName(yName) });
      return { ...base, icon: 'treaty-peace', text, who: leaders(view, [c.a, c.b]), tone: yours ? 'mine' : 'neutral', yours };
    }
    case 'Era': {
      const name = ERA_NAMES[c.era - 1] ?? t('postgame.eraNLower', { n: c.era });
      const first = c.first ? t(pluralName(nameOf(c.player)) || nameOf(c.player) === YOU() ? 'postgame.tl.firstMany' : 'postgame.tl.firstOne') : '';
      return { ...base, icon: 'emblem-tech', text: t('postgame.tl.era', { name: nameOf(c.player), era: eraWords(name), first, verb: vb(nameOf(c.player), 'postgame.verbs.enterOne', 'postgame.verbs.enterMany') }), who: [c.player], tone: yoursP(c.player) ? 'mine' : 'neutral', yours: yoursP(c.player) };
    }
    case 'GreatWork':
      return { ...base, icon: 'emblem-greatwork', text: t('postgame.tl.greatWork', { name: nameOf(c.player), item: theName(itemName({ kind: 'Building', building: c.building })), city: c.city, verb: vb(nameOf(c.player), 'postgame.verbs.completeOne', 'postgame.verbs.completeMany') }), who: [c.player], tone: yoursP(c.player) ? 'mine' : 'neutral', yours: yoursP(c.player) };
    case 'Wonder':
      return { ...base, icon: 'emblem-ruin', text: t('postgame.tl.wonder', { name: nameOf(c.player), wonder: WONDER_INFO[c.wonder]?.name ?? c.wonder, verb: vb(nameOf(c.player), 'postgame.verbs.discoverOne', 'postgame.verbs.discoverMany') }), who: [c.player], tone: yoursP(c.player) ? 'mine' : 'neutral', yours: yoursP(c.player) };
    case 'Objective': {
      const name = ERA_NAMES[c.era - 1] ?? t('postgame.eraNLower', { n: c.era });
      return { ...base, icon: 'emblem-milestone', text: t('postgame.tl.objective', { name: nameOf(c.player), age: ageName(name), card: cardName(c.objective), n: cardVp(c.era), verb: vb(nameOf(c.player), 'postgame.verbs.scoreOne', 'postgame.verbs.scoreMany') }), who: [c.player], tone: yoursP(c.player) ? 'mine' : 'neutral', yours: yoursP(c.player) };
    }
    case 'Goal': {
      const name = nameOf(c.player);
      const faction = view.players.find((p) => p.id === c.player)?.faction;
      const whose = !neutral && c.player === view.me ? t('postgame.tl.goalYour') : t('postgame.tl.goalIts');
      return { ...base, icon: 'emblem-milestone', text: t('postgame.tl.goal', { name, whose, verb: vb(name, 'postgame.verbs.goalOne', 'postgame.verbs.goalMany'), faction: faction ? t('postgame.tl.goalFaction', { name: FACTION_GOAL[faction].name }) : '' }), who: [c.player], tone: yoursP(c.player) ? 'mine' : 'neutral', yours: yoursP(c.player) };
    }
    case 'Eliminated': {
      const name = nameOf(c.player);
      const text = !neutral && c.player === view.me ? t('postgame.tl.elimYou')
        : t('postgame.tl.elim', { name, verb: vbTeam(name, 'postgame.verbs.elimOne', 'postgame.verbs.elimMany', 'postgame.verbs.elimFem') });
      return { ...base, icon: 'ui-cross', text, who: [c.player], tone: yoursP(c.player) ? 'against' : 'neutral', yours: yoursP(c.player) };
    }
    case 'HoldStarted': {
      const name = teamName(c.team);
      return { ...base, icon: 'vp', text: t('postgame.tl.holdStarted', { name }), who: leaders(view, [c.team]), tone: neutral ? 'neutral' : c.team === view.team ? 'mine' : 'against', yours: !neutral && c.team === view.team };
    }
    case 'HoldBroken': {
      const name = teamName(c.team);
      const members = view.players.filter((p) => p.team === c.team);
      // A holder with every empire gone lost its hold to that, whatever its VP.
      const gone = members.length > 0 && members.every((p) => view.history?.chronicle?.some((e) => e.kind === 'Eliminated' && e.player === p.id && e.turn <= c.turn));
      const self = isSelfTeam(c.team);
      const selfSingle = self && members.length === 1;
      const how = !gone ? (selfSingle ? t('postgame.tl.holdLowYou') : t('postgame.tl.holdLow', { name, nameGen: genName(name) }))
        : selfSingle ? t('postgame.tl.elimYou')
        : t('postgame.tl.elim', { name, verb: vbTeam(name, 'postgame.verbs.elimOne', 'postgame.verbs.elimMany', 'postgame.verbs.elimFem') });
      return { ...base, icon: 'vp', text: t('postgame.tl.holdEnded', { how }), who: leaders(view, [c.team]), tone: !neutral && c.team === view.team ? 'against' : 'neutral', yours: !neutral && c.team === view.team };
    }
    case 'Won':
      return { ...base, icon: 'emblem-milestone', text: t('postgame.tl.won', { name: teamName(c.team), suffix: howWon(c.reason), verb: vbTeam(teamName(c.team), 'postgame.verbs.wonOne', 'postgame.verbs.wonMany', 'postgame.verbs.wonFem') }), who: leaders(view, [c.team]), tone: neutral ? 'neutral' : c.team === view.team ? 'mine' : 'against', yours: !neutral };
    case 'Drawn':
      return { ...base, icon: 'emblem-milestone', text: t('postgame.tl.drawn'), who: [], tone: 'neutral', yours: !neutral };
    default:
      return null;
  }
}

const membersOf = (view: PlayerView, team: TeamId) => view.players.filter((p) => p.team === team).length;

const leaders = (view: PlayerView, teams: TeamId[]): PlayerId[] => teams.flatMap((t) => view.players.filter((p) => p.team === t).slice(0, 1).map((p) => p.id));

/** The VP chart's event lanes: wars declared, cities captured or sacked, in the timeline's words. */
function marker(c: Chronicle, told: string, view: PlayerView, neutral: boolean): Marker[] {
  const text = t('postgame.marker.turn', { n: c.turn, text: told });
  const team = (id: PlayerId | null | undefined) => (id === null || id === undefined ? null : view.players.find((p) => p.id === id)?.team ?? null);
  if (c.kind === 'War') {
    const by = c.by ?? c.a;
    const who = view.players.find((p) => p.team === by)?.id ?? null;
    return [{ turn: c.turn, lane: 'war', icon: 'unit-spearman', text, who, mine: !neutral && (c.a === view.team || c.b === view.team) }];
  }
  if (c.kind === 'Captured' || c.kind === 'Razed') {
    return [{ turn: c.turn, lane: 'capture', icon: c.kind === 'Captured' ? 'emblem-captured' : 'ui-alert', text, who: c.by < 255 ? c.by : null, mine: !neutral && (team(c.by) === view.team || team(c.from) === view.team) }];
  }
  return [];
}

function statRow(e: ReportEmpire, h: GameHistory, chronicle: Chronicle[], score: number): StatRow {
  const s = h.empires[e.id];
  const max = (xs: number[] | undefined) => (xs?.length ? Math.max(...xs) : 0);
  const team = e.team;
  let founded = 0, captured = 0, lost = 0, wars = 0;
  for (const c of chronicle) {
    if (c.kind === 'Founded' && c.player === e.id) founded++;
    // A city blown up by bombardment (rules 141) was lost, never taken.
    if ((c.kind === 'Captured' || (c.kind === 'Razed' && !c.ordered && !c.bombed)) && c.by === e.id) captured++;
    // A city razed on its owner's order was not lost to anyone.
    if ((c.kind === 'Captured' || (c.kind === 'Razed' && !c.ordered)) && c.from === e.id) lost++;
    if (c.kind === 'War' && (c.a === team || c.b === team)) wars++;
  }
  return {
    empire: e, score,
    vp: s?.vp.at(-1) ?? 0, peakVp: max(s?.vp),
    cities: s?.cities.at(-1) ?? 0, peakCities: max(s?.cities),
    population: s?.population.at(-1) ?? 0,
    science: s?.science.reduce((a, b) => a + b, 0) ?? 0,
    production: s?.production?.reduce((a, b) => a + b, 0) ?? 0,
    techs: s?.techs.at(-1) ?? 0,
    peakArmy: max(s?.army),
    founded, captured, lost, wars,
  };
}

/** Era of a turn: the last band begun at or before it (1 = the first era). */
export function eraAt(bands: EraBand[], turn: number): number {
  let era = 1;
  for (const b of bands) if (b.turn <= turn) era = b.era;
  return era;
}

/** The chronicle grouped by era, newest era last, for the timeline's headings. */
export function timelineByEra(pg: PostGame, entries: TimelineEntry[]): { era: number; name: string; from: number; to: number; entries: TimelineEntry[] }[] {
  const groups = new Map<number, TimelineEntry[]>();
  for (const t of entries) {
    const era = eraAt(pg.eras, t.turn);
    if (!groups.has(era)) groups.set(era, []);
    groups.get(era)!.push(t);
  }
  const start = (era: number) => (era === 1 ? pg.firstTurn : pg.eras.find((b) => b.era === era)?.turn ?? pg.firstTurn);
  const eras = [...groups.keys()].sort((a, b) => a - b);
  return eras.map((era) => {
    const next = pg.eras.find((b) => b.era > era);
    return { era, name: ERA_NAMES[era - 1] ?? t('postgame.eraN', { n: era }), from: start(era), to: next ? next.turn - 1 : pg.lastTurn, entries: groups.get(era)! };
  });
}
