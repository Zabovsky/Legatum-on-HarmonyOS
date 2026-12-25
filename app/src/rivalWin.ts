// The plain facts and actions a view can offer against a team close to winning: how far it is from the target, who is already at
// War with it, whether you can declare War on it, and which Alliance offers to its enemies you may make. Read from the viewer's
// own PlayerView only; every sentence about a rule comes from the diplomacy actions the engine already validated.
import { isNoGoldPlayer } from './data';
import { headNameIfMet, headNamesIfMet, isTeamAlive, unmetTeam, upkeepPrice, upkeepWaiver } from './empires';
import { otherTeam, relationWith, warDeclaration } from './diplomacy';
import type { DiplomaticAction, Order, PactPart, PactView, PlayerView, TeamId } from './types';
import { formatNumber } from './l10n/numbers';
import { getLanguage, t } from './l10n';
import { peopleCase, peopleName, peopleWith } from './l10n/people';
import { pluralName, pluralWord } from './plural';

const isRu = () => getLanguage() === 'ru';
/** A name as the catalog reads it: English keeps "the Celts"; Russian takes the people's nominative. */
const whoName = (name: string) => (isRu() ? peopleName(name.replace(/\bthe /g, '')) : name);
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);


/** A team this many VP short of its target is "close": the near-victory warning's threshold. */
export const NEAR_VP = 2;

/**
 * A rival this many VP ahead of the next team gets the "join the coalition" strip on its race row. Measured on 418
 * finished web games (2026-12-04): the first time a team leads the next by 2 VP it goes on to win about 30% of the time,
 * by 3 VP about 70%, by 4 VP about 88%. Three is where a lead starts to decide the game while others can still stop it.
 */
export const COALITION_LEAD = 3;

export interface RivalWin {
  team: TeamId;
  vp: number;
  target: number;
  /** VP left to the target; 0 while it holds it. */
  left: number;
  /** Teams at War with it, you first when you are. */
  atWar: TeamId[];
  /** Declaring War on it: the legal declaration, a reason it is blocked, or null when you are already at War (or it is an ally). */
  declare: { action: DiplomaticAction } | { blocked: string } | null;
  /** Alliance offers to its enemies you may make now. */
  offers: { team: TeamId; action: DiplomaticAction }[];
}

/** The standing of `team` against its target, from `view`, or null for your own team or one out of the game. */
export function rivalWin(view: PlayerView, team: TeamId): RivalWin | null {
  const standing = view.standings?.find((s) => s.team === team);
  if (!standing || team === view.team || !isTeamAlive(view, team)) return null;
  const relations = view.diplomacy?.relations ?? [];
  const enemies = relations.filter((r) => r.state === 'War' && (r.a === team || r.b === team)).map((r) => (r.a === team ? r.b : r.a)).filter((t) => isTeamAlive(view, t));
  const atWar = [...enemies.filter((t) => t === view.team), ...enemies.filter((t) => t !== view.team)];
  const rel = relationWith(view, team);
  const declare = rel?.state === 'War' || rel?.state === 'Alliance' ? null : warDeclaration(view, team);
  const offers = enemies.filter((t) => t !== view.team).flatMap((t) => {
    const action = view.diplomacy.actions.find((a) => a.order.type === 'ProposeTreaty' && a.order.kind === 'Alliance' && a.order.to === t && !a.blocked_reason);
    return action ? [{ team: t, action }] : [];
  });
  return { team, vp: standing.vp, target: standing.target, left: Math.max(0, standing.target - standing.vp), atWar, declare, offers };
}

/** The leading rival that is close to winning, or already holding its target: the one the race panel warns about. */
export function nearestRival(view: PlayerView): RivalWin | null {
  // As the core's `pact::pact_target`: a team holding its target first (the longest hold), then the fewest VP left to
  // win, then the lower team id, so a two-seat team's raw VP never outranks a solo holder.
  const held = (s: { victory_hold?: { turns_held: number } | null }) => s.victory_hold?.turns_held ?? 0;
  const close = (view.standings ?? []).filter((s) => s.team !== view.team && (held(s) > 0 || s.vp >= s.target - NEAR_VP))
    .sort((a, b) => held(b) - held(a) || (a.target - a.vp) - (b.target - b.vp) || a.team - b.team)
    .map((s) => rivalWin(view, s.team)).filter((r): r is RivalWin => r !== null);
  return close[0] ?? null;
}

/** A rival team's lead in VP over the next living team, counted on a 10-VP race so a two-seat team (target 20) compares fairly. */
function raceLead(view: PlayerView): { team: TeamId; lead: number } | null {
  const scaled = (view.standings ?? []).filter((s) => isTeamAlive(view, s.team) && s.target > 0)
    .map((s) => ({ team: s.team, score: (10 * s.vp) / s.target })).sort((a, b) => b.score - a.score);
  if (scaled.length < 2) return null;
  const lead = Math.floor(scaled[0].score - scaled[1].score + 1e-9);
  return lead > 0 ? { team: scaled[0].team, lead } : null;
}

/** An Alliance offer's Gold: "60 Gold now and 1 Gold a turn" (empty when free). One wording for the strip, the War plate and the alarm.
 * `upkeep` off leaves the upkeep out, for a caller that says it in a note of its own (`waiverNote`).
 * The Inca use no Gold, so they never owe any. */
export function allianceCost(action: DiplomaticAction, view: PlayerView, upkeep = true): string {
  return [action.cost > 0 ? t('postgame.rw.goldNow', { n: action.cost }) : '', upkeep && !isNoGoldPlayer(view) && (action.upkeep ?? 0) > 0 ? upkeepPrice(action.upkeep!, upkeepWaiver(view, otherTeam(view, action.order))) : ''].filter(Boolean).join(isRu() ? ' и ' : ' and ');
}

/** Why these Alliance offers cost no upkeep now, and what each costs later, when one War covers them all; else null.
 * The caller then leaves the upkeep out of each offer's cost (`allianceCost`), so no line states a price and then denies it. */
export function waiverNote(view: PlayerView, offers: readonly { team: TeamId; action: DiplomaticAction }[]): string | null {
  if (isNoGoldPlayer(view)) return null;
  const enemies = offers.map(({ team, action }) => ((action.upkeep ?? 0) > 0 ? view.diplomacy.upkeep_waivers?.find(([partner]) => partner === team)?.[1] : undefined));
  const enemy = enemies[0];
  if (enemy === undefined || enemies.some((e) => e !== enemy)) return null;
  const upkeep = offers[0]!.action.upkeep;
  const hn = headNameIfMet(view, enemy);
  const name = isRu() ? (unmetTeam(view, enemy) ? t('postgame.rw.unknownIns') : peopleWith(whoName(hn))) : hn;
  return enemies.length > 1
    ? t('postgame.rw.waiverLong', { name, n: upkeep })
    : t('postgame.rw.waiverShort', { name, n: upkeep });
}

/** The rival the race panel asks you to stand against, with its lead over the next team (0 when none leads by a whole VP). */
export interface CoalitionTarget extends RivalWin { lead: number }

/**
 * The rival the race panel offers a coalition against: one close to winning or holding its target (`nearestRival`), or
 * else the race leader once it leads the next team by `COALITION_LEAD` VP. Never you, your team or an ally.
 */
export function coalitionTarget(view: PlayerView): CoalitionTarget | null {
  const leader = raceLead(view);
  const near = nearestRival(view);
  const rival = near ?? (leader && leader.lead >= COALITION_LEAD ? rivalWin(view, leader.team) : null);
  if (!rival || relationWith(view, rival.team)?.state === 'Alliance') return null;
  return { ...rival, lead: leader?.team === rival.team ? leader.lead : 0 };
}

/** "The Swiss lead the race by 3 VP." / "The Swiss are 2 VP from winning." (peoples are plural, as in the alarms' headlines). */
export function coalitionLine(view: PlayerView, r: CoalitionTarget): string {
  if (r.left > NEAR_VP) {
    if (unmetTeam(view, r.team)) return t('postgame.rw.leadLine', { name: t('postgame.unknownEmpire'), verb: t('postgame.rw.leadOne'), n: r.lead });
    const name = cap(whoName(headNameIfMet(view, r.team)));
    return t('postgame.rw.leadLine', { name, verb: t(pluralName(name) ? 'postgame.rw.leadMany' : 'postgame.rw.leadOne'), n: r.lead });
  }
  return rivalLine(view, r);
}

/** "The Swiss are 2 VP from winning." / "The Swiss have 10 VP and are holding it." (peoples are plural, as in the alarms' headlines). */
export function rivalLine(view: PlayerView, r: RivalWin): string {
  // An empire you haven't met stays unnamed (`unmetTeam`), and takes the singular verb.
  if (unmetTeam(view, r.team)) return r.left > 0 ? t('postgame.rw.unknownWin', { n: r.left }) : t('postgame.rw.unknownHold', { vp: r.vp });
  const name = cap(whoName(headNameIfMet(view, r.team)));
  return r.left > 0 ? t('postgame.rw.winNamed', { name: isRu() ? peopleCase(name, 'dat') : name, n: r.left })
    : t('postgame.rw.holdNamed', { name: isRu() ? peopleCase(name, 'gen') : name, vp: r.vp });
}

/** "At War with them: you, the Celts." (null when nobody is). */
export function atWarLine(view: PlayerView, r: RivalWin): string | null {
  return r.atWar.length ? t('postgame.rw.atWarLine', { list: headNamesIfMet(view, r.atWar, t('postgame.youLower')).join(', ') }) : null;
}

/** The coalition against `team` (core `DiplomacyView::pact`, rules 97), or null when there is none to show. */
export function pactAgainst(view: PlayerView, team: TeamId): PactView | null {
  const pact = view.diplomacy?.pact;
  return pact && pact.target === team ? pact : null;
}

/** The pact's members at War with its target, and those still to declare (admitted after the launch). */
function splitAtWar(view: PlayerView, pact: PactView): [TeamId[], TeamId[]] {
  const war = (t: TeamId) => (view.diplomacy?.relations ?? []).some((r) => ((r.a === t && r.b === pact.target) || (r.b === t && r.a === pact.target)) && r.state === 'War');
  return [pact.members.filter(war), pact.members.filter((t) => !war(t))];
}

/** "410 of 1,160": the pact's army points near the target against the launch line, kept on one line. */
export function pactFigure(pact: PactView): string {
  const need = Math.ceil((pact.target_strength * pact.launch_percent) / 100);
  return t('postgame.rw.figureOf', { a: formatNumber(pact.strength), b: formatNumber(need) }).replace(/ /g, '\u00a0');
}

/**
 * The pact figure's breakdown (pillar 5): one row per member, "The Celts: 600 army points, 12 tiles away" with the points it
 * adds, then the total against the launch line. Null with no rows (before anyone joins, or after the launch).
 */
export function pactBreakdown(view: PlayerView, pact: PactView): { rows: [string, number][]; total: number; need: number } | null {
  if (!pact.parts?.length) return null;
  const name = (team: TeamId) => (team === view.team ? t('postgame.you') : cap(whoName(headNameIfMet(view, team))));
  // Why a row's points differ from its army, on the row itself (pillar 5).
  const why = (p: PactPart) => {
    const them = pact.target === view.team ? 'you' : 'them';
    if (!p.counted) return t(them === 'you' ? 'postgame.rw.whyWarYou' : 'postgame.rw.whyWarThem');
    if (p.no_city !== undefined) return p.no_city === p.team ? t(p.team === view.team ? 'postgame.rw.noCitiesYou' : 'postgame.rw.noCitiesIt') : t(them === 'you' ? 'postgame.rw.noCitiesYouFull' : 'postgame.rw.noCitiesTheyFull');
    // An exact distance only between the bands, where the percent already gives it away.
    if (p.reach >= 100) return t('postgame.rw.reachFull');
    if (p.reach <= 0 || p.distance === undefined) return t('postgame.rw.reachNone');
    return t('postgame.rw.reachPart', { distance: p.distance, tiles: pluralWord(p.distance, t('postgame.rw.tileOne'), t('postgame.rw.tileMany'), t('postgame.rw.tileFew')), reach: p.reach });
  };
  return {
    rows: pact.parts.map((p) => [`${name(p.team)}: ${formatNumber(p.army)}, ${why(p)}`, p.points]),
    total: pact.strength,
    need: Math.ceil((pact.target_strength * pact.launch_percent) / 100),
  };
}

/** Why a figure can be enough and still wait: a launch on army points needs two members who can declare War. */
export function pactTwoNote(pact: PactView): string {
  if (pact.members.length < 2) return t('postgame.rw.noteTwo');
  const able = pact.parts ? pact.parts.filter((p) => p.counted).length : pact.members.length;
  return able < 2 ? t('postgame.rw.noteTwoWar') : '';
}

/** Under the breakdown: how distance scales a member's army (core `pact::FULL_REACH` and `NO_REACH`). */
export const pactReachRule = (againstYou: boolean) =>
  t('postgame.rw.reachRule', { whose: t(againstYou ? 'postgame.rw.whoseYours' : 'postgame.rw.whoseTheirs') });

/**
 * The coalition's facts in one line, or null before anyone joins: "Coalition: you, the Celts. Army points near them:
 * 820 of 1,160." / "...: 410 of 1,160. Army points only count with two members." / "The coalition is at War with them: you, the Celts."
 * The rule itself is in the Join button's tooltip and in the Guide.
 */
export function pactLine(view: PlayerView, pact: PactView): string | null {
  if (!pact.members.length) return null;
  const list = (ts: TeamId[]) => headNamesIfMet(view, ts, t('postgame.youLower')).join(', ');
  if (pact.launched !== undefined) {
    // A member admitted after the launch declares at its next turn: it is listed, but not as at War yet.
    const [fighting, joining] = splitAtWar(view, pact);
    return [fighting.length ? t('postgame.rw.pactAtWarThem', { list: list(fighting) }) : '',
      joining.length === 1 && joining[0] === view.team ? t('postgame.rw.youDeclareNext')
        : joining.length ? t('postgame.rw.declareNext', { list: list(joining) }) : ''].filter(Boolean).join(' ');
  }
  return t('postgame.rw.pactHead', { list: list(pact.members), figure: pactFigure(pact), note: pactTwoNote(pact) });
}

/** The declare button's label when the click also adds you to the pact: it declares War, so it says so first. */
export const DECLARE_AND_JOIN = t('postgame.rw.declareJoin');

/**
 * The coalition strip's declare button label, shared with the advisor so it never names a button that isn't there:
 * "Declare War and join" only when the click really adds you to the pact, else what it does. A move that declares War
 * always starts "Declare War".
 */
export function joinButtonLabel(view: PlayerView, team: TeamId, allies: readonly TeamId[], orders: readonly Order[]): string {
  if (!allies.length) {
    const hn = headNameIfMet(view, team);
    const nameDat = isRu() ? (unmetTeam(view, team) ? t('postgame.rw.unknownDat') : peopleCase(whoName(hn), 'dat')) : hn;
    return t('postgame.rw.joinOn', { name: hn, nameDat });
  }
  if (pledgesWithWar(view, team, allies, orders)) return DECLARE_AND_JOIN;
  // A member of a launched coalition still to declare does so next turn anyway: the button only brings that forward.
  return allyWarLabel(view, team, allies.length);
}

/** "Declare War and offer an Alliance", with "now" for a launched coalition member still to declare (the strip and the War plate). */
export function allyWarLabel(view: PlayerView, team: TeamId, allies: number): string {
  const pact = view.diplomacy?.pact;
  const now = !!pact && pact.target === team && pact.launched !== undefined && splitAtWar(view, pact)[1].includes(view.team);
  // Whole labels, so tests and the e2e-strings gate can find each one.
  if (now) return allies > 1 ? t('postgame.rw.joinNowAlliances') : t('postgame.rw.joinNowAlliance');
  return allies > 1 ? t('postgame.rw.joinAlliances') : t('postgame.rw.joinAlliance');
}

/** The hover text of the strip's Declare War button when it also offers Alliances: what one click does, in short sentences. */
export function declareWithAlliesHint(people: string, allies: readonly string[], joins: boolean): string {
  const kind = t(allies.length > 1 ? 'postgame.rw.kindAlliances' : 'postgame.rw.kindAlliance');
  const list = andList(isRu() ? allies.map((n) => peopleCase(n.replace(/\bthe /g, ''), 'dat')) : [...allies]);
  const peopleDat = isRu() ? peopleCase(people.replace(/\bthe /g, ''), 'dat') : people;
  return t('postgame.rw.hint', { people, peopleDat, kind, list, joins: joins ? t('postgame.rw.hintJoin') : '' });
}

/** "the Celts", "the Celts and the Mongols", "the Celts, the Mongols and the Swiss". A team of two is already
 * "the Swiss and the Indians", so a list with one takes a comma before its own "and": "the Swiss and the Indians, and the Celts". */
export function andList(names: readonly string[]): string {
  if (names.length < 2) return names.join('');
  const and = isRu() ? ' и ' : ' and ';
  const last = names.some((n) => n.includes(and)) ? `,${and}` : and;
  return `${names.slice(0, -1).join(', ')}${last}${names[names.length - 1]}`;
}

/**
 * Joining the coalition on the ally path pledges too (rules 97): the pact against `team` is open to the viewer and no
 * pledge is queued yet (one per turn). The strip, the alarm, the War plate, the toast and the command all ask this, so
 * none promises a pledge that the command won't add.
 */
export function pledgesWithWar(view: PlayerView, team: TeamId, allies: readonly TeamId[], orders: readonly Order[]): boolean {
  const pact = view.diplomacy?.pact;
  return allies.length > 0 && !!pact && pact.target === team && !pact.members.includes(view.team) && !pact.join_blocked
    && !orders.some((o) => o.type === 'Coalition');
}

/**
 * The coalition against the viewer's own team, for the race panel: who has joined (the headline) and how close it is to
 * War (the second line), or null when nobody has joined. Launched, only the headline.
 */
export function pactAgainstYouLine(view: PlayerView, pact: PactView): { head: string; detail: string | null } | null {
  if (pact.target !== view.team || !pact.members.length) return null;
  const list = (ts: TeamId[]) => headNamesIfMet(view, ts).join(', ');
  if (pact.launched !== undefined) {
    const [fighting, joining] = splitAtWar(view, pact);
    return fighting.length
      ? { head: t('postgame.rw.pactAtWarYou', { list: list(fighting) }), detail: joining.length ? t('postgame.rw.declareNext', { list: list(joining) }) : null }
      : { head: t('postgame.rw.pactDeclaresNext', { list: andList(headNamesIfMet(view, joining)) }), detail: null };
  }
  return {
    head: t('postgame.rw.pactAgainstYou', { list: list(pact.members) }),
    detail: t('postgame.rw.pactFigureYou', { figure: pactFigure(pact), note: pactTwoNote(pact) }),
  };
}

/**
 * For the Declare War plate: declaring War on a member of the coalition against you launches it (rules 97), so every
 * other member declares War on you in the same turn. Null when `team` is not a member or the coalition has launched.
 */
export function pactLaunchLine(view: PlayerView, team: TeamId): string | null {
  const others = pactLaunchTeams(view, team);
  return others.length ? t('postgame.rw.pactLaunchRest', { list: andList(headNamesIfMet(view, others)) }) : null;
}

/** The other members of the coalition against you that declaring War on member `team` brings in (none once it has launched). */
export function pactLaunchTeams(view: PlayerView, team: TeamId): TeamId[] {
  const pact = view.diplomacy?.pact;
  if (!pact || pact.target !== view.team || pact.launched !== undefined || !pact.members.includes(team)) return [];
  return pact.members.filter((t) => t !== team);
}

/** When the coalition against you declares War, for the tooltip on its figure. */
export const PACT_AGAINST_YOU_RULE = t('postgame.rw.pactAgainstYouRule');

/** What joining promises, for the Join button's tooltip. */
export function pactRule(view: PlayerView, pact: PactView): string {
  const hn = headNameIfMet(view, pact.target);
  const unmet = unmetTeam(view, pact.target);
  const people = isRu() ? (unmet ? t('postgame.unknownEmpire') : whoName(hn)) : hn;
  const have = /^an? /i.test(hn) ? t('postgame.rw.hasOne') : t('postgame.rw.hasMany');
  return t('postgame.rw.pactRuleText', {
    people, have,
    peopleDat: isRu() ? (unmet ? t('postgame.rw.unknownDat') : peopleCase(people, 'dat')) : people,
    peopleGen: isRu() ? (unmet ? t('postgame.rw.unknownGen') : peopleCase(people, 'gen')) : people,
  });
}
