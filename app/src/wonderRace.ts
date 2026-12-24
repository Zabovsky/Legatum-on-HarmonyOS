import { BUILDING_NAME, itemName, sameItem, theName } from './data';
import { pluralName, counted } from './plural';
import { empireOfPlayer } from './empires';
import type { BuildingKind, CityDetail, CityView, Faction, GreatWorkView, PlayerView } from './types';
import { formatNumber } from './l10n/numbers';
import { t } from './l10n';

const turnWord = (n: number) => counted(n, t('names.counted.turn.one'), t('names.counted.turn.many'), t('names.counted.turn.few'));


/**
 * A lost world-wonder race in one wording everywhere (legatum-ui, user 2026-11-07, Thun T92):
 * the rival, the wonder, and what the core did with the banked Production
 * (`rules/cities.rs::resolve_wonder_race`: half of it, rounded down, returns as Gold).
 */
export function wonderLostHeadline(rival: string, building: BuildingKind, city: string, active = true): string {
  return t(active ? 'ui.city.wonder.lostActive' : 'ui.city.wonder.lostQueued', { rival, wonder: theName(BUILDING_NAME[building]), city });
}

/** The refund sentence, or '' when nothing had been put into it. */
export function wonderLostRefund(production: number, gold: number, city: string): string {
  return production > 0
    ? t('ui.city.wonder.lostRefund', { gold: formatNumber(gold), production: formatNumber(production), city })
    : '';
}

/** The headline and refund as one line (report, moment card). */
export function wonderLostLine(rival: string, building: BuildingKind, city: string, production: number, gold: number, active = true): string {
  return [wonderLostHeadline(rival, building, city, active), wonderLostRefund(production, gold, city)].filter(Boolean).join(' ');
}

/**
 * The stopped city's queue head, only when it can't start by itself: its own reason
 * (`ProductionOption.resource_blocker`). A head that can start needs no sentence: the queue line says it waits.
 */
export function blockedQueueHead(detail: CityDetail, faction?: Faction): string {
  const head = detail.production_queue?.[0];
  if (!head) return '';
  const blocker = detail.options.find((o) => sameItem(o.item, head))?.resource_blocker;
  return blocker ? t('ui.city.wonder.blockedQueueHead', { name: itemName(head, faction), why: blocker.replace(/\.$/, '') }) : '';
}

/** The stopped city's decision: why it has nothing to build, and the choice it wants. */
export function wonderLostDecision(view: Pick<PlayerView, 'players'>, city: Pick<CityView, 'name'>, detail: CityDetail, faction?: Faction): string | null {
  const loss = detail.wonder_lost;
  if (!loss) return null;
  const blocked = blockedQueueHead(detail, faction);
  return t('ui.city.wonder.lostChoice', {
    line: wonderLostLine(empireOfPlayer(view, loss.winner), loss.building, city.name, loss.production, loss.gold),
    city: city.name,
    blocked: blocked ? ` ${blocked}` : '',
  });
}

/** Turns a rival's public wonder build needs at its public rate, or null when its rate is unknown. */
export function rivalTurnsLeft(work: GreatWorkView): number | null {
  if (work.production_per_turn <= 0) return null;
  return Math.max(1, Math.ceil(Math.max(0, work.cost - work.progress) / work.production_per_turn));
}

/** Met rivals building this wonder now, nearest to finishing first (public: `projects::great_work_views`). */
export function rivalBuilders(view: Pick<PlayerView, 'players' | 'great_works' | 'me' | 'team' | 'diplomacy'>, building: BuildingKind): { name: string; turns: number | null }[] {
  return (view.great_works ?? [])
    .filter((w) => w.building === building && w.player !== view.me)
    .flatMap((w) => {
      const p = view.players.find((candidate) => candidate.id === w.player);
      if (!p || !(p.team === view.team || view.diplomacy.met?.includes(p.team))) return [];
      return [{ name: empireOfPlayer(view, w.player), turns: rivalTurnsLeft(w) }];
    })
    .sort((a, b) => (a.turns ?? Infinity) - (b.turns ?? Infinity));
}

/** "India (about 2 turns)". */
export function rivalBuilderText(r: { name: string; turns: number | null }): string {
  return r.turns === null ? r.name : t('ui.city.wonder.rivalTurns', { name: r.name, turns: turnWord(r.turns) });
}

/**
 * The race warning on a city building a world wonder that a met rival is also building: the
 * fastest rival's public pace against this city's own.
 */
export function wonderRaceWarning(view: Pick<PlayerView, 'players' | 'great_works' | 'me' | 'team' | 'diplomacy'>, cityName: string, building: BuildingKind, ownTurns: number | null): string | null {
  const rivals = rivalBuilders(view, building);
  if (!rivals.length) return null;
  const first = rivals[0];
  const wonder = BUILDING_NAME[building];
  const others = rivals.length > 1 ? t('ui.city.wonder.raceOthers', {
    names: rivals.slice(1).map((r) => r.name).join(', '),
    verb: rivals.length > 2 || pluralName(rivals[1].name) ? 'are' : 'is',
  }) : '';
  const own = ownTurns && ownTurns > 0 ? ownTurns : null;
  // Ahead: say so first. Same turn counts as behind, since resolution order decides a tie.
  if (own !== null && first.turns !== null && own < first.turns) {
    return t('ui.city.wonder.raceAhead', { city: cityName, wonder: theName(wonder), own: turnWord(own), rival: first.name, rivalTurns: turnWord(first.turns!), others });
  }
  const pace = first.turns === null ? '' : t('ui.city.wonder.racePace', { turns: turnWord(first.turns) });
  return t('ui.city.wonder.raceBehind', {
    rival: first.name,
    verb: pluralName(first.name) ? 'are' : 'is',
    wonder: theName(wonder),
    pace,
    needs: own !== null ? t('ui.city.wonder.raceNeeds', { city: cityName, n: own }) : '',
    finish: pluralName(first.name) ? 'finish' : 'finishes',
    city: cityName,
    others,
  });
}
