// The Victory race in words, for every surface that draws it (the desktop race panel and Score ledger, the phone's
// Race page): an empire's relation as its race row says it, the hold countdown's wording, and what each empire scores
// with, one line per way to score. Pure: no JSX, no store.
import { relationWith, warDeclaration } from './diplomacy';
import { RULES } from './data';
import { counted, pluralPeople } from './plural';
import type { Faction, Order, OrderError, PlayerView } from './types';
import { type Progress, type VpEmpire, type VpModel, type VpRow } from './vpModel';
import { formatNumber } from './l10n/numbers';
import { t } from './l10n';


/** What a race row says about the relation with its empire: a pin on the roundel, the words in its tooltip and name. */
export interface RowRelation { kind: 'war' | 'peace' | 'alliance'; declared?: boolean; isNew?: boolean; text: string; title: string }

/** A seat's relation with a rival team, as both the desktop race row and the phone's race rows show it. */
export function rowRelation(
  view: PlayerView,
  row: VpRow,
  orders: readonly Order[],
  errors: readonly OrderError[],
  newWars?: readonly { kind: string; team?: number }[],
): RowRelation | null {
  if (row.isMine || row.team === view.team) return null;
  const relation = relationWith(view, row.team);
  const declaredWar = relation?.state !== 'War' && orders.some((o, i) =>
    o.type === 'DeclareWar' && o.against === row.team && !errors.some((e) => e.index === i));
  if (declaredWar) {
    // A surprise war starts this turn; one that breaks an Alliance starts next turn (the War plate says the same).
    const war = warDeclaration(view, row.team);
    const starts = 'action' in war && war.action.effective_turn > view.turn
      ? t('ui.race.rel.startsTurn', { turn: war.action.effective_turn })
      : t('ui.race.rel.startsThis');
    return { kind: 'war', declared: true, text: t('ui.race.rel.warDeclared'), title: t('ui.race.rel.warDeclaredTitle', { starts }) };
  }
  const state = relation?.state ?? 'War';
  // An Alliance offer queued this turn shows on the empire's row too (the coalition strip queues them).
  if (state === 'Peace' && orders.some((o) => o.type === 'ProposeTreaty' && o.kind === 'Alliance' && o.to === row.team)) {
    return { kind: 'peace', text: t('ui.race.rel.allianceOffered'), title: t('ui.race.rel.allianceOfferedTitle') };
  }
  const isNew = state === 'War' && !!newWars?.some((a) => a.kind === 'war' && a.team === row.team);
  const guarantee = !relation?.security && (relation?.guarantee_until ?? 0) > view.turn ? ` ≤${relation!.guarantee_until - 1}` : '';
  return {
    kind: state.toLowerCase() as RowRelation['kind'], isNew,
    text: `${t(`ui.race.rel.${state}`)}${isNew ? t('ui.race.rel.new') : ''}${guarantee}`,
    title: relation?.security ? t('ui.race.rel.allianceUntil', { turn: relation.security.protected_until }) : relation?.guarantee_until ? t('ui.race.rel.peaceUntil', { turn: relation.guarantee_until - 1 }) : t(`ui.race.rel.${state}`),
  };
}

/** Whether an empire's name takes a plural verb: several peoples, or one named in the plural ("Mongols win"). */
export const rowIsPlural = (row: Pick<VpRow, 'label' | 'members' | 'unmet'>) => !row.unmet && (row.members.length > 1 || pluralPeople(row.label));

/** When a hold wins, in words: "in 7 turns", "in 1 turn", "this turn". */
export const holdWhen = (left: number): string => (left === 0 ? t('ui.game.race.thisTurn') : t('ui.game.race.inTurns', {
  turns: counted(left, t('names.counted.turn.one'), t('names.counted.turn.many'), t('names.counted.turn.few')),
}));

/** The countdown wording, one place: "You win in 7 turns" / "Rome wins in 1 turn" / "Mongols win this turn". */
export function holdWords(row: VpRow): string {
  const wins = rowIsPlural(row) ? t('ui.game.race.win') : t('ui.game.race.wins');
  // An unmet holder's name is not public: only its VP is.
  const mine = row.isMine ? (row.members.length > 1 ? t('ui.game.race.yourTeamWins') : t('ui.game.race.youWin')) : `${row.unmet ? t('ui.race.unknownEmpire') : row.label} ${wins}`;
  return `${mine} ${holdWhen(row.hold!.left)}`;
}

/** The countdown with the fact first, for a narrow strip that must never cut it: "Wins in 7 turns", "You win in 1 turn". */
export function holdHeadline(row: VpRow): string {
  const lead = row.isMine ? (row.members.length > 1 ? t('ui.game.race.yourTeamWins') : t('ui.game.race.youWin')) : t('ui.game.race.winsHeadline');
  return `${lead} ${holdWhen(row.hold!.left)}`;
}

/** One way an empire scores, in words: its icon, what it is, what it holds or has done, its VP, and your own progress. */
export interface LedgerLine {
  key: string;
  kind: 'goal' | 'work' | 'capital' | 'age';
  icon: string;
  label: string;
  value: string;
  vp: number;
  /** Your own faction goal under way: the meter only you can see. */
  progress?: Progress;
}

/**
 * Each way an empire scores, as lines: its faction goals (scored, then its own if not yet), world wonders held or under
 * way, rival capitals and Ages. An unmet empire has none: only its VP is public.
 */
/** How a held goal is lost: the Reserve below its Gold (core `goals::spec`), the rest when their city or work is taken. */
function lostHow(faction: Faction | undefined): string {
  if (faction === 'Switzerland') return t('ui.race.lines.lostGold', { n: formatNumber(RULES.factionGoals.Switzerland.target) });
  return t('ui.race.lines.canBeLost');
}

export function ledgerLines(model: VpModel, e: VpEmpire): LedgerLine[] {
  if (e.unmet) return [];
  const lines: LedgerLine[] = [];
  const goals = e.held.filter((s) => s.kind === 'goal');
  const g = e.goal;
  const ownScored = goals.some((s) => s.id === g.id);
  for (const s of goals) lines.push({ key: s.id, kind: 'goal', icon: s.icon, label: s.only && s.only !== e.id ? t('ui.race.lines.heldGoal') : t('ui.race.lines.factionGoal'), value: `${s.name}${s.live || s.held ? t('ui.race.lines.heldLost', { how: lostHow(s.faction) }) : t('ui.race.lines.done')}`, vp: s.vp });
  if (!ownScored) {
    const done = g.owners.length > 0;
    const status = done ? t('ui.race.lines.heldBy', { who: model.empires.find((x) => x.id === g.owners[0])?.name ?? t('ui.race.ledger.anotherEmpire') }) : t('ui.race.lines.notYet');
    lines.push({ key: g.id, kind: 'goal', icon: g.icon, label: t('ui.race.lines.factionGoal'), value: `${g.name} · ${status}`, vp: 0, ...(e.isMe && g.progress && !done ? { progress: g.progress } : {}) });
  }
  for (const s of model.works) {
    const f = s.facts.find((x) => x.id === e.id);
    if (s.owners.includes(e.id)) lines.push({ key: s.id, kind: 'work', icon: s.icon, label: t('ui.race.ledger.worldWonderTitle'), value: f?.label ?? s.name, vp: s.vp });
    else if (f?.label) lines.push({ key: s.id, kind: 'work', icon: s.icon, label: t('ui.race.ledger.worldWonderTitle'), value: t('ui.race.lines.building', { what: f.label }), vp: 0 });
  }
  if (!model.works.some((s) => s.owners.includes(e.id) || s.facts.some((f) => f.id === e.id && f.label))) lines.push({ key: 'work', kind: 'work', icon: 'vp', label: t('ui.race.ledger.worldWonderTitle'), value: t('ui.race.lines.none'), vp: 0 });
  const caps = model.capitals.find((c) => c.owner === e.id)?.names ?? [];
  lines.push({ key: 'caps', kind: 'capital', icon: 'city', label: t('ui.race.ledger.rivalCapitals'), value: caps.length ? caps.join(', ') : t('ui.race.lines.noneHeld'), vp: caps.length });
  const ages = model.eras.filter((s) => s.era!.scored.includes(e.id));
  if (model.eras.length) lines.push({ key: 'ages', kind: 'age', icon: 'milestone-six-techs', label: t('ui.race.lines.ages'), value: ages.length ? ages.map((s) => s.era!.eraName).join(', ') : t('ui.race.lines.noneScored'), vp: ages.reduce((n, s) => n + s.vp, 0) });
  return lines;
}

/** An army this many times yours or more reads red (cf. Civ 6's rival list: a threat is visible at a glance). */
export const STRONG_ARMY_RATIO = 1.5;

export interface RivalStats { gold: number; army: number; cities: number; science: number }

/** A team's public numbers: its members' Gold, army, cities and Science per turn added up. */
export function teamStats(view: PlayerView, row: VpRow): RivalStats {
  const members = view.players.filter((p) => row.members.some((m) => m.id === p.id));
  const sum = (f: (p: (typeof members)[number]) => number | undefined) => members.reduce((n, p) => n + (p.alive ? f(p) ?? 0 : 0), 0);
  return { gold: sum((p) => p.gold), army: sum((p) => p.army), cities: sum((p) => p.cities), science: sum((p) => p.science) };
}
