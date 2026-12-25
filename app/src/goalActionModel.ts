// The faction goal's one-time action as both layouts show it: which action the viewer's faction has, whether it can be
// ordered, the row that offers it and the confirm that orders it. The desktop draws it in ui/GoalActions.tsx (the race
// panel's row and GoalActionDialog); the phone as a This turn row and a plate (mobile/sheets/GoalPlate.tsx).
// No markup and no store here: every number comes from the view, the wording of the goal from `FACTION_GOAL`.
import { FACTION_GOAL, RULES, SWARM_GOAL, factionGoalVp, itemName, type FactionGoal } from './data';
import { empireOfPlayer } from './empires';
import { pendingAction, pendingRetire, retireEntry, setAction } from './goalActions';
import { tombBlockerPhrase } from './goalCities';
import { clearUnitOrder } from './orders';
import { diploVerb } from './diploL10n';
import { t } from './l10n';
import type { Faction, GoalCityView, Hex, Order, PlayerView, UnitId } from './types';

export type GoalKind = 'Swarm' | 'Sakoku' | 'Broadcast' | 'CallTheWild' | 'Tomb' | 'ScorchedEarth';
/** What the confirm weighs (the store's `goalDialog`). */
export type GoalDialog = 'Swarm' | 'Sakoku' | 'SakokuReopen' | 'Broadcast' | 'CallTheWild' | 'RetireVeteran' | 'Tomb' | 'TombPause' | 'ScorchedEarth';

/** Which of the viewer's goal actions exists (the faction's) and whether it can be ordered. */
export function goalActionState(view: PlayerView, orders: readonly Order[]): { kind: GoalKind; blocker: string | null; ordered: boolean } | null {
  const swarm = view.actions?.swarm, sakoku = view.actions?.sakoku, broadcast = view.actions?.broadcast, wild = view.actions?.wild, tomb = view.actions?.tomb, se = view.actions?.scorched_earth;
  const kind: GoalKind | null = swarm ? 'Swarm' : sakoku ? 'Sakoku' : broadcast ? 'Broadcast' : wild ? 'CallTheWild' : tomb ? 'Tomb' : se ? 'ScorchedEarth' : null;
  if (!kind) return null;
  const blocker = (kind === 'Swarm' ? swarm?.blocker : kind === 'Sakoku' ? sakoku?.blocker : kind === 'Broadcast' ? broadcast?.blocker : kind === 'Tomb' ? tomb?.blocker : kind === 'ScorchedEarth' ? se?.blocker : wild?.blocker) ?? null;
  return { kind, blocker, ordered: !!pendingAction(orders, kind) };
}

/** The confirm an action opens: Sakoku is one action that closes an open country and reopens a closed one; the Royal Tomb is built and paused the same way. */
export const goalDialogFor = (view: PlayerView, kind: GoalKind): Exclude<GoalDialog, 'RetireVeteran'> =>
  kind === 'Sakoku' ? (view.actions?.sakoku?.closed ? 'SakokuReopen' : 'Sakoku') : kind === 'Tomb' ? (view.actions?.tomb?.working ? 'TombPause' : 'Tomb') : kind;

/** The goal the action serves (the Swarm is the Aztecs' own rite, under its own name). */
export const goalOf = (faction: Faction, kind: GoalKind | GoalDialog): FactionGoal => (kind === 'Swarm' ? SWARM_GOAL : FACTION_GOAL[faction]);

/** Whether the confirm still has something to order (the view moved on: the action was taken, or the veteran is gone). */
export function goalDialogAvailable(view: PlayerView, dialog: GoalDialog, unit: UnitId | null): boolean {
  if (view.finished) return false;
  const a = view.actions;
  switch (dialog) {
    case 'Swarm': return !!a?.swarm;
    case 'Sakoku': return !!a?.sakoku && !a.sakoku.closed;
    case 'SakokuReopen': return !!a?.sakoku?.closed;
    case 'Broadcast': return !!a?.broadcast;
    case 'CallTheWild': return !!a?.wild;
    case 'RetireVeteran': return unit !== null && !!retireEntry(view, unit);
    case 'Tomb': return !!a?.tomb && !a.tomb.working;
    case 'TombPause': return !!a?.tomb?.working;
    case 'ScorchedEarth': return !!a?.scorched_earth;
  }
}

/** Why the confirm's button is off, from the core (null when it can be ordered). */
export function goalDialogBlocker(view: PlayerView, dialog: GoalDialog, unit: UnitId | null): string | null {
  const a = view.actions;
  switch (dialog) {
    case 'Swarm': return a?.swarm?.blocker ?? null;
    case 'Sakoku': return a?.sakoku?.blocker ?? null;
    case 'SakokuReopen': return null;
    case 'Broadcast': return a?.broadcast?.blocker ?? null;
    case 'CallTheWild': return a?.wild?.blocker ?? null;
    case 'Tomb': case 'TombPause': return a?.tomb?.blocker ?? null;
    case 'ScorchedEarth': return a?.scorched_earth?.blocker ?? null;
    case 'RetireVeteran': return (unit !== null ? retireEntry(view, unit)?.blocker : null) ?? null;
  }
}

/** The confirm's question. */
export function goalDialogHeading(view: PlayerView, dialog: GoalDialog): string {
  const resume = dialog === 'Tomb' && (view.actions?.tomb?.turns ?? 0) > 0;
  switch (dialog) {
    case 'Tomb': return resume ? t('ui.diplo.goal.headingTombResume') : t('ui.diplo.goal.headingTomb');
    case 'TombPause': return t('ui.diplo.goal.headingTombPause');
    case 'Swarm': return t('ui.diplo.goal.headingSwarm');
    case 'ScorchedEarth': return t('ui.diplo.goal.headingScorched');
    case 'Sakoku': return t('ui.diplo.goal.headingSakoku');
    case 'SakokuReopen': return t('ui.diplo.goal.headingReopen');
    case 'Broadcast': return t('ui.diplo.goal.headingBroadcast');
    case 'CallTheWild': return t('ui.diplo.goal.headingWild');
    case 'RetireVeteran': return t('ui.diplo.goal.headingRetire');
  }
}

/** The confirm's button: what it orders. */
export function goalDialogButton(view: PlayerView, faction: Faction, dialog: GoalDialog): string {
  const goal = goalOf(faction, dialog);
  switch (dialog) {
    case 'Tomb': return (view.actions?.tomb?.turns ?? 0) > 0 ? t('ui.diplo.goal.btnTombResume') : t('ui.diplo.goal.btnTomb');
    case 'TombPause': return t('ui.diplo.goal.btnTombPause');
    case 'RetireVeteran': return goal.unitAction ?? t('ui.diplo.goal.retireThis');
    case 'Sakoku': return t('ui.diplo.goal.btnClose');
    case 'SakokuReopen': return t('ui.diplo.goal.btnReopen');
    default: return goal.action ?? '';
  }
}

/** Pausing the tomb or reopening the country scores nothing. */
export const goalDialogScores = (dialog: GoalDialog): boolean => dialog !== 'TombPause' && dialog !== 'SakokuReopen';

/** What confirming orders, and the line the decision notice shows for it (`answerDecision`). */
export function goalDialogOrder(view: PlayerView, dialog: GoalDialog, unit: UnitId | null): { message: string; edit: (orders: Order[]) => Order[] } | null {
  if (dialog === 'RetireVeteran') {
    if (unit === null) return null;
    const retiree = view.units.find((u) => u.id === unit);
    const faction = view.players.find((p) => p.id === view.me)?.faction;
    const name = retiree ? itemName({ kind: 'Unit', unit: retiree.kind }, faction) : t('ui.diplo.goal.veteran');
    return { message: t('ui.diplo.goal.orderedRetire', { name }), edit: (o) => setAction(clearUnitOrder(o, unit), { action: 'RetireVeteran', unit }) };
  }
  if (dialog === 'Tomb' || dialog === 'TombPause') {
    return { message: dialog === 'Tomb' ? t('ui.diplo.goal.orderedTomb') : t('ui.diplo.goal.orderedPause'),
      edit: (o) => setAction(o, { action: 'Tomb', build: dialog === 'Tomb' }) };
  }
  if (dialog === 'Sakoku' || dialog === 'SakokuReopen') {
    return { message: dialog === 'Sakoku' ? t('ui.diplo.goal.orderedSakoku') : t('ui.diplo.goal.orderedReopen'),
      edit: (o) => setAction(o, { action: 'Sakoku', close: dialog === 'Sakoku' }) };
  }
  const message = dialog === 'Swarm' ? t('ui.diplo.goal.orderedSwarm')
    : dialog === 'ScorchedEarth' ? t('ui.diplo.goal.orderedScorched')
    : dialog === 'Broadcast' ? t('ui.diplo.goal.orderedBroadcast') : t('ui.diplo.goal.orderedWild');
  return { message, edit: (o) => setAction(o, { action: dialog }) };
}

/** The row that offers the action: what it is, what it scores, whether it can be taken, and its progress. */
export type GoalRow =
  | { type: 'action'; kind: GoalKind; dialog: Exclude<GoalDialog, 'RetireVeteran'>; icon: string; goalName: string; label: string; vp: number; scores: boolean; ordered: boolean; why: string | null; progress: string | null }
  | { type: 'standing'; icon: string; goalName: string; vp: number; held: boolean; line: string; at: Hex }
  | { type: 'retire'; icon: string; goalName: string; vp: number; unit: UnitId | null; again: boolean; retired: number; target: number; why: string | null };

export function goalRow(view: PlayerView, orders: readonly Order[]): GoalRow | null {
  const me = view.players.find((p) => p.id === view.me);
  if (!me || view.finished || !me.alive) return null;
  const vp = factionGoalVp(me.faction);
  const st = goalActionState(view, orders);
  if (!st) {
    const r = view.actions?.retire;
    if (!r) return null;
    const goal = FACTION_GOAL[me.faction];
    const free = r.veterans.filter((v) => !v.blocker && !pendingRetire(orders, v.unit));
    const ordered = r.veterans.filter((v) => pendingRetire(orders, v.unit)).length;
    const why = free.length ? null : r.veterans.some((v) => !v.blocker) ? t('ui.diplo.goal.already')
      : r.veterans[0]?.blocker ?? (r.shrines.length ? t('ui.diplo.goal.promoteMove', { level: r.level }) : t('ui.diplo.goal.buildAgoge'));
    return { type: 'retire', icon: goal.icon, goalName: goal.name, vp, unit: free[0]?.unit ?? null, again: ordered > 0, retired: r.retired, target: r.target, why };
  }
  const goal = goalOf(me.faction, st.kind);
  const sakoku = view.actions?.sakoku, tomb = view.actions?.tomb, wild = view.actions?.wild, se = view.actions?.scorched_earth, spare = view.actions?.swarm;
  const standing: GoalCityView | undefined = st.kind === 'Tomb' && tomb?.tomb != null ? (view.royal_tombs ?? []).find((g) => g.of === view.me) : undefined;
  if (standing) {
    const held = standing.holder === view.me;
    return { type: 'standing', icon: goal.icon, goalName: goal.name, vp, held, at: standing.at,
      line: held ? t('ui.diplo.goal.tombHeldLine', { city: standing.name }) : t('ui.diplo.goal.tombLost', { who: empireOfPlayer(view, standing.holder), verb: diploVerb(empireOfPlayer(view, standing.holder), t('ui.diplo.goal.holdVerb'), t('ui.diplo.goal.holdOne'), t('ui.diplo.goal.holdMany')), city: standing.name }) };
  }
  const why = st.blocker && !st.ordered ? (st.kind === 'Tomb' ? tombBlockerPhrase(st.blocker) : st.blocker) : null;
  const label = st.kind === 'Sakoku' ? (sakoku?.closed ? t('ui.diplo.goal.btnReopen') : t('ui.diplo.goal.btnClose'))
    : st.kind === 'Tomb' && tomb?.working ? t('ui.diplo.goal.btnTombPause') : st.kind === 'Tomb' && (tomb?.turns ?? 0) > 0 ? t('ui.diplo.goal.btnTombResume') : goal.action ?? '';
  const dialog = goalDialogFor(view, st.kind);
  const progress = st.kind === 'Sakoku' || st.kind === 'Tomb' ? view.faction_goal?.label ?? null
    : wild ? t('ui.diplo.goal.wildProgress', { have: wild.with_camp, cities: wild.cities, verb: wild.cities === 1 ? t('ui.diplo.goal.cityHas') : t('ui.diplo.goal.citiesHave'), their: wild.cities === 1 ? t('ui.diplo.goal.its') : t('ui.diplo.goal.their') })
    : se ? t('ui.diplo.goal.scorchedProgress', { have: se.standing ?? se.improvements, need: se.required }) : null;
  return {
    type: 'action', kind: st.kind, dialog, icon: goal.icon, goalName: st.kind === 'Sakoku' ? t('ui.diplo.goal.sakokuNameGoal') : goal.name, label, vp, scores: goalDialogScores(dialog), ordered: st.ordered,
    why: why ? (st.kind === 'Swarm' && spare ? t('ui.diplo.goal.spare', { spare: spare.spare, need: RULES.swarmPopulation }) : why) : null, progress,
  };
}
