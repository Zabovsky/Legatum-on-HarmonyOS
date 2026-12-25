import { victorySuffix } from './victoryReason';
import { continuingWars } from './peaceScope';
import { treatyNoun } from './deals';
import { RESOURCE_INFO, fixClause, idleCountText, idleEntries, levyClause, levyUntil, resourceGen, withThe } from './resources';
import { WONDER_INFO, wonderBonusSentence } from './wonders';
import { diplomaticTeams, offerLabel } from './diplomacy';
import { allianceTerms } from './treaties';
import { ruinText, TILE_BUY_LOST_NEXT, tileBuyLostReason } from './celebrate/moments';
import { STOP_REASON } from './automation';
import { CAMPAIGN_STALL_TURNS } from './campaigns';
// Turn report: events -> human-readable lines, grouped and filterable. Battles are explained
// with the numbers that decided them (pillar 5: no hidden math).
import { improvementName, improvementTitle } from './improvements';
import type { Breakdown, CityView, Event, Faction, Hex, PlayerId, PlayerView, ProductionItem, Resource, TechId, UnitKind, UpkeepPreview } from './types';
import { techCardUnlocks, techUnlockSummary } from './ui/techCardUnlocks';
import { eraName } from './ui/eraResearch';
import { cardName, nextPriceLine } from './ageCards';
import { CITY_HEAL, CITY_HP, CONSTANTINOPLE_WALLS_RECOVERY_PERCENT, WALLS_REPAIR_PER_TURN, cityCanFire } from './combat';
import { ageName, BUILDING_NAME, UNIT_STATS, unitIconName, FACTION_GOAL, RULES, TECH_NAME, CAPTURE_RESISTANCE_TURNS, eraScaled, factionGoalTarget, UNIT_NAME, itemName, pluralUnit, wallsUpgradeName, WALL_UPGRADE_BONUS_PERCENT, MAX_WALL_UPGRADES, wallLevelLabel, theName, isNoGoldPlayer } from './data';
import { newlyPayable, priceForVp } from './eraObjectives';
import { unseated } from './capitalMark';
import { bearing, empireIfMet, empireNameOf, empireOfPlayer, empireTitle, placeName, UNKNOWN_EMPIRE, unmetFaction, unmetPlayer, unmetTeam } from './empires';
import { CAMP_CLEAR_GOLD, isBarbarian } from './barbarians';
import { STRENGTH_PERCENT, perkName, perkSummary } from './promotion';
import { distance, hexEq } from './hex';
import { releasedGarrison } from './releasedGarrison';
import { sakokuTarget } from './sakoku';
import { GOAL_CITY_ICON, GOAL_CITY_TITLE, goalCityKindOf } from './goalCities';
import { allocateCityDamage, cityHits, forceText, fromText, type CityStrikeAllocation } from './siege';
import { foundCityBlocker } from './settlement';
import { claimedTile, growthUnlocks } from './milestones';
import { eventIcon } from './reportIcons';
import { HOLD_TURNS, holdRule, turnsWord } from './victoryHold';
import { isAircraft, isFighter, readyNotice } from './airText';
import { wonderLostLine } from './wonderRace';
import { renameSeats } from './buyCity';
import { counted, pluralName, pluralPeople, pluralWord } from './plural';
import { formatNumber } from './l10n/numbers';
import { getLanguage, t } from './l10n';
import { displayEngineName, localizeCoreRefusal, plainProduceRefusal } from './orderRefuse';
import { peopleAdjective, peopleCase, peopleName } from './l10n/people';


/** Core `MOVE_STOPPED_PREFIX`: the MoveBlocked reason that stops a move after repeated blocked turns. */
export const MOVE_STOPPED_PREFIX = 'move stopped after 2 blocked turns: ';
/** Core `movement::CITY_HELD`: a supporter of an attacked city stayed on its own tile while the garrison held. */
export const CITY_HELD_REASON = 'another of your units holds the city';
/** Core `FRIEND_BLOCK_PREFIX`: a step into a friend's tile that the friend did not leave; the rest names it. */
export const FRIEND_BLOCK_PREFIX = 'blocked by ';
/** Core `movement::ENEMIES_IN_THE_WAY`: an attacker held because going round the enemies in front of it would walk it away from its target. */
export const ENEMIES_IN_THE_WAY = 'enemies block the way to its target';
/** Core `PEACE_BLOCK_PREFIX`: a move onto a unit of a team at Peace; the rest names that unit. */
export const PEACE_BLOCK_PREFIX = 'at Peace: ';
/** Core's reason for a move onto a city of a team at Peace. */
export const PEACE_CITY_REASON = `${PEACE_BLOCK_PREFIX}foreign city occupied`;
/** Core `OUTMATCHED_PREFIX`: a stronger unit of a team not at War took the tile this unit also stepped onto; the rest names it and both strengths. */
export const OUTMATCHED_PREFIX = 'outmatched: ';

export type EventCategory = 'losses' | 'attack' | 'combat' | 'cities' | 'movement' | 'science' | 'victory' | 'economy' | 'orders' | 'diplomacy' | 'discoveries';

/** Read on each access, so the names follow a language switch. */
export const CATEGORY_LABEL: Record<EventCategory, string> = Object.defineProperties({}, Object.fromEntries(
  (['losses', 'attack', 'diplomacy', 'discoveries', 'victory', 'combat', 'cities', 'science', 'economy', 'movement', 'orders'] as EventCategory[])
    .map((c) => [c, { enumerable: true, get: () => t(`reportShell.category.${c}`) }]),
)) as Record<EventCategory, string>;

export const CATEGORY_ORDER: EventCategory[] = ['losses', 'attack', 'diplomacy', 'victory', 'discoveries', 'combat', 'cities', 'science', 'economy', 'movement', 'orders'];

export interface ReportLine {
  category: EventCategory;
  text: string;
  /** Extra lines (battle math, reasons). */
  details: string[];
  at: Hex | null;
  /** Players this line concerns (for the Mine / Team / All filter). */
  players: PlayerId[];
  /** 0 = routine, 1 = notable, 2 = major. */
  weight: 0 | 1 | 2;
  /** From the viewer's side: bad (red), good (green) or neutral. Always shown with an icon too. */
  tone: Tone;
  openInboxTeam?: number;
  /** Your own finished technology: clicking the line shows its unlock card again. */
  reopenTech?: TechId;
  /** Your own era-up: clicking the line shows the takeover again (`era` is the 1-based `EraEntered.era`). */
  reopenEra?: { era: number; first: boolean; age?: PlayerId };
  /** A World Age began: the line opens the score ledger, where its card is. */
  openLedger?: boolean;
  /** A team that reached its VP target: clicking the line shows the alarm card again. */
  reopenHold?: HoldCard;
  /** The other empire (team) a diplomacy line is about, for its color mark. */
  empire?: number;
  /**
   * Combat: where the attacker stood, as far as the viewer saw it ("from where?"). The report
   * draws an arrow from here to `at` when the line is clicked.
   */
  from?: Hex | null;
  /** Signed HP changes written in `text`, in order, each coloured from the viewer's side. */
  hp?: HpMark[];
  /** Optional player-authored literal prefix in `text` (e.g. a veteran unit name) that must not be rewritten by `<Amounts>`. */
  literalPrefix?: string;
  /** The line's own medallion icon; the report falls back to its category's. */
  icon?: string;
  /** A treaty line wears that treaty's emblem in place of the medallion (Open Borders, deals). */
  treaty?: 'OpenBorders';
  /** A newly earned promotion, shown with the same insignia as its unit. */
  promotion?: { level: number; faction?: Faction };
}

/** What the victory-hold card needs about one team's hold: the event's own numbers. */
export interface HoldCard { team: number; vp: number; target: number; turnsNeeded: number; /** True for the near-victory warning (two VP short) rather than a started countdown. */ near?: boolean }

export type Tone = 'good' | 'bad' | 'neutral';
/** A signed HP change as it appears in a line's text ("−35 HP"). */
interface HpMark {
  text: string;
  tone: Tone;
}

/** Names the formatter needs; built from the views before and after the turn. */
export interface ReportContext {
  me: PlayerId;
  /** The reader only watches (`watcherContext`): lines written to a unit's or city's own player name that player instead. */
  watching?: boolean;
  team: PlayerId[];
  playerName(id: PlayerId | null): string;
  playerFaction?(id: PlayerId): Faction | undefined;
  /** The viewer uses no Gold (the Inca's Mit'a): rewards are paid as Food. */
  noGold?: boolean;
  /** An era's name from the core ("Consolidation"), for the era events. */
  eraName?(era: number): string | undefined;
  /** World Ages: the rule behind one of an Age's cards (undefined in a game without them). */
  ageCard?(era: number, slot: number): { kind: string; [field: string]: unknown } | undefined;
  /** The buildings and units your own finished technology unlocked, in your faction's names. */
  techUnlocks?(tech: TechId): string[];
  teamName?(team: number): string;
  teamId?: number;
  teamPlayers?(team: number): PlayerId[];
  /** The empire's name as everywhere else in the UI (`empireTitle`). */
  empireName?(team: number): string;
  /** True while the seat has met no empire of this people, though one plays. */
  unmetFaction?(faction: Faction): boolean;
  /** One player's empire as everywhere else in the UI (`empireOfPlayer`); falls back to `playerName`. */
  empireOf?(id: PlayerId): string;
  /** Rewrites raw player names inside core's text ("AI 3's Scout") the same way. */
  renamePlayers?(text: string): string;
  /** Rewrites every raw player name in a core reason to its empire ("War between AI 1 and AI 2"). */
  renameSeats?(text: string): string;
  /** Rewrites a leading raw player subject in core reasons ("Player 1 was eliminated"). */
  renameSubject?(text: string): string;
  /** A tile by the nearest known city ("2 tiles NE of Brasslock"), or null when none is near. */
  place?(hex: Hex): string | null;
  treatyKind?(id: number): 'Alliance' | null;
  /** Whether the viewer's team has an Alliance with this team (before or after the turn). */
  allied?(team: number): boolean;
  /** Wars still open after a pair signs Peace. */
  peaceContinuing?(a: number, b: number): [number, number][];
  events?: Event[];
  unitKind(id: number): UnitKind | null;
  /** The turn these events resolved (a War that starts in it was a surprise declaration, G20). */
  turn?: number;
  /** Whether the viewer knows a barbarian camp on this tile. */
  campAt?(hex: Hex): boolean;
  /** Where the viewer last saw one of its units (before or after the turn), for naming it by place. */
  unitPos?(id: number): Hex | null;
  cityName(id: number): string;
  cityPos(id: number): Hex | null;
  /** The empire that founded a known city (`CityView::founder`), when known. */
  cityFounder?(id: number): PlayerId | null;
  /** The name of the viewer's own city on this tile after the turn, or null: a move into it was support. */
  ownCityAt?(hex: Hex): string | null;
  /** A city's HP at the start of the turn that resolved, when the view before it is known. */
  cityHpBefore?(id: number): number | null;
  /** A city's Walls HP at the start of the turn that resolved, when the view before it is known. */
  cityWallsBefore?(id: number): number | null;
  /** A unit's HP at the start of the turn that resolved, when the view before it is known. */
  unitHpBefore?(id: number): number | null;
  /** A city's Walls level before and after the turn that resolved, when the views are known. */
  cityWallsLevel?(id: number, when: 'before' | 'after'): number | null;
  /** A city's Walls upgrade count (0..5) before and after the turn that resolved, when the views are known. */
  cityWallsUpgrades?(id: number, when: 'before' | 'after'): number | null;
  /** A known city's tile by its name, for core reasons that name the city ("Hymnal can no longer…"). */
  cityNamed?(name: string): Hex | null;
  /** Where one of your idle buildings or units short of this resource is (the first in the supply's list), for "Show on map". */
  idleSupplyAt?(resource: Resource): Hex | null;
  /** A unit's or aircraft's kind in the view before the turn that resolved (an upgrade's source), when known. */
  unitKindBefore?(id: number): UnitKind | null;
  /** Names of the idle users, including aircraft in hangars, for the shortage report. */
  idleSupplyNames?(resource: Resource): string[];
  /** While your Levy takes this resource, the turn it stops (the shortage report blames the Levy, not a missing deposit). */
  levyUntil?(resource: Resource): number | null;
  /** What a city's new population unlocked ("Settler"), from the post-turn view's forecasts. */
  growthUnlocks?(city: number, population: number): string | null;
  /** A claimed border tile's terrain and yields as its owner works it, when the viewer knows it. */
  claimedTile?(tile: Hex, owner: PlayerId): { terrain: string; yields: string | null } | null;
}

export function contextFromViews(before: PlayerView | null, after: PlayerView): ReportContext {
  const players = new Map(after.players.map((p) => [p.id, p]));
  const units = new Map<number, UnitKind>();
  const unitPos = new Map<number, Hex>();
  const cities = new Map<number, { name: string; pos: Hex }>();
  const treaties = new Map<number, 'Alliance'>();
  for (const v of [before, after]) {
    if (!v) continue;
    for (const u of v.units) { units.set(u.id, u.kind); unitPos.set(u.id, u.pos); }
    for (const a of v.aircraft ?? []) units.set(a.id, a.kind);
    for (const c of v.cities) cities.set(c.id, { name: c.name, pos: c.pos });
    for (const r of v.diplomacy?.relations ?? []) {
      if (r.security && r.state === 'Alliance') treaties.set(r.security.id, r.state);
    }
  }
  const kindsBefore = new Map<number, UnitKind>();
  for (const u of before?.units ?? []) kindsBefore.set(u.id, u.kind);
  for (const a of before?.aircraft ?? []) kindsBefore.set(a.id, a.kind);
  const team = after.players.filter((p) => p.team === after.team).map((p) => p.id);
  return {
    me: after.me,
    unitKindBefore: (id) => kindsBefore.get(id) ?? null,
    // An unmet empire's faction stays hidden: its units and buildings take their generic names.
    playerFaction: (id) => (unmetPlayer(after, id) ? undefined : players.get(id)?.faction),
    unmetFaction: (faction) => unmetFaction(after, faction),
    noGold: isNoGoldPlayer(after),
    eraName: (era) => after.eras?.find((x) => x.era === era)?.name,
    ageCard: (era, slot) => after.eras?.find((x) => x.era === era)?.objectives.find((o) => o.slot === slot)?.objective,
    techUnlocks: (tech) => techCardUnlocks(after.research, tech, players.get(after.me)?.faction ?? 'India').filter((u) => u.kind !== 'Effect').map(techUnlockSummary),
    team,
    teamId: after.team,
    teamPlayers: (team) => after.players.filter((p) => p.team === team).map((p) => p.id),
    // An empire this seat has not met is "an unknown empire" in every line, as in Civ (`unmetTeam`).
    empireName: (team) => (unmetTeam(after, team) ? UNKNOWN_EMPIRE : empireTitle(after, team)),
    treatyKind: (id) => treaties.get(id) ?? null,
    ownCityAt: (hex) => after.cities.find((c) => c.owner === after.me && hexEq(c.pos, hex))?.name ?? null,
    allied: (t) => [before, after].some((v) => v?.diplomacy?.relations.some((r) =>
      r.state === 'Alliance' && ((r.a === after.team && r.b === t) || (r.b === after.team && r.a === t)))),
    peaceContinuing: (a, b) => continuingWars(after, a, b)
      .map((r): [number, number] => [r.a, r.b]),
    teamName: (team) => (team === after.team ? 'you' : unmetTeam(after, team) ? UNKNOWN_EMPIRE : empireTitle(after, team)),
    playerName: (id) => (id === null ? 'nobody' : isBarbarian(id) ? 'Barbarians' : unmetPlayer(after, id) ? UNKNOWN_EMPIRE : (players.get(id)?.name ?? `Empire ${id}`)),
    empireOf: (id) => (isBarbarian(id) ? 'Barbarians' : unmetPlayer(after, id) ? UNKNOWN_EMPIRE : empireOfPlayer(after, id)),
    renamePlayers: (text) => renamePlayers(after, text),
    renameSubject: (text) => renameSubject(after, text),
    renameSeats: (text) => renameSeats(after, text),
    place: (hex) => placeName(after, hex, Infinity),
    unitKind: (id) => units.get(id) ?? null,
    turn: before?.turn ?? after.turn - 1,
    campAt: (hex) => [before, after].some((v) => v?.barbarian_camps?.some((c) => hexEq(c.pos, hex))),
    unitPos: (id) => unitPos.get(id) ?? null,
    cityName: (id) => cities.get(id)?.name ?? `a city`,
    cityPos: (id) => cities.get(id)?.pos ?? null,
    cityFounder: (id) => (after.cities.find((c) => c.id === id) ?? before?.cities.find((c) => c.id === id))?.founder ?? null,
    cityHpBefore: (id) => before?.cities.find((c) => c.id === id)?.hp ?? null,
    cityWallsBefore: (id) => {
      const c = before?.cities.find((x) => x.id === id);
      return c && c.visible !== false ? (c.walls_hp ?? 0) : null;
    },
    unitHpBefore: (id) => before?.units.find((u) => u.id === id)?.hp ?? null,
    cityWallsLevel: (id, when) => {
      const c = (when === 'before' ? before : after)?.cities.find((x) => x.id === id);
      return c ? c.walls_level ?? Number(c.walls) : null;
    },
    cityWallsUpgrades: (id, when) => {
      const c = (when === 'before' ? before : after)?.cities.find((x) => x.id === id);
      return c ? c.walls_upgrades ?? 0 : null;
    },
    cityNamed: (name) => [...cities.values()].find((c) => c.name === name)?.pos ?? null,
    idleSupplyAt: (resource) => {
      const supply = after.supply?.find((x) => x.resource === resource);
      return supply ? idleEntries(after, supply).find((x) => x.hex)?.hex ?? null : null;
    },
    idleSupplyNames: (resource) => {
      const supply = after.supply?.find((x) => x.resource === resource);
      return supply ? idleEntries(after, supply).map((x) => x.label) : [];
    },
    levyUntil: (resource) => {
      const supply = after.supply?.find((x) => x.resource === resource);
      return supply ? levyUntil(after, supply) : null;
    },
    growthUnlocks: (city, population) => growthUnlocks(after, city, population),
    claimedTile: (tile, owner) => claimedTile(after, tile, players.get(owner)?.faction),
  };
}

/** The same names for someone who only watches: they own nothing and take no side, so every empire goes by its name. */
export function watcherContext(before: PlayerView | null, after: PlayerView): ReportContext {
  const ctx = contextFromViews(before, after);
  const reader = unseated(after);
  return {
    ...ctx, watching: true, me: reader.me, team: [], teamId: reader.team, noGold: false, teamName: ctx.empireName,
    allied: () => false, ownCityAt: () => null,
    renamePlayers: (text) => renamePlayers(reader, text, empireOfPlayer), renameSubject: (text) => renameSubject(reader, text, empireOfPlayer),
  };
}

export function formatBreakdown(b: Breakdown): string {
  // A true minus for a negative total (a wounded Scout can fight at -1).
  const total = b.total < 0 ? `−${Math.abs(b.total)}` : String(b.total);
  if (!b.parts.length) return total;
  const parts = b.parts.map(([l, v], i) => (i === 0 ? `${l} ${v}` : `${l} ${v >= 0 ? '+' : '−'}${Math.abs(v)}`));
  return `${total} (${parts.join(', ')})`;
}

/** "Sparta's" and "Mongols'". */
const possessiveOf = (name: string) => (name.endsWith('s') ? `${name}'` : `${name}'s`);
/** "Rome is", "Mongols are": the verb after an empire's name. */
const isOrAre = (name: string) => (pluralName(name) ? 'are' : 'is');
/** A player named as everywhere else in the UI: "You", or their empire, never a raw seat name. */
const who = (ctx: ReportContext, id: PlayerId | null) =>
  id === null ? 'nobody' : id === ctx.me ? 'You' : (ctx.empireOf?.(id) ?? ctx.playerName(id));
/** The same, as an object ("from you"). */
const whom = (ctx: ReportContext, id: PlayerId | null) => (id === ctx.me ? 'you' : who(ctx, id));
const possessive = (ctx: ReportContext, id: PlayerId) => (isBarbarian(id) ? 'Barbarian' : id === ctx.me ? 'Your' : possessiveOf(who(ctx, id)));
const cap = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
/** Where it happened, by the nearest known city, or the map target when none is known. */
const at = (ctx: ReportContext, hex: Hex) => {
  const place = ctx.place?.(hex);
  return place ? (nearPlace(place) ? place : t('reportCombat.atCity', { place })) : t('reportCombat.atThisTile');
};
/** The tile itself, as something to enter: "Bern", "the tile 2 tiles W of Bern". */
const location = (ctx: ReportContext, hex: Hex) => {
  const place = ctx.place?.(hex);
  return place ? (nearPlace(place) ? t('reportCombat.theTile', { place }) : place) : t('reportCombat.thisTile');
};

// Combat and movement lines (catalog `reportCombat`). English keeps its wording; Russian names a
// people by its own forms and agrees verbs with the unit or people named.
const isRu = () => getLanguage() === 'ru';
const genOf = (name: string) => (isRu() ? peopleCase(name, 'gen') : name);
const datOf = (name: string) => (isRu() ? peopleCase(name, 'dat') : name);
const insOf = (name: string) => (isRu() ? peopleCase(name, 'ins') : name);
/** Whether `ctx.place` named a tile by its distance from a city ("2 tiles W of Bern"), in either language. */
const nearPlace = (place: string) => place.includes(' of ') || /^(?:\d+ \S+ \S+) от .+$/.test(place);
/** A count with its noun: `cnt(n, '…one', '…few', '…many')` is "1 tile", "2 tiles" and "1 клетка", "2 клетки". */
const cnt = (n: number, one: string, few: string, many: string) => counted(n, t(one), t(many), t(few));
/** "you" / "Рим": a player as the subject of a sentence. */
const actor = (ctx: ReportContext, id: PlayerId | null) =>
  id === ctx.me ? t('reportCombat.you') : isRu() && id !== null ? peopleName(who(ctx, id)) : who(ctx, id);
/** "You" at the start of a line; Russian writes "вы" small. */
const head = (text: string) => (text === t('reportCombat.you') ? text : cap(text));
/** "your" / "Рима": a player's, before or after what is theirs. */
const ownerGen = (ctx: ReportContext, id: PlayerId) =>
  id === ctx.me ? t('reportCombat.your') : isRu() ? peopleCase(who(ctx, id), 'gen') : possessiveOf(who(ctx, id));
/** "your" / "you": a player as the object of a sentence ("of you", "от вас"). */
const ownerAcc = (ctx: ReportContext, id: PlayerId) => (id === ctx.me ? t('reportCombat.youObj') : ownerGen(ctx, id));
/** "Your Scout", "Rome's Scout"; in Russian "ваш Разведчик", "Разведчик Рима", "Разведчик варваров". */
const unitOf = (ctx: ReportContext, id: number, owner: PlayerId, kind?: UnitKind | null) => {
  if (!isRu()) return unitLabel(ctx, id, owner, kind);
  const unit = unitName(ctx, id, owner, kind);
  return owner === ctx.me ? `${t('reportCombat.yourCap')} ${unit}`
    : isBarbarian(owner) ? t('reportCombat.barbarianUnit', { unit })
    : t('reportCombat.unitOf', { unit, owner: ownerGen(ctx, owner) });
};
/** The same, small "your" inside a sentence. */
const midUnit = (ctx: ReportContext, id: number, owner: PlayerId, kind?: UnitKind | null) => unitOf(ctx, id, owner, kind).replace(/^Your /, 'your ');
/** The same, capitalised to open a line. */
const headUnit = (ctx: ReportContext, id: number, owner: PlayerId, kind?: UnitKind | null) => cap(unitOf(ctx, id, owner, kind));
/** "{owner}'s air strike" / "авиаудар Рима". */
const strikeOf = (ctx: ReportContext, owner: PlayerId) => (owner === ctx.me
  ? t('reportCombat.airStrikeYours')
  : t('reportCombat.airStrikeOf', { owner: ownerGen(ctx, owner), strike: t('reportCombat.airStrike') }));
/** "you" / "Rome": a player named after "from", with nothing possessive about it. */
const ownerBare = (ctx: ReportContext, id: PlayerId) => (id === ctx.me ? t('reportCombat.youObj') : isRu() ? ownerGen(ctx, id) : who(ctx, id));
/** "the Scout" where English has an article; Russian has none. */
const the = (text: string) => (isRu() ? text : t('reportCombat.the', { name: text }));

/** How a name agrees in Russian: by the ending of its last word (-а/-я feminine, -о/-е neuter, else masculine). */
type Form = 'm' | 'f' | 'n';
const formOf = (name: string): Form => {
  const last = name.trim().split(/[\s-]+/).at(-1) ?? '';
  return /(?:а|я)$/.test(last) && !/мя$/.test(last) ? 'f' : /(?:о|е)$/.test(last) ? 'n' : 'm';
};
/** "Your Scout moved 1 tile, now at Bern", and the same for several steps. */
const movedLine = (ctx: ReportContext, unit: number, owner: PlayerId, steps: number, to: Hex) => t('reportCombat.moved', {
  unit: headUnit(ctx, unit, owner), steps,
  tiles: cnt(steps, 'reportCombat.moveTiles.one', 'reportCombat.moveTiles.few', 'reportCombat.moveTiles.many'),
  at: at(ctx, to), verb: unitVerb(unitName(ctx, unit, owner), 'moved'),
});
/** A verb after a unit's name ("Лучник перешёл", "Пушка перешла"). */
const unitVerb = (unit: string, verb: string) => t(`reportCombat.verb.${verb}.${isRu() ? formOf(unit) : 'm'}`);
/** A verb after a people's name ("Рим сжёг", "Спарта сожгла", "Монголы сожгли"). */
const peopleVerb = (name: string, verb: string) => t(`reportCombat.verb.${verb}.${pluralName(name) ? 'pl' : formOf(name)}`);
/** A player as a subject with its verb: "You razed", "вы разорили", "Рим сжёг", "Монголы сожгли". */
const actorVerb = (ctx: ReportContext, id: PlayerId, verb: string) =>
  id === ctx.me ? t(`reportCombat.verb.${verb}.you`) : `${peopleName(who(ctx, id))} ${peopleVerb(who(ctx, id), verb)}`;
/** A verb from catalog `reportCity.verb` after a people's name ("Рим основал", "Монголы основали"); English never inflects. */
const cityVerb = (name: string, verb: string) => t(`reportCity.verb.${verb}.${isRu() ? (pluralName(name) ? 'pl' : formOf(name)) : 'm'}`);
/** A player as a subject with a `reportCity` verb: "You founded", "Вы основали", "Рим основал". */
const cityActor = (ctx: ReportContext, id: PlayerId, verb: string) =>
  id === ctx.me ? t(`reportCity.verb.${verb}.you`) : `${peopleName(who(ctx, id))} ${cityVerb(who(ctx, id), verb)}`;
/** The same people in a reportCity preposition: genitive ("у Византии"), "вас" for your own empire. */
const cityGen = (ctx: ReportContext, id: PlayerId) => (id === ctx.me ? t('reportCity.youGen') : peopleCase(who(ctx, id), 'gen'));
/** A faction goal's display name: `FACTION_GOAL` in English, the reportCity catalog in Russian. */
const goalDisplayName = (faction: Faction) => (isRu() ? t(`reportCity.goalName.${faction}`) : FACTION_GOAL[faction].name);
/** Which verb form a subject takes: "you", a people's plural, or its singular gender. */
const subjectForm = (ctx: ReportContext, id: PlayerId) => (id === ctx.me ? 'you' : pluralName(who(ctx, id)) ? 'pl' : formOf(who(ctx, id)));

/** A unit named by core in English ("Scout", "Composite Archer", "your Scout", "Saint Veyra's Hoplite", "Rome's units"), in the player's language. */
function engineUnit(text: string): string {
  const named = (unit: string) => (unit === 'units' ? t('reportCombat.unitsWord') : displayEngineName(unit));
  let m = /^(.+)'s (units|.+)$/.exec(text);
  if (m && isRu()) return t('reportCombat.unitOf', { unit: named(m[2]!), owner: peopleCase(peopleName(m[1]), 'gen') });
  if (m) return `${m[1]}'s ${named(m[2]!)}`;
  if ((m = /^your (units|.+)$/.exec(text))) return `${t('reportCombat.your')} ${named(m[1]!)}`;
  return named(text);
}
/** "Saint Veyra's Spearman, which stayed to attack": the friend that held the tile. */
function stayedFriend(text: string): string | null {
  if (!isRu()) return null;
  const m = /^(.+?), which (stayed to attack|did not move)$/.exec(text);
  if (!m) return null;
  const unit = engineUnit(m[1]!);
  const attack = m[2] === 'stayed to attack';
  return t(attack ? 'reportCombat.why.stayedToAttack' : 'reportCombat.why.didNotMove', { unit, verb: unitVerb(unit, attack ? 'stayedToAttack' : 'stayedPut') });
}
/**
 * A core movement reason, written in English by the engine, for the player. The prefixes and the
 * phrase shapes stay English keys (`MOVE_STOPPED_PREFIX` and its siblings); only the result is shown.
 */
function localReason(text: string): string {
  if (!isRu()) return text;
  const minus = (n: string) => n.replace('-', '−');
  let m = /^(.+)'s (units|.+?) (?:is|are) just as strong \((\d+) each\) and won the draw to move in$/.exec(text);
  if (m) return t('reportCombat.why.draw', { unit: engineUnit(`${m[1]}'s ${m[2]}`), n: m[3]! });
  if ((m = /^(.+)'s (units|.+?) (?:is|are) stronger \((-?\d+) against (-?\d+)\) and moved in$/.exec(text))) {
    return t('reportCombat.why.stronger', { unit: engineUnit(`${m[1]}'s ${m[2]}`), top: minus(m[3]!), mine: minus(m[4]!) });
  }
  if ((m = /^it was attacked, and (.+)'s (units|.+?) moved in$/.exec(text))) return t('reportCombat.why.attacked', { unit: engineUnit(`${m[1]}'s ${m[2]}`) });
  const friend = stayedFriend(text);
  if (friend !== null) return friend;
  if ((m = /^blocked(?: by (.+?))?(?: at -?\d+,-?\d+)?$/.exec(text))) {
    return m[1] ? t('reportCombat.why.blockedBy', { unit: engineUnit(m[1]) }) : t('reportCombat.why.blocked');
  }
  return engineUnit(text)
    .replace(/\byou\b/g, t('reportCombat.you')).replace(/\byour\b/g, t('reportCombat.your'))
    .replace(/ against /g, ` ${t('reportCombat.against')} `).replace(/([ (])-(\d)/g, '$1−$2');
}
const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Core writes unit owners by player name ("blocked by AI 3's Scout"); say "your" or the empire instead. */
function renamePlayers(view: PlayerView, text: string, nameOf = empireIfMet): string {
  return [...view.players].sort((a, b) => b.name.length - a.name.length).reduce((out, p) => out.replace(
    new RegExp(`(^|[^\\w])${escapeRegExp(p.name)}'s `, 'g'),
    (_, before: string) => `${before}${p.id === view.me ? 'your' : possessiveOf(nameOf(view, p.id))} `,
  ), text);
}

/** Use the viewer's empire names only when a core reason's subject uniquely identifies a player. */
function renameSubject(view: PlayerView, text: string, nameOf = empireIfMet): string {
  for (const p of [...view.players].sort((a, b) => b.name.length - a.name.length)) {
    const subject = new RegExp(`^${escapeRegExp(p.name)} (was|were|could not|brought|took) `);
    if (!subject.test(text)) continue;
    if (view.players.filter((other) => other.name === p.name).length !== 1) return text;
    return text.replace(subject, (_, verb: string) =>
      p.id === view.me ? `you ${verb === 'was' ? 'were' : verb} ` : `${nameOf(view, p.id)} ${verb} `);
  }
  return text;
}

function unitName(ctx: ReportContext, id: number, owner: PlayerId, kind?: UnitKind | null) {
  const k = kind ?? ctx.unitKind(id);
  return k ? itemName({ kind: 'Unit', unit: k }, ctx.playerFaction?.(owner)) : 'unit';
}

function unitLabel(ctx: ReportContext, id: number, owner: PlayerId, kind?: UnitKind | null) {
  return `${possessive(ctx, owner)} ${unitName(ctx, id, owner, kind)}`;
}

function line(
  category: EventCategory,
  text: string,
  opts: Partial<Omit<ReportLine, 'category' | 'text'>> = {},
): ReportLine {
  // A line that opens with an unmet empire starts with a capital, like every other line,
  // unless it begins with a player-authored literal prefix (e.g. a veteran unit name).
  const displayText = opts.literalPrefix ? text : text.replace(/^an unknown empire/, 'An unknown empire');
  return { category, text: displayText, details: [], at: null, players: [], weight: 0, tone: 'neutral', ...opts };
}

/** Detail for pursuit lines: attack orders last one turn (G18). */
const ONE_TURN_ATTACK = () => t('reportDiplo.oneTurnAttack');

/** Where a battle happened, naming a known barbarian camp on the tile. */
function battleWhere(ctx: ReportContext, hex: Hex): string {
  if (!ctx.campAt?.(hex)) return at(ctx, hex);
  const place = ctx.place?.(hex);
  if (!place) return t('reportCombat.atThisCamp');
  if (place.includes(' of ') || (isRu() && nearPlace(place))) return t('reportCombat.atCampFar', { place });
  return t('reportCombat.atCamp', { place });
}

/** Where a fight was, after its target's name. A city's name already says it: never "your city Tara at Tara". */
function targetWhere(ctx: ReportContext, target: Battle['defender'], hex: Hex): string {
  const where = battleWhere(ctx, hex);
  return target.kind === 'City' && where === t('reportCombat.atCity', { place: ctx.cityName(target.city) }) ? '' : ` ${where}`;
}

type Battle = Extract<Event, { type: 'Battle' }>;
type Mine = (p: PlayerId) => boolean;

/** A city owner's name for its Walls in report lines ("Alpine Redoubt"; #2183). */
const wallsOf = (ctx: ReportContext, owner: PlayerId): string => itemName({ kind: 'Building', building: 'Walls' }, ctx.playerFaction?.(owner));

/** A signed HP loss as written in a line ("−35 health"): bad when it is the viewer's, good when the viewer dealt it. */
function hpLoss(amount: number, owner: PlayerId, other: PlayerId, mine: Mine): HpMark {
  return { text: t('reportCombat.minusHealth', { n: amount }), tone: mine(owner) ? 'bad' : mine(other) ? 'good' : 'neutral' };
}

/** A signed Walls loss as written in a line ("−10 Walls", "−10 Alpine Redoubt"): bad when it is the viewer's, good when the viewer dealt it. */
function wallsLoss(amount: number, owner: PlayerId, other: PlayerId, mine: Mine, walls = 'Walls'): HpMark {
  return { text: t('reportCombat.minusWalls', { n: amount, walls }), tone: mine(owner) ? 'bad' : mine(other) ? 'good' : 'neutral' };
}

/** "3 Spearmen and an Archer", or "2 × Копейщик и Лучник": the units behind a siege line. */
function forceRu(ctx: ReportContext, attackers: readonly { kind: UnitKind | null; owner: PlayerId }[]): string {
  const counts = new Map<string, number>();
  for (const a of attackers) {
    const name = a.kind ? itemName({ kind: 'Unit', unit: a.kind }, ctx.playerFaction?.(a.owner)) : t('reportCombat.unseenUnit');
    counts.set(name, (counts.get(name) ?? 0) + 1);
  }
  const parts = [...counts].map(([name, n]) => countUnits(n, name));
  return parts.length === 1 ? parts[0]! : t('reportCombat.andList', { all: parts.slice(0, -1).join(', '), last: parts.at(-1) });
}
/** Whose units these are: "Рим и Спарта", "варвары". */
function localFrom(owners: readonly number[], name: (id: number) => string): string {
  const names = [...new Set(owners)].map((id) => (isBarbarian(id) ? t('reportCombat.theBarbarians') : peopleName(name(id))));
  return names.length < 2 ? (names[0] ?? '') : t('reportCombat.andList', { all: names.slice(0, -1).join(', '), last: names.at(-1) });
}
/** "2 Spearmen", "2 × Копейщик": a count of one kind of unit. */
const countUnits = (n: number, name: string) => (n === 1 ? name : isRu() ? t('reportCombat.unitTimes', { n, unit: name }) : `${n} ${pluralUnit(name)}`);

/**
 * Allocates a city battle's `damage_to_defender` into Walls vs city health vs past-zero carry
 * via the shared `allocateCityDamage` routine in `siege.ts`.
 */
function cityBattleAllocation(e: Battle, ctx: ReportContext): { splitKnown: boolean; strike: CityStrikeAllocation } | null {
  if (e.defender.kind !== 'City' || e.damage_to_defender <= 0) return null;
  const cityId = e.defender.city;
  const cityBattles = (ctx.events ?? [e]).filter((x): x is Battle =>
    x.type === 'Battle' && x.defender.kind === 'City' && x.defender.city === cityId
    && typeof x.attacker === 'number' && x.damage_to_defender > 0);
  const idx = cityBattles.indexOf(e);
  const list = idx >= 0 ? cityBattles : [e];
  const alloc = allocateCityDamage(
    list.map((x) => x.damage_to_defender),
    Math.min(...list.map((x) => x.defender_hp_after)),
    ctx.cityHpBefore?.(cityId) ?? null,
    ctx.cityWallsBefore?.(cityId) ?? null,
  );
  return { splitKnown: alloc.splitKnown, strike: alloc.strikes[idx >= 0 ? idx : 0] };
}

/**
 * "From where?": the attacker's tile relative to its target ("from 2 tiles NE"). A city is named
 * by the line itself. An enemy that fired from tiles the viewer never saw is "out of sight".
 */
function battleFrom(e: Battle, mine: Mine): string {
  if (typeof e.attacker !== 'number') return '';
  if (!e.attacker_at) return mine(e.attacker_owner) ? '' : t('reportCombat.fromOutOfSight');
  const n = distance(e.at, e.attacker_at);
  const dir = t(`ui.map.compass.${bearing(e.at, e.attacker_at)}`);
  return n === 0 ? '' : n === 1 ? t('reportCombat.fromOneTile', { dir }) : t('reportCombat.fromTiles', { n, dir });
}

/**
 * A battle from the viewer's side. Your attack that hurt or killed is good; your unit or city hurt
 * is bad; a death decides it whoever started; in a meeting both were moving, so the bigger loss
 * decides. Other empires' battles are neutral.
 */
/** Melee battles grouped by defender, kept only where several attackers hit it this turn (split counterattack). */
function combinedAssaults(events: Event[]): Map<string, Battle[]> {
  const groups = new Map<string, Battle[]>();
  for (const e of events) if (e.type === 'Battle' && !e.ranged && !e.meeting && typeof e.attacker === 'number') {
    const key = assaultKey(e.defender);
    groups.set(key, [...(groups.get(key) ?? []), e]);
  }
  for (const [key, group] of groups) if (group.length < 2) groups.delete(key);
  return groups;
}
/** Ranged battles grouped by defender, kept only for simultaneous multi-attacker volleys (distinct attackers sharing final defender HP). */
function rangedVolleys(events: Event[]): Map<string, Battle[]> {
  const groups = new Map<string, Battle[]>();
  for (const e of events) if (e.type === 'Battle' && e.ranged && typeof e.attacker === 'number') {
    const key = assaultKey(e.defender);
    groups.set(key, [...(groups.get(key) ?? []), e]);
  }
  for (const [key, group] of groups) {
    const distinctAttackers = new Set(group.map((b) => b.attacker)).size;
    if (distinctAttackers < 2 || group.some((b) => b.defender_hp_after !== group[0].defender_hp_after)) {
      groups.delete(key);
    }
  }
  return groups;
}
const assaultKey = (d: Battle['defender']) => (d.kind === 'City' ? `City:${d.city}` : `Unit:${d.unit}`);

/** "your 3 Spartan Hoplites", "Switzerland' 2 Spearmen and Pikeman": who joined a combined assault. */
function assaultForce(ctx: ReportContext, fights: Battle[]): string {
  const counts = new Map<string, number>();
  for (const b of fights) {
    const name = b.air_strike && !ctx.unitKind(b.attacker as number)
      ? 'air strike'
      : unitName(ctx, b.attacker as number, b.attacker_owner);
    counts.set(name, (counts.get(name) ?? 0) + 1);
  }
  const parts = [...counts].map(([name, n]) => (n === 1 ? name : name === 'air strike' ? t('reportCombat.airStrikes', { n }) : countUnits(n, name)));
  const kinds = parts.length === 1 ? parts[0] : t('reportCombat.andList', { all: parts.slice(0, -1).join(', '), last: parts.at(-1) });
  const owners = new Set(fights.map((b) => b.attacker_owner));
  const owner = owners.size === 1 ? fights[0].attacker_owner : null;
  const whose = owner === null ? '' : owner === ctx.me ? t('reportCombat.yourLower') : isBarbarian(owner) ? t('reportCombat.barbarianLower')
    : t('reportCombat.ownersLower', { owner: isRu() ? peopleCase(who(ctx, owner), 'gen') : possessiveOf(who(ctx, owner)) });
  return isRu()
    ? t('reportCombat.forceOf', { force: kinds, owner: whose, n: fights.length })
    : `${whose}${kinds}`;
}

/** "−7 each", or "−8, −7, −7" when the strongest took the remainder. */
function counterSplit(fights: Battle[]): string {
  const taken = fights.map((b) => b.damage_to_attacker).sort((a, b) => b - a);
  return taken.every((n) => n === taken[0]) ? t('reportCombat.eachLoss', { n: taken[0] }) : taken.map((n) => `−${n}`).join(', ');
}

function battleTone(e: Battle, mine: Mine): Tone {
  const atkMine = mine(e.attacker_owner), defMine = mine(e.defender.owner);
  if (atkMine === defMine) return 'neutral';
  const [mineHp, theirHp] = atkMine ? [e.attacker_hp_after, e.defender_hp_after] : [e.defender_hp_after, e.attacker_hp_after];
  if (mineHp <= 0) return 'bad';
  if (theirHp <= 0) return 'good';
  if (e.meeting) {
    const [lost, dealt] = atkMine ? [e.damage_to_attacker, e.damage_to_defender] : [e.damage_to_defender, e.damage_to_attacker];
    return dealt >= lost ? 'good' : 'bad';
  }
  return atkMine ? 'good' : 'bad';
}

/** How a city's automatic shot works, for its report line and the forecast. */
export const CITY_STRIKE_RULE = 'Once a turn, before anyone moves, each walled city fires at the enemy military unit with the least health within 2 tiles.';

/** How a city's HP comes back, for its health tooltip, the Guide and the attack forecast. */
/** The rule behind a city's strength number, with the walls it has (one wording for the city panel and the Cities overview). */
export function cityStrengthRule(city: Pick<CityView, 'walls'>, faction?: Faction, era = 0): string {
  const at = (design: number) => eraScaled(design, era);
  // The owner's own name for its Walls in every sentence ("+ 10 Castrum", "the Castrum bonus"; #2183).
  const walls = itemName({ kind: 'Building', building: 'Walls' }, faction);
  return t('ui.city.walls.strengthRule', {
    base: at(10),
    perPop: at(2),
    walls: city.walls ? t('ui.city.walls.strengthWallsPart', { bonus: at(wallsStrength(faction)), walls }) : '',
  });
}
/** The design-era strength a city's Walls add: Switzerland's Alpine Redoubt 15, every other Walls 10. */
const wallsStrength = (faction?: Faction): number => (faction === 'Switzerland' ? 15 : 10);
/**
 * The phone city page's defence tip, board-game short (#2183): the Walls bar under its owner's name, where hits land,
 * strength and healing. "Hits land on the Alpine Redoubt first. The city heals 20 health a turn, unless an enemy is next to it or
 * hit it." The strength sum, the Walls level and the carry-over to the garrison are in the Guide.
 */
export function cityDefenceTip(city: CityView, faction?: Faction): string {
  const walls = itemName({ kind: 'Building', building: 'Walls' }, faction);
  const bar = (city.walls_max_hp ?? 0) > 0 ? t('ui.city.walls.defenceTipBar', { walls }) : '';
  return `${bar}${t('ui.city.walls.defenceTipHeal', { heal: CITY_HEAL })}`;
}

export const CITY_HEAL_RULE = `A city regains ${CITY_HEAL} health at the end of each turn, unless it took damage that turn or an enemy military unit is next to it. Empty to full takes ${CITY_HP / CITY_HEAL} turns.`;
/**
 * The Walls tip's rule and live repair status: at most two short sentences, so the tip with its level line stays
 * within three (plain-language review of #2103). How repair works lives in the Guide.
 */
export function wallsBarRule(city?: CityView, walls = 'Walls'): string {
  // A damaged city's live repair status replaces the rule, so the tip stays at two sentences
  // with the level line in front (#2103); the Guide and the Walls build card keep the rule.
  // It follows the level line, which names the bar ("Alpine Redoubt 100 of 120 (…). Hits land on it first."); `walls`
  // is the owner's name for them, so the pronoun agrees.
  const pluralWalls = walls === t('names.building.Walls');
  return wallsRepairStatus(city) ?? t('ui.city.walls.hitsFirst', { pronoun: pluralWalls ? t('ui.city.walls.hitsThem') : t('ui.city.walls.hitsIt') });
}
function wallsRepairStatus(city?: CityView): string | null {
  const constantinople = Boolean(city?.constantinople_walls);
  const d = city?.detail;
  const breachedConstantinople = constantinople && (city?.walls_max_hp ?? 0) === 0;
  const damaged = city && (city.walls_max_hp ?? 0) > 0 && (city.walls_hp ?? 0) < (city.walls_max_hp ?? 0);
  if (!city || !d || (!damaged && !breachedConstantinople)) return null;
  if (d.walls_repair_blocked) return t('ui.city.walls.repairBlocked');
  if (d.walls_repair_in === 0) {
    if (breachedConstantinople) return t('ui.city.walls.rebuildPercent', { percent: CONSTANTINOPLE_WALLS_RECOVERY_PERCENT });
    const rate = constantinople
      ? Math.floor(((city.walls_max_hp ?? 0) * CONSTANTINOPLE_WALLS_RECOVERY_PERCENT) / 100)
      : WALLS_REPAIR_PER_TURN;
    return t(constantinople ? 'ui.city.walls.mendingRate' : 'ui.city.walls.repairingRate', { rate });
  }
  if (typeof d.walls_repair_in === 'number' && d.walls_repair_in > 0) {
    const key = breachedConstantinople ? 'ui.city.walls.rebuildStarts' : 'ui.city.walls.repairStarts';
    return t(key, { when: d.walls_repair_in === 1 ? t('ui.city.walls.nextTurn') : t('ui.city.walls.inTurns', { n: d.walls_repair_in }) });
  }
  return null;
}
/**
 * The Walls tip's first sentence, bar first: "Walls 130 of 180 (level II, 2 of 5 upgrades)." The level and upgrades
 * qualify the number in brackets, never "qualifier: number" (UI review of PR 2118). `walls` is the faction's name for
 * them (Rome's "Castrum"). Empty without a standing Walls bar.
 */
export function wallsBarLine(city: Pick<CityView, 'walls' | 'walls_level' | 'walls_upgrades' | 'walls_hp' | 'walls_max_hp'>, walls = 'Walls'): string {
  if ((city.walls_max_hp ?? 0) <= 0) return '';
  const bar = t('ui.city.walls.barLine', { walls, hp: city.walls_hp ?? 0, max: city.walls_max_hp ?? 0 });
  if (!city.walls) return `${bar}.`;
  const level = wallLevelLabel(Math.max(1, city.walls_level ?? 1));
  const n = Math.min(city.walls_upgrades ?? 0, MAX_WALL_UPGRADES);
  return t('ui.city.walls.barLineLevel', { bar, level, n, max: MAX_WALL_UPGRADES });
}
export const WALLS_UNDER_ATTACK_NOTE = "Not while the city is under attack. Production waits.";

/**
 * Your own damaged city's healing, for the city card: how much it regains and how soon it is
 * full, or why it will not heal this turn (core `CityDetail.heal_blocked`). Null at full HP or
 * without detail (a rival's city shows only the rule).
 */
export function cityHealStatus(city: CityView): { blocked: boolean; text: string } | null {
  const d = city.detail;
  if (!d || city.hp >= city.max_hp) return null;
  if (d.heal_blocked) return { blocked: true, text: t('ui.city.walls.healBlocked') };
  const turns = d.turns_to_heal ?? Math.ceil((city.max_hp - city.hp) / CITY_HEAL);
  return { blocked: false, text: turns <= 1 ? t('ui.city.walls.healsTurn', { heal: CITY_HEAL }) : t('ui.city.walls.healsTurns', { heal: CITY_HEAL, n: turns }) };
}

/**
 * Whether a known city fires (core `forecast::city_fires`: Walls and health left), in words for the
 * city panel, tile card and attack forecast.
 */
export function cityFireStatus(view: PlayerView, city: CityView): { fires: boolean; text: string } {
  // Before you meet its owner, the city's Walls go by their plain name and its people's own rule stays unsaid.
  const faction = unmetPlayer(view, city.owner) ? undefined : view.players.find((p) => p.id === city.owner)?.faction;
  const wall = itemName({ kind: 'Building', building: 'Walls' }, faction);
  // Core `data::never_walls`: a Mongol city never has Walls, so the status names the rule, not a fix.
  if (!city.walls) return { fires: false, text: faction === 'Mongols' ? t('ui.city.walls.fireNoWallsMongol') : t('ui.city.walls.fireNoWalls', { walls: wall }) };
  if (!cityCanFire(city.walls, city.hp)) return { fires: false, text: t('ui.city.walls.fireNoHealth') };
  return { fires: true, text: t('ui.city.walls.fireStatus', { walls: wall }) };
}

/** Each empire's first 2 military units are free (core `FREE_MILITARY_UNITS`); every extra costs 1 Gold/turn, 3 for Switzerland. Scouts and civilians never cost upkeep.
 * A production card's upkeep line, for a unit not yet built (legatum-ui: "every build card
 * shows its ongoing cost"). Undefined `upkeep` means a Scout or civilian (Settlers included): no upkeep. */
export function upkeepText(upkeep?: UpkeepPreview | null): string {
  if (!upkeep) return t('ui.city.walls.noUpkeep');
  if (upkeep.free) return t('ui.city.walls.upkeepFree', {
    units: upkeep.free_slots_left === 1 ? t('ui.city.walls.oneMoreFreeUnit') : t('ui.city.walls.moreFreeUnits', { n: upkeep.free_slots_left }),
  });
  return t('ui.city.walls.upkeepCost', { rate: upkeep.rate });
}

/** A city's automatic shot (cities fire back): "Levy Reach fired on Switzerland' Spearman at …: −14 HP". */
function cityShotLine(e: Battle, city: number, ctx: ReportContext, mine: Mine): ReportLine {
  const name = ctx.cityName(city);
  const shooter = e.attacker_owner === ctx.me ? name : t('reportCombat.foreignCity', { owner: isRu() ? ownerGen(ctx, e.attacker_owner) : possessiveOf(who(ctx, e.attacker_owner)), city: name });
  const d = e.defender;
  const target = d.kind === 'Unit'
    ? midUnit(ctx, d.unit, d.owner, d.unit_kind)
    : t('reportCombat.cityWord', { city: ctx.cityName(d.city) });
  const where = ctx.place?.(e.at) ? ` ${at(ctx, e.at)}` : '';
  const hp = [hpLoss(e.damage_to_defender, d.owner, e.attacker_owner, mine)];
  const text = e.defender_hp_after <= 0
    ? t('reportCombat.cityShotKilled', { shooter, target, where, hp: hp[0]!.text, destroyed: isRu() ? unitVerb(target, 'destroyed') : '' })
    : t('reportCombat.cityShot', { shooter, target, where, hp: hp[0]!.text, left: e.defender_hp_after });
  return line('combat', cap(text), {
    at: e.at,
    from: e.attacker_at ?? ctx.cityPos(city),
    hp,
    players: [e.attacker_owner, d.owner],
    details: [
      t('reportCombat.strengthVs', { a: formatBreakdown(e.attacker_strength), b: formatBreakdown(e.defender_strength) }),
      t('reportCombat.dealtNoRetaliation', { n: e.damage_to_defender }),
      t('reportCombat.cityStrikeRule'),
    ],
    weight: mine(e.attacker_owner) || mine(d.owner) ? 2 : 1,
    tone: battleTone(e, mine),
  });
}

/**
 * One battle as a report line that answers "who hit what, where, from where, and what it cost":
 * "Hollow Crown's Archer bombarded your Archer at Beacon from 2 tiles NE: −35 HP (65 left)".
 * Melee lines also carry what happens next (G18, G21): an attack whose defender survived ends the
 * attacker's order ("Needs orders"), and a unit hit while pulling back either got away (the attacker takes its tile) or was stopped.
 */
/**
 * A Fighter on guard met an air strike (core `air::resolve_ranged_phase`): the strike did not land and the two
 * aircraft traded damage. Aircraft never stand on the map, so this is the only report of the meeting. A rival's
 * hangar is hidden, so the striker's kind may be unknown ("an air strike").
 */
function interceptionLine(e: Battle, ctx: ReportContext, mine: Mine): ReportLine {
  const d = e.defender as Extract<Battle['defender'], { kind: 'Unit' }>;
  const attacker = e.attacker as number;
  const fighterOwner = d.owner, strikerOwner = e.attacker_owner;
  const city = ctx.place?.(e.at);
  const home = city && !(city.includes(' of ') || (isRu() && nearPlace(city))) ? t('reportCombat.fromCity', { city }) : '';
  const kind = ctx.unitKind(attacker);
  const striker = (owner: PlayerId) => (kind ? unitOf(ctx, attacker, owner, kind) : strikeOf(ctx, owner));
  const lowerStriker = (owner: PlayerId) => striker(owner).replace(/^Your /, 'your ').replace(/^ваш /, '');
  const fighter = (owner: PlayerId) => t('reportCombat.fighterOf', {
    owner: owner === ctx.me ? t('reportCombat.your') : isRu() ? ownerGen(ctx, owner) : possessiveOf(who(ctx, owner)),
    fighter: UNIT_NAME[d.unit_kind], home,
  });
  const toFighter = hpLoss(e.damage_to_defender, fighterOwner, strikerOwner, mine);
  const toStriker = hpLoss(e.damage_to_attacker, strikerOwner, fighterOwner, mine);
  const shotDown = (name: string) => t('reportCombat.shotDown', { unit: name, verb: unitVerb(name, 'shotDown') });
  const lost = e.defender_hp_after <= 0 ? ` ${shotDown(UNIT_NAME[d.unit_kind])}`
    : e.attacker_hp_after <= 0 ? ` ${shotDown(kind ? UNIT_NAME[kind] : t('reportCombat.aircraft'))}` : '';
  const bareStriker = lowerStriker(strikerOwner).replace(/^your /, '');
  const text = isRu()
    ? (mine(fighterOwner)
      ? t('reportCombat.intercept.ruMine', { fighter: fighter(fighterOwner), striker: bareStriker, verb: unitVerb(fighter(fighterOwner), 'intercepted'), lost })
      : mine(strikerOwner)
        ? t('reportCombat.intercept.ruTheirs', { striker: lowerStriker(strikerOwner), fighter: fighter(fighterOwner), lost })
        : t('reportCombat.intercept.ruOther', { fighter: fighter(fighterOwner), striker: lowerStriker(strikerOwner), verb: unitVerb(fighter(fighterOwner), 'intercepted'), lost }))
    : (mine(fighterOwner)
      ? `${cap(fighter(fighterOwner))} intercepted ${bareStriker}: ${t('reportCombat.strikeMissed')}.${lost}`
      : mine(strikerOwner)
        ? `${cap(lowerStriker(strikerOwner))} was intercepted by ${fighter(fighterOwner)}: ${t('reportCombat.strikeMissed')}.${lost}`
        : `${cap(lowerStriker(strikerOwner))} was intercepted by ${fighter(fighterOwner)}.${lost}`);
  const tone: Tone = mine(fighterOwner) === mine(strikerOwner) ? 'neutral' : mine(fighterOwner) ? 'good' : 'bad';
  return line('combat', text, {
    at: e.at, players: [strikerOwner, fighterOwner], weight: mine(fighterOwner) || mine(strikerOwner) ? 2 : 1, tone, hp: [toFighter, toStriker],
    details: [t('reportCombat.interceptTrade', { fighter: UNIT_NAME[d.unit_kind], toFighter: toFighter.text, toStriker: toStriker.text }),
      t('reportCombat.strengthVs', { a: formatBreakdown(e.attacker_strength), b: formatBreakdown(e.defender_strength) }),
      t('reportCombat.interceptRule')],
  });
}

function unitHpBeforeBattle(e: Battle, unitId: number, ctx: ReportContext): number | null {
  const events = ctx.events ?? [];
  if (events.some((x) => x.type === 'UnitUpgraded' && x.unit === unitId)) return null;
  const idx = events.indexOf(e);
  if (idx > 0) {
    for (let i = idx - 1; i >= 0; i--) {
      const prev = events[i];
      if (prev.type !== 'Battle') continue;
      if (prev.defender.kind === 'Unit' && prev.defender.unit === unitId) return prev.defender_hp_after;
      if (typeof prev.attacker === 'number' && prev.attacker === unitId) return prev.attacker_hp_after;
    }
  }
  return ctx.unitHpBefore?.(unitId) ?? null;
}

/** "your city Tara", or "Sparta's city" when you have not seen it to know its name. */
/** "your city Bern", "Sparta's city Bern"; Russian says "римский город Bern" when the people is known. */
const theirCity = (ctx: ReportContext, owner: PlayerId, city: string) => {
  if (!isRu()) return `${owner === ctx.me ? 'your' : possessiveOf(who(ctx, owner))} city ${city}`;
  if (owner === ctx.me) return t('reportCombat.yourCity', { city });
  const name = who(ctx, owner);
  return peopleName(name) !== name
    ? t('reportCombat.adjectiveCity', { adjective: peopleAdjective(name), city })
    : t('reportCombat.foreignCity', { owner: ownerGen(ctx, owner), city });
};

/** "your city Tara", or "Sparta's city" when you have not seen it to know its name. */
function attackedCity(ctx: ReportContext, owner: PlayerId, city: number): string {
  return theirCity(ctx, owner, ctx.cityName(city)).replace(/ a city$/, '');
}

/**
 * How the losses name each side, attacker first: "your Archer" and "the Scout", or a city by its name. Two units with
 * one name are told apart by their owners.
 */
function battleSides(ctx: ReportContext, e: Battle, attacker: number): [string, string] {
  const d = e.defender;
  const short = (owner: PlayerId, name: string) => t('reportCombat.shortUnit', { owner: owner === ctx.me ? t('reportCombat.your') : t('reportCombat.theWord'), name });
  const atkName = unitName(ctx, attacker, e.attacker_owner);
  if (d.kind === 'City') return [short(e.attacker_owner, atkName), ctx.cityName(d.city).replace(/^a city$/, 'the city')];
  const defName = unitName(ctx, d.unit, d.owner, d.unit_kind);
  if (atkName !== defName) return [short(e.attacker_owner, atkName), short(d.owner, defName)];
  const full = (owner: PlayerId) => (isBarbarian(owner) ? t('reportCombat.barbarianUnit', { unit: atkName }) : `${possessive(ctx, owner)} ${atkName}`.replace(/^Your /, 'your'));
  return [full(e.attacker_owner), full(d.owner)];
}

function battleLine(e: Battle, ctx: ReportContext, mine: Mine): ReportLine {
  if (typeof e.attacker !== 'number') return cityShotLine(e, e.attacker.city, ctx, mine);
  if (e.defender.kind === 'Unit' && isFighter(e.defender.unit_kind)) return interceptionLine(e, ctx, mine);
  const d = e.defender;
  const wallsWord = wallsOf(ctx, d.owner);
  const atk = e.air_strike && !ctx.unitKind(e.attacker)
    ? strikeOf(ctx, e.attacker_owner)
    : unitOf(ctx, e.attacker, e.attacker_owner);
  const lower = (s: string) => s.replace(/^Your /, 'your ');
  const defName = d.kind === 'Unit'
    ? lower(unitOf(ctx, d.unit, d.owner, d.unit_kind))
    : attackedCity(ctx, d.owner, d.city);
  const def = d.kind === 'Unit' && isBarbarian(d.owner) ? the(defName) : defName;
  const from = battleFrom(e, mine);
  const where = targetWhere(ctx, d, e.at);
  const defBeforeHp = d.kind === 'Unit' ? unitHpBeforeBattle(e, d.unit, ctx) : null;
  const omitDefDebit = d.kind === 'Unit' && e.defender_hp_after <= 0 && defBeforeHp === null;
  const shownDefDamage = defBeforeHp !== null && e.defender_hp_after <= 0
    ? Math.min(e.damage_to_defender, Math.max(0, defBeforeHp))
    : e.damage_to_defender;
  const atkBeforeHp = !e.ranged ? unitHpBeforeBattle(e, e.attacker, ctx) : null;
  const omitAtkDebit = !e.ranged && e.attacker_hp_after <= 0 && atkBeforeHp === null;
  const shownAtkDamage = atkBeforeHp !== null && e.attacker_hp_after <= 0
    ? Math.min(e.damage_to_attacker, Math.max(0, atkBeforeHp))
    : e.damage_to_attacker;
  const cityAlloc = cityBattleAllocation(e, ctx);
  const s = cityAlloc?.strike ?? null;
  const totalOnly = cityAlloc !== null && (!cityAlloc.splitKnown || (s!.walls === 0 && s!.hp === 0));
  const wallsHit = !totalOnly && s !== null && s.walls > 0;
  const toDefWalls = wallsHit ? wallsLoss(s!.walls, d.owner, e.attacker_owner, mine, wallsWord) : null;
  const toDefHp = !totalOnly && !omitDefDebit && (s ? s.hp > 0 : true)
    ? hpLoss(s ? s.hp : shownDefDamage, d.owner, e.attacker_owner, mine)
    : null;
  const defMarks = totalOnly || omitDefDebit ? [] : [toDefWalls, toDefHp].filter((m): m is HpMark => m !== null);
  const defLossText = totalOnly
    ? t('reportCombat.nDamage', { n: e.damage_to_defender })
    : defMarks.map((m) => m.text).join(t('reportCombat.andWord'));
  const toDef = toDefHp ?? toDefWalls ?? hpLoss(shownDefDamage, d.owner, e.attacker_owner, mine);
  const toAtk = hpLoss(shownAtkDamage, e.attacker_owner, d.owner, mine);
  const tail = e.ranged ? t('reportCombat.tailRanged') : t('reportCombat.tailTook', { n: e.damage_to_attacker });
  const carryNote = s && s.past > 0 ? t('reportCombat.carryNote', { n: s.past }) : '';
  const wallsName = t('names.building.Walls');
  const damageDetail = totalOnly
    ? t('reportCombat.dealtDamage', { n: e.damage_to_defender, extra: cityAlloc!.splitKnown ? t('reportCombat.cityAtZero') : '', tail })
    : wallsHit && s!.hp > 0
      ? t('reportCombat.dealtWallsAndHp', { w: s!.walls, h: s!.hp, walls: wallsName, carry: carryNote, tail })
      : wallsHit
        ? t('reportCombat.dealtWalls', { w: s!.walls, walls: wallsName, range: s!.wallsBefore !== null && s!.wallsAfter !== null ? t('reportCombat.wallsRange', { a: s!.wallsBefore, b: s!.wallsAfter }) : '', carry: carryNote, tail })
        : s && s.past > 0
          ? t('reportCombat.dealtHp', { h: s.hp, carry: carryNote, tail })
          : e.ranged
            ? t('reportCombat.dealtRanged', { n: e.damage_to_defender })
            : t('reportCombat.dealtTook', { dealt: e.damage_to_defender, took: e.damage_to_attacker });
  const details = [t('reportCombat.strengthVs', { a: formatBreakdown(e.attacker_strength), b: formatBreakdown(e.defender_strength) }), damageDetail];
  if (e.meeting) details.push(t('reportCombat.meetingRule'));
  const involved = mine(e.attacker_owner) || mine(d.owner);
  const base = {
    at: e.at, from: e.attacker_at ?? null, players: [e.attacker_owner, d.owner],
    weight: involved ? 2 as const : 1 as const, tone: battleTone(e, mine), details,
  };
  const both = e.attacker_hp_after > 0 && e.defender_hp_after > 0;
  // Your unit destroyed by a rival (defending, or attacking and falling): the one line for that loss, under Losses (#2097).
  const lostDefender = d.kind === 'Unit' && e.defender_hp_after <= 0 && mine(d.owner) && !mine(e.attacker_owner);
  const lostAttacker = !e.ranged && e.attacker_hp_after <= 0 && mine(e.attacker_owner) && !mine(d.owner);
  const cat: EventCategory = lostDefender || lostAttacker ? 'losses' : 'combat';

  if (e.ranged) {
    if (lostDefender) {
      // "Switzerland's air strike destroyed your Scout 1 tile W of Agra (from out of sight)." No health on a destroyed line (UI review of #2116).
      return line(cat, t('reportCombat.rangedKilled', { atk, def, where, from: from ? ` (${from.trim()})` : '', verb: unitVerb(atk, 'destroyed') }), base);
    }
    if (omitDefDebit) {
      return line('combat', t('reportCombat.bombardedKilled', { atk, def, where, from: from && `,${from}`, verb: unitVerb(atk, 'bombarded'), verbDef: unitVerb(def, 'destroyed') }), base);
    }
    let rangedOutcome: string;
    if (totalOnly && cityAlloc!.splitKnown) {
      rangedOutcome = t('reportCombat.outcomeAtZero', { loss: defLossText });
    } else if (e.defender_hp_after <= 0) {
      rangedOutcome = t('reportCombat.outcomeKilled', { loss: defLossText, end: d.kind === 'City' ? t('reportCombat.cityFellZero') : unitVerb(def, 'destroyed') });
    } else if (wallsHit && s!.hp === 0) {
      const leftText = s!.wallsAfter === null
        ? t('reportCombat.noHealthLost')
        : s!.wallsAfter > 0
          ? t('reportCombat.wallsLeft', { n: s!.wallsAfter, walls: wallsWord })
          : t('reportCombat.breachedLeft', { walls: wallsWord, hp: e.defender_hp_after });
      rangedOutcome = `${defLossText} (${leftText})`;
    } else if (wallsHit && s!.hp > 0) {
      rangedOutcome = t('reportCombat.hpLeft', { loss: defLossText, hp: e.defender_hp_after });
    } else {
      rangedOutcome = t('reportCombat.left', { loss: defLossText, hp: e.defender_hp_after });
    }
    const text = t('reportCombat.bombarded', { atk, def, where, from: from && `,${from}`, outcome: rangedOutcome, verb: unitVerb(atk, 'bombarded') });
    return line('combat', text, { ...base, ...(defMarks.length ? { hp: defMarks } : {}) });
  }

  // G21: a melee hit on a unit pulling back. A survivor completes its move, and its attacker takes the tile it left.
  if (both && e.defender_leaving && d.kind === 'Unit' && involved) {
    const events = ctx.events ?? [];
    const reached = events.slice(events.indexOf(e) + 1)
      .flatMap((x) => (x.type === 'UnitMoved' && x.unit === d.unit && x.to ? [x.to] : [])).at(-1) ?? null;
    const place = reached ? location(ctx, reached) : null;
    const advanced = events.slice(events.indexOf(e) + 1)
      .some((x) => x.type === 'UnitMoved' && x.unit === e.attacker && x.to?.q === e.at.q && x.to?.r === e.at.r);
    details.push(reached
      ? t('reportCombat.leavingFinished', { advanced: advanced ? t('reportCombat.attackerTookTile') : '' })
      : t('reportCombat.leavingBlocked'));
    if (mine(d.owner)) {
      return line('combat', t('reportCombat.hitWhileLeaving', {
        def: cap(defName), hit: unitVerb(defName, 'wasHit'), atk: lower(atk), from, hp: toDef.text,
        end: place ? t('reportCombat.reachedPlace', { place, verb: unitVerb(defName, 'reached') }) : unitVerb(defName, 'wasStopped'),
      }), { ...base, at: reached ?? e.at, hp: [toDef] });
    }
    const name = unitName(ctx, d.unit, d.owner, d.unit_kind);
    return line('combat', t('reportCombat.hitRetreating', {
      atk, name, retreating: t(isRu() ? `reportCombat.retreating.${formOf(name)}` : 'reportCombat.retreating.en'), from, hp: toDef.text,
      advanced: advanced ? t('reportCombat.tookTile', { verb: unitVerb(atk, 'took') }) : '',
      end: reached ? t('reportCombat.gotAway', { n: e.defender_hp_after, verb: unitVerb(name, 'gotAway') }) : t('reportCombat.stoppedHas', { n: e.defender_hp_after, verb: unitVerb(name, 'wasStopped2') }),
      verb: unitVerb(atk, 'hit'),
    }), { ...base, hp: [toDef] });
  }

  const verb = e.meeting ? unitVerb(atk, 'clashed') : unitVerb(atk, 'attacked');
  const showDefLoss = !omitDefDebit;
  const showAtkLoss = e.damage_to_attacker > 0 && !omitAtkDebit;
  const [atkSide, defSide] = battleSides(ctx, e, e.attacker);
  // Your own loss comes last, next to the health you have left.
  const sides = [
    ...(showAtkLoss ? [{ text: `${atkSide} ${toAtk.text}`, hp: [toAtk] }] : []),
    ...(showDefLoss ? [{ text: totalOnly && !isRu() ? `${defLossText} to ${defSide}` : `${defSide} ${defLossText}`, hp: defMarks }] : []),
  ];
  if (mine(e.attacker_owner)) sides.reverse();
  const losses = sides.map((x) => x.text).join(', ');
  const hp = sides.flatMap((x) => x.hp);
  if (both) {
    // One attack per order (G18): whoever attacked and left its opponent standing needs orders.
    const next = mine(e.attacker_owner) || (e.meeting && mine(d.owner)) ? t('reportCombat.needsOrders') : '';
    let left: string;
    if (involved && !mine(e.attacker_owner) && wallsHit && s!.hp === 0) {
      left = s!.wallsAfter === null
        ? t('reportCombat.brackets', { text: t('reportCombat.noHealthLost') })
        : s!.wallsAfter > 0
          ? t('reportCombat.brackets', { text: t('reportCombat.wallsLeft', { n: s!.wallsAfter, walls: wallsWord }) })
          : t('reportCombat.brackets', { text: t('reportCombat.breachedLeft', { walls: wallsWord, hp: e.defender_hp_after }) });
    } else if (!involved && wallsHit && s!.hp === 0 && s!.wallsAfter !== null && s!.wallsAfter > 0) {
      left = t('reportCombat.brackets', { text: t('reportCombat.hpVsWalls', { hp: e.attacker_hp_after, n: s!.wallsAfter, walls: wallsWord }) });
    } else {
      const mineLeft = mine(e.attacker_owner) ? e.attacker_hp_after : e.defender_hp_after;
      left = t('reportCombat.brackets', {
        text: involved ? t('reportCombat.healthLeft', { hp: mineLeft }) : t('reportCombat.vsHealthLeft', { a: e.attacker_hp_after, b: e.defender_hp_after }),
      });
    }
    return line(cat, t('reportCombat.meleeBoth', { atk, verb, def, where, from: from && `,${from}`, losses, left, next }), { ...base, hp });
  }
  // When a UnitDestroyed line follows for the same unit (a named veteran or a rival unit), it carries the death so
  // the battle line does not say it twice (#2153).
  const dyingUnit = e.defender_hp_after <= 0
    ? (d.kind === 'Unit' ? d.unit : null)
    : (typeof e.attacker === 'number' ? e.attacker : null);
  const destroyedFollows = dyingUnit !== null && (ctx.events ?? []).some(
    (x) => x.type === 'UnitDestroyed' && x.unit === dyingUnit && (!mine(x.owner) || !!x.unit_name),
  );
  const outcome = destroyedFollows
    ? ''
    : e.defender_hp_after <= 0
      ? (d.kind === 'City' ? t('reportCombat.cityFellZero') : t('reportCombat.sideDestroyed', { side: isRu() ? defSide : cap(defSide), verb: unitVerb(defSide, 'destroyed') }))
      : t('reportCombat.sideDestroyed', { side: isRu() ? atkSide : cap(atkSide), verb: unitVerb(atkSide, 'destroyed') });
  const body = losses
    ? (outcome ? t('reportCombat.bodyLossOutcome', { losses, outcome }) : t('reportCombat.bodyLoss', { losses }))
    : (outcome ? t('reportCombat.bodyOutcome', { outcome }) : '.');
  return line(cat, t('reportCombat.meleeEnd', { atk, verb, def, where, from: from && `,${from}`, body }), {
    ...base, ...(hp.length ? { hp } : {}),
  });
}

type GoalEvent = Extract<Event, { type: 'FactionGoalCompleted' | 'FactionGoalLost' }>;

/** The Byzantium's live goal: the Walls of Constantinople stand in its first capital, and fall with it. */
function wallsGoalLine(e: GoalEvent, ctx: ReportContext): ReportLine {
  const mine = (p: PlayerId) => p === ctx.me || ctx.team.includes(p);
  const base = { players: [e.player], weight: 2 as const, icon: 'building-wallsofconstantinople' };
  const whoPiece = e.player === ctx.me ? t('reportCombat.you') : peopleName(who(ctx, e.player));
  const verb = (key: string) => t(`reportCity.verb.${key}.${subjectForm(ctx, e.player)}`);
  const walls = BUILDING_NAME.WallsOfConstantinople;
  if (e.type === 'FactionGoalLost') {
    return line('victory', t('reportCity.wallsLost', {
      who: whoPiece, verb: verb('lost'), vp: e.vp, walls,
      again: mine(e.player) ? t('reportCity.wallsLostAgain') : '',
    }), {
      ...base, tone: mine(e.player) ? 'bad' : 'good',
    });
  }
  return line('victory', t('reportCity.wallsBuilt', {
    who: whoPiece, verb: verb(e.again ? 'rebuilt' : 'built'), vp: e.vp, walls,
  }), {
    ...base, tone: mine(e.player) ? 'good' : 'neutral',
  });
}

/**
 * Mongols's held goal: the Yam Relay Station. A capture is one line from the new holder's gain, with the
 * old holder's loss folded in (see `formatEvents`); a Station built has no loss beside it; a loss with
 * no new holder is its city sacked (or taken by barbarians). The city's name comes from the capture
 * or completion event when the viewer saw one.
 */
function hallGoalLine(e: GoalEvent, ctx: ReportContext): ReportLine {
  const mine = (p: PlayerId) => p === ctx.me || ctx.team.includes(p);
  const subject = (p: PlayerId) => (p === ctx.me ? t('reportCombat.you') : peopleName(who(ctx, p)));
  const verb = (p: PlayerId, key: string) => t(`reportCity.verb.${key}.${subjectForm(ctx, p)}`);
  const events = ctx.events ?? [];
  const built = (p: PlayerId) => events.find((x): x is Extract<Event, { type: 'ProductionCompleted' }> => x.type === 'ProductionCompleted' && x.owner === p && (x.item.kind === 'Building' || x.item.kind === 'Wonder') && x.item.building === 'YamRelayStation');
  const base = { weight: 2, icon: 'building-yamrelaystation' } as const;
  const station = t('reportCity.hallStation');
  const stationAcc = t('reportCity.hallStationAcc');
  const where = (city: number | undefined) => (city === undefined ? '' : t('reportCity.hallWhere', { city: ctx.cityName(city) }));
  const gain = (p: PlayerId) => (mine(p) ? t('reportCity.vpGain', { vp: e.vp }) : '');
  if (e.type === 'FactionGoalLost') {
    const razed = events.find((x): x is Extract<Event, { type: 'CityRazed' }> => x.type === 'CityRazed' && x.from === e.player);
    const lost = mine(e.player) ? ` (−${e.vp} VP)` : '';
    const named = e.player === ctx.me ? t('reportCity.hallMine', { station })
      : t('reportCity.hallWhose', { station, owner: cityGen(ctx, e.player) });
    const text = razed
      ? t('reportCity.hallRazed', { station: named, extra: mine(e.player) ? t('reportCity.hallRazedExtra') : '' })
      : t('reportCity.hallLost', { who: subject(e.player), verb: verb(e.player, 'lost'), station: stationAcc });
    return line('victory', `${text}${lost}`, { ...base, players: [e.player], at: razed?.at, tone: mine(e.player) ? 'bad' : 'neutral' });
  }
  const taker = e.player;
  const cap = events.find((x): x is Extract<Event, { type: 'CityCaptured' }> => x.type === 'CityCaptured' && x.to === taker);
  const city = cap?.city ?? built(taker)?.city;
  const opts = { ...base, players: cap ? [taker, cap.from] : [taker], ...(city === undefined ? {} : { at: ctx.cityPos(city) }) };
  if (!cap) {
    if (taker === ctx.me) return line('victory', t('reportCity.hallBuiltMe', { who: subject(taker), verb: verb(taker, 'built'), station: stationAcc, where: where(city), gain: gain(taker) }), { ...opts, tone: 'good' });
    return line('victory', t('reportCity.hallBuiltOther', { who: subject(taker), verb: verb(taker, 'built'), station: stationAcc, where: where(city) }), { ...opts, tone: mine(taker) ? 'good' : 'neutral' });
  }
  const from = cap.from;
  if (isBarbarian(from)) return line('victory', t('reportCity.hallTookBarbs', { who: subject(taker), verb: verb(taker, 'tookBack'), station: stationAcc, where: where(city), gain: gain(taker) }), { ...opts, tone: mine(taker) ? 'good' : 'neutral' });
  if (mine(taker)) return line('victory', t(taker === ctx.me ? 'reportCity.hallTookMine' : 'reportCity.hallTookMineTeam', {
    who: subject(taker), verb: verb(taker, 'took'), station: stationAcc, where: where(city),
    from: isRu() ? cityGen(ctx, from) : whom(ctx, from), gain: gain(taker),
  }), { ...opts, tone: 'good' });
  if (mine(from)) return line('victory', t('reportCity.hallTookLostMine', {
    who: subject(taker), verb: verb(taker, 'took'), station: stationAcc, where: where(city),
    from: isRu() ? cityGen(ctx, from) : whom(ctx, from),
    lost: from === ctx.me ? ` (−${e.vp} VP)` : '',
  }), { ...opts, tone: 'bad' });
  return line('victory', t('reportCity.hallTookOther', {
    who: subject(taker), verb: verb(taker, 'took'), station: stationAcc, where: where(city),
    owner: isRu() ? cityGen(ctx, taker) : possessiveOf(who(ctx, taker)),
  }), { ...opts, tone: 'neutral' });
}

/**
 * Rome's Colonia Victrix and Egypt's Royal Tomb: held goals in a city. A capture is one line from
 * the new holder's gain, with the old holder's loss folded in (see `formatEvents`); a founding is
 * the Colonia's first line (the tomb's `TombRaised` folds into this one); a loss with no new
 * holder is its city razed.
 */
function goalCityGoalLine(e: GoalEvent, ctx: ReportContext): ReportLine {
  const kind = goalCityKindOf(e.faction)!;
  const title = GOAL_CITY_TITLE[kind];
  const mine = (p: PlayerId) => p === ctx.me || ctx.team.includes(p);
  const ours = ctx.playerFaction?.(ctx.me) === e.faction;
  const unmet = !ours && !!ctx.unmetFaction?.(e.faction);
  // "your Colonia Victrix" for Rome itself, "Rome's Colonia Victrix" for everyone else, "the Colonia Victrix" before you have met Rome.
  const whose = isRu()
    ? (ours ? `${t('reportCity.yourFem')} ${title}` : unmet ? title : t('reportCity.goalWhose', { title, owner: peopleCase(peopleName(e.faction), 'gen') }))
    : ours ? `your ${title}` : unmet ? `the ${title}` : `${possessiveOf(e.faction)} ${title}`;
  const titleAcc = t(kind === 'colonia' ? 'reportCity.coloniaAcc' : 'reportCity.tombAcc');
  const accWhose = isRu()
    ? (ours ? `${t('reportCity.yourAccFem')} ${titleAcc}` : unmet ? titleAcc : `${titleAcc} ${peopleCase(peopleName(e.faction), 'gen')}`)
    : ours ? `your ${title}` : unmet ? `the ${title}` : `${possessiveOf(e.faction)} ${title}`;
  const whoVerb = (key: string) => t(`reportCity.verb.${key}.${subjectForm(ctx, e.player)}`);
  const events = ctx.events ?? [];
  const base = { weight: 2, icon: GOAL_CITY_ICON[kind] } as const;
  if (e.type === 'FactionGoalLost') {
    const razed = events.find((x): x is Extract<Event, { type: 'CityRazed' }> => x.type === 'CityRazed' && x.from === e.player);
    const lost = mine(e.player) ? ` (−${e.vp} VP)` : '';
    const again = ours ? t(kind === 'colonia' ? 'reportCity.againFound' : 'reportCity.againBuild')
      : t('reportCity.againMay', { who: unmet ? t('reportCity.itsEmpire') : peopleName(e.faction), verb: t(`reportCity.againVerb.${kind === 'colonia' ? 'founded' : 'built'}.${pluralName(peopleName(e.faction)) ? 'pl' : formOf(peopleName(e.faction))}`) });
    const text = razed
      ? t('reportCity.goalRazed', { whose: cap(whose), city: ctx.cityName(razed.city), again })
      : t('reportCity.goalLostPlain', { who: e.player === ctx.me ? t('reportCombat.you') : peopleName(who(ctx, e.player)), verb: whoVerb('lost'), whose: titleAcc });
    return line('victory', `${text}${lost}`, { ...base, players: [e.player], ...(razed ? { at: razed.at } : {}), tone: mine(e.player) ? 'bad' : 'neutral' });
  }
  const taker = e.player;
  const gain = mine(taker) ? t('reportCity.goalGain', { vp: e.vp }) : '';
  const captured = events.find((x): x is Extract<Event, { type: 'CityCaptured' }> => x.type === 'CityCaptured' && x.to === taker);
  if (!captured) {
    const founded = kind === 'colonia' ? events.find((x): x is Extract<Event, { type: 'CityFounded' }> => x.type === 'CityFounded' && x.owner === taker) : undefined;
    const raised = kind === 'tomb' ? events.find((x): x is Extract<Event, { type: 'TombRaised' }> => x.type === 'TombRaised' && x.player === taker) : undefined;
    const name = founded?.name ?? raised?.name;
    const where = founded?.at ?? raised?.at;
    const verbKey = kind === 'colonia' ? 'founded' : 'built';
    const text = kind === 'colonia'
      ? (taker === ctx.me ? t('reportCity.coloniaFoundedMe', { name: name ?? t('reportCity.aCity'), gain })
        : t('reportCity.coloniaFounded', {
          who: e.player === ctx.me ? t('reportCombat.you') : peopleName(who(ctx, taker)),
          verb: t(`reportCity.verb.${verbKey}.${subjectForm(ctx, taker)}`),
          name: name ? t('reportCity.atCity', { name }) : '', vp: e.vp,
        }))
      : (taker === ctx.me ? t('reportCity.tombRaisedMe', { name: name ? t('reportCity.inCity', { name }) : t('reportCity.inCapital'), gain })
        : t('reportCity.tombRaised', {
          title, whose: taker === ctx.me ? t('reportCity.yourFem') : isRu() ? peopleCase(who(ctx, taker), 'gen') : possessiveOf(who(ctx, taker)),
          name: name ? t('reportCity.inCity', { name }) : '', vp: e.vp,
        }));
    // The tomb standing wears its engraved reward emblem, like its card; the progress lines keep the goal mark.
    return line('victory', text, { ...base, ...(kind === 'tomb' ? { icon: 'emblem-tomb' } : {}), players: [taker], ...(where ? { at: where } : {}), tone: mine(taker) ? 'good' : 'neutral' });
  }
  const from = captured.from;
  const city = ctx.cityName(captured.city);
  const opts = { ...base, players: [taker, from], at: ctx.cityPos(captured.city) };
  if (mine(taker)) {
    const text = ours && taker === ctx.me ? t('reportCity.goalRetookMine', { title: accWhose, city })
      : t('reportCity.goalTook', { who: peopleName(who(ctx, taker)), verb: whoVerb('took'), whose: accWhose, city, from: isRu() ? cityGen(ctx, from) : whom(ctx, from) });
    return line('victory', `${text}${gain}`, { ...opts, tone: 'good' });
  }
  if (mine(from)) return line('victory', t('reportCity.goalTookRetake', {
    who: peopleName(who(ctx, taker)), verb: whoVerb('took'), whose: accWhose, city,
    lost: from === ctx.me ? ` (−${e.vp} VP)` : '',
  }), { ...opts, tone: 'bad' });
  return line('victory', t('reportCity.goalTookScores', {
    who: peopleName(who(ctx, taker)), verb: whoVerb('took'), whose: accWhose, city, from: isRu() ? cityGen(ctx, from) : whom(ctx, from), vp: e.vp,
  }), { ...opts, tone: 'neutral' });
}

/** Format one event, with its report icon. UnitMoved steps are collapsed by `formatEvents`. */
type ByzantineEvent = Extract<Event, { type: 'CityBought' | 'CapitalFell' }>;

/** Byzantium's Buy a city and the fall of Constantinople (core `buy_city`): the offer, its end, and a fallen capital. */
function buyCityLine(e: ByzantineEvent, ctx: ReportContext, mine: (p: PlayerId) => boolean): ReportLine {
  const city = (id: number) => ctx.cityName(id);
  switch (e.type) {
    case 'CityBought': {
      const opts = { at: ctx.cityPos(e.city), players: [e.buyer, e.seller], weight: 2 as const, icon: 'emblem-captured' };
      const place = city(e.city);
      const from = t('reportCity.fromSeller', { from: isRu() ? cityGen(ctx, e.seller) : whom(ctx, e.seller) });
      const gold = t('reportCity.forGold', { paid: e.paid, gold: t('ui.game.words.gold') });
      const text = mine(e.seller)
        ? `${cityActor(ctx, e.buyer, 'bought')} ${place} ${from}: ${e.seller === ctx.me ? t('reportCity.sellerYou') : `${peopleName(who(ctx, e.seller))} ${cityVerb(who(ctx, e.seller), 'gets')}`} ${t('reportCity.goldAmt', { paid: e.paid, gold: t('ui.game.words.gold') })}`
        : `${cityActor(ctx, e.buyer, 'bought')} ${place} ${from} ${gold}`;
      return line('cities', text, {
        ...opts, tone: mine(e.buyer) ? 'good' : mine(e.seller) ? 'bad' : 'neutral',
        details: [t('reportCity.boughtRule')],
      });
    }
    case 'CapitalFell': {
      const n = e.cities.length;
      const names = e.cities.map(city);
      return line('combat', t('reportCombat.capitalFell', {
        who: head(actorVerb(ctx, e.captor, 'took')), city: city(e.capital), whom: ownerAcc(ctx, e.player),
        loc: e.player === ctx.me ? t('reportCombat.youObj') : ownerGen(ctx, e.player),
        more: n ? (n === 1 ? t('reportCombat.moreOne', { n }) : t('reportCombat.moreMany', { n })) : '',
      }), {
        at: ctx.cityPos(e.capital), players: [e.player, e.captor], weight: 2, icon: 'emblem-captured',
        tone: mine(e.captor) ? 'good' : mine(e.player) ? 'bad' : 'neutral',
        details: [...(n ? [t('reportCombat.alsoTaken', { names: names.join(', ') })] : []), t('reportCombat.capitalTookAll')],
      });
    }
  }
}

/** Rules and reasons that end in advice to a player, without the advice. */
const plainFor = (text: string) => text
  .replace('declaring war on an empire you owe Gold a turn to is', 'declaring war on an empire while paying it Gold each turn is')
  .replace(' Order it again to attack next turn.', '').replace('; move a melee unit in', '')
  .replace(/: retake its city to score again$/, ': nobody scores until its city is retaken')
  .replace('Kill it before it reaches its camp, or raiders will follow.', 'If it reaches its camp, raiders will follow.')
  .replace(/Destroy its guard, then move a military unit onto the camp for (.+?)\. /, 'A military unit that moves onto the camp after its guard falls earns $1. ')
  .replace('Clear the camp to stop future raids.', 'Clearing the camp stops future raids.')
  .replace(' Capture it for its 2 VP.', ' Whoever holds it scores its 2 VP.')
  .replace(/^at Peace: foreign city occupied$/, 'A city is in the way, and its owner is at Peace with this unit’s empire')
  .replace(/^at Peace: (.+)$/, '$1 is in the way, and the two are at Peace');

/** Some lines speak to the player they are about ("You have no Iron", "Needs orders."): for a watcher they name that empire and ask for nothing. */
function watcherLine(e: Event, l: ReportLine, ctx: ReportContext): ReportLine {
  const owner = 'owner' in e ? e.owner : 'player' in e ? e.player : 'by' in e ? e.by : undefined;
  if (typeof owner !== 'number') return { ...l, details: l.details.map((d) => plainFor(d)) };
  const name = who(ctx, owner), whose = possessive(ctx, owner);
  const plain = (text: string) => plainFor(text)
    .replace(/\.? (?:(?:Needs orders|The army awaits orders)|Нужны приказы)\.?$/, '').replace(/ and needs orders(?=:|$)/, '')
    .replace('your own rite', 'its own rite').replace('another of your units', 'another of its units').replace('enemy unit you can see', 'enemy unit in sight')
    .replace(/\bYou got\b/, `${name} got`).replace(/\byour\b/g, whose);
  let text = plain(l.text);
  if (e.type === 'CampaignEnded') text = text.replace(/^Campaign of/, `${whose} campaign on`).replace('you are at Peace with its owner', `${name} ${isOrAre(name)} at Peace with the city's owner`).replace(' called off', ' was called off');
  if (e.type === 'ResourcesRevealed' && e.city === null) text = `${text.slice(0, text.indexOf(':'))}: no deposit inside ${whose} borders yet`;
  if (e.type === 'ResearchQueueAdvanced' && !e.next) text = `${whose} research queue is finished`;
  if (e.type === 'SupplyShortage') {
    const resource = RESOURCE_INFO[e.resource].name;
    text = e.idle > 0 ? `${name} ${isOrAre(name)} short of ${resource}: ${idleCountText(e.idle)}`
      : e.used > 0 ? `${whose} ${resource} supply is restored: all ${pluralName(name) ? 'their' : 'its'} buildings and units work again` : `${whose} buildings and units no longer use ${resource}`;
  }
  return { ...l, text, details: l.details.filter((d) => d !== 'Banked for your next Buy order.').map(plain) };
}

export function formatEvent(e: Event, ctx: ReportContext): ReportLine {
  const l = ctx.watching ? watcherLine(e, formatEventLine(e, ctx), ctx) : formatEventLine(e, ctx);
  return l.icon ? l : { ...l, icon: eventIcon(e, (p) => ctx.playerFaction?.(p), (p) => ctx.team.includes(p)) };
}

function empireLabel(ctx: ReportContext, team: number): string {
  return ctx.empireName?.(team) ?? ((ctx.teamPlayers?.(team) ?? []).map((id) => {
    const f = ctx.playerFaction?.(id);
    return f ? empireNameOf([{ id, team, faction: f, name: ctx.playerName(id) }]) : ctx.playerName(id);
  }).join(' & ') || `Team ${team}`);
}

/** A team two VP short of its target: the turn report's line for the near-victory alarm (UI only; no event stands behind it). Red for rivals, green for your own team, neutral for allies. */
export function victoryNearLine(near: HoldCard, ctx: ReportContext): ReportLine {
  const own = near.team === ctx.teamId, ally = !own && !!ctx.allied?.(near.team);
  const named = empireLabel(ctx, near.team);
  const subject = own
    ? ((ctx.teamPlayers?.(near.team).length ?? 1) > 1 ? t('reportDiplo.nearSubject.team') : t('reportDiplo.nearSubject.you'))
    : isRu() ? cap(named) : `${named.charAt(0).toUpperCase()}${named.slice(1)} ${t(`reportDiplo.be.${pluralName(named) ? 'pl' : 's'}`)}`;
  return line('victory', t('reportDiplo.nearVictory', { subject, diff: near.target - near.vp, vp: near.vp, target: near.target }), {
    weight: 2, tone: own ? 'good' : ally ? 'neutral' : 'bad', icon: 'vp', empire: near.team,
    details: [nearRule(own ? 'self' : ally ? 'ally' : 'rival')],
    reopenHold: { ...near, near: true },
  });
}

/** What stops a team near its target, from rules that exist: some of its VP are held, and held VP moves with the city that holds it; a captured wonder only denies its builder's point. */
const NEAR_RULE = () => t('reportDiplo.nearRule');

/** `NEAR_RULE` for a rival; for your own team or an ally, what they stand to lose, since neither is yours to attack. */
export function nearRule(stance: 'self' | 'ally' | 'rival'): string {
  if (stance === 'rival') return NEAR_RULE();
  return stance === 'self' ? t('reportDiplo.nearSelf') : t('reportDiplo.nearAlly');
}

function formatEventLine(e: Event, ctx: ReportContext): ReportLine {
  // The other side of a diplomacy line that involves the viewer's team: named and marked in its color.
  const other = diplomaticTeams(e).length === 2 && diplomaticTeams(e).includes(ctx.teamId ?? -1)
    ? diplomaticTeams(e).find((t) => t !== ctx.teamId) : undefined;
  const empire = (team: number) => empireLabel(ctx, team);
  const diplomacyLine = (text: string, opts: Partial<ReportLine> = {}) => line('diplomacy', text, {
    players: diplomaticTeams(e).flatMap((t) => ctx.teamPlayers?.(t) ?? []), ...(other === undefined ? {} : { empire: other }), ...opts,
  });
  const mine = (p: PlayerId) => p === ctx.me || ctx.team.includes(p);
  const toneFor = (p: PlayerId, good = true) => (mine(p) ? (good ? 'good' : 'bad') : 'neutral');
  const treaty = (id: number) => ctx.treatyKind?.(id) ?? 'Treaty';
  // Treaties and offers are named by the empires involved, never by their internal ids.
  const between = (a: number, b: number) => a === ctx.teamId ? t('reportDiplo.with', { e: insOf(empire(b)) }) : b === ctx.teamId ? t('reportDiplo.with', { e: insOf(empire(a)) }) : t('reportDiplo.between', { a: insOf(empire(a)), b: insOf(empire(b)) });
  const offer = (p: { kind?: Parameters<typeof offerLabel>[0]['kind']; from: number; to: number; required_teams?: number[] }) => {
    if ((p.kind ?? 'Peace') === 'Peace' && ctx.teamId !== undefined && [p.from, p.to].includes(ctx.teamId))
      return t('reportDiplo.peaceWith', { e: insOf(empire(p.from === ctx.teamId ? p.to : p.from)) });
    return offerFrom(p);
  };
  // An offer still waiting for its answer: "Peace offer from Mongols".
  const offerFrom = (p: Parameters<typeof offer>[0]) =>
    t('reportDiplo.offerFrom', { label: offerLabel(p), dir: ctx.teamId === p.to ? t('reportDiplo.dirFrom', { a: empire(p.from) }) : ctx.teamId === p.from ? t('reportDiplo.dirTo', { a: datOf(empire(p.to)) }) : t('reportDiplo.dirFromTo', { a: empire(p.from), b: datOf(empire(p.to)) }) });
  // Deals: an offer's Gold, from the viewer's side ("they offer 40 Gold", "you ask 40 Gold"). Between two other
  // empires "they" could be either one, so the sender is named ("Sparta asks 40 Gold").
  const dealGold = (p: { gold?: number; from: number; to: number }) => {
    const g = p.gold ?? 0;
    if (!g) return '';
    const from = ctx.teamId === p.from ? 'you' : ctx.teamId === p.to ? 'they' : empire(p.from);
    return t(`reportDiplo.deal.${from === 'you' || from === 'they' ? from : pluralName(from) ? 'pl' : 'name'}.${g > 0 ? 'offer' : 'ask'}`, { n: Math.abs(g), name: from });
  };
  const peaceWar = (p: { from: number; to: number }) => ctx.teamId === p.from || ctx.teamId === p.to
    ? t('reportDiplo.war.you', { e: insOf(empire(ctx.teamId === p.from ? p.to : p.from)) })
    : t('reportDiplo.war.between', { a: insOf(empire(p.from)), b: insOf(empire(p.to)) });
  const peaceDetails = (p: { kind?: string; from: number; to: number; required_teams?: number[] }, accepted = false) => {
    if ((p.kind ?? 'Peace') !== 'Peace' || !p.required_teams?.length) return [];
    const continued = (ctx.peaceContinuing?.(p.from, p.to) ?? []).map(([a, b]) => {
      const owner = a === ctx.teamId || b === ctx.teamId ? ctx.teamId : [a, b].includes(p.from) ? p.from : p.to;
      const enemy = a === owner ? b : a;
      return owner === ctx.teamId ? t('reportDiplo.warContinues.you', { e: insOf(empire(enemy)) })
        : t('reportDiplo.warContinues.between', { a: insOf(empire(owner!)), b: insOf(empire(enemy)) });
    });
    return [[t(accepted ? 'reportDiplo.peaceEnds' : 'reportDiplo.peaceWouldEnd', { war: peaceWar(p) }),
      ...continued, t(accepted ? 'reportDiplo.peaceAgreed' : 'reportDiplo.peaceMustAgree')].join(' ')];
  };
  const rename = (text: string) => {
    const subject = ctx.renameSubject?.(text) ?? text;
    return ctx.renamePlayers?.(subject) ?? subject;
  };
  // Core names a team by its players' names ("Alex & Blake"): find which side that is.
  const teamByLabel = (label: string, teams: number[]) => teams.find((t) =>
    (ctx.teamPlayers?.(t) ?? []).map((id) => ctx.playerName(id)).join(' & ') === label);
  const terms = allianceTerms();
  const sideName = (id: number) => (id === ctx.teamId ? t('reportDiplo.youWord') : empire(id));
  switch (e.type) {
    case 'CityBombarded': {
      const whose = e.owner === ctx.me ? t('reportCombat.yourCityWord') : t('reportCombat.ownerCity', { owner: isRu() ? ownerGen(ctx, e.owner) : possessiveOf(who(ctx, e.owner)) });
      const killed = cnt(e.population_lost, 'reportCombat.residents.one', 'reportCombat.residents.few', 'reportCombat.residents.many');
      // Rules 147: air strikes that outlasted the garrison (including the killing strike with damage to spare).
      const over = e.overkill ?? 0;
      const how = over > 0 && over === e.population_lost ? t('reportCombat.howAir') : t('reportCombat.howBombardment');
      const overRule = t('reportCombat.overRule');
      const text = t('reportCombat.cityBombarded', {
        whose, city: ctx.cityName(e.city), killed, how, left: e.population_left,
        by: isRu() ? actor(ctx, e.by) : e.by === ctx.me ? 'your' : possessiveOf(who(ctx, e.by)),
      });
      return line('combat', text, {
        at: e.at, players: [e.by, e.owner], weight: mine(e.owner) ? 2 : 1,
        tone: mine(e.owner) ? 'bad' : mine(e.by) ? 'good' : 'neutral',
        details: [over > 0
          ? (mine(e.owner) ? t('reportCombat.overRuleMine', { rule: overRule }) : overRule)
          : mine(e.owner) ? t('reportCombat.insideFirst') : t('reportCombat.eachHit')],
      });
    }
    case 'CityRazed': {
      if (e.bombed) {
        const cityLabel = ctx.cityName(e.city) === 'a city' ? at(ctx, e.at) : ctx.cityName(e.city);
        const bombed = ctx.events?.find((x): x is Extract<Event, { type: 'CityBombarded' }> => x.type === 'CityBombarded' && x.city === e.city);
        const over = bombed?.overkill ?? 0;
        const killed = bombed && bombed.population_lost > 1 ? t('reportCombat.lastPopulation', { n: bombed.population_lost }) : t('reportCombat.lastOne');
        const how = bombed
          ? (over > 0 && over === bombed.population_lost ? t('reportCombat.howAir') : t('reportCombat.howBombardment'))
          : null;
        const reason = isRu()
          ? (how ? t('reportCombat.reasonKilledBy', { killed, how }) : t('reportCombat.reasonKilled', { killed }))
          : (how ? t('reportCombat.reasonKilledBy', { killed, how }) : t('reportCombat.reasonKilled', { killed }));
        const overRule = t('reportCombat.overRule');
        const details = bombed
          ? [over > 0
            ? (mine(e.from) ? t('reportCombat.overRuleMine', { rule: overRule }) : overRule)
            : mine(e.from) ? t('reportCombat.insideFirst') : t('reportCombat.eachHit')]
          : undefined;
        return line(mine(e.from) && !mine(e.by) ? 'losses' : 'combat', t('reportCombat.cityDestroyed', {
          who: head(actorVerb(ctx, e.by, 'destroyed')), city: theirCity(ctx, e.from, cityLabel), reason,
        }), {
          at: e.at, players: [e.by, e.from], weight: 2,
          tone: mine(e.from) ? 'bad' : mine(e.by) ? 'good' : 'neutral',
          ...(details ? { details } : {}),
        });
      }
      if (e.ordered) return line('combat', t('reportCombat.razedOrdered', {
        who: head(actorVerb(ctx, e.by, 'razed')), at: at(ctx, e.at),
        gold: e.sack_gold === undefined ? '' : t('reportCombat.andGained', { n: e.sack_gold, gold: t('ui.game.words.gold') }),
      }), {
        at: e.at, players: [e.by, e.from], weight: mine(e.by) ? 2 : 1,
        tone: mine(e.by) ? 'neutral' : 'bad',
      });
      const took = [
        ...(e.sack_gold === undefined ? [] : [t('reportCombat.carriedOff', { n: e.sack_gold, gold: t('ui.game.words.gold') })]),
        ...(e.camp === undefined ? [] : [t('reportCombat.raisedCamp')]),
      ];
      const list = took.length > 1 ? t('reportCombat.andList', { all: took.slice(0, -1).join(', '), last: took[took.length - 1] }) : took[0];
      return line(mine(e.from) && !mine(e.by) ? 'losses' : 'combat', t('reportCombat.citySacked', {
        who: head(actorVerb(ctx, e.by, isBarbarian(e.by) ? 'burned' : 'sacked')), city: theirCity(ctx, e.from, at(ctx, e.at)),
        list: list ? (isRu() ? t('reportCombat.colonList', { list }) : t('reportCombat.leadAnd', { list })) : '',
      }), {
        at: e.at, players: [e.by, e.from], weight: mine(e.by) || mine(e.from) ? 2 : 1,
        tone: mine(e.from) ? 'bad' : mine(e.by) ? 'good' : 'neutral',
        details: [
          ...(e.camp === undefined ? [] : [t('reportCombat.newCamp', { at: at(ctx, e.camp) })]),
        ],
      });
    }
    case 'CityRazeTick': {
      const cityLabel = ctx.cityName(e.city) === 'a city' ? at(ctx, e.at) : ctx.cityName(e.city);
      const turns = t('reportCombat.turnsLeftMany', { n: cnt(e.population_left, 'reportCombat.turns.one', 'reportCombat.turns.few', 'reportCombat.turns.many') });
      const goldPart = e.gold && e.gold > 0 ? t('reportCombat.goldPart', { n: e.gold, gold: t('ui.game.words.gold') }) : '';
      const subject = e.owner === ctx.me ? t('reportCombat.youAre') : `${who(ctx, e.owner)} ${isOrAre(who(ctx, e.owner))}`;
      return line('combat', t('reportCombat.razeTick', {
        subject: isRu() ? actorVerb(ctx, e.owner, 'areRazing') : subject, label: cityLabel, left: e.population_left, turns, gold: goldPart,
      }), {
        at: e.at, players: [e.owner, e.from], weight: mine(e.owner) || mine(e.from) ? 2 : 1,
        tone: mine(e.owner) ? 'neutral' : 'bad',
        details: [
          e.owner === ctx.me ? t('reportCombat.razeSelf') : t('reportCombat.razeOther'),
        ],
      });
    }
    case 'TreatyActivated': {
      const r = e.relation;
      const until = r.security?.protected_until;
      const upkeep = terms ? t('reportDiplo.allianceUpkeep', { n: terms.upkeep }) : t('reportDiplo.allianceUpkeepPlain');
      return diplomacyLine(t('reportDiplo.allianceSigned', { with: between(r.a, r.b), n: r.effective_turn }), { weight: 2,
        details: [t('reportDiplo.allianceShares'), t('reportDiplo.alliancePays', { upkeep }), t('reportDiplo.allianceNoPay'),
          ...(until ? [t('reportDiplo.allianceProtected', { n: until, cost: terms ? t('reportDiplo.goldAmount', { n: terms.breachCost, gold: t('ui.game.words.gold') }) : t('reportDiplo.goldWord') })] : [])] });
    }
    // Deals: Open Borders let each side's units enter the other's land at Peace.
    case 'BordersOpened': return diplomacyLine(t('reportDiplo.bordersOpen', { with: between(e.a, e.b) }), { weight: 2, treaty: 'OpenBorders',
      details: [[e.a, e.b].includes(ctx.teamId ?? -1) ? t('reportDiplo.bordersOpenMine') : t('reportDiplo.bordersOpenOther')] });
    case 'BordersClosed': {
      // Short, as the opening line: who closed them, or why they lapsed.
      const ours = [e.a, e.b].includes(ctx.teamId ?? -1);
      const closed = e.reason.endsWith('closed the borders');
      const why = closed ? `${rename(e.reason)}.` : e.reason === 'They went to War' ? t('reportDiplo.bordersWar')
        : e.reason.startsWith('They signed an Alliance') ? t('reportDiplo.bordersAlliance') : t('reportDiplo.bordersFell');
      const text = closed && ours ? why : t('reportDiplo.bordersEnd', { with: between(e.a, e.b), why });
      return diplomacyLine(text, { weight: 2, treaty: 'OpenBorders',
        ...(ours && closed ? { details: [t('reportDiplo.bordersStay')] } : {}) });
    }
    case 'TreatyEnded': {
      // "<team> left the Alliance": named from the viewer's side. An ally leaving you is bad news.
      const left = /^(.*) left the Alliance$/.exec(e.reason);
      const leaver = left ? teamByLabel(left[1], [e.a, e.b]) : undefined;
      if (leaver === undefined) {
        const reason = rename(e.reason);
        return diplomacyLine(t('reportDiplo.treatyEnded', { treaty: treaty(e.treaty_id), with: between(e.a, e.b), n: e.effective_turn, reason: reason === 'Alliance ended' || reason === 'Alliance broken' ? '' : t('reportDiplo.treatyReason', { reason }) }), { weight: 2 });
      }
      const stayer = leaver === e.a ? e.b : e.a;
      const who = leaver === ctx.teamId ? cap(t('reportDiplo.youWord')) : cap(empire(leaver));
      const leaverVerb = t(`reportDiplo.leaveVerb.${leaver === ctx.teamId ? 'you' : pluralName(who) ? 'pl' : 's'}`);
      const withName = stayer === ctx.teamId ? t('reportDiplo.youWith') : t('reportDiplo.with', { e: insOf(empire(stayer)) });
      return diplomacyLine(t('reportDiplo.allianceLeft', { who, verb: leaverVerb, with: withName, n: e.effective_turn }), {
        weight: 2, tone: stayer === ctx.teamId ? 'bad' : 'neutral',
        details: [t('reportDiplo.allianceLeftDetail')],
      });
    }
    // Broken against you, it is "with you": `between` names the other side, which is the breaker itself.
    case 'TreatyBreached': return diplomacyLine(t('reportDiplo.allianceBroken', {
      who: who(ctx, e.player), with: e.with === ctx.teamId ? t('reportDiplo.youWith') : between(e.by, e.with), cost: e.cost, n: e.effective_turn,
    }), {
      weight: 2,
      details: [t('reportDiplo.breachCost', { n: terms.protectedTurns, cost: e.cost })],
      // Broken against you, it is bad news; breaking it yourself cost your Gold.
      tone: e.with === ctx.teamId || mine(e.player) ? 'bad' : 'neutral',
    });
    case 'TreatyPayment': return line('economy', t(e.player === ctx.me ? 'reportDiplo.paymentMine' : 'reportDiplo.payment', { who: who(ctx, e.player), n: e.gold, cause: e.cause }), {
      players: [e.player], weight: 1, tone: mine(e.player) ? 'bad' : 'neutral',
    });
    case 'AllianceBetrayed': {
      const b = e.betrayal;
      const them = t(b.by === ctx.teamId ? 'reportDiplo.betrayThem.you' : 'reportDiplo.betrayThem.them');
      const against = sideName(b.against);
      const betrayVerb = t(`reportDiplo.betrayVerb.${b.against === ctx.teamId ? 'you' : pluralName(against) ? 'pl' : 's'}`);
      return diplomacyLine(t('reportDiplo.betrayal', {
        who: cap(sideName(b.by)), against,
        againstIns: insOf(b.against === ctx.teamId ? t('reportDiplo.youWord') : empire(b.against)),
        byIns: insOf(b.by === ctx.teamId ? t('reportDiplo.youWord') : empire(b.by)), verb: betrayVerb, them, n: b.until,
      }), {
        weight: 2,
        details: [t('reportDiplo.betrayalRule', { n: terms.protectedTurns, m: b.until - b.turn })],
        // Betrayed, you lost an ally; betraying, you're shut out of an Alliance with them. Both cost you.
        tone: b.against === ctx.teamId || b.by === ctx.teamId ? 'bad' : 'neutral',
      });
    }
    case 'Coalition': {
      const against = e.target === ctx.teamId ? t('reportDiplo.youGen') : genOf(empire(e.target));
      const nom = e.target === ctx.teamId ? t('reportDiplo.youCap') : cap(empire(e.target));
      const you = e.target === ctx.teamId;
      const involved = e.team === ctx.teamId || e.target === ctx.teamId;
      const teamNom = cap(e.team === ctx.teamId ? t('reportDiplo.youWord') : empire(e.team!));
      const teamVerb = t(`reportDiplo.${e.change.kind === 'Left' ? 'coLeft' : 'coJoined'}.${e.team === ctx.teamId ? 'you' : pluralName(teamNom) ? 'pl' : 's'}`);
      const text = e.change.kind === 'Joined' ? t('reportDiplo.coalitionJoined', { who: teamNom, verb: teamVerb, against })
        : e.change.kind === 'Left' ? t('reportDiplo.coalitionLeft', { who: teamNom, verb: teamVerb, against })
        : e.change.kind === 'Launched' ? t('reportDiplo.coalitionLaunched', { against })
        : t('reportDiplo.coalitionDissolved', { against });
      const why = e.change.kind === 'Launched' ? {
        Strength: you ? t('reportDiplo.whyStrength.you') : t('reportDiplo.whyStrength.they', { against }),
        Hold: t('reportDiplo.whyHold', { who: nom }),
        Attacked: t('reportDiplo.whyAttacked', { who: nom }),
      }[e.change.reason] : null;
      return diplomacyLine(text, {
        weight: e.change.kind === 'Launched' || involved ? 2 : 1,
        details: why ? [why] : [],
        tone: e.target === ctx.teamId && e.change.kind !== 'Left' && e.change.kind !== 'Dissolved' ? 'bad' : 'neutral',
      });
    }
    case 'WarDeclared': {
      const team = (id: number) => ctx.teamName?.(id) ?? `Team ${id}`;
      const r = e.relation;
      if (ctx.turn !== undefined && r.effective_turn === ctx.turn) {
        // Surprise war (G20): no treaty, so it started this turn, before any combat.
        const victim = ctx.teamId !== undefined && [r.a, r.b].includes(ctx.teamId) && !r.declarers.includes(ctx.teamId);
        if (victim) {
          const by = r.declarers[0];
          const theirs = (owner: PlayerId) => r.declarers.some((t) => (ctx.teamPlayers?.(t) ?? []).includes(owner));
          const hit = (ctx.events ?? []).find((x) => (x.type === 'Battle' && theirs(x.attacker_owner) && x.defender.kind === 'Unit' && mine(x.defender.owner))
            || (x.type === 'SettlerCaptured' && theirs(x.to) && mine(x.from)));
          const what = hit?.type === 'Battle' && hit.defender.kind === 'Unit'
            ? t('reportDiplo.warWhat.attack', { unit: unitLabel(ctx, hit.defender.unit, hit.defender.owner, hit.defender.unit_kind).replace(/^Your /, 'your '), at: at(ctx, hit.at) })
            : hit?.type === 'SettlerCaptured' ? t('reportDiplo.warWhat.settler', { settler: UNIT_NAME.Settler, at: at(ctx, hit.at) }) : t('reportDiplo.warWhat.you');
          return diplomacyLine(t('reportDiplo.warSurprise', { by: empire(by), tail: hit ? t('reportDiplo.warTailAnd') : '', what }), {
            weight: 2, tone: 'bad',
            details: [t('reportDiplo.surpriseDetail')],
          });
        }
        return diplomacyLine(t('reportDiplo.warNow', { a: team(r.a), b: team(r.b) }), {
          weight: 2, tone: 'neutral', details: [t('reportDiplo.declaredBy', { list: r.declarers.map(team).join(isRu() ? ' и ' : ' and ') }),
            r.declarers.includes(ctx.teamId ?? -1)
              ? t('reportDiplo.warImmediate.you') : t('reportDiplo.warImmediate.they')],
        });
      }
      const onYou = ctx.teamId !== undefined && [r.a, r.b].includes(ctx.teamId) && !r.declarers.includes(ctx.teamId);
      return diplomacyLine(t('reportDiplo.warPlanned', { a: team(r.a), b: team(r.b), n: r.effective_turn }), {
        weight: 2, tone: onYou ? 'bad' : 'neutral', details: [t('reportDiplo.declaredBy', { list: r.declarers.map(team).join(isRu() ? ' и ' : ' and ') }),
          t('reportDiplo.warPlannedDetail', { m: r.effective_turn - 1, n: r.effective_turn })],
      });
    }
    case 'WarJoined': {
      // `e.team` went to war with the other side of the relation, for its ally `e.ally`: it defended
      // an ally the enemy attacked (the enemy declared), or answered its ally's call to arms.
      const enemy = e.relation.a === e.team ? e.relation.b : e.relation.a;
      const name = empire;
      const you = ctx.teamId;
      const defended = e.relation.declarers.includes(enemy);
      const alliedNow = (ctx.events ?? []).some((event) => event.type === 'TreatyActivated'
        && event.relation.state === 'Alliance'
        && ((event.relation.a === e.team && event.relation.b === e.ally)
          || (event.relation.b === e.team && event.relation.a === e.ally)));
      if (alliedNow && enemy === you) {
        const joining = name(e.team);
        const subject = pluralPeople(joining) && !/ [&·] /.test(joining) ? (isRu() ? joining : `The ${joining}`) : joining;
        return diplomacyLine(t('reportDiplo.alliedAgainstYou', { subject, ally: name(e.ally) }), {
          weight: 2, tone: 'bad', details: [t('reportDiplo.alliesDefend')],
        });
      }
      const allyW = e.ally === you ? t('reportDiplo.yourWar') : isRu() ? peopleCase(name(e.ally), 'gen') : possessiveOf(name(e.ally));
      const enemyW = enemy === you ? t('reportDiplo.youGen') : genOf(name(enemy));
      const text = defended
        ? (e.team === you ? t('reportDiplo.defended.you', { ally: genOf(name(e.ally)), enemy: enemyW })
          : t('reportDiplo.defended.other', { who: name(e.team), ally: genOf(name(e.ally)), enemy: enemyW }))
        : (e.team === you ? t('reportDiplo.joinedWar.you', { ally: allyW, enemy: enemyW })
          : t('reportDiplo.joinedWar.other', { who: name(e.team), ally: allyW, enemy: enemyW }));
      return diplomacyLine(`${text}${t('reportDiplo.startedTurn', { n: e.relation.effective_turn })}`, {
        weight: 2, tone: enemy === you ? 'bad' : e.ally === you ? 'good' : 'neutral',
        details: [defended ? t('reportDiplo.alliesDefendSoon') : t('reportDiplo.answeredCall')],
      });
    }
    case 'CallToArms': {
      const { ally, target, team } = e.call;
      const callVerb = (n: string) => t(`reportDiplo.callVerb.${pluralName(n) ? 'pl' : 's'}`);
      const targetG = genOf(empire(target));
      const text = team === ctx.teamId ? t('reportDiplo.call.theyCallYou', { ally: empire(ally), verb: callVerb(empire(ally)), target: targetG })
        : ally === ctx.teamId ? t('reportDiplo.call.youCalled', { team: empire(team), target: targetG })
        : t('reportDiplo.call.called', { ally: empire(ally), verb: callVerb(empire(ally)), team: empire(team), target: targetG });
      return diplomacyLine(`${text}${t(team === ctx.teamId ? 'reportDiplo.callTail.you' : 'reportDiplo.callTail.other', { n: e.call.respond_by })}`, {
        weight: team === ctx.teamId ? 2 : 1, ...(team === ctx.teamId ? { openInboxTeam: ally } : {}),
        details: [t('reportDiplo.callRule')],
      });
    }
    case 'CallAnswered': {
      const { ally, target, team } = e.call;
      const who = team === ctx.teamId ? t('reportDiplo.youCap') : empire(team);
      const allyW = ally === ctx.teamId ? (e.joined ? t('reportDiplo.yourWar') : t('reportDiplo.yourCall')) : isRu() ? peopleCase(empire(ally), 'gen') : possessiveOf(empire(ally));
      const text = e.joined ? t('reportDiplo.answered.joined', { who, ally: allyW, target: genOf(empire(target)) })
        : t('reportDiplo.answered.declined', { who, ally: allyW, target: genOf(empire(target)) });
      return diplomacyLine(`${text}${t('reportDiplo.answeredTail', { n: e.effective_turn })}`, {
        weight: 1, tone: e.joined && ally === ctx.teamId ? 'good' : !e.joined && ally === ctx.teamId ? 'bad' : 'neutral',
        ...(e.joined ? {} : { details: [t('reportDiplo.declinedKeep')] }),
      });
    }
    case 'CallLapsed': {
      const { ally, target, team } = e.call;
      const text = team === ctx.teamId ? t('reportDiplo.lapsed.from', { ally: empire(ally), target: genOf(empire(target)) })
        : ally === ctx.teamId ? t('reportDiplo.lapsed.mine', { team: datOf(empire(team)), target: genOf(empire(target)) })
        : t('reportDiplo.lapsed.fromTo', { ally: empire(ally), team: datOf(empire(team)), target: genOf(empire(target)) });
      return diplomacyLine(`${text}: ${rename(e.reason)}`, { weight: 1 });
    }
    case 'PeaceEstablished': {
      const r = e.relation;
      const team = (id: number) => ctx.teamName?.(id) ?? `Team ${id}`;
      return diplomacyLine(t('reportDiplo.peaceLine', { a: team(r.a), b: team(r.b), n: r.effective_turn }), {
        weight: 2, details: [t('reportDiplo.peaceGuarantee', { m: r.guarantee_until - 1, n: r.guarantee_until }),
          t('reportDiplo.peaceBorders')],
      });
    }
    case 'ProposalCreated': return diplomacyLine(`${offerFrom(e.proposal)}${dealGold(e.proposal)}${t(`reportDiplo.answerTail.${ctx.teamId === e.proposal.to ? 'you' : ctx.teamId === e.proposal.from ? 'they' : 'due'}`, { n: e.proposal.respond_by })}`, { weight: 1, details: peaceDetails(e.proposal), ...(ctx.teamId === e.proposal.to ? { openInboxTeam: e.proposal.from } : {}) });
    case 'ProposalAccepted': case 'ProposalRejected': case 'ProposalWithdrawn': case 'ProposalExpired':
      return diplomacyLine(`${offer(e.proposal)} ${t(e.type === 'ProposalRejected' ? 'reportDiplo.proposal.verb.declined' : `reportDiplo.proposal.verb.${e.type.slice(8).toLowerCase()}`)}${e.type === 'ProposalAccepted' && e.proposal.kind === 'Peace' && e.proposal.required_teams?.length ? t('reportDiplo.proposal.endedWar', { war: peaceWar(e.proposal) }) : ''}${t('reportDiplo.proposal.tail', { n: e.effective_turn })}`, { weight: 1, details: e.type === 'ProposalAccepted' ? peaceDetails(e.proposal, true) : [] });
    case 'ProposalInvalidated': return diplomacyLine(t('reportDiplo.proposal.invalidated', { offer: offer(e.proposal), reason: rename(e.reason) }), { weight: 1 });
    case 'OrderSuperseded': {
      const winnerGen = e.decision.winner === ctx.me ? t('reportDiplo.youGen') : genOf(whom(ctx, e.decision.winner));
      return diplomacyLine(t('reportDiplo.superseded', { whose: possessive(ctx, e.decision.player), whom: winnerGen }), {
      weight: 1, players: [e.decision.player, e.decision.winner], details: [
        t('reportDiplo.supersededDetail', { used: e.decision.winner_order.type, dropped: e.decision.order.type }),
      ],
    });
    }
    case 'UnitMoved':
      if (!e.from || !e.to) {
        const action = e.to ? t('reportCombat.enteredSight', { at: at(ctx, e.to), verb: unitVerb(unitName(ctx, e.unit, e.owner), 'enteredSight') })
          : e.from ? t('reportCombat.leftSight', { at: at(ctx, e.from), verb: unitVerb(unitName(ctx, e.unit, e.owner), 'leftSight') })
          : t('reportCombat.movedBeyond', { verb: unitVerb(unitName(ctx, e.unit, e.owner), 'movedBeyond') });
        return line('movement', `${headUnit(ctx, e.unit, e.owner)} ${action}`, { at: e.to ?? e.from, players: [e.owner] });
      }
      return line('movement', movedLine(ctx, e.unit, e.owner, 1, e.to), {
        at: e.to,
        players: [e.owner],
      });
    case 'MoveBlocked':
      // A pursuit whose quarry rode away or took shelter in a city: an orders line, not a block.
      if (/ (rode away|took shelter in a city) before your .+ reached it\.$/.test(e.reason)) {
        return line('orders', rename(e.reason), {
          at: e.at,
          players: [e.owner],
          weight: mine(e.owner) ? 2 : 0,
          tone: toneFor(e.owner, false),
        });
      }
      // Supported defence: a move into your own held city supports it when the city is attacked, and stands by otherwise.
      {
        const supported = e.owner === ctx.me && e.toward ? ctx.ownCityAt?.(e.toward) ?? null : null;
        if (supported && e.reason === CITY_HELD_REASON) {
          return line('combat', t('reportCombat.supported', { unit: headUnit(ctx, e.unit, e.owner), supported, verb: unitVerb(unitName(ctx, e.unit, e.owner), 'supported') }), {
            at: e.at, players: [e.owner], weight: 1,
            details: [t('reportCombat.supportRule')],
          });
        }
        if (supported && (e.reason.startsWith(MOVE_STOPPED_PREFIX) || e.reason.startsWith(FRIEND_BLOCK_PREFIX))) {
          const stopped = e.reason.startsWith(MOVE_STOPPED_PREFIX);
          return line('orders', t('reportCombat.stayedBeside', {
            unit: headUnit(ctx, e.unit, e.owner), supported, verb: unitVerb(unitName(ctx, e.unit, e.owner), 'stayed'),
            orders: stopped ? t('reportCombat.besideOrders') : '',
          }), {
            at: e.at, players: [e.owner], weight: stopped ? 2 : 1, tone: 'neutral',
            details: [stopped ? t('reportCombat.supportOneTurn') : t('reportCombat.supportSecondQuiet')],
          });
        }
      }
      // Core's stop after repeated blocked turns: the unit needs orders, so it is news, not movement.
      if (e.reason.startsWith(MOVE_STOPPED_PREFIX)) {
        // Core gives the blocked tile as map coordinates: name it by the nearest city, or not at all when none is known.
        const why = localReason(rename(e.reason.slice(MOVE_STOPPED_PREFIX.length)).replace(/ at \d+,\d+$/, () => (e.toward && ctx.place?.(e.toward) ? ` ${at(ctx, e.toward)}` : '')));
        return line('orders', t('reportCombat.stoppedNeedsOrders', {
          unit: headUnit(ctx, e.unit, e.owner), why, verb: unitVerb(unitName(ctx, e.unit, e.owner), 'stopped'),
        }), {
          at: e.at,
          players: [e.owner],
          weight: mine(e.owner) ? 2 : 0,
          tone: toneFor(e.owner, false),
        });
      }
      // A move onto a unit of a team at Peace never attacks it: say so plainly, never as hidden movement.
      if (e.reason.startsWith(PEACE_BLOCK_PREFIX) && mine(e.owner)) {
        const isCity = e.reason === PEACE_CITY_REASON;
        const atPeace = e.owner === ctx.me ? t('reportCombat.youreAtPeace') : t('reportCombat.theyreAtPeace');
        const why = isCity
          ? t('reportCombat.atPeaceWithOwner', { peace: atPeace })
          : isRu()
            ? t('reportCombat.thereAtPeace', { unit: localReason(rename(e.reason.slice(PEACE_BLOCK_PREFIX.length))), peace: atPeace })
            : t('reportCombat.thereAtPeace', { unit: rename(e.reason.slice(PEACE_BLOCK_PREFIX.length)), peace: atPeace });
        const kind = ctx.unitKind(e.unit);
        return line('orders', isRu()
          ? t('reportCombat.couldntEnter', { unit: headUnit(ctx, e.unit, e.owner), place: e.toward ? location(ctx, e.toward) : t('reportCombat.thisTile'), why })
          : t('reportCombat.couldntEnter', { unit: unitLabel(ctx, e.unit, e.owner), place: e.toward ? location(ctx, e.toward) : 'the tile', why }), {
          at: e.at, players: [e.owner], weight: 2, tone: 'neutral',
          details: e.owner !== ctx.me ? [] : [kind && !UNIT_STATS[kind].military ? t('reportCombat.giveNewOrder')
            : t('reportCombat.noAttackAtPeace')],
        });
      }
      // Units of teams not at War stepped onto one tile: the stronger moved in, nobody fought.
      if (e.reason.startsWith(OUTMATCHED_PREFIX)) {
        const reason = localReason(rename(e.reason.slice(OUTMATCHED_PREFIX.length))).replace(/([ (])-(\d)/g, '$1−$2');
        return line('orders', isRu()
          ? t('reportCombat.couldntEnter', { unit: headUnit(ctx, e.unit, e.owner), place: e.toward ? location(ctx, e.toward) : t('reportCombat.thisTile'), why: reason })
          : t('reportCombat.couldntEnter', { unit: unitLabel(ctx, e.unit, e.owner), place: e.toward ? location(ctx, e.toward) : 'the tile', why: reason }), {
          at: e.at, players: [e.owner], weight: mine(e.owner) ? 2 : 0, tone: 'neutral',
          details: [mine(e.owner) ? t('reportCombat.outmatchedMine') : t('reportCombat.outmatchedTheirs')],
        });
      }
      // An attack never walks away from its target to go around the enemies in front of it.
      if (e.reason === ENEMIES_IN_THE_WAY) {
        const place = e.toward ? ctx.place?.(e.toward) : null;
        const target = !place ? t('reportCombat.itsTarget') : place.includes(' of ') ? t('reportCombat.targetComma', { place }) : isRu() && nearPlace(place) ? t('reportCombat.targetComma', { place }) : place;
        return line('orders', t('reportCombat.heldEnemies', {
          unit: headUnit(ctx, e.unit, e.owner), target, orders: t('reportCombat.needsOrders'),
        }), {
          at: e.at, players: [e.owner], weight: mine(e.owner) ? 2 : 0, tone: 'neutral',
          ...(mine(e.owner) ? { details: [t('reportCombat.heldRule')] } : {}),
        });
      }
      // A friend held a tile on the route (core `stayed_reason`): name it, from the viewer's side.
      if (e.reason.startsWith(FRIEND_BLOCK_PREFIX) && e.reason.includes(', which ') && mine(e.owner)) {
        return line('orders', t('reportCombat.blockedByFriend', {
          unit: headUnit(ctx, e.unit, e.owner), at: e.at ? at(ctx, e.at) : t('reportCombat.beyondSight'), verb: unitVerb(unitName(ctx, e.unit, e.owner), 'wasBlocked'),
          blocker: localReason(rename(e.reason.slice(FRIEND_BLOCK_PREFIX.length))),
        }), {
          at: e.at, players: [e.owner], weight: 2, tone: toneFor(e.owner, false),
          details: [t('reportCombat.routeRule')],
        });
      }
      // Core's reason is written for the unit's owner ("against your 30"); for anyone else's unit, name the owner.
      const theirs = e.owner !== ctx.me;
      const rawReason = rename(e.reason);
      const reason = localReason(theirs
        ? (isRu() ? rawReason.replace(/ against your /, ` против ${ownerGen(ctx, e.owner)} `) : rawReason.replace(/ against your /, ` against ${possessive(ctx, e.owner)} `))
        : rawReason).replace(/^you /, isRu() ? 'Вы ' : 'You ');
      return line('movement', t('reportCombat.wasBlocked', {
        unit: headUnit(ctx, e.unit, e.owner), at: e.at ? at(ctx, e.at) : t('reportCombat.beyondSight'), verb: unitVerb(unitName(ctx, e.unit, e.owner), 'wasBlocked'),
      }), {
        at: e.at,
        players: [e.owner],
        details: [reason],
        weight: mine(e.owner) ? 1 : 0,
      });
    case 'AttackPursuit': {
      const prey = unitLabel(ctx, e.target, e.target_owner, e.target_kind);
      const own = unitLabel(ctx, e.unit, e.owner).replace(/^Your /, 'your ');
      const where = e.target_at ? ` ${at(ctx, e.target_at)}` : '';
      const base = { at: e.target_at ?? e.at, players: [e.owner, e.target_owner] };
      switch (e.outcome) {
        case 'Followed': return line('orders', `${prey} slipped away; ${own} followed but couldn't reach it this turn. Needs orders.`, {
          ...base, at: e.at, weight: 2, tone: toneFor(e.owner, false), details: [ONE_TURN_ATTACK()],
        });
        case 'OutOfReach': return line('orders', `${cap(own)} couldn't reach ${prey}${where} this turn. Needs orders.`, {
          ...base, at: e.at, weight: 2, details: [ONE_TURN_ATTACK()],
        });
        case 'Attacked': return line('combat', isRu()
          ? t('reportCombat.pursuitAttacked', { prey, own, where, preyVerb: unitVerb(unitName(ctx, e.target, e.target_owner, e.target_kind), 'slippedAway'), ownVerb: unitVerb(unitName(ctx, e.unit, e.owner), 'chasedAttacked') })
          : t('reportCombat.pursuitAttacked', { prey, own, where }), { ...base, weight: 1 });
        case 'LostSight': return line('orders', `${prey} slipped away; ${own} lost sight of it and needs orders`, {
          ...base, at: e.at, weight: 2, tone: toneFor(e.owner, false),
        });
        case 'AwaitingWar': return line('combat', t('reportCombat.awaitingWar', {
          own: isRu() ? own : own.replace(/^your /, 'Your '), prey, where,
        }), { ...base, weight: 1 });
      }
      break;
    }
    case 'CityReinforced': {
      // Reinforcing your own city goes first: the unit was the garrison the enemy's attack met.
      const events = ctx.events ?? [];
      const lost = events.some((x) => x.type === 'UnitDestroyed' && x.unit === e.unit);
      const fell = events.some((x) => x.type === 'CityCaptured' && x.city === e.city);
      const city = ctx.cityName(e.city);
      const unit = headUnit(ctx, e.unit, e.owner, e.unit_kind);
      const name = unitName(ctx, e.unit, e.owner, e.unit_kind);
      const text = fell
        ? t('reportCombat.reinforcedFell', { unit, city, reached: unitVerb(name, 'reached'), became: unitVerb(name, 'became') })
        : lost
          ? t('reportCombat.reinforcedLost', { unit, city, reached: unitVerb(name, 'reached'), became: unitVerb(name, 'became'), destroyed: unitVerb(name, 'wasDestroyed') })
          : t('reportCombat.reinforcedHeld', { unit, city, reached: unitVerb(name, 'reached'), became: unitVerb(name, 'became'), held: unitVerb(name, 'held') });
      return line('combat', text, {
        at: e.at, players: [e.owner], weight: mine(e.owner) ? 2 : 1,
        tone: mine(e.owner) ? (fell || lost ? 'bad' : 'good') : 'neutral',
        details: [t('reportCombat.reinforceRule')],
      });
    }
    case 'Bounce':
      return line('movement', t('reportCombat.bounce', {
        n: cnt(e.units.length, 'reportCombat.units.one', 'reportCombat.units.few', 'reportCombat.units.many'),
        place: location(ctx, e.tile),
      }), {
        at: e.tile,
        details: [t('reportCombat.bounceRule')],
      });
    case 'Battle': return battleLine(e, ctx, mine);
    case 'UnitDestroyed': {
      // Name who did it and from where, from this turn's battle, when the viewer saw it.
      const fight = (ctx.events ?? []).find((x): x is Battle => x.type === 'Battle'
        && ((x.defender.kind === 'Unit' && x.defender.unit === e.unit && x.defender_hp_after <= 0)
          || (x.attacker === e.unit && x.attacker_hp_after <= 0)));
      const killer = fight && (fight.attacker === e.unit ? null : fight);
      const by = !killer ? ''
        : typeof killer.attacker === 'number'
          ? t('reportCombat.killedByUnit', { unit: midUnit(ctx, killer.attacker, killer.attacker_owner), from: battleFrom(killer, mine) })
          : t(killer.attacker_owner === ctx.me ? 'reportCombat.killedByYourCity' : 'reportCombat.killedByCity', {
            city: ctx.cityName(killer.attacker.city),
            owner: isRu() ? ownerGen(ctx, killer.attacker_owner) : possessiveOf(who(ctx, killer.attacker_owner)),
          });
      const other = fight ? (fight.attacker === e.unit ? fight.defender.owner : fight.attacker_owner) : null;
      const baseLabel = unitOf(ctx, e.unit, e.owner, e.unit_kind);
      const subject = e.unit_name
        ? t('reportCombat.namedUnit', { name: e.unit_name, unit: baseLabel.replace(/^Your /, 'your ') })
        : cap(baseLabel);
      // When a battle line precedes this loss, name the battle tile so both lines give the same place (#2153).
      const placeAt = fight ? fight.at : e.at;
      // Your own units lost lead the report under Losses (#2097): never only a line among the fighting.
      return line(mine(e.owner) ? 'losses' : 'combat', t('reportCombat.unitDestroyed', {
        subject, at: at(ctx, placeAt), by, verb: unitVerb(unitName(ctx, e.unit, e.owner, e.unit_kind), 'destroyed'),
      }), {
        at: placeAt,
        from: killer ? (killer.attacker_at ?? null) : null,
        players: [e.owner],
        weight: mine(e.owner) ? 2 : 1,
        tone: mine(e.owner) ? 'bad' : other !== null && mine(other) ? 'good' : 'neutral',
        ...(e.unit_name ? { literalPrefix: e.unit_name } : {}),
      });
    }
    case 'UnitAwakened':
      return line('orders', `${unitLabel(ctx, e.unit, e.owner, e.unit_kind)} woke: enemy military in sight within movement range. Needs orders.`, {
        at: e.at, players: [e.owner], weight: 2, tone: 'neutral',
      });
    case 'UnitHealed':
      return line('orders', `${unitLabel(ctx, e.unit, e.owner, e.unit_kind)} healed to full. Needs orders.`, {
        at: e.at, players: [e.owner], weight: 1, tone: 'good', icon: 'mark-heal',
      });
    case 'HealStopped':
      return line('orders', `${unitLabel(ctx, e.unit, e.owner, e.unit_kind)} stopped healing: closed foreign territory. Needs orders.`, {
        at: e.at, players: [e.owner], weight: 2, tone: 'neutral',
      });
    case 'AutomationStopped':
      return line('orders', `${unitLabel(ctx, e.unit, e.owner)} stopped auto-explore: ${STOP_REASON[e.reason]}. Needs orders.`, {
        at: e.at, players: [e.owner], weight: 2, tone: 'neutral',
      });
    case 'CampaignEnded': {
      const units = (n: number) => `${n} unit${n === 1 ? '' : 's'}`;
      const end = {
        Taken: `Campaign of ${e.city_name}: the city has fallen after ${e.turns} turn${e.turns === 1 ? '' : 's'}, ${e.lost ? `${units(e.lost)} lost` : 'no units lost'}. The army awaits orders.`,
        Lost: `Campaign of ${e.city_name} ended: the city no longer stands. The army awaits orders.`,
        Peace: `Campaign of ${e.city_name} ended: you are at Peace with its owner. The army awaits orders.`,
        Defeated: `Campaign of ${e.city_name} failed: all ${units(e.lost)} fell.`,
        CalledOff: `Campaign of ${e.city_name} called off. The army awaits orders.`,
      }[e.reason];
      return line('orders', end, {
        players: [e.owner], weight: 2,
        tone: e.reason === 'Taken' ? toneFor(e.owner) : e.reason === 'Defeated' ? toneFor(e.owner, false) : 'neutral', icon: 'mark-campaign',
      });
    }
    case 'CampaignStalled':
      // An ally reads this line too: the campaign is its owner's.
      return line('orders', `${e.owner === ctx.me ? 'Your' : possessiveOf(who(ctx, e.owner))} campaign on ${e.city_name} has stalled: no damage to the city for ${turnsWord(CAMPAIGN_STALL_TURNS)}.${e.owner === ctx.me ? ' Send more units, bring Siege, or give orders yourself.' : ''}`, {
        players: [e.owner], weight: 2, tone: toneFor(e.owner, false), icon: 'mark-campaign',
      });
    case 'UnitDisbanded': {
      // The reason is the news: never hide it behind the expander (F10). The treasury reason is engine English ("Treasury ran dry, N Gold short of upkeep").
      const label = unitLabel(ctx, e.unit, e.owner);
      const upkeep = /^Treasury ran dry, (\d+) Gold short of upkeep$/.exec(e.reason);
      const reason = upkeep ? t('reportCity.disbandedUpkeep', { n: upkeep[1], gold: t('ui.game.words.gold') })
        : e.reason === 'Disbanded by order' ? t('reportCity.byOrder') : e.reason;
      return line('orders', isRu()
        ? `${label} ${t(`reportCity.disbanded.${formOf(unitName(ctx, e.unit, e.owner))}`, { reason })}`
        : `${label} was disbanded${e.reason === 'Disbanded by order' ? '' : `: ${e.reason}`}`, {
        players: [e.owner],
        tone: toneFor(e.owner, false),
      });
    }
    case 'SettlerCaptured':
      if (isBarbarian(e.from)) {
        return line('combat', t('reportCombat.freedSettler', { who: head(actorVerb(ctx, e.to, 'freed')), settler: UNIT_NAME.Settler, at: at(ctx, e.at) }), {
          at: e.at, players: [e.to], weight: 2, tone: toneFor(e.to),
        });
      }
      return line('combat', t('reportCombat.capturedSettler', {
        who: head(actorVerb(ctx, e.to, 'captured')), settler: UNIT_NAME.Settler, at: at(ctx, e.at),
        owner: e.from === ctx.me ? t('reportCombat.your') : ownerGen(ctx, e.from),
      }), {
        at: e.at,
        players: [e.from, e.to],
        weight: 2,
        tone: mine(e.to) ? 'good' : mine(e.from) ? 'bad' : 'neutral',
      });
    case 'CityFounded':
      return line('cities', `${cityActor(ctx, e.owner, 'founded')} ${e.name}`, {
        at: e.at,
        players: [e.owner],
        weight: mine(e.owner) ? 2 : 1,
        tone: toneFor(e.owner),
      });
    case 'FlowerWars':
      return line('cities', `Flower Wars: ${ctx.cityName(e.city)} gains 1 population (now ${e.population})`, { at: ctx.cityPos(e.city), players: [e.owner], weight: 1, tone: toneFor(e.owner) });
    case 'CityGrew': {
      // Name what the new population unlocks (e.g. the Settler at 2), so growth is never a surprise.
      const unlocked = mine(e.owner) ? ctx.growthUnlocks?.(e.city, e.population) : null;
      return line('cities', t('reportCity.grew', {
        city: ctx.cityName(e.city), population: e.population,
        unlocks: unlocked ? t('reportCity.grewUnlocks', { what: unlocked }) : '',
      }), {
        at: ctx.cityPos(e.city),
        players: [e.owner],
        weight: unlocked ? 2 : 0,
        tone: toneFor(e.owner),
      });
    }
    case 'CityStarved':
      return line('cities', t('reportCity.starved', { city: ctx.cityName(e.city), population: e.population }), {
        at: ctx.cityPos(e.city),
        players: [e.owner],
        weight: 1,
        tone: toneFor(e.owner, false),
      });
    case 'CityCaptured': {
      // A combined assault that broke the city and its garrison in one stage is one line.
      const assault = combinedAssaults(ctx.events ?? []).get(assaultKey({ kind: 'City', city: e.city, owner: e.from }));
      const garrisonLost = (ctx.events ?? []).some((x) => x.type === 'UnitDestroyed' && x.owner === e.from
        && hexEq(x.at, ctx.cityPos(e.city)));
      const bounty = e.bounty ? t('reportCombat.seizedGold', { n: e.bounty, gold: t('ui.game.words.gold') }) : '';
      // A city coming home to its founder keeps all its population (core `battle.rs::capture_city`).
      const home = ctx.cityFounder?.(e.city) === e.to;
      const homeText = home ? t('reportCombat.cameHome') : '';
      const text = assault
        ? t('reportCombat.cityAssault', {
          city: ctx.cityName(e.city), force: assaultForce(ctx, assault),
          end: garrisonLost ? t('reportCombat.garrisonDestroyed') : t('reportCombat.cityTaken'), bounty, home: homeText, split: counterSplit(assault),
        })
        : home
          ? t('reportCombat.cityRetaken', { who: head(actorVerb(ctx, e.to, 'retook')), city: ctx.cityName(e.city), from: ownerBare(ctx, e.from), bounty })
          : t('reportCombat.cityCaptured', { who: head(actorVerb(ctx, e.to, 'captured')), city: ctx.cityName(e.city), from: ownerBare(ctx, e.from), bounty });
      return line(mine(e.from) && !mine(e.to) ? 'losses' : 'combat', text, {
        at: ctx.cityPos(e.city),
        players: [e.from, e.to],
        weight: 2,
        tone: mine(e.to) ? 'good' : mine(e.from) ? 'bad' : 'neutral',
        details: [
          ...(assault ?? []).map((b) => t('reportCombat.assaultDealt', { unit: unitOf(ctx, b.attacker as number, b.attacker_owner), dealt: b.damage_to_defender, took: b.damage_to_attacker })),
          home ? t('reportCombat.resists', { n: cnt(CAPTURE_RESISTANCE_TURNS, 'reportCombat.turns.one', 'reportCombat.turns.few', 'reportCombat.turns.many') })
            : t('reportCombat.capturedCityRule', { n: cnt(CAPTURE_RESISTANCE_TURNS, 'reportCombat.turns.one', 'reportCombat.turns.few', 'reportCombat.turns.many') }),
        ],
      });
    }
    case 'WallsBreached': {
      const by = e.by ?? null;
      const city = ctx.cityName(e.city);
      const walls = t('names.building.Walls');
      const text = mine(e.owner)
        ? t('reportCombat.wallsFellYours', { city, walls })
        : by != null && mine(by)
          ? t('reportCombat.wallsBroke', { city, walls })
          : t('reportCombat.wallsFell', { city, walls });
      return line('combat', text, {
        at: ctx.cityPos(e.city), players: by != null ? [e.owner, by] : [e.owner], weight: 2,
        tone: mine(e.owner) ? 'bad' : by != null && mine(by) ? 'good' : 'neutral',
        details: [t('reportCombat.brokenWallsRule')],
      });
    }
    case 'AthensCityCaptured':
      return line('science', mine(e.to)
        ? `Captured ${ctx.cityName(e.city)} from Athens: you gain one free technology. Choose it.`
        : `${who(ctx, e.to)} captured ${ctx.cityName(e.city)} from Athens: one free technology`, {
        at: ctx.cityPos(e.city), players: [e.from, e.to], weight: 2,
        tone: mine(e.to) ? 'good' : mine(e.from) ? 'bad' : 'neutral',
        details: ['The captor chooses any technology whose prerequisites it has met. Each empire can earn this reward once per city.'],
      });
    case 'SpartaConquest':
      return line('combat', t('reportCombat.spartanConquest', { city: ctx.cityName(e.city) }), {
        at: ctx.cityPos(e.city), players: [e.player], weight: 2, tone: toneFor(e.player),
        details: [t('reportCombat.spartanHealed', { n: cnt(e.units_healed, 'reportCombat.wounded.one', 'reportCombat.wounded.few', 'reportCombat.wounded.many') })],
      });
    case 'BuildingDismantled': {
      // Core's only dismantling reason is the capture plunder ("experimental capture plunder: +N Gold to captor").
      const plunder = /^experimental capture plunder: \+(\d+) Gold to captor$/.exec(e.reason);
      return line('cities', t('reportCity.dismantled', {
        building: itemName({ kind: 'Building', building: e.building }, ctx.playerFaction?.(e.owner)),
        city: ctx.cityName(e.city),
        reason: plunder ? t('reportCity.dismantledPlunder', { n: plunder[1], gold: t('ui.game.words.gold') }) : e.reason,
      }), {
        at: ctx.cityPos(e.city),
        players: [e.owner],
        weight: 1,
        tone: toneFor(e.owner, false),
      });
    }
    case 'CityBought': case 'CapitalFell':
      return buyCityLine(e, ctx, mine);
    case 'ItemBought':
      return line('economy', t('reportCity.itemBought', {
        city: ctx.cityName(e.city), what: builtName(e.item, ctx, e.city, ctx.playerFaction?.(e.owner)),
        gold: e.gold, goldWord: t('ui.game.words.gold'),
      }), {
        at: ctx.cityPos(e.city),
        players: [e.owner],
      });
    case 'ProductionCompleted':
      return line('cities', completedText(e.item, ctx, e.city, ctx.playerFaction?.(e.owner)), {
        at: ctx.cityPos(e.city),
        players: [e.owner],
        // An aircraft never stands on the map: the report says what it does (the Air wing in the city holds it).
        ...(e.item.kind === 'Unit' && mine(e.owner) && isAircraft(e.item.unit) ? { details: [readyNotice(e.item.unit, ctx.cityName(e.city)).effect] } : {}),
        weight: mine(e.owner) ? 1 : 0,
        tone: toneFor(e.owner),
      });
    case 'MegaprojectStarted':
      const megaWho = who(ctx, e.owner);
      return line('victory', t('reportDiplo.megaproject', { who: megaWho, verb: t(`reportDiplo.megaVerb.${e.owner === ctx.me ? 'you' : pluralName(megaWho) ? 'pl' : 's'}`), what: theName(itemName({ kind: 'Building', building: e.building }, ctx.playerFaction?.(e.owner))), city: ctx.cityName(e.city) }), {
        at: ctx.cityPos(e.city),
        players: [e.owner],
        weight: 2,
        details: [t('reportDiplo.megaprojectRule')],
      });
    case 'WonderRaceLost':
      // One wording with the city's decision and the moment card (`wonderRace.ts`).
      return line('cities', wonderLostLine(who(ctx, e.winner), e.building, ctx.cityName(e.city), e.production, e.gold, e.active ?? true), {
        players: [e.owner], at: ctx.cityPos(e.city), weight: 2, tone: mine(e.owner) ? 'bad' : 'good',
      });
    case 'TechResearched':
      // Your own tech names what it unlocked (as growth does) and reopens its unlock card from the report.
      return line('science', `${who(ctx, e.player)} researched ${TECH_NAME[e.tech]}${e.player === ctx.me && ctx.techUnlocks?.(e.tech).length ? ` · unlocks ${ctx.techUnlocks(e.tech).join(', ')}` : ''}`, {
        players: [e.player],
        ...(e.player === ctx.me ? { reopenTech: e.tech } : {}),
        weight: mine(e.player) ? 1 : 0,
        tone: toneFor(e.player),
      });
    case 'ResearchQueueAdvanced':
      return line('science', e.next ? (e.player === ctx.me ? `Next research: ${TECH_NAME[e.next]}` : `${who(ctx, e.player)}: next research is ${TECH_NAME[e.next]}`) : `${mine(e.player) ? '' : `${who(ctx, e.player)}: `}Research queue finished: choose next`, {
        players: [e.player],
        weight: mine(e.player) && !e.next ? 2 : 0,
      });
    case 'AircraftRebased':
      return line('orders', `${mine(e.owner) ? 'Your' : `${possessive(ctx, e.owner)}`} ${UNIT_NAME[e.kind]} rebased from ${ctx.cityName(e.from)} to ${ctx.cityName(e.to)}`, { players: [e.owner] });
    case 'TileBought':
      return line('economy', t('reportCity.tileBought', {
        city: mine(e.owner) ? ctx.cityName(e.city)
          : isRu() ? t('reportCity.otherCity', { owner: cityGen(ctx, e.owner), city: ctx.cityName(e.city) })
            : `${possessive(ctx, e.owner)} city ${ctx.cityName(e.city)}`,
        gold: e.gold, goldWord: t('ui.game.words.gold'),
      }), {
        at: e.tile,
        players: [e.owner],
      });
    case 'CityLooted': {
      const lost = [
        ...(e.gold > 0 ? [t('reportCombat.lostGold', { n: e.gold, gold: t('ui.game.words.gold') })] : []),
        ...(e.population_lost > 0 ? [t('reportCombat.lostPopulation', { n: cnt(e.population_lost, 'reportCombat.residents.one', 'reportCombat.residents.few', 'reportCombat.residents.many') })] : []),
      ];
      return line('combat', t('reportCombat.cityLooted', {
        whose: theirCity(ctx, e.owner, ctx.cityName(e.city)), lost: lost.length ? t('reportCombat.colonList', { list: lost.join(', ') }) : '',
      }), {
        at: e.at, players: [e.owner], weight: mine(e.owner) ? 2 : 1,
        tone: mine(e.owner) ? 'bad' : 'neutral',
        details: [t('reportCombat.lootRespite', { city: ctx.cityName(e.city), n: cnt(RULES.barbarians.lootRespite, 'reportCombat.turns.one', 'reportCombat.turns.few', 'reportCombat.turns.many') })],
      });
    }
    case 'TilePillaged': {
      const imp = improvementName(e.improvement, undefined);
      const gain = e.healed > 0 ? t('reportCombat.gainHealth', { n: e.healed })
        : e.gold > 0 ? t('reportCombat.gainGold', { n: e.gold, gold: t('ui.game.words.gold') })
        : e.food ? t('reportCombat.gainFood', { n: e.food.food, food: t('ui.city.yields.food'), city: e.food.city != null ? t('reportCombat.inCity', { city: ctx.cityName(e.food.city) }) : '' }) : '';
      const place = e.city !== null ? t('reportCombat.nearCity', { city: ctx.cityName(e.city) }) : ` ${at(ctx, e.at)}`;
      const whoOwner = mine(e.owner) ? (isRu() ? t('reportCombat.ofYours') : t('reportCombat.your')) : ownerGen(ctx, e.owner);
      return line('combat', t('reportCombat.pillaged', {
        unit: headUnit(ctx, e.unit, e.raider, e.unit_kind), owner: whoOwner, imp, place, gain, verb: unitVerb(unitName(ctx, e.unit, e.raider, e.unit_kind), 'pillaged'),
      }), {
        at: e.at,
        players: [e.raider, e.owner],
        tone: mine(e.raider) ? 'good' : mine(e.owner) ? 'bad' : 'neutral',
        weight: mine(e.owner) ? 2 : 1,
      });
    }
    case 'TileClaimed': {
      const tile = ctx.claimedTile?.(e.tile, e.owner);
      return line('cities', tile ? `${ctx.cityName(e.city)} claimed ${/^[AEIOU]/.test(tile.terrain) ? 'an' : 'a'} ${tile.terrain} tile${tile.yields ? ` (${tile.yields})` : ''}` : `${ctx.cityName(e.city)} claimed a tile ${at(ctx, e.tile)}`, {
        at: e.tile,
        players: [e.owner],
        tone: toneFor(e.owner),
      });
    }
    case 'TileBuyLost':
      return line('economy', `${possessive(ctx, e.owner)} tile purchase near ${ctx.cityName(e.city)} failed: ${tileBuyLostReason(e.winner === ctx.me ? 'you' : who(ctx, e.winner), e.rule)}.`, {
        at: e.tile,
        players: [e.owner],
        details: e.owner === ctx.me ? [TILE_BUY_LOST_NEXT] : [],
        weight: e.owner === ctx.me ? 2 : 0,
        tone: toneFor(e.owner, false),
      });
    case 'TileReleased':
      return line('cities', `${ctx.cityName(e.city)} gave up a tile${e.tile ? ` ${at(ctx, e.tile)}` : ''} as its population fell`, {
        at: e.tile,
        players: [e.owner],
        tone: toneFor(e.owner, false),
      });
    case 'TilesReassigned':
      return line('cities', `${ctx.cityName(e.to)} took over ${e.tiles.length} ${e.tiles.length === 1 ? 'tile' : 'tiles'} from ${ctx.cityName(e.from)} so it can work ${e.tiles.length === 1 ? 'it' : 'them'}`, {
        at: e.tiles[0] ?? null,
        players: [e.owner],
        tone: toneFor(e.owner),
      });
    case 'RuinExplored': {
      const reward = ruinText(e.reward, ctx.cityName, ctx.playerFaction?.(e.owner));
      return line('discoveries', `${unitLabel(ctx, e.unit, e.owner)} explored an ancient ruin: ${reward.effect}`, {
        details: reward.details,
        at: e.at,
        players: [e.owner],
        weight: reward.tier === 'major' ? 2 : 1,
        tone: toneFor(e.owner),
      });
    }
    case 'WonderDiscovered':
      return line('discoveries', `${who(ctx, e.owner)} discovered ${WONDER_INFO[e.wonder].name}: +${e.gold || e.science} ${e.gold ? 'Gold' : 'Science'}`, {
        at: e.at, players: [e.owner], weight: 2, tone: toneFor(e.owner),
        details: [wonderBonusSentence(e.wonder)],
      });
    case 'CapitalTaken':
      const captor = who(ctx, e.captor);
      return line('victory', t('reportDiplo.capitalTaken', { who: captor, verb: t(`reportDiplo.capVerb.${e.captor === ctx.me ? 'you' : pluralName(captor) ? 'pl' : 's'}`), city: e.name }), {
        at: ctx.cityPos(e.capital), players: [e.captor], weight: 2, tone: toneFor(e.captor),
      });
    case 'GoldGiven': {
      // Deals: a payment follows the accepted offer it pays for ("… 40 Gold for Peace").
      const before = ctx.events?.[ctx.events.indexOf(e) - 1];
      const deal = before?.type === 'ProposalAccepted' && before.proposal.gold ? t('reportDiplo.dealFor', { what: treatyNoun(before.proposal.kind) }) : '';
      return line('economy', (e.from === ctx.me
        ? t('reportDiplo.goldGiven.mine', { to: withThe(who(ctx, e.to)), n: e.amount })
        : e.to === ctx.me ? t('reportDiplo.goldGiven.toYou', { from: cap(withThe(who(ctx, e.from))), n: e.amount })
          : t('reportDiplo.goldGiven.other', { from: cap(withThe(who(ctx, e.from))), to: withThe(who(ctx, e.to)), n: e.amount })) + deal, {
        players: [e.from, e.to], weight: 2, tone: e.to === ctx.me ? 'good' : 'neutral',
      });
    }
    case 'CapitalLost':
      const holder = who(ctx, e.player);
      return line('victory', t('reportDiplo.capitalLost', { who: holder, verb: t(`reportDiplo.holdVerb.${e.player === ctx.me ? 'you' : pluralName(holder) ? 'pl' : 's'}`), city: e.name }), {
        at: ctx.cityPos(e.capital), players: [e.player], weight: 2, tone: e.player === ctx.me ? 'bad' : 'neutral',
      });
    case 'EraEntered': {
      // Public, 1-based era (2 Classical .. 9 Future), sent the turn the previous era's last technology landed: every
      // player sees it, the first empire into an era is a notable line for all; the Age it begins has its own line (`AgeBegan`).
      const named = ctx.eraName?.(e.era);
      const era = named ?? eraName(e.era - 1);
      const form = subjectForm(ctx, e.player);
      const text = t('reportCity.entered', {
        who: e.player === ctx.me ? t('reportCombat.you') : peopleName(who(ctx, e.player)),
        verb: t(`reportCity.enter.${form}`),
        first: e.first ? t(`reportCity.first.${form}`) : '',
        era,
      });
      return line(named ? 'victory' : 'science', text, {
        players: [e.player],
        weight: e.first || mine(e.player) ? 2 : 1,
        tone: toneFor(e.player),
        details: e.first ? [t('reportCity.enteredFirst', {
          who: e.player === ctx.me ? t('reportCombat.you') : peopleName(who(ctx, e.player)),
          is: e.player === ctx.me ? 'are' : isOrAre(who(ctx, e.player)),
          era,
        })] : [],
        ...(e.player === ctx.me ? { reopenEra: { era: e.era, first: e.first } } : {}),
      });
    }
    case 'AgeBegan': {
      // World Ages: the engine's one announcement of an Age. It names no player, so every report filter shows it. It stands in for the first empire's `EraEntered` line (`formatEvents`).
      const era = ctx.eraName?.(e.era) ?? eraName(e.era - 1);
      const mineFirst = e.first === ctx.me;
      return line('victory', `The ${ageName(era)} began: ${mineFirst ? 'You' : who(ctx, e.first)} entered the ${era} era first. Its card is open to every empire.`, {
        players: [], weight: 2, tone: toneFor(e.first), openLedger: true,
        // Every player can see the Age's score check again (the opener its own era-up first).
        reopenEra: { era: e.era, first: mineFirst, age: e.first },
      });
    }
    case 'EraObjectiveScored': {
      const name = ctx.eraName?.(e.era);
      const card = ctx.ageCard?.(e.era, e.slot);
      // Every payment is public: the line says what the empire gave up ("Paid 320 Gold"), in the viewer's words for its own.
      const said = e.how ? (e.player === ctx.me ? e.how.replace(/\bits\b/g, 'your') : e.how) : '';
      const how = said ? ` (${said.charAt(0).toLowerCase()}${said.slice(1)})` : '';
      const scorer = who(ctx, e.player);
      return line('victory', t('reportDiplo.objectiveScored', {
        who: scorer, verb: t(`reportDiplo.scoreVerb.${e.player === ctx.me ? 'you' : pluralName(scorer) ? 'pl' : 's'}`),
        age: name ? t('reportDiplo.ageThe', { age: ageName(name) }) : t('reportDiplo.ageN', { n: e.era }),
        card: card ? cardName(e.objective) : e.objective, vp: e.vp ?? 1, how,
      }), {
        players: [e.player], weight: 2, tone: toneFor(e.player),
      });
    }
    case 'TreatiseBegun': {
      const name = ctx.eraName?.(e.era);
      const own = e.player === ctx.me;
      const writer = who(ctx, e.player);
      return line('victory', t('reportDiplo.treatise', {
        who: writer, verb: t(`reportDiplo.treVerb.${e.player === ctx.me ? 'you' : pluralName(writer) ? 'pl' : 's'}`),
        age: name ? t('reportDiplo.ageThe', { age: ageName(name) }) : t('reportDiplo.ageN', { n: e.era }),
        paid: e.paid, price: e.price, whose: t(own ? 'reportDiplo.whose.you' : 'reportDiplo.whose.it'),
      }), {
        players: [e.player], weight: 1, tone: 'neutral',
      });
    }
    case 'TributeBegun': {
      const name = ctx.eraName?.(e.era);
      const own = e.player === ctx.me;
      const payer = who(ctx, e.player);
      return line('victory', t('reportDiplo.tribute', {
        who: payer, verb: t(`reportDiplo.triVerb.${e.player === ctx.me ? 'you' : pluralName(payer) ? 'pl' : 's'}`),
        age: name ? t('reportDiplo.ageThe', { age: ageName(name) }) : t('reportDiplo.ageN', { n: e.era }),
        price: e.price, food: t('ui.city.yields.food'), whose: t(own ? 'reportDiplo.whose.you' : 'reportDiplo.whose.it'),
      }), {
        players: [e.player], weight: 1, tone: 'neutral',
      });
    }
    case 'LevyEnded':
      return line('victory', e.player === ctx.me ? t('reportDiplo.levyEnded.mine') : t('reportDiplo.levyEnded.other', { whose: possessive(ctx, e.player) }), {
        players: [e.player], weight: 1, tone: toneFor(e.player),
      });
    case 'GreatWorkCompleted':
      const gwHolder = who(ctx, e.player);
      const gwVerb = e.again ? t(`reportDiplo.gwRetook.${e.player === ctx.me ? 'you' : pluralName(gwHolder) ? 'pl' : 's'}`)
        : t(`reportDiplo.holdVerb2.${e.player === ctx.me ? 'you' : pluralName(gwHolder) ? 'pl' : 's'}`);
      return line('victory', t('reportDiplo.gw.gained', { who: gwHolder, verb: gwVerb, what: theName(BUILDING_NAME[e.building]), vp: e.vp }), {
        players: [e.player], weight: 2, tone: toneFor(e.player),
      });
    case 'GreatWorkLost':
      return line('victory', t('reportDiplo.gw.lost', { who: who(ctx, e.player), what: theName(BUILDING_NAME[e.building]), vp: e.vp }), {
        players: [e.player], weight: 2, tone: mine(e.player) ? 'bad' : 'good',
      });
    case 'FactionGoalCompleted':
      if (goalCityKindOf(e.faction)) return goalCityGoalLine(e, ctx);
      if (e.faction === 'Byzantium') return wallsGoalLine(e, ctx);
      if (e.faction === 'Mongols') return hallGoalLine(e, ctx);
      if (e.faction === 'India') {
        const captured = ctx.events?.find((x): x is Extract<Event, { type: 'CityCaptured' }> => x.type === 'CityCaptured' && x.to === e.player);
        const built = ctx.events?.find((x): x is Extract<Event, { type: 'ProductionCompleted' }> => x.type === 'ProductionCompleted' && x.owner === e.player && x.item.kind === 'Building' && x.item.building === 'ImperialDiwan');
        const city = captured?.city ?? built?.city;
        const place = city === undefined ? '' : t('reportCity.inCity', { name: ctx.cityName(city) });
        return line('victory', t('reportCity.indiaDone', {
          who: e.player === ctx.me ? t('reportCombat.you') : peopleName(who(ctx, e.player)),
          verb: t(`reportCity.verb.${captured ? 'took' : 'built'}.${subjectForm(ctx, e.player)}`),
          diwan: BUILDING_NAME.ImperialDiwan, place, vp: e.vp,
        }), {
          players: [e.player], weight: 2, tone: toneFor(e.player), icon: 'building-imperialdiwan',
        });
      }
      return line('victory', t('reportCity.goalDone', {
        who: e.player === ctx.me ? t('reportCombat.you') : peopleName(who(ctx, e.player)),
        verb: t(`reportCity.verb.${e.again ? 'regained' : 'completed'}.${subjectForm(ctx, e.player)}`),
        goal: goalDisplayName(e.faction), vp: e.vp,
      }), {
        players: [e.player],
        weight: 2,
        tone: toneFor(e.player),
      });
    case 'FactionGoalLost':
      if (goalCityKindOf(e.faction)) return goalCityGoalLine(e, ctx);
      if (e.faction === 'Byzantium') return wallsGoalLine(e, ctx);
      if (e.faction === 'Mongols') return hallGoalLine(e, ctx);
      if (e.faction === 'India') return line('victory', t('reportCity.indiaLost', {
        who: e.player === ctx.me ? t('reportCombat.you') : peopleName(who(ctx, e.player)),
        verb: t(`reportCity.verb.lost.${subjectForm(ctx, e.player)}`), diwan: BUILDING_NAME.ImperialDiwan, vp: e.vp,
      }), {
        players: [e.player], weight: 2, tone: mine(e.player) ? 'bad' : 'good', icon: 'building-imperialdiwan',
      });
      if (e.faction === 'Celts') {
        return line('victory', t('reportCity.celtsLost', {
          who: e.player === ctx.me ? t('reportCombat.you') : peopleName(who(ctx, e.player)),
          verb: t(`reportCity.verb.lost.${subjectForm(ctx, e.player)}`),
          goal: goalDisplayName('Celts'), vp: e.vp,
          again: mine(e.player) ? t('reportCity.celtsAgain') : '',
        }), {
          players: [e.player],
          weight: 2,
          tone: mine(e.player) ? 'bad' : 'good',
        });
      }
      // Say what brings the VP back: "until you hold 5,000 Gold again".
      const meFlag = e.player === ctx.me;
      const regains = isRu()
        ? (e.faction === 'Switzerland' || e.faction === 'Germany' || e.faction === 'Inca'
          ? t(`reportCity.regain.${e.faction}.${meFlag ? 'you' : 'they'}`, { n: formatNumber(factionGoalTarget(e.faction)) })
          : t('reportCity.regain.fallback'))
        : (e.faction === 'Switzerland' ? `hold ${formatNumber(factionGoalTarget('Switzerland'))} Gold again`
          : e.faction === 'Germany' ? `have a Ruhr Foundry in every city again (at least ${factionGoalTarget('Germany')} cities)`
          : e.faction === 'Inca' ? `make at least ${factionGoalTarget('Inca')} surplus Food a turn again` : undefined);
      const until = regains ?? t('reportCity.regain.fallback');
      return line('victory', isRu()
        ? t('reportCity.goalLost', {
          who: meFlag ? t('reportCombat.you') : peopleName(who(ctx, e.player)),
          verb: t(`reportCity.verb.lost.${subjectForm(ctx, e.player)}`),
          goal: goalDisplayName(e.faction), vp: e.vp, until,
        })
        : t('reportDiplo.goalLostEn', { who: who(ctx, e.player), goal: FACTION_GOAL[e.faction].name, vp: e.vp, until: regains ? `${e.player === ctx.me ? 'you' : 'they'} ${regains}` : t('reportDiplo.regainHold') }), {
        players: [e.player],
        weight: 2,
        // A rival losing its goal is good for you; your own loss is bad.
        tone: mine(e.player) ? 'bad' : 'good',
      });
    case 'SwarmUnleashed': {
      const lost = e.cities.reduce((n, c) => n + c.lost, 0), tiles = e.cities.reduce((n, c) => n + c.tiles, 0);
      const cities = e.cities.map((c) => `${ctx.cityName(c.city)} −${c.lost}`).join(', ');
      const kindler = who(ctx, e.player);
      return line('victory', t('reportDiplo.swarm.main', {
        who: kindler, verb: t(`reportDiplo.kindledVerb.${e.player === ctx.me ? 'you' : pluralName(kindler) ? 'pl' : 's'}`),
        lost, n: e.cities.length, cityWord: isRu() ? pluralWord(e.cities.length, 'городе', 'городах') : pluralWord(e.cities.length, 'city', 'cities'),
        m: tiles, tileWord: isRu() ? pluralWord(tiles, 'клетке', 'клетках') : pluralWord(tiles, 'tile', 'tiles'),
        tail: mine(e.player) ? t('reportDiplo.swarm.kept') : t('reportDiplo.swarm.thin'),
      }), {
        players: [e.player],
        weight: 2,
        tone: mine(e.player) ? 'good' : 'neutral',
        details: [cities],
      });
    }
    case 'ScorchedEarth': {
      const burner = who(ctx, e.player);
      const strat = e.strategic_destroyed > 0 ? t('reportDiplo.scorched.strat', {
        m: e.strategic_destroyed,
        bonusWord: isRu() ? pluralWord(e.strategic_destroyed, 'бонуса', 'бонусов') : pluralWord(e.strategic_destroyed, 'bonus', 'bonuses'),
      }) : '';
      return line('victory', t('reportDiplo.scorched.main', {
        who: burner, verb: t(`reportDiplo.enactedVerb.${e.player === ctx.me ? 'you' : pluralName(burner) ? 'pl' : 's'}`),
        n: e.improvements_destroyed,
        impWord: isRu() ? pluralWord(e.improvements_destroyed, 'улучшение', 'улучшений', 'улучшения') : pluralWord(e.improvements_destroyed, 'improvement', 'improvements'),
        strat, tail: mine(e.player) ? t('reportDiplo.swarm.kept') : t('reportDiplo.scorched.thin'),
      }), {
        players: [e.player],
        weight: 2,
        tone: mine(e.player) ? 'good' : 'neutral',
      });
    }
    case 'TombStarted': {
      const left = Math.max(0, RULES.tombTurns - e.turns);
      return line('victory', e.player === ctx.me
        ? t('reportDiplo.tomb.mine', { when: t(e.turns > 0 ? 'reportDiplo.tomb.resumed' : 'reportDiplo.tomb.began'), turns: turnsWord(left) })
        : t('reportDiplo.tomb.other', { who: who(ctx, e.player), turns: turnsWord(left) }), {
        players: [e.player], weight: 2, tone: 'neutral', icon: 'goal-royal-tomb',
      });
    }
    case 'TombPaused':
      return line('victory', e.player === ctx.me
        ? t('reportDiplo.tomb.pausedMine', { n: e.turns, m: RULES.tombTurns })
        : t('reportDiplo.tomb.pausedOther', { who: who(ctx, e.player), n: e.turns, m: RULES.tombTurns }), {
        players: [e.player], weight: 2, tone: 'neutral', icon: 'goal-royal-tomb',
      });
    case 'TombRaised':
      // The goal's own line (`FactionGoalCompleted`) names the city and the points; this one stands alone only without it.
      return line('victory', e.player === ctx.me ? t('reportDiplo.tomb.raisedMine', { city: e.name }) : t('reportDiplo.tomb.raisedOther', { whose: isRu() ? peopleCase(who(ctx, e.player), 'gen') : possessiveOf(who(ctx, e.player)), city: e.name }), {
        at: e.at, players: [e.player], weight: 2, tone: mine(e.player) ? 'good' : 'neutral', icon: 'goal-royal-tomb',
      });
    case 'SakokuClosed': {
      const turns = sakokuTarget();
      return line('victory', mine(e.player)
        ? t('reportDiplo.sakoku.closedMine', { turns })
        : t('reportDiplo.sakoku.closedOther', { who: who(ctx, e.player), turns }), {
        players: [e.player],
        weight: 2,
        tone: 'neutral',
      });
    }
    case 'SakokuReopened':
      return line('victory', mine(e.player)
        ? t('reportDiplo.sakoku.reopenedMine', { turns: turnsWord(e.turns) })
        : t('reportDiplo.sakoku.reopenedOther', { who: who(ctx, e.player), turns: turnsWord(e.turns) }), {
        players: [e.player],
        weight: 2,
        tone: mine(e.player) ? 'neutral' : 'good',
      });
    case 'SignalBroadcast': {
      const names = e.receivers.map((r) => who(ctx, r));
      const received = e.receivers.includes(ctx.me);
      const gainers = names.length ? t('reportDiplo.signal.each', { list: names.join(', ') }) : t('reportDiplo.signal.nobody');
      const text = e.from === ctx.me
        ? t('reportDiplo.signal.mine', { gainers, n: e.techs_each })
        : received
          ? t('reportDiplo.signal.received', { who: who(ctx, e.from), n: e.techs_each })
          : t('reportDiplo.signal.other', { who: who(ctx, e.from), gainers, n: e.techs_each });
      return line('victory', text, {
        players: [e.from, ...e.receivers],
        weight: 2,
        tone: mine(e.from) || received ? 'good' : 'neutral',
      });
    }
    case 'RoadsLaid': {
      const city = ctx.cityName(e.city);
      return line('victory', mine(e.owner)
        ? t('reportDiplo.roads.mine', { city })
        : t('reportDiplo.roads.other', { who: who(ctx, e.owner), city }), {
        players: [e.owner],
        at: e.at,
        weight: 2,
        tone: mine(e.owner) ? 'good' : 'neutral',
        details: [t('reportDiplo.roads.detail', {
          n: e.linked,
          cityWord: isRu() ? pluralWord(e.linked, 'города', 'городов', 'города') : pluralWord(e.linked, 'city', 'cities'),
          railways: t('reportDiplo.railways'),
        })],
      });
    }
    case 'VeteranRetired': {
      const last = e.retired >= e.of, name = unitName(ctx, e.unit, e.player, e.kind);
      const retiree = who(ctx, e.player);
      return line('victory', t('reportDiplo.veteran', {
        who: retiree, verb: t(`reportDiplo.vetVerb.${e.player === ctx.me ? 'you' : pluralName(retiree) ? 'pl' : 's'}`),
        unit: name, city: ctx.cityName(e.city), n: e.retired, of: e.of, goal: goalDisplayName('Sparta'),
        tail: last ? t('reportDiplo.swarm.kept') : '',
      }), {
        players: [e.player],
        weight: last ? 2 : 1,
        tone: 'good',
      });
    }
    case 'WildCalled':
      const caller = who(ctx, e.player);
      const wildVerb = t(`reportDiplo.calledVerb.${e.player === ctx.me ? 'you' : pluralName(caller) ? 'pl' : 's'}`);
      const campsWord = isRu() ? pluralWord(e.camps, 'дикий лагерь', 'диких лагерей', 'диких лагеря') : t(e.camps === 1 ? 'reportDiplo.wild.campOne' : 'reportDiplo.wild.campMany');
      return line('victory', e.player === ctx.me || ctx.team.includes(e.player)
        ? t('reportDiplo.wild.mine', {
          who: caller, verb: wildVerb, n: e.camps, camps: campsWord,
          where: e.camps === 1 ? t('reportDiplo.wild.where.one') : t('reportDiplo.wild.where.many'),
        })
        : t('reportDiplo.wild.other', { who: caller, verb: wildVerb, n: e.camps, camps: campsWord }), {
        players: [e.player],
        weight: 2,
        tone: e.player === ctx.me || ctx.team.includes(e.player) ? 'good' : 'neutral',
      });
    case 'FreeTechsChosen': {
      const from = e.from !== null ? t('reportCity.fromBroadcast', { from: e.from === ctx.me ? t('reportCity.yourGen') : isRu() ? peopleCase(who(ctx, e.from), 'gen') : possessiveOf(who(ctx, e.from)) }) : '';
      return line('science', `${cityActor(ctx, e.player, 'chose')} ${counted(e.techs.length, 'reportCity.freeTechs.one', 'reportCity.freeTechs.few', 'reportCity.freeTechs.many')}: ${e.techs.map((tech) => TECH_NAME[tech]).join(', ')}${from}`, {
        players: [e.player],
        weight: 1,
        tone: toneFor(e.player),
      });
    }
    case 'UnitPromoted': {
      const healText = e.healed > 0 ? t('reportCombat.gainHealth', { n: e.healed }) : '';
      return line('combat', t('reportCombat.promoted', {
        unit: headUnit(ctx, e.unit, e.owner, e.unit_kind), level: e.level, percent: e.level * STRENGTH_PERCENT, heal: healText, verb: unitVerb(unitName(ctx, e.unit, e.owner, e.unit_kind), 'promoted'),
      }), {
        at: e.at,
        players: [e.owner],
        weight: 1,
        tone: toneFor(e.owner),
        promotion: { level: e.level, faction: ctx.playerFaction?.(e.owner) },
      });
    }
    case 'UnitNamed': {
      return line('combat', t('reportCombat.named', { unit: headUnit(ctx, e.unit, e.owner, e.unit_kind), name: e.name, verb: unitVerb(unitName(ctx, e.unit, e.owner, e.unit_kind), 'earnedName') }), {
        at: e.at,
        players: [e.owner],
        weight: 2,
        tone: toneFor(e.owner),
      });
    }
    case 'UnitSpecialized': {
      // The player's choice, not a fight: filed under Orders (the phone's Empire section), never War.
      return line('orders', `${unitLabel(ctx, e.unit, e.owner, e.unit_kind)} specialized in ${perkName(e.perk)} (${perkSummary(e.perk)})`, {
        at: e.at,
        players: [e.owner],
        weight: 1,
        tone: toneFor(e.owner),
      });
    }
    case 'ResourcesRevealed': {
      const name = RESOURCE_INFO[e.resource].name;
      const tech = RESOURCE_INFO[e.resource].revealedBy;
      const gen = resourceGen(e.resource);
      return e.city === null
        ? line('discoveries', t('reportCity.revealNone', {
          tech: tech ? TECH_NAME[tech] : t('reportCity.researchWord'), name, gen,
        }), {
          players: [e.player],
          weight: mine(e.player) ? 1 : 0,
          tone: toneFor(e.player),
        })
        : line('economy', t('reportCity.revealFound', { name, gen, city: ctx.cityName(e.city), supply: e.supply }), {
          players: [e.player],
          weight: mine(e.player) ? 2 : 0,
          tone: toneFor(e.player),
        });
    }
    case 'SupplyShortage': {
      const name = RESOURCE_INFO[e.resource].name;
      const gen = resourceGen(e.resource);
      const idleNames = mine(e.player) ? ctx.idleSupplyNames?.(e.resource) ?? [] : [];
      const levy = e.player === ctx.me ? ctx.levyUntil?.(e.resource) ?? null : null;
      const users = idleNames.length > 0
        ? t('reportCity.idleUsers', { list: idleNames.slice(0, 3).join(', '), more: idleNames.length > 3 ? t('reportCity.idleMore', { n: idleNames.length - 3 }) : '' })
        : '';
      // Idle fell to 0 because the last user was lost, not because supply came back: no restoration claim.
      if (e.idle === 0 && e.used === 0) return line('economy', t('reportCity.noUsers', { name }), { players: [e.player], weight: 0, tone: 'neutral' });
      return e.idle === 0
        ? line('economy', t('reportCity.supplyRestored', { name, gen }), { players: [e.player], weight: mine(e.player) ? 2 : 0, tone: toneFor(e.player) })
        : levy !== null
        ? line('economy', t('reportCity.shortLevy', { name, gen, idle: idleCountText(e.idle), because: isRu() ? levyClause(e.resource, levy) : levyClause(e.resource, levy).replace(/^T/, 't'), users }), {
          at: ctx.idleSupplyAt?.(e.resource) ?? null, players: [e.player], weight: 2, tone: toneFor(e.player, false),
        })
        : line('economy', t('reportCity.short', {
          name, gen, idle: idleCountText(e.idle), users, used: e.used,
          have: e.supplied > 0 ? t('reportCity.haveSome', { n: e.supplied, name, gen }) : t('reportCity.haveNone', { name, gen }),
          fix: fixClause(e.resource, e.supplied > 0, ctx.playerFaction?.(e.player)),
        }), {
          at: ctx.idleSupplyAt?.(e.resource) ?? null, players: [e.player], weight: mine(e.player) ? 2 : 0, tone: toneFor(e.player, false),
        });
    }
    case 'SiegeBought': {
      const label = unitLabel(ctx, e.unit, e.owner);
      const form = isRu() ? formOf(unitName(ctx, e.unit, e.owner)) : 'm';
      return line('economy', e.gold > 0
        ? t(`reportCity.siegeBuy.${form}`, { unit: label, gold: e.gold, goldWord: t('ui.game.words.gold') })
        : t(`reportCity.siegeEquip.${form}`, { unit: label }), {
        players: [e.owner],
        icon: ctx.unitKind(e.unit) ? unitIconName(ctx.unitKind(e.unit)!, ctx.playerFaction?.(e.owner)) : undefined,
      });
    }
    case 'UnitUpgraded': {
      // The after-turn view already shows the new kind, so the source comes from the view before;
      // with no earlier view (or the same name) the line names no source rather than "X upgraded to X".
      const to = itemName({ kind: 'Unit', unit: e.to }, ctx.playerFaction?.(e.owner));
      const from = ctx.unitKindBefore?.(e.unit) ?? null;
      const source = from && unitName(ctx, e.unit, e.owner, from) !== to ? from : null;
      const subject = source ? unitLabel(ctx, e.unit, e.owner, source)
        : isRu() ? (e.owner === ctx.me ? t('reportCity.yourUnit') : t('reportCity.otherUnit', { owner: cityGen(ctx, e.owner) }))
          : `${possessive(ctx, e.owner)} unit`;
      const form = isRu() ? (source ? formOf(unitName(ctx, e.unit, e.owner, source)) : 'm') : 'm';
      return line('economy', t(`reportCity.upgraded.${form}`, {
        unit: subject, to, gold: e.gold, goldWord: t('ui.game.words.gold'),
      }), {
        players: [e.owner],
      });
    }
    case 'OrderFailed': {
      const production = cityProductionFailure(e.reason);
      if (production) {
        const at = ctx.cityNamed?.(production.city) ?? null;
        return line('cities', e.player === ctx.me ? production.text : t('reportDiplo.orderFailedWho', { who: who(ctx, e.player), reason: production.text }), {
          at, players: [e.player], weight: mine(e.player) ? 1 : 0, tone: toneFor(e.player, false),
        });
      }
      // Core names units by id ("Settler 62 could not found a city"): name them by kind and place.
      const unit = (id: number) => {
        const pos = ctx.unitPos?.(id);
        return `${unitLabel(ctx, id, e.player)}${pos ? ` ${at(ctx, pos)}` : ''}`;
      };
      const named = (text: string) => rename(text.replace(/\b(?:Settler|[Uu]nit) (\d+)\b/g, (_, id: string) => unit(Number(id)).replace(/^Your /, 'your ')));
      // A reason that starts with the unit is the whole sentence: "Your Settler at Brasslock could not found a city: …".
      const lead = /^(?:Settler|Unit) (\d+)(:?) (.*)$/s.exec(e.reason);
      const text = lead ? `${unit(Number(lead[1]))}${lead[2]} ${named(lead[3])}`
        : e.player === ctx.me ? t('reportDiplo.orderFailedMine', { reason: named(e.reason) }) : t('reportDiplo.orderFailed', { who: who(ctx, e.player), reason: named(e.reason) });
      return line('orders', text, {
        players: [e.player],
        weight: mine(e.player) ? 1 : 0,
        tone: toneFor(e.player, false),
      });
    }
    case 'PlayerEliminated': {
      const name = who(ctx, e.player);
      const mine = e.player === ctx.me;
      const fallen = mine ? t('reportDiplo.eliminated.you') : t('reportDiplo.eliminated.other', { name, verb: t(pluralPeople(name) ? 'reportDiplo.eliminated.verbPl' : 'reportDiplo.eliminated.verbS') });
      const rebels = e.rebels ?? 0;
      const their = t(mine ? 'reportDiplo.eliminated.their.you' : pluralPeople(name) ? 'reportDiplo.eliminated.their.pl' : 'reportDiplo.eliminated.their.s');
      const rose = rebels === 0 ? '' : t('reportDiplo.eliminated.rose', { n: rebels, their, rebel: t(rebels === 1 ? 'reportDiplo.eliminated.rebelOne' : 'reportDiplo.eliminated.rebelMany') });
      return line('victory', fallen + rose, {
        players: [e.player],
        weight: 2,
        tone: toneFor(e.player, false),
      });
    }
    case 'VictoryHoldStarted': {
      // Public to everyone, so no player filter hides it: good for the team itself, bad for its rivals, neutral for its allies.
      const own = e.team === ctx.teamId, ally = !own && !!ctx.allied?.(e.team);
      const subject = own ? ((ctx.teamPlayers?.(e.team).length ?? 1) > 1 ? t('reportDiplo.holdSubject.team') : t('reportDiplo.holdSubject.you')) : empire(e.team);
      return line('victory', t('reportDiplo.holdStarted', {
        subject, verb: t(`reportDiplo.reachVerb.${own ? 'you' : pluralName(subject) ? 'pl' : 's'}`),
        target: e.target, turns: turnsWord(e.turns_needed),
      }), {
        weight: 2, tone: own ? 'good' : ally ? 'neutral' : 'bad',
        details: [holdRule(e.target, e.turns_needed), t('reportDiplo.holdFirst')],
        reopenHold: { team: e.team, vp: e.vp, target: e.target, turnsNeeded: e.turns_needed },
      });
    }
    case 'VictoryHoldBroken': {
      // Bad for the team and its allies, good for its rivals.
      const own = e.team === ctx.teamId, ally = !own && !!ctx.allied?.(e.team);
      return line('victory', t('reportDiplo.holdBroken', {
        whose: own ? t('reportDiplo.holdWhose.you') : isRu() ? peopleCase(empire(e.team), 'gen') : possessiveOf(empire(e.team)),
        target: e.target, held: e.turns_held, total: HOLD_TURNS,
      }), {
        weight: 2, tone: own || ally ? 'bad' : 'good',
        // Still at the target: the holder was eliminated.
        details: [`${e.vp >= e.target ? t('reportDiplo.holdWhy.fell') : t('reportDiplo.holdWhy.below', { vp: e.vp, target: e.target })}${t('reportDiplo.holdReset')}`],
      });
    }
    case 'GameWon':
      return line('victory', `${e.team === ctx.teamId ? ((ctx.teamPlayers?.(e.team).length ?? 1) > 1 ? t('reportDiplo.win.team') : t('reportDiplo.win.you')) : `${empire(e.team)} ${t(`reportDiplo.winVerb.${pluralName(empire(e.team)) ? 'pl' : 's'}`)}`}${victorySuffix(e.reason)}`, {
        weight: 2, tone: ctx.teamId === undefined ? 'neutral' : e.team === ctx.teamId ? 'good' : 'bad',
      });
    case 'GameDrawn':
      return line('victory', t('reportDiplo.gameDrawn', { reason: e.reason }), { weight: 2, tone: 'neutral' });
    case 'BarbarianCampSpawned':
      return line('combat', t('reportCombat.campAppeared', { at: at(ctx, e.at) }), { at: e.at });
    case 'BarbarianCampDiscovered':
      return line('discoveries', `Barbarian camp sighted ${at(ctx, e.at)}`, {
        at: e.at,
        players: ctx.team,
        weight: 1,
        details: [`Destroy its guard, then move a military unit onto the camp for ${CAMP_CLEAR_GOLD} ${ctx.noGold ? 'Food in your nearest city' : 'Gold'}. ${ctx.playerFaction?.(ctx.me) === 'Celts' ? "Barbarians don't attack you." : 'Its scouts bring raiders to cities they find.'}`],
      });
    case 'BarbarianScoutSpotted':
      // A scout destroyed the same turn takes its report with it: keep the history, drop the chase.
      if ((ctx.events ?? []).some((x) => x.type === 'UnitDestroyed' && x.unit === e.unit)) {
        return line('combat', t('reportCombat.scoutSpottedKilled', { city: ctx.cityName(e.city) }), {
          at: e.at,
          players: [e.owner],
          weight: 1,
        });
      }
      return line('combat', t('reportCombat.scoutSpotted', { city: ctx.cityName(e.city), kill: t('reportCombat.killScout') }), {
        at: e.at,
        players: [e.owner],
        weight: 2,
        tone: toneFor(e.owner, false),
      });
    case 'BarbarianRaidLaunched':
      const compass = { east: 'E', northeast: 'NE', north: 'N', northwest: 'NW', west: 'W', southwest: 'SW', south: 'S', southeast: 'SE' } as Record<string, string>;
      return line('combat', t('reportCombat.raidLaunched', { city: ctx.cityName(e.city), dir: t(`ui.map.compass.${compass[e.direction] ?? e.direction}`) }), {
        at: ctx.cityPos(e.city),
        players: [e.owner],
        weight: 2,
        tone: toneFor(e.owner, false),
        details: [t('reportCombat.raidRule')],
      });
    case 'BarbarianCampCleared':
      if (e.unit === null) {
        return line('combat', t('reportCombat.campDispersed', { borders: e.by === ctx.me ? t('reportCombat.yourBorders') : t('reportCombat.bordersOf', { owner: ownerGen(ctx, e.by) }), at: at(ctx, e.at) }), {
          at: e.at, players: [e.by], weight: 1, tone: toneFor(e.by),
        });
      }
      if (e.bombed) {
        return line('combat', t('reportCombat.campBombed', { unit: headUnit(ctx, e.unit, e.by), at: at(ctx, e.at), noGold: t('reportCombat.noGoldBracket', { gold: t('ui.game.words.gold') }), verb: unitVerb(unitName(ctx, e.unit, e.by), 'destroyed') }), {
          at: e.at, players: [e.by], weight: 2, tone: toneFor(e.by),
        });
      }
      const gains = e.food ? t('reportCombat.gainFood', { n: e.food.food, food: t('ui.city.yields.food'), city: e.food.city != null ? t('reportCombat.inCity', { city: ctx.cityName(e.food.city) }) : '' })
        : t('reportCombat.plusGold', { n: e.gold, gold: t('ui.game.words.gold') }) + (e.gold === 0 ? t('reportCombat.ownRiteCamp') : '');
      return line('combat', t('reportCombat.campCleared', { unit: headUnit(ctx, e.unit, e.by), at: at(ctx, e.at), gains, verb: unitVerb(unitName(ctx, e.unit, e.by), 'cleared') }), {
        at: e.at,
        players: [e.by],
        weight: 2,
        tone: toneFor(e.by),
      });
  }
}

/**
 * Format a whole turn. Consecutive single-step UnitMoved events of one unit collapse into one
 * line ("moved 3 hexes to x,y").
 */
/**
 * A core order refusal in the words a player reads: "Astra can't build Walls: ...".
 * Other reasons keep core's wording after the contraction.
 */
export function plainOrderError(message: string): string {
  const m = /^(?:Queue item \d+: )?(.+?) cannot produce (.+?): (.+)$/s.exec(message);
  if (!m) return getLanguage() === 'en' ? message : localizeCoreRefusal(message);
  const [, city, item, why] = m;
  // The commonest refusal, said in the fewest words: "Bern needs 4 population for Field Cannon (has 2)."
  const pop = POPULATION_GATE.exec(why);
  // English still runs through plainBlocker so the catalog line matches the old literal.
  if (getLanguage() === 'en') {
    if (pop) return `${city} needs ${pop[1]} population for ${item} (has ${pop[2]}).`;
    return `${city} can't build ${item}: ${plainBlocker(why)}.`;
  }
  return plainProduceRefusal(city, item, why, pop);
}

const POPULATION_GATE = /^(?:\w[\w ]*? needs|Requires) population (\d+) \(currently (\d+)\)$/;

/** Core's population gate, in plain words: "it needs 2 population and the city has 1". */
const plainBlocker = (reason: string) => reason
  .replace(POPULATION_GATE, 'it needs $1 population and the city has $2')
  .replace(/^[A-Z](?=[a-z])/, (c) => c.toLowerCase())
  .replace(/^no .+? to spare: (?=all )/, '') // the caller's sentence already has its colon
  .replace(/\.+$/, ''); // the caller adds the full stop ("build Upgrade Walls instead.." read twice)

/**
 * Core reports a city's production changes it didn't choose as OrderFailed: "Hymnal can no longer
 * produce Settler: Settler needs population 2 (currently 1); its 38 Production stays banked", and
 * "Hymnal skipped queued Pikeman: Needs 10 Iron …; kept in queue". These read as city news, not a
 * failed order, and say what happens to the progress and what to do next.
 */
function cityProductionFailure(reason: string): { city: string; text: string } | null {
  const stopped = /^(.+?) can no longer produce (.+?): (.+?)(?:; its (\d+) Production stays banked)?$/s.exec(reason);
  if (stopped) {
    const [, city, item, why, banked] = stopped;
    return { city, text: t('reportDiplo.productionStopped', { city, item, why: plainBlocker(why), banked: banked ? t('reportDiplo.productionBanked', { n: banked, item }) : '' }) };
  }
  const skipped = /^(.+?) skipped queued (.+?): (.+?)(; kept in queue)?$/s.exec(reason);
  if (skipped) {
    const [, city, item, why, kept] = skipped;
    return { city, text: kept
      ? t('reportDiplo.productionQueued', { city, item, why: plainBlocker(why).replace(/: move a unit away from the city$/, '') })
      : t('reportDiplo.productionDropped', { city, item, why: plainBlocker(why) }) };
  }
  return null;
}

/**
 * "Waypost Seven was attacked: 200 → 120 HP by 3 Spearmen": one line per own city that took
 * damage, first in the report (user, 2026-10-08: "I shouldn't be surprised to see that one of my
 * cities is about to get taken over"). The battle lines below it keep the strike-by-strike math.
 */
function siegeLines(events: Event[], ctx: ReportContext): ReportLine[] {
  const mine = (p: PlayerId) => p === ctx.me || ctx.team.includes(p);
  const captured = new Set(events.flatMap((x) => (x.type === 'CityCaptured' ? [x.city] : [])));
  return cityHits(events, mine, (id) => ctx.unitKind(id), ctx.cityHpBefore, ctx.cityWallsBefore).map((hit) => {
    const name = ctx.cityName(hit.city);
    const totalOnly = hit.splitKnown === false || ((hit.wallsLost ?? 0) === 0 && hit.lost === 0);
    const wallsHit = !totalOnly && (hit.wallsLost ?? 0) > 0;
    // The bar under its owner's name ("Alpine Redoubt 100 → 25"), the verb agreeing (Walls are plural).
    const walls = itemName({ kind: 'Building', building: 'Walls' }, hit.owner === undefined ? undefined : ctx.playerFaction?.(hit.owner));
    const wallsMark: HpMark | null = wallsHit
      ? { text: hit.wallsBefore != null && hit.wallsAfter != null ? `${walls} ${hit.wallsBefore} → ${hit.wallsAfter}` : t('reportCombat.minusWalls', { n: hit.wallsLost, walls }), tone: 'bad' }
      : null;
    const hpMark: HpMark | null = !totalOnly && (!wallsHit || hit.lost > 0)
      ? { text: t('reportCombat.arrowHealth', { a: hit.before, b: hit.after }), tone: 'bad' }
      : null;
    const marks = [wallsMark, hpMark].filter((m): m is HpMark => m !== null);
    const rawDamage = hit.rawDamage ?? hit.strikes.reduce((sum, s) => sum + s.damage, 0);
    const damageSummary = totalOnly ? t('reportCombat.nDamage', { n: rawDamage }) : marks.map((m) => m.text).join(', ');
    const force = isRu() ? forceRu(ctx, hit.attackers) : forceText(hit.attackers.map((a) => ({ kind: a.kind, faction: ctx.playerFaction?.(a.owner) })));
    const fell = captured.has(hit.city) ? t('reportCombat.andItFell') : hit.after <= 0 ? t('reportCombat.andAtZero') : '';
    const owners = isRu()
      ? localFrom(hit.attackers.map((a) => a.owner), (id) => ctx.empireOf?.(id) ?? ctx.playerName(id))
      : fromText(hit.attackers.map((a) => a.owner), (id) => ctx.empireOf?.(id) ?? ctx.playerName(id));
    const strikeDetail = (s: typeof hit.strikes[number]) => {
      const unit = unitName(ctx, s.unit, s.owner, s.kind);
      const attacker = cap(unit);
      const verb = unitVerb(unit, s.ranged ? 'bombarded' : 'struck');
      if (hit.splitKnown === false) return t('reportCombat.strikeDamage', { attacker, verb, n: s.damage });
      const w = s.wallsDamage ?? 0;
      const h = s.hpDamage ?? 0;
      if (w > 0 && h > 0) return t('reportCombat.strikeWallsHp', { attacker, verb, w, h, walls, hp: t('reportCombat.minusHealth', { n: h }) });
      if (w > 0) return t('reportCombat.strikeWalls', { attacker, verb, w, walls });
      if (h > 0) return t('reportCombat.strikeHp', { attacker, verb, hp: t('reportCombat.minusHealth', { n: h }) });
      return t('reportCombat.strikeAtZero', { attacker, verb, n: s.damage });
    };
    const ruleNote = wallsHit && hit.lost === 0
      ? t('reportCombat.wallsFirstRule', { walls, hp: hit.after })
      : t('reportCombat.cityHealRule', { heal: CITY_HEAL, turns: CITY_HP / CITY_HEAL });
    return line('attack', isRu()
      ? t('reportCombat.cityAttacked', { name, damageSummary, force, owners: owners ? t('reportCombat.brackets', { text: owners }) : '', fell })
      : t('reportCombat.cityAttacked', { name, damageSummary, force, owners: owners ? t('reportCombat.fromOwners', { owners }) : '', fell }), {
      at: ctx.cityPos(hit.city), from: hit.from, ...(marks.length ? { hp: marks } : {}), icon: 'ui-siege', weight: 2, tone: 'bad',
      players: [...new Set([ctx.me, ...hit.attackers.map((a) => a.owner)])],
      details: [
        ...hit.strikes.map(strikeDetail),
        ruleNote,
      ],
    });
  });
}

export function formatEvents(events: Event[], ctx: ReportContext): ReportLine[] {
  ctx = { ...ctx, events };
  const out: ReportLine[] = siegeLines(events, ctx);
  const moved = new Map<number, { idx: number; steps: number; to: Hex; owner: PlayerId }>();
  // Split counterattack: one line per defender that several units attacked, and only that line
  // says whether it was destroyed. A captured city's line is its CityCaptured line.
  const assaults = combinedAssaults(events);
  const volleys = rangedVolleys(events);
  const captured = new Set(events.flatMap((x) => (x.type === 'CityCaptured' ? [x.city] : [])));
  const mine = (p: PlayerId) => p === ctx.me || ctx.team.includes(p);
  for (const e of events) {
    // A hand-over of the Imperial Diwan is one line, from the new holder's gain.
    // The tomb's goal line says it stands, so its TombRaised line folds into it.
    if (e.type === 'TombRaised' && events.some((x) => x.type === 'FactionGoalCompleted' && x.faction === 'Egypt' && x.player === e.player)) continue;
    if (e.type === 'FactionGoalLost' && (e.faction === 'Mongols' || e.faction === 'India' || e.faction === 'Rome' || e.faction === 'Egypt') && events.some((x) => x.type === 'FactionGoalCompleted' && x.faction === e.faction)) continue;
    if (e.type === 'FactionGoalLost' && events.some((x) => x.type === 'SakokuReopened' && x.player === e.player)) continue;
    // The Age line tells who entered the era first, so the first empire's own entry line folds into it.
    if (e.type === 'EraEntered' && e.first && events.some((x) => x.type === 'AgeBegan' && x.era === e.era)) continue;
    // When bombardment destroys a city, CityRazed carries the loss in one line.
    if (e.type === 'CityBombarded' && events.some((x) => x.type === 'CityRazed' && x.bombed && x.city === e.city)) continue;
    // A support order that stood by a second quiet turn has one line, its stop.
    if (e.type === 'MoveBlocked' && e.toward && !e.reason.startsWith(MOVE_STOPPED_PREFIX) && ctx.ownCityAt?.(e.toward)
      && events.some((x) => x.type === 'MoveBlocked' && x.unit === e.unit && x.reason.startsWith(MOVE_STOPPED_PREFIX))) continue;
    if (e.type === 'UnitDestroyed') {
      const unitKey = assaultKey({ kind: 'Unit', unit: e.unit, owner: e.owner, unit_kind: e.unit_kind });
      const inAssault = assaults.has(unitKey) || !!volleys.get(unitKey)?.some((b) => b.defender_hp_after <= 0);
      const garrisonOfCaptured = events.some((x) => x.type === 'CityCaptured' && x.from === e.owner
        && hexEq(ctx.cityPos(x.city), e.at) && assaults.has(assaultKey({ kind: 'City', city: x.city, owner: x.from })));
      if (inAssault || (garrisonOfCaptured && !e.unit_name)) continue;
      // An aircraft shot down in an interception: its interception line already says so, and "destroyed at" its base would mislead.
      if (events.some((x) => x.type === 'Battle' && !x.ranged && x.air_strike && (x.attacker === e.unit || (x.defender.kind === 'Unit' && x.defender.unit === e.unit)))) continue;
      // One line per loss (#2097): your unit destroyed in a battle you saw is told by that battle's line, under Losses.
      // A named veteran keeps its own line, which names it.
      if (mine(e.owner) && !e.unit_name && events.some((x) => x.type === 'Battle' && ((x.defender.kind === 'Unit' && x.defender.unit === e.unit && x.defender_hp_after <= 0) || (x.attacker === e.unit && x.attacker_hp_after <= 0)))) continue;
    }
    if (e.type === 'Battle' && e.ranged && typeof e.attacker === 'number' && volleys.has(assaultKey(e.defender))) {
      const group = volleys.get(assaultKey(e.defender))!;
      const d = e.defender;
      const wallsWord = wallsOf(ctx, d.owner);
      if (group[0] !== e) continue;
      const hpAfter = Math.min(...group.map((b) => b.defender_hp_after));
      const force = assaultForce(ctx, group);
      const verb = group.every((b) => b.air_strike) ? 'struck' : 'bombarded';
      const lower = (s: string) => s.replace(/^Your /, 'your ');
      const defName = d.kind === 'Unit'
        ? lower(unitOf(ctx, d.unit, d.owner, d.unit_kind))
        : attackedCity(ctx, d.owner, d.city);
      const def = d.kind === 'Unit' && isBarbarian(d.owner) ? the(defName) : defName;
      const where = targetWhere(ctx, d, e.at);
      const rawTotal = group.reduce((sum, b) => sum + b.damage_to_defender, 0);
      const upgraded = d.kind === 'Unit' && events.some((x) => x.type === 'UnitUpgraded' && x.unit === d.unit);
      const beforeHp = d.kind === 'Unit' && !upgraded ? ctx.unitHpBefore?.(d.unit) ?? null : null;
      const cityBefore = d.kind === 'City' ? ctx.cityHpBefore?.(d.city) ?? null : null;
      const cityAlloc = d.kind === 'City'
        ? allocateCityDamage(group.map((b) => b.damage_to_defender), hpAfter, cityBefore, ctx.cityWallsBefore?.(d.city) ?? null)
        : null;
      const cityWallsMarks: HpMark[] = cityAlloc && cityAlloc.splitKnown && cityAlloc.wallsLost > 0
        ? [
            wallsLoss(cityAlloc.wallsLost, d.owner, e.attacker_owner, mine, wallsWord),
            ...(cityAlloc.hpLost > 0 ? [hpLoss(cityAlloc.hpLost, d.owner, e.attacker_owner, mine)] : []),
          ]
        : [];
      const shownUnitLoss = d.kind === 'Unit'
        ? beforeHp !== null
          ? Math.min(rawTotal, Math.max(0, beforeHp - hpAfter))
          : hpAfter > 0 ? rawTotal : null
        : null;
      const toDef = shownUnitLoss !== null ? hpLoss(shownUnitLoss, d.owner, e.attacker_owner, mine) : null;
      const hpMarks = d.kind === 'City' ? cityWallsMarks : (toDef ? [toDef] : []);
      const fallen = d.kind === 'Unit' && hpAfter <= 0
        ? events.find((x): x is Extract<Event, { type: 'UnitDestroyed' }> => x.type === 'UnitDestroyed' && x.unit === d.unit)
        : undefined;
      const fallenName = fallen?.unit_name ?? null;
      const targetText = fallenName ? `${fallenName} (${def})` : def;
      const result = d.kind === 'City'
        ? cityWallsMarks.length > 0
          ? (() => {
              const lossText = cityWallsMarks.map((m) => m.text).join(t('reportCombat.andWord'));
              if (hpAfter <= 0) return t('reportCombat.volleyCityFell', { loss: lossText, end: t('reportCombat.cityFellZero') });
              if (cityAlloc!.hpLost === 0) {
                const leftText = cityAlloc!.wallsAfter === null
                  ? t('reportCombat.noHealthLost')
                  : cityAlloc!.wallsAfter > 0
                    ? t('reportCombat.wallsLeft', { n: cityAlloc!.wallsAfter, walls: wallsWord })
                    : t('reportCombat.breachedLeft', { walls: wallsWord, hp: hpAfter });
                return t('reportCombat.lossBrackets', { loss: lossText, text: leftText });
              }
              return t('reportCombat.hpLeft', { loss: lossText, hp: hpAfter });
            })()
          : hpAfter <= 0
            ? (cityBefore !== null && cityBefore > 0
              ? t('reportCombat.totalDamageFell', { n: rawTotal, end: t('reportCombat.cityFellZero') })
              : t('reportCombat.totalDamageZero', { n: rawTotal }))
            : t('reportCombat.totalDamageLeft', { n: rawTotal, hp: hpAfter })
        : (() => {
            const outcome = hpAfter <= 0 ? unitVerb(defName, 'destroyed') : t('reportCombat.left', { loss: '', hp: hpAfter }).trim();
            return toDef
              ? hpAfter <= 0 ? `${toDef.text}, ${outcome}` : `${toDef.text} ${outcome}`
              : outcome;
          })();
      const involved = group.some((b) => mine(b.attacker_owner)) || mine(d.owner);
      const tone: Tone = group.some((b) => mine(b.attacker_owner)) && !mine(d.owner)
        ? 'good'
        : mine(d.owner) && group.some((b) => !mine(b.attacker_owner)) ? 'bad' : 'neutral';
      const volleyLoss = d.kind === 'Unit' && hpAfter <= 0 && mine(d.owner) && group.some((b) => !mine(b.attacker_owner));
      out.push(line(volleyLoss ? 'losses' : 'combat', t('reportCombat.volley', {
        force: cap(force), verb: t(`reportCombat.verb.${verb}.${isRu() ? 'pl' : 'm'}`), target: targetText, where, result,
      }), {
        at: e.at, from: e.attacker_at ?? null,
        players: [...new Set([...group.map((b) => b.attacker_owner), d.owner])],
        weight: involved ? 2 : 1, tone,
        ...(hpMarks.length ? { hp: hpMarks } : {}),
        details: group.map((b, i) => {
          const atk = b.air_strike && !ctx.unitKind(b.attacker as number)
            ? strikeOf(ctx, b.attacker_owner)
            : unitOf(ctx, b.attacker as number, b.attacker_owner);
          const str = t('reportCombat.strengthVsLower', { a: formatBreakdown(b.attacker_strength), b: formatBreakdown(b.defender_strength) });
          const wallsMark = (n: number) => t('reportCombat.minusWalls', { n, walls: wallsWord });
          const hpMark = (n: number) => t('reportCombat.minusHealth', { n });
          const st = cityAlloc?.splitKnown && cityAlloc.wallsLost > 0 ? cityAlloc.strikes[i] : null;
          if (st) {
            if (st.walls > 0 && st.hp > 0) return `${atk}: ${wallsMark(st.walls)}${t('reportCombat.andWord')}${hpMark(st.hp)} (${str}).`;
            if (st.walls > 0) return `${atk}: ${wallsMark(st.walls)} (${str}).`;
            if (st.hp > 0) return `${atk}: ${hpMark(st.hp)} (${str}).`;
            return t('reportCombat.volleyDetailAtZero', { atk, n: b.damage_to_defender, str });
          }
          return t('reportCombat.volleyDetail', { atk, n: b.damage_to_defender, str });
        }),
      }));
      continue;
    }
    if (e.type === 'Battle' && !e.ranged && !e.meeting && typeof e.attacker === 'number' && assaults.has(assaultKey(e.defender))) {
      const group = assaults.get(assaultKey(e.defender))!;
      const d = e.defender;
      const wallsWord = wallsOf(ctx, d.owner);
      if (group[0] !== e || (d.kind === 'City' && captured.has(d.city))) continue;
      const hpAfter = Math.min(...group.map((b) => b.defender_hp_after));
      const force = assaultForce(ctx, group);
      const split = t('reportCombat.sharedCounter', { split: counterSplit(group) });
      const fallen = d.kind === 'Unit' && hpAfter <= 0
        ? events.find((x): x is Extract<Event, { type: 'UnitDestroyed' }> => x.type === 'UnitDestroyed' && x.unit === d.unit)
        : undefined;
      const fallenName = fallen?.unit_name ?? null;
      const allocs = d.kind === 'City' ? group.map((b) => cityBattleAllocation(b, ctx)) : [];
      const allWallsOnly = d.kind === 'City' && allocs.length > 0 && allocs.every((a) => a !== null && a.splitKnown && a.strike.walls > 0 && a.strike.hp === 0);
      const lastWallsAfter = allWallsOnly ? allocs.at(-1)!.strike.wallsAfter : null;
      const cityLeft = hpAfter <= 0
        ? ''
        : allWallsOnly
          ? lastWallsAfter === null
            ? t('reportCombat.brackets', { text: t('reportCombat.noHealthLost') })
            : lastWallsAfter > 0
              ? t('reportCombat.brackets', { text: t('reportCombat.wallsLeft', { n: lastWallsAfter, walls: wallsWord }) })
              : t('reportCombat.brackets', { text: t('reportCombat.breachedLeft', { walls: wallsWord, hp: hpAfter }) })
          : t('reportCombat.brackets', { text: t('reportCombat.healthLeft', { hp: hpAfter }) });
      const unitNameHere = d.kind === 'City' ? '' : unitName(ctx, d.unit, d.owner, d.unit_kind);
      const text = d.kind === 'City'
        ? t('reportCombat.assaultCity', {
          city: ctx.cityName(d.city), own: d.owner === ctx.me ? t('reportCombat.yourCityLead') : '',
          fell: hpAfter <= 0 ? t('reportCombat.fellUnder') : t('reportCombat.heldAgainst', { left: cityLeft }), assault: t('reportCombat.assaultBy', { force }), split,
        })
        : fallenName
          ? t('reportCombat.assaultNamed', {
            name: fallenName, unit: midUnit(ctx, d.unit, d.owner, d.unit_kind), at: at(ctx, e.at), assault: t('reportCombat.assaultBy', { force }), split, verb: unitVerb(unitNameHere, 'destroyed'),
          })
          : t('reportCombat.assaultUnit', {
            unit: headUnit(ctx, d.unit, d.owner, d.unit_kind), at: at(ctx, e.at), assault: t('reportCombat.assaultBy', { force }), split,
            verb: hpAfter <= 0 ? unitVerb(unitNameHere, 'destroyed') : unitVerb(unitNameHere, 'held'),
            in: hpAfter <= 0 ? t('reportCombat.inWord') : '', left: hpAfter <= 0 ? '' : t('reportCombat.leftAgainst', { hp: hpAfter }),
          });
      const assaultLoss = d.kind === 'Unit' && hpAfter <= 0 && mine(d.owner) && group.some((b) => !mine(b.attacker_owner));
      out.push(line(assaultLoss ? 'losses' : 'combat', text, {
        at: e.at, from: e.attacker_at ?? null, players: [e.attacker_owner, d.owner], weight: 2,
        tone: mine(e.attacker_owner) && !mine(d.owner) ? 'good' : mine(d.owner) && !mine(e.attacker_owner) ? 'bad' : 'neutral',
        details: group.map((b, i) => {
          const a = allocs[i];
          const attacker = unitOf(ctx, b.attacker as number, b.attacker_owner);
          const took = { took: b.damage_to_attacker };
          if (a && a.splitKnown) {
            const st = a.strike;
            if (st.walls > 0 && st.hp > 0) return t('reportCombat.assaultDealtWallsHp', { attacker, w: st.walls, h: st.hp, walls: t('names.building.Walls'), ...took });
            if (st.walls > 0) return t('reportCombat.assaultDealtWalls', { attacker, w: st.walls, walls: t('names.building.Walls'), ...took });
            if (st.hp > 0 && st.past > 0) return t('reportCombat.assaultDealtHp', { attacker, h: st.hp, ...took });
            if (st.walls === 0 && st.hp === 0) return t('reportCombat.assaultDealtAtZero', { attacker, n: b.damage_to_defender, ...took });
          }
          return t('reportCombat.assaultDealtTook', { attacker, dealt: b.damage_to_defender, ...took });
        }),
        icon: d.kind === 'City' && hpAfter <= 0 ? 'emblem-captured' : d.kind === 'City' ? 'fortify' : 'unit-spearman',
        ...(fallenName ? { literalPrefix: fallenName } : {}),
      }));
      continue;
    }
    if (e.type === 'UnitMoved' && (!e.from || !e.to)) moved.delete(e.unit);
    if (e.type === 'UnitMoved' && e.from && e.to) {
      const m = moved.get(e.unit);
      if (m) {
        m.steps++;
        m.to = e.to;
        out[m.idx] = line('movement', movedLine(ctx, e.unit, e.owner, m.steps, e.to), {
          at: e.to,
          players: [e.owner],
        });
        continue;
      }
      moved.set(e.unit, { idx: out.length, steps: 1, to: e.to, owner: e.owner });
    }
    out.push(formatEvent(e, ctx));
  }
  return out;
}

/**
 * The viewer's Settlers whose destination stopped being a place to found a city this turn (a city
 * founded nearby, a border grown over it), judged only from what the viewer knows. Core keeps the
 * move going, so without this line the Settler would arrive and wait with no explanation.
 */
export function settlerSiteLines(before: PlayerView | null, after: PlayerView, ctx: ReportContext): ReportLine[] {
  if (!before) return [];
  return after.units.flatMap((u) => {
    const dest = before.units.find((b) => b.id === u.id)?.goto;
    if (u.owner !== after.me || u.kind !== 'Settler' || !dest || foundCityBlocker(before, dest)) return [];
    const why = foundCityBlocker(after, dest);
    if (!why) return [];
    const settler = `${unitLabel(ctx, u.id, u.owner, u.kind)} ${at(ctx, u.pos)}`;
    return [hexEq(u.pos, dest)
      ? line('orders', `${settler} stopped at its destination, but no city can be founded there now: ${why}`, {
        at: dest, players: [u.owner], weight: 2, tone: 'bad', details: ['Pick another site: the Settle lens shows the best spots.'] })
      : line('orders', `${settler} is heading for a site where no city can be founded now: ${why}`, {
        at: dest, players: [u.owner], weight: 2, tone: 'bad', details: ['It keeps moving there until you give it a new destination. The Settle lens shows the best spots.'] })];
  });
}

/** Your garrison the occupation lock held, free now that its city is secure: one line per unit, until it is answered. */
export function releasedGarrisonLines(before: PlayerView | null, after: PlayerView, ctx: ReportContext): ReportLine[] {
  return releasedGarrison(before, after).flatMap(({ unit, city }) => {
    const u = after.units.find((x) => x.id === unit)!;
    return [line('orders', `${unitLabel(ctx, u.id, u.owner, u.kind)}: ${city} is secure. Needs orders.`, {
      at: u.pos, players: [u.owner], weight: 1, tone: 'good', icon: 'fortify' })];
  });
}

/**
 * Age cards whose price you can pay as of this turn: "You can pay the Medieval Age's Tribute: 450 Gold for 1 VP".
 * Only the turn a card first becomes payable.
 */
export function objectiveCloseLines(before: PlayerView | null, after: PlayerView): ReportLine[] {
  return newlyPayable(before, after).map((c) => line('victory',
    t('reportDiplo.objectiveClose', { age: c.age, name: c.name, price: priceForVp(c) }), {
      players: [after.me], weight: 2, tone: 'good',
      details: [[t('reportDiplo.objectiveCloseDetail'), nextPriceLine(c) ? `${nextPriceLine(c)}.` : ''].filter(Boolean).join(' ')],
    }));
}

/** One turn's report lines. A watcher's name every empire, are good or bad news for nobody, and leave out what only a player can act on. */
export function turnLines(events: Event[], before: PlayerView | null, after: PlayerView, watching: boolean): ReportLine[] {
  if (watching) {
    const plain = (hp?: HpMark[]) => hp?.map((m) => ({ ...m, tone: 'neutral' as const }));
    // OrderFailed is written to whoever gave the order (it also carries a city's forced production changes).
    return formatEvents(events.filter((e) => e.type !== 'OrderFailed'), watcherContext(before ?? after, after)).map((l) => ({ ...l, tone: 'neutral', hp: plain(l.hp) }));
  }
  const ctx = contextFromViews(before ?? after, after);
  return [...formatEvents(events, ctx), ...releasedGarrisonLines(before, after, ctx), ...settlerSiteLines(before, after, ctx), ...objectiveCloseLines(before, after)];
}

export type ReportFilter = 'mine' | 'team' | 'all';

export function filterLines(lines: ReportLine[], filter: ReportFilter, ctx: ReportContext): ReportLine[] {
  if (filter === 'all') return lines;
  const set = filter === 'mine' ? [ctx.me] : ctx.team;
  // Lines with no players (global announcements) always show.
  return lines.filter((l) => !l.players.length || l.players.some((p) => set.includes(p)));
}

export function groupLines(lines: ReportLine[]): { category: EventCategory; lines: ReportLine[] }[] {
  return CATEGORY_ORDER.map((category) => ({
    category,
    lines: lines.filter((l) => l.category === category).sort((a, b) => b.weight - a.weight),
  })).filter((g) => g.lines.length);
}

/** Unit paths per unit from UnitMoved events, in order, for the slide animation. */
export function movementPaths(events: Event[]): Map<number, Hex[]> {
  const paths = new Map<number, Hex[]>();
  const obscured = new Set<number>();
  for (const e of events) {
    if (e.type !== 'UnitMoved') continue;
    if (!e.from || !e.to) {
      obscured.add(e.unit);
      paths.delete(e.unit);
      continue;
    }
    if (obscured.has(e.unit)) continue;
    const p = paths.get(e.unit);
    if (p) p.push(e.to);
    else paths.set(e.unit, [e.from, e.to]);
  }
  return paths;
}

/** How many lines are good and bad for the viewer (the category chips: "Combat 1 bad · 1 good"). */
export function toneCounts(lines: ReportLine[]): Record<Tone, number> {
  const out: Record<Tone, number> = { good: 0, bad: 0, neutral: 0 };
  for (const l of lines) out[l.tone]++;
  return out;
}

/** "turn 18" never breaks before its number, nor "answer by turn 18" anywhere, and no line starts with a "·". */
export const keepTurns = (text: string) => {
  const spaced = text
    .replace(/\b(?:answer )?(?:by )?turn (?=\d)/gi, (m) => m.replaceAll(' ', '\u00a0'))
    .replace(/(\d) of (?=\d)/g, '$1\u00a0of\u00a0');
  if (getLanguage() !== 'ru') return spaced.replaceAll(' · ', '\u00a0· ');
  return spaced
    .replace(/(^|[^A-Za-zА-Яа-яЁё])(ход(?:е|а|у)?) (?=\d)/gi, (_, p: string, w: string) => `${p}${w}\u00a0`)
    .replace(/(\d) из (?=\d)/g, '$1\u00a0из\u00a0')
    .replaceAll(' · ', '\u00a0· ');
};

/** A line's text split around any literal prefix and HP marks, in order. */
export function lineSegments(l: ReportLine): { text: string; tone?: Tone; literal?: boolean }[] {
  const out: { text: string; tone?: Tone; literal?: boolean }[] = [];
  let rest = l.text;
  if (l.literalPrefix && rest.startsWith(l.literalPrefix)) {
    out.push({ text: l.literalPrefix, literal: true });
    rest = rest.slice(l.literalPrefix.length);
  }
  for (const m of l.hp ?? []) {
    const i = rest.indexOf(m.text);
    if (i < 0) continue;
    if (i > 0) out.push({ text: rest.slice(0, i) });
    out.push({ text: m.text, tone: m.tone });
    rest = rest.slice(i + m.text.length);
  }
  if (rest) out.push({ text: rest });
  return out;
}

/** An item in a report line: an improvement names its tile ("Farm, 1 tile W"), a Walls upgrade its stack, anything else its own name. */
function builtName(item: ProductionItem, ctx: Pick<ReportContext, 'cityPos' | 'cityWallsUpgrades'>, city: number, faction?: Faction): string {
  if (isWallsUpgrade(item)) {
    const upgrades = ctx.cityWallsUpgrades?.(city, 'before');
    return wallsUpgradeName(upgrades ?? 0, itemName({ kind: 'Building', building: 'Walls' }, faction));
  }
  const pos = item.kind === 'Improvement' ? ctx.cityPos(city) : null;
  return item.kind === 'Improvement' && pos ? improvementTitle(item, pos, null) : itemName(item, faction);
}

const isWallsUpgrade = (item: ProductionItem): boolean => item.kind === 'Building' && item.building === 'UpgradeWalls';

/** "Agra completed a Granary"-style line; a Walls upgrade names the fortification bonus reached or repair at the cap. */
function completedText(item: ProductionItem, ctx: ReportContext, city: number, faction?: Faction): string {
  if (isWallsUpgrade(item)) {
    const after = ctx.cityWallsUpgrades?.(city, 'after');
    const before = ctx.cityWallsUpgrades?.(city, 'before');
    const walls = itemName({ kind: 'Building', building: 'Walls' }, faction);
    // At max fortification (+50%) Upgrade Walls repairs the bar instead (upgrade count stays unchanged).
    if (after != null && before != null && after === before) return t('reportCity.wallsRepaired', { city: ctx.cityName(city), walls });
    if (after != null && after > 0) return t('reportCity.wallsFortified', { city: ctx.cityName(city), walls, n: after * WALL_UPGRADE_BONUS_PERCENT });
  }
  return t('reportCity.completed', { city: ctx.cityName(city), what: builtName(item, ctx, city, faction) });
}
