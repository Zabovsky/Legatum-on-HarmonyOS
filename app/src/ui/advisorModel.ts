/** The advisor explains one decision from a Hard plan made from this seat's own view. */
import { create } from 'zustand';
import { aimSteps } from './advisorAim';
import { DISCOVERY_IDS, discoverySuggestion } from './advisorDiscovery';
import { advisorOrders } from '../automation';
import { attacksInMelee, buildingStatsFor, effectiveTurnLimit, RULES, EMBARK_TECH, improvementName, isWallsWork, itemKey, itemName, TECH_NAME, wallsRepairing, wallsUpgradeName } from '../data';
import { cityFireIsLethal } from '../cityFire';
import { placeName } from '../empires';
import { isThreat, peacefulAt } from '../diplomacy';
import { campGunsInReach, ownerName } from '../barbarians';
import { distance, hexEq, tileIndex } from '../hex';
import { cityExposed } from '../bombard';
import { UNIT_ACTIONS, canUnitFortify, effectiveResearchQueue, pendingResearchQueue, researchChosen, researchGoal } from '../orders';
import { revealedByTech } from '../resources';
import { pendingDecisions } from '../turnFlow';
import { tileCycle } from '../map/tileCycle';
import { HOLD_TURNS } from '../victoryHold';
import { isScoreGame, scoreTurnLimit } from '../score';
import { techCardUnlocks } from './techCardUnlocks';
import { YIELD_LABEL, type YieldKey } from './yieldKeys';
import { strategyTip, supportSuggestion, tipKind, type TipLog } from './advisorTips';
import type { LockLog } from './advisorTips';
import { celticSack, occupiedCityName } from './forecastWarnings';
import { perkName } from '../promotion';
import { t } from '../l10n';
import { pluralWord } from '../plural';
import { reachesThisTurn } from '../map/battlePreview';
import type { BattleForecast, BuildingKind, CityView, ImprovementKind, Event, Hex, Order, OrderError, PlayerView, TeamId, TechId, TreatyKind, UnitView } from '../types';
import type { TurnReport } from '../store';

/** Keep the old key: disabling first-game hints also disables the advisor. */
export const ADVISOR_KEY = 'legatum.first-game-hints.v2';
export type AdvisorTarget = { kind: 'tile'; hex: Hex } | { kind: 'control'; name: 'research' | 'turn' | 'race' | 'diplomacy' | 'rivalRow' | 'coalition' | 'found' | 'pillage' | 'promote' | 'renameVeteran' | 'fortify' | 'explore' | 'skip' | 'move' | 'ranged' | 'build' | 'tech' | 'queueTech' | 'researchQueue' | 'closeResearch' | 'buyTile' | 'buyConfirm' | 'buyCity' | 'buyItem' | 'automate' | 'queueBuild' | 'heal' | 'autoFire' | 'upgrade' | 'airRecon' | 'ping' | 'siege' | 'mapYields' | 'cities' | 'egyptGrow' | 'ageCardPay' | 'ageCard' | 'openCity' | 'stripOrder' | 'makeDeal' | 'giveGold' | 'goalAction'; value?: string } | null;
export interface AdvisorStep { instruction: string; key?: string; target: AdvisorTarget }
export interface Suggestion { id: string; title: string; why: string; /** A second, quieter line: how a rule works, for the first showings. */ detail?: string; steps: AdvisorStep[]; current: number; acknowledge?: boolean; tip?: boolean;
  /** Map tiles the card names (an enemy army): its placement keeps them in view where it can. */
  keepClear?: Hex[] }
export interface AdvisorContext {
  view: PlayerView;
  orders: Order[];
  errors?: OrderError[];
  selection: { kind: string; id: number } | null;
  humans: number;
  /** An online game: the turn button reads Ready even with one human in this browser. */
  remote?: boolean;
  /** True only when the live transport and a human teammate support map pings. */
  canPing?: boolean;
  /** Ping is armed: the next map tap places it. */
  pingArmed?: boolean;
  /** True when "What would it take?" AI deal Gold quotes are on offer (local games, or an online host that answers them). */
  canSuggestDeal?: boolean;
  /** What an empire asks for a treaty now (`quickTrade.ts::dealPrice`); null where that isn't known at once (online games). */
  dealPrice?: (team: TeamId, kind: TreatyKind) => number | 'refused' | null;
  /** Optional lessons pause for the rest of a turn after one is learned. */
  discoveryTurn?: number;
  yieldsVisible?: boolean;
  touch: boolean;
  /** A phone (< 700 px): always the phone-native shell, so it goes with `shell`; the desktop leader ribbon is not drawn. */
  phone?: boolean;
  /** The phone-native shell (app/src/mobile/): its turn medallion reads "Turn N". */
  shell?: boolean;
  /** The phone shell's empire page that is open (Diplomacy with a team), else null: a diplomacy tip's second step. */
  diplomacyTeam?: TeamId | null;
  /** A touch screen is present beside a mouse or trackpad, so the city panel's + Queue buttons show too. */
  touchQueue?: boolean;
  techOpen?: boolean;
  mode?: string;
  local?: Parameters<typeof pendingDecisions>[3];
  forecast?: (unit: number, at: Hex, mode: 'Melee' | 'Ranged') => BattleForecast | null;
  /** The phone shell's forecast strip is open on this unit's attack at this tile (map/forecastAim.ts): its button gives it. */
  stripAim?: { unit: number; target: Hex } | null;
  /** Supplying a plan makes the decision logic pure and easy to test. Undefined reads the loaded WASM. */
  plan?: Order[] | null;
  /** Visible events from the turn just resolved. */
  events?: Event[];
  turnLabel?: string;
  /** The shell's Turn medallion shows a turn clock (a timed online game) instead of its "Turn" label. */
  turnClock?: boolean;
  /** The city whose Buy a tile placement is open, if any: the advisor guides the last click there. */
  placingTile?: number | null;
  /** Active map placement for a world wonder, or on the phone shell a terrain improvement (`improvement`), if any. */
  placingBuild?: { city: number; building: BuildingKind | null; intent: 'build' | 'queue' | 'buy'; improvement?: ImprovementKind | null } | null;
  /** The phone shell's previewed tile while placing (its aim tray then offers the one filled button), if any. */
  placePreview?: Hex | null;
  /** The latest resolved turn finished a technology and left no next technology. */
  researchQueueDrained?: boolean;
  /** This turn's own era-entry event, with the turn hash to keep lessons separate across games. */
  eraUp?: { era: number; hash: string };
}
/** Step instructions remember the catalog template they came from, so Advisor's shell chrome can re-point them
 *  at the anchor it found without parsing the words back. Tips and aim steps (later parts) keep the legacy path. */
const TEMPLATES = new Map<string, { key: string; vars: Record<string, string | number> }>();
/** Build a step instruction from the catalog and register its template. */
export function advisorText(key: string, vars: Record<string, string | number> = {}): string {
  const s = t(key, vars);
  TEMPLATES.set(s, { key, vars });
  return s;
}
/** The template behind an instruction built by advisorText, for the shell's anchor rewrites. */
export function advisorTemplate(instruction: string): { key: string; vars: Record<string, string | number> } | undefined {
  return TEMPLATES.get(instruction);
}
const RESEARCH_FALLBACK = () => t('advisor.model.researchFallback');
const ownCities = (v: PlayerView) => v.cities.filter((c) => c.owner === v.me);
const ownUnits = (v: PlayerView) => v.units.filter((u) => u.owner === v.me);
/**
 * A planned move into the land of a team the same plan declares War on this turn (core G20; the Hard contest pass
 * clearing a Celtic goal camp). The advisor does not teach that declaration, and the move alone is refused at Peace,
 * so the unit gets its own advice instead.
 */
function opensWar(v: PlayerView, plan: Order[], o: Order): boolean {
  if (o.type !== 'MoveUnit' && o.type !== 'MoveUnitPath') return false;
  const owner = v.tiles[tileIndex(o.to, v.width, v.height)]?.owner;
  const team = owner == null ? undefined : v.players.find((p) => p.id === owner)?.team;
  // A move onto a peaceful rival's unit or city still teaches itself: right-clicking it opens the Declare War dialog.
  return team !== undefined && !peacefulAt(v, o.to) && plan.some((d) => d.type === 'DeclareWar' && d.against === team);
}
const factionOf = (v: PlayerView) => v.players.find((p) => p.id === v.me)?.faction ?? 'Switzerland';
const otherSide = (v: PlayerView, owner: number) => owner !== v.me && v.players.find((p) => p.id === owner)?.team !== v.team;
// Match the technologies the Hard planner prioritizes under threat (`crates/ai/src/research.rs::is_military_tech`).
const DEFENCE_TECHS = new Set<TechId>(['Masonry', 'Mathematics', 'Feudalism', 'Machinery', 'Chivalry', 'Gunpowder', 'Metallurgy', 'MilitaryEngineering', 'Rifling', 'MilitaryScience', 'Cannonry', 'ReplaceableParts', 'Combustion', 'Steel', 'Flight', 'Robotics', 'StealthTechnology']);
function researchWhy(order: Extract<Order, { type: 'SetResearch' | 'SetResearchQueue' }>, view: PlayerView): string {
  const tech = order.type === 'SetResearch' ? order.tech : order.techs[0];
  if (!tech) return RESEARCH_FALLBACK();
  const unlocks = techCardUnlocks(view.research, tech, factionOf(view));
  const military = DEFENCE_TECHS.has(tech) && unlocks.find((u) => u.kind === 'Unit' || u.label === 'Walls');
  const nearArmy = view.units.some((u) => u.military && otherSide(view, u.owner) && ownCities(view).some((c) => distance(c.pos, u.pos) <= 6)
    && (isThreat(view, u.owner) || (view.players.find((p) => p.id === u.owner)?.army ?? 0) > (view.players.find((p) => p.id === view.me)?.army ?? 0)));
  const ahead = view.players.some((p) => p.alive && otherSide(view, p.id) && p.era > view.research.era + 1
    && view.cities.some((c) => c.owner === p.id && ownCities(view).some((own) => distance(c.pos, own.pos) <= 12)));
  if (military && (nearArmy || ahead)) return t('advisor.model.research.threat', { cause: nearArmy ? t('advisor.model.research.threatNear') : t('advisor.model.research.threatAhead'), tech: TECH_NAME[tech], what: military.label });
  const resource = revealedByTech(tech)[0];
  if (resource) return t('advisor.model.research.resource', { tech: TECH_NAME[tech], resource });
  if (tech === EMBARK_TECH) return t('advisor.model.research.embark', { tech: TECH_NAME[tech] });
  const unlock = unlocks.find((u) => u.kind !== 'Effect' && !u.locked);
  if (!unlock) return RESEARCH_FALLBACK();
  const main = unlock.yields.find(([key]) => key === 'food' || key === 'production' || key === 'gold' || key === 'science');
  return main
    ? t('advisor.model.research.unlockYield', { tech: TECH_NAME[tech], what: unlock.label, n: main[1], yield: YIELD_LABEL[main[0]] })
    : t('advisor.model.research.unlock', { tech: TECH_NAME[tech], what: unlock.label });
}
const nearestCity = (v: PlayerView, at: Hex) => ownCities(v).sort((a, b) => distance(a.pos, at) - distance(b.pos, at))[0];
/**
 * The own city a move into supports (rules, combat "Supported defence"): another of your military units holds it, the
 * mover fights in melee, and an enemy can reach it this turn. A support move is advice, never a routine step.
 */
export function supportedCity(view: PlayerView, unit: UnitView, to: Hex): CityView | null {
  if (!unit.military || !attacksInMelee(unit.kind) || hexEq(unit.pos, to)) return null;
  const city = view.cities.find((c) => c.owner === view.me && hexEq(c.pos, to));
  if (!city || !view.units.some((u) => u.owner === view.me && u.military && u.id !== unit.id && hexEq(u.pos, to))) return null;
  return view.units.some((u) => u.military && isThreat(view, u.owner) && otherSide(view, u.owner) && distance(u.pos, to) <= 2) ? city : null;
}
/**
 * Routine steps (moving a unit, Fortify, Skip, Auto-explore, End turn, Close Research) are taught only until the
 * player has done each on PRACTICE_TURNS different turns; after that the advisor stays quiet about them (user, 2026-11-25:
 * "it doesn't need to show me where to move my unit every time"). Builds, research, Settlers, Found City and attacks
 * are advice rather than controls, so they always show.
 */
export const PRACTICE_TURNS = 3;
export type PracticeKind = 'move' | 'fortify' | 'skip' | 'explore' | 'endTurn' | 'closeResearch';
export type Practice = Readonly<Partial<Record<PracticeKind, number>>>;
/** The routine a unit order practises, or null when the order is advice worth showing every time. */
export function practiceKind(order: Order | undefined, view: PlayerView): PracticeKind | null {
  if (!order) return 'move';
  switch (order.type) {
    case 'MoveUnit': case 'MoveUnitPath': {
      const unit = view.units.find((u) => u.id === order.unit);
      if (!unit || unit.kind === 'Settler') return null;
      const attack = view.units.some((u) => hexEq(u.pos, order.to) && otherSide(view, u.owner)) || view.cities.some((c) => hexEq(c.pos, order.to) && otherSide(view, c.owner));
      return attack || supportedCity(view, unit, order.to) ? null : 'move';
    }
    case 'SleepUnit': return 'fortify';
    case 'SkipUnit': return 'skip';
    case 'SetAutomation': return order.automation === 'Explore' ? 'explore' : null;
    default: return null;
  }
}
const learned = (practice: Practice, kind: PracticeKind | null) => kind !== null && (practice[kind] ?? 0) >= PRACTICE_TURNS;
const validOrders = (ctx: AdvisorContext) => ctx.orders.filter((_, i) => !ctx.errors?.some((e) => e.index === i));

/** One honest reason drawn from visible facts. Forecast odds appear only when the client supplies them. */
export function advisorWhy(order: Order, view: PlayerView, city?: CityView, unit?: UnitView, forecast?: AdvisorContext['forecast'], queuedOrders?: readonly Order[]): string {
  if ((order.type === 'SetProduction' || order.type === 'SetProductionQueue') && city) {
    const item = order.type === 'SetProduction' ? order.item : order.queue[0];
    if (!item) return t('advisor.model.why.cityNeed', { city: city.name });
    if (item.kind === 'Project' && item.project === 'Grow') return t('advisor.model.why.grow', { city: city.name });
    if (item.kind === 'Unit' && item.unit === 'Settler') return t('advisor.model.why.settler');
    if (item.kind === 'Unit' && item.unit === 'Scout') return t('advisor.model.why.scout');
    if (item.kind === 'Unit') {
      const near = view.units.filter((u) => u.military && isThreat(view, u.owner) && distance(u.pos, city.pos) <= 6);
      if (near.length) return t('advisor.model.why.enemyNear', { city: city.name });
      const units = ownUnits(view).filter((u) => u.military).length, cities = ownCities(view).length;
      if (!units) return t('advisor.model.why.noArmy', { city: city.name });
      return t('advisor.model.why.ratio', { units, unitWord: pluralWord(units, t('advisor.model.counted.unitOne'), t('advisor.model.counted.unitMany'), t('advisor.model.counted.unitFew')),
      cities, cityWord: pluralWord(cities, t('advisor.model.counted.cityOne'), t('advisor.model.counted.cityMany'), t('advisor.model.counted.cityFew')) });
    }
    // No Walls work finishes while the city is under attack (core `walls_work_blocked`).
    // The faction's own Walls name, as on the build button ("Alpine Redoubt", "Castrum"; #2174), worded with no verb to agree.
    const walls = itemName({ kind: 'Building', building: 'Walls' }, factionOf(view));
    if (isWallsWork(item) && city.detail?.walls_blocked) return t('advisor.model.why.wallsBlocked', { walls: item.kind === 'Building' && item.building === 'WallsOfConstantinople' ? itemName(item, factionOf(view)) : walls, city: city.name });
    if (item.kind === 'Building' && item.building === 'UpgradeWalls') return (city.walls_hp ?? 0) < (city.walls_max_hp ?? 0) ? t('advisor.model.why.wallsRepair', { city: city.name, walls }) : t('advisor.model.why.wallsUpgrade', { city: city.name, walls });
    if (item.kind === 'Building') {
      const yields = buildingStatsFor(factionOf(view), item.building).yields;
      const gain = (['food', 'production', 'gold', 'science'] as YieldKey[]).find((key) => (yields[key] ?? 0) > 0);
      if (gain) return t('advisor.model.why.buildingYield', { item: itemName(item, factionOf(view)), n: yields[gain], yield: YIELD_LABEL[gain], city: city.name });
      return t('advisor.model.why.buildingHelps', { item: itemName(item, factionOf(view)), city: city.name });
    }
    if (item.kind === 'Improvement') {
      const opt = city.detail?.options.find((o) => itemKey(o.item) === itemKey(item));
      const impName = itemName(item, factionOf(view));
      if (opt?.improvement?.repair) return t('advisor.model.why.improveRepair', { imp: impName });
      return t('advisor.model.why.improve', { imp: impName, city: city.name });
    }
    return t('advisor.model.why.putToWork', { city: city.name });
  }
  if (order.type === 'SetResearch' || order.type === 'SetResearchQueue') {
    return researchWhy(order, view);
  }
  if (order.type === 'SetAutomation') return t('advisor.model.why.explore');
  if (order.type === 'FoundCity') return t('advisor.model.why.foundCity');
  if (order.type === 'Pillage') {
    const p = unit?.pillage;
    const imp = p ? improvementName(p.improvement, false) : '';
    if (p?.gold) return t('advisor.model.why.pillageGold', { imp, gold: p.gold });
    if (p?.food) {
      const food = p.food;
      const city = view.cities.find((c) => c.id === food.city)?.name ?? t('advisor.model.why.pillageNearest');
      return t('advisor.model.why.pillageFood', { imp, food: food.food, city });
    }
    if (p?.heal) {
      const gain = Math.min(p.heal, Math.max(0, 100 - (unit?.hp ?? 100)));
      return gain > 0
        ? t('advisor.model.why.pillageHeal', { imp, gain })
        : t('advisor.model.why.pillageStop', { imp });
    }
    return t('advisor.model.why.pillageFallback');
  }
  if (order.type === 'PromoteUnit') {
    return t('advisor.model.why.promote', { perk: perkName(order.perk) });
  }
  if (order.type === 'SleepUnit') return unit && canUnitFortify(view, unit) ? t('advisor.model.why.fortify') : t('advisor.model.why.sleep');
  if ((order.type === 'MoveUnit' || order.type === 'MoveUnitPath' || order.type === 'RangedAttack') && unit) {
    const at = order.type === 'RangedAttack' ? order.target : order.to;
    const enemy = view.units.find((u) => hexEq(u.pos, at) && otherSide(view, u.owner));
    const enemyCity = view.cities.find((c) => hexEq(c.pos, at) && otherSide(view, c.owner));
    if (enemy || enemyCity) {
      // An empty city at 0 health is taken by walking in; a shot kills population instead (rules 141).
      if (enemyCity && enemyCity.hp <= 0 && !enemy) {
        // A Celtic capture burns the city: "sacks", as the forecast says (#2180).
        const takes = celticSack(view, enemyCity, unit.owner) ? t('advisor.model.takes.sacks') : t('advisor.model.takes.captures');
        if (order.type !== 'RangedAttack') return t('advisor.model.why.walkIn', { takes, city: enemyCity.name });
        return enemyCity.population <= 1 ? t('advisor.model.why.shotDestroy', { city: enemyCity.name, takes }) : t('advisor.model.why.shotPop', { city: enemyCity.name, takes });
      }
      // A melee route that reaches the target only on a later turn moves this turn and fights later (#1551): the forecast
      // card shows no fight numbers then, so the advisor names no result and points at no combined forecast.
      const plan = [...(queuedOrders ?? []).filter((o) => !((o.type === 'MoveUnit' || o.type === 'MoveUnitPath') && o.unit === unit.id)), order];
      if (order.type !== 'RangedAttack' && !reachesThisTurn(view, unit.id, at, plan)) {
        return t('advisor.model.why.moveToward', { unit: unitName(view, unit), target: enemyCity?.name ?? t('advisor.model.why.enemyOf', { unit: unitName(view, enemy!) }) });
      }
      let odds: number | undefined;
      try { odds = forecast?.(unit.id, at, order.type === 'RangedAttack' ? 'Ranged' : 'Melee')?.win_chance; } catch { /* No forecast is safer than guessed odds. */ }
      // Combat is exact (rules 103): the forecast's chance is 0 or 100. For a city with health it is the chance to drop
      // that health to 0, not to capture the city (a shot never captures, and a capture needs the pooled assault
      // forecast), so the line says only that.
      const hasOtherQueuedAttack = !enemyCity && !!enemy && (queuedOrders ?? []).some((o) =>
        (o.type === 'RangedAttack' && o.unit !== unit.id && hexEq(o.target, at))
        || ((o.type === 'MoveUnit' || o.type === 'MoveUnitPath') && o.unit !== unit.id && hexEq(o.to, at) && reachesThisTurn(view, o.unit, at, plan))
        || (o.type === 'AirStrike' && hexEq(o.target, at)));
      if (odds !== undefined && odds !== null) {
        if (enemyCity && enemyCity.hp > 0) return odds >= 100 ? t('advisor.model.why.dropZero', { city: enemyCity.name }) : t('advisor.model.why.keepsHealth', { city: enemyCity.name });
        if (hasOtherQueuedAttack) {
          return odds >= 100
            ? t('advisor.model.why.combinedWin')
            : t('advisor.model.why.combinedLose');
        }
        return odds >= 100 ? t('advisor.model.why.win') : t('advisor.model.why.lose');
      }
      if (hasOtherQueuedAttack) return t('advisor.model.why.otherTarget');
      return enemyCity ? t('advisor.model.why.attackCity', { city: enemyCity.name }) : t('advisor.model.why.attackUnit');
    }
    const supported = supportedCity(view, unit, at);
    if (supported) return t('advisor.model.why.support', { city: supported.name, unit: itemName({ kind: 'Unit', unit: unit.kind }, factionOf(view)) });
    if (unit.kind === 'Settler') return t('advisor.model.why.goodPlace');
    if (unit.kind === 'Scout') return t('advisor.model.why.explore');
    // Moving into your own undefended city at 0 health (rules 141): every hit there now kills population.
    const fallen = view.cities.find((c) => c.owner === view.me && hexEq(c.pos, at) && cityExposed(view, c));
    if (fallen) return t('advisor.model.why.fallen', { city: fallen.name });
    const home = nearestCity(view, at);
    if (home && distance(home.pos, at) <= 2 && view.units.some((u) => u.military && isThreat(view, u.owner) && distance(u.pos, home.pos) <= 6)) return t('advisor.model.why.guard', { city: home.name });
    if (home) return t('advisor.model.why.moveCloser', { city: home.name });
    return t('advisor.model.why.moveExplore');
  }
  return t('advisor.model.why.bestMove');
}

const tile = (hex: Hex): AdvisorTarget => ({ kind: 'tile', hex });
const control = (name: Exclude<NonNullable<AdvisorTarget>, { kind: 'tile' }>['name'], value?: string): AdvisorTarget => ({ kind: 'control', name, value });
const unitName = (v: PlayerView, u: UnitView) => itemName({ kind: 'Unit', unit: u.kind }, v.players.find((p) => p.id === u.owner)?.faction);
/** Names the place when two of the player's own units share a name so the lesson points to the right one (#1632 item 22). */
function advisorUnitLabel(v: PlayerView, u: UnitView): string {
  const base = unitName(v, u);
  if (ownUnits(v).filter((other) => unitName(v, other) === base).length <= 1) return base;
  const place = placeName(v, u.pos, Infinity);
  if (!place) return base;
  return v.cities.some((c) => hexEq(c.pos, u.pos)) ? `${base} in ${place}` : `${base} ${place}`;
}
const selected = (ctx: AdvisorContext, kind: string, id: number) => ctx.selection?.kind === kind && ctx.selection.id === id;

function citySuggestion(ctx: AdvisorContext, city: CityView, order?: Extract<Order, { type: 'SetProduction' | 'SetProductionQueue' }>): Suggestion {
  const item = order?.type === 'SetProduction' ? order.item : order?.queue[0];
  const name = item && (item.kind === 'Building' && item.building === 'UpgradeWalls' ? wallsUpgradeName(city.walls_upgrades ?? 0, itemName({ kind: 'Building', building: 'Walls' }, factionOf(ctx.view)), wallsRepairing(city, ctx.view.players.find((p) => p.id === city.owner)?.era ?? 1)) : itemName(item, factionOf(ctx.view)));
  const opt = item ? city.detail?.options.find((o) => itemKey(o.item) === itemKey(item)) : undefined;
  const isRepair = item?.kind === 'Improvement' && !!opt?.improvement?.repair;
  const aim = aimSteps(ctx, city, item, ctx.orders);
  const grow = item?.kind === 'Project' && item.project === 'Grow';
  const press = ctx.touch ? t('advisor.press.tap') : t('advisor.press.click');
  const action = grow ? t('ui.city.projects.grow') : t(isRepair ? 'advisor.model.city.actionRepair' : 'advisor.model.city.actionBuild', { name });
  const steps: AdvisorStep[] = [
    { instruction: t('advisor.model.unit.tapTarget', { press, name: city.name }), target: tile(city.pos) },
    { instruction: name ? t('advisor.model.city.pressAction', { press, action }) : t('advisor.model.city.chooseBuild'), target: item ? control('build', itemKey(item)) : null },
    // A wonder, or on the phone a terrain improvement with several free tiles, then goes on the marked tile
    // (advisorAim.ts); once the phone previews it, the aim tray's button.
    ...aim.steps,
  ];
  return { id: `city:${city.id}`, title: grow ? t('advisor.model.city.titleGrow', { city: city.name }) : name ? t(isRepair ? 'advisor.model.city.titleRepairIn' : 'advisor.model.city.titleBuildIn', { name, city: city.name }) : t('advisor.model.city.titleChoose', { city: city.name }),
    why: order ? advisorWhy(order, ctx.view, city) : t('advisor.model.why.cityNeed', { city: city.name }),
    current: aim.previewed ? 3 : aim.placing ? 2 : selected(ctx, 'city', city.id) ? 1 : 0,
    steps };
}
function researchSuggestion(ctx: AdvisorContext, order?: Extract<Order, { type: 'SetResearch' | 'SetResearchQueue' }>): Suggestion {
  const planned = order?.type === 'SetResearch' ? [order.tech] : order?.techs ?? [];
  const available = new Set(ctx.view.research.available.map((option) => option.tech));
  const techs = planned.filter((tech) => available.has(tech)).slice(0, 3);
  const queue = effectiveResearchQueue(validOrders(ctx), ctx.view.research);
  const matched = techs.findIndex((tech, i) => queue[i] !== tech);
  const done = matched < 0 ? techs.length : matched;
  const names = techs.map((tech) => TECH_NAME[tech]);
  const press = ctx.touch ? t('advisor.press.tap') : t('advisor.press.click');
  const title = names.length > 1 ? t('advisor.model.researchSteps.titleQueue', { list: names.join(t('advisor.model.researchSteps.joinThen')) }) : names.length ? t('advisor.model.researchSteps.titleOne', { tech: names[0] }) : t('ui.game.seatbar.chooseResearch');
  const steps: AdvisorStep[] = [
    { instruction: advisorText('advisor.model.researchSteps.top', { press, research: t('ui.game.topbar.research') }), key: ctx.touch ? undefined : 'T', target: control('research') },
    { instruction: names[0] ? t('advisor.model.city.pressName', { press, name: names[0] }) : t('advisor.model.researchSteps.chooseTech'), target: techs[0] ? control('tech', techs[0]) : null },
    ...techs.slice(1).map((tech): AdvisorStep => ({ instruction: advisorText('advisor.model.researchSteps.queueNext', { press, tech: TECH_NAME[tech] }), target: control('queueTech', tech) })),
  ];
  const firstTech = techs[0];
  return { id: 'research', title, why: order && firstTech ? researchWhy({ type: 'SetResearch', tech: firstTech }, ctx.view) : RESEARCH_FALLBACK(),
    current: ctx.techOpen ? 1 + done : 0, steps };
}
function unitSuggestion(ctx: AdvisorContext, unit: UnitView, order?: Order): Suggestion | null {
  // Walled-city fire destroys this unit before anyone moves: skip doomed units except for a ranged shot that still lands (#1632 item 22).
  if (cityFireIsLethal(ctx.view, unit) && order?.type !== 'RangedAttack') return null;
  const press = ctx.touch ? t('advisor.press.tap') : t('advisor.press.click');
  const name = advisorUnitLabel(ctx.view, unit), first: AdvisorStep = { instruction: t('advisor.model.unit.pressYour', { press, unit: name }), target: tile(unit.pos) };
  const current = selected(ctx, 'unit', unit.id) ? 1 : 0;
  const base = { id: `unit:${unit.id}`, current, steps: [first], why: order ? advisorWhy(order, ctx.view, undefined, unit, ctx.forecast, ctx.orders) : t('advisor.model.unit.needOrder') };
  const canFortify = canUnitFortify(ctx.view, unit);
  const idleAction = canFortify ? t('ui.unit.panel.fortify') : t('ui.unit.panel.sleep');
  if (!order && unit.kind === 'Settler') return { ...base, title: t('advisor.model.unit.titleSettle', { unit: name }), why: isScoreGame(ctx.view) ? t('advisor.model.unit.settleBlitz', { cities: RULES.blitz.score.Cities, buildings: RULES.blitz.score.Buildings }) : t('advisor.model.why.settler'),
    steps: [first, { instruction: t('advisor.model.unit.settleStep'), target: null }] };
  if (!order) return { ...base, title: t('advisor.model.unit.titleGiveOrder', { unit: name }), steps: [first, { instruction: ctx.touch ? t('advisor.model.unit.idleTouch', { press, action: idleAction }) : t('advisor.model.unit.idleMouse', { press, action: idleAction }), target: control('fortify') }] };
  if (order.type === 'MoveUnit' || order.type === 'MoveUnitPath' || order.type === 'RangedAttack') {
    const at = order.type === 'RangedAttack' ? order.target : order.to;
    const enemy = ctx.view.units.find((u) => hexEq(u.pos, at) && otherSide(ctx.view, u.owner));
    const targetCity = ctx.view.cities.find((c) => hexEq(c.pos, at) && otherSide(ctx.view, c.owner));
    const targetLabel = targetCity?.name ?? (enemy ? t('advisor.model.why.enemyThe', { unit: unitName(ctx.view, enemy) }) : t('advisor.model.why.markedTile'));
    const ranged = order.type === 'RangedAttack';
    // The shell's forecast strip is open on this very attack: its one button (or a second tap on the target) gives it.
    const aimed = !!ctx.stripAim && ctx.stripAim.unit === unit.id && hexEq(ctx.stripAim.target, at);
    if (aimed && (ranged || enemy || targetCity)) {
      const verb = ranged ? t('ui.unit.panel.rangedAttack') : t('ui.unit.forecast.attack');
      return { ...base, title: t('advisor.model.unit.titleAttack', { unit: name }), current: 2,
        steps: [first, ranged ? { instruction: t('advisor.model.unit.tapRanged', { name: verb }), target: control('ranged') } : { instruction: t('advisor.model.unit.tapTarget', { press: t('advisor.press.tap'), name: targetLabel }), target: tile(at) },
          { instruction: t('advisor.model.unit.stripConfirm', { action: verb, name: targetLabel }), target: control('stripOrder') }] };
    }
    if (ranged) return { ...base, title: t('advisor.model.unit.titleAttack', { unit: name }), current: !selected(ctx, 'unit', unit.id) ? 0 : ctx.mode === 'ranged' ? 2 : 1,
      steps: [first, { instruction: t('advisor.model.unit.tapRanged', { name: t('ui.unit.panel.rangedAttack') }), key: ctx.touch ? undefined : 'R', target: control('ranged') },
        { instruction: t('advisor.model.unit.tapTarget', { press, name: targetLabel }), target: tile(at) }] };
    const supported = !enemy && !targetCity ? supportedCity(ctx.view, unit, at) : null;
    return { ...base, title: supported ? t('advisor.model.unit.titleSupport', { city: supported.name, unit: name }) : t(ranged || enemy || targetCity ? 'advisor.model.unit.titleAttack' : 'advisor.model.unit.titleMove', { unit: name }),
      steps: [first, { instruction: supported
        // A tap on a tile that holds your own unit selects it; Move or attack makes the tap an order.
        ? ctx.touch ? advisorText('advisor.model.unit.moveOrAttackTap', { press, verb: unit.military && attacksInMelee(unit.kind) ? t('ui.unit.panel.moveOrAttack') : t('ui.unit.panel.move'), name: supported.name }) : t('advisor.model.unit.rightClick', { name: supported.name })
        : ctx.touch ? t('advisor.model.unit.tapTwice', { press, name: targetLabel }) : t('advisor.model.unit.rightClick', { name: targetLabel }), target: tile(at) }] };
  }
  const actions: Partial<Record<Order['type'], { title: string; instruction: string; key?: string; target: AdvisorTarget }>> = {
    SleepUnit: { title: canFortify ? t('advisor.model.unit.idleTitleFortify', { unit: name }) : t('advisor.model.unit.idleTitleSleep', { unit: name }), instruction: t('advisor.model.unit.pressButton', { press, name: idleAction }), key: 'F', target: control('fortify') },
    FoundCity: { title: t('advisor.model.unit.titleFound'), instruction: t('advisor.model.unit.pressButton', { press, name: t('ui.map.cards.foundCity') }), key: 'B', target: control('found') },
    Pillage: { title: t('advisor.model.unit.titlePillage', { unit: name }), instruction: t('advisor.model.unit.pressButton', { press, name: t('advisor.word.pillage') }), key: 'Shift+P', target: control('pillage') },
    PromoteUnit: order.type === 'PromoteUnit' ? { title: t('advisor.model.unit.titlePromote', { unit: name }), instruction: t('advisor.model.unit.pressPerk', { press, perk: perkName(order.perk) }), target: control('promote', order.perk) } : undefined,
    SetAutomation: order.type === 'SetAutomation' && order.automation === 'Explore' ? { title: t('advisor.model.unit.titleExplore', { unit: name }), instruction: t('advisor.model.unit.pressButton', { press, name: t('ui.unit.panel.autoExplore') }), key: 'E', target: control('explore') } : undefined,
  };
  const action = actions[order.type];
  return action ? { ...base, title: action.title, steps: [first, { instruction: action.instruction, key: ctx.touch ? undefined : action.key, target: action.target }] } : null;
}

/** The early lesson on winning: the target, the hold, the last turn and the four ways to score. */
export function howToWin(v: PlayerView, shell = false): Suggestion {
  const mine = v.standings.find((s) => s.team === v.team);
  const target = mine?.target ?? 10, team = (mine?.members.length ?? 1) > 1 ? t('advisor.model.win.withTeam') : '';
  // Blitz: the score decides, so the lesson is the score and what counts toward it.
  if (isScoreGame(v)) return { id: 'howToWin', title: t('advisor.model.win.title'), current: 0, acknowledge: true,
    why: t('advisor.model.win.blitzWhy', { limit: v.turn_limit ?? scoreTurnLimit() }),
    steps: [{ instruction: shell ? t('advisor.model.win.blitzStepShell') : t('advisor.model.win.blitzStep'), target: control('race') }] };
  return { id: 'howToWin', title: t('advisor.model.win.title'), current: 0, acknowledge: true,
    why: t('advisor.model.win.why', { target, team, n: HOLD_TURNS, limit: effectiveTurnLimit(v.turn_limit) }),
    // The phone shell rings the race pill, so its line names that control first.
    steps: [{ instruction: shell ? t('advisor.model.win.stepShell') : t('advisor.model.win.step'), target: control('race') }] };
}

/** A new era's most useful choices, read from the Hard plan and the view's own unlocks. */
function newEraSuggestion(ctx: AdvisorContext, plan: Order[] | null): Suggestion | null {
  const { view: v, eraUp } = ctx;
  if (!eraUp || eraUp.era <= 1 || eraUp.era !== v.research.era + 1) return null;
  const eraTechs = new Set(v.research.catalog.filter((option) => option.era === v.research.era).map((option) => option.tech));
  const known = new Set(v.research.known);
  const newlyKnown = v.research.unlocks.filter((unlock) => eraTechs.has(unlock.tech) && known.has(unlock.tech)
    && (unlock.item.kind === 'Unit' || unlock.item.kind === 'Building'));
  const builds = plan?.filter((order) => {
    const item = order.type === 'SetProduction' ? order.item : order.type === 'SetProductionQueue' ? order.queue[0] : null;
    return item && newlyKnown.some((unlock) => itemKey(unlock.item) === itemKey(item));
  }) ?? [];
  const build = builds[0];
  const item = build?.type === 'SetProduction' ? build.item : build?.type === 'SetProductionQueue' ? build.queue[0] : null;
  // Once the player has set that city's production, the build line would be stale: fall back to research.
  const city = build && 'city' in build && !ctx.orders.some((o) => (o.type === 'SetProduction' || o.type === 'SetProductionQueue') && o.city === build.city)
    ? v.cities.find((c) => c.id === build.city && c.owner === v.me) : null;
  const plannedTechs = plan?.flatMap((order) => order.type === 'SetResearch' ? [order.tech]
    : order.type === 'SetResearchQueue' ? order.techs : []) ?? [];
  const tech = plannedTechs.find((planned) => eraTechs.has(planned) && !known.has(planned)) ?? null;
  const techChoices = tech ? techCardUnlocks(v.research, tech, factionOf(v)) : [];
  const plannedBuilds = builds.flatMap((order) => {
    const choice = order.type === 'SetProduction' ? order.item : order.type === 'SetProductionQueue' ? order.queue[0] : null;
    return choice ? [itemName(choice, factionOf(v))] : [];
  });
  const techUnlocks = techChoices.filter((entry) => entry.kind === 'Unit' || entry.kind === 'Building').map((entry) => entry.label);
  const effect = techChoices.find((entry) => entry.kind === 'Effect')?.label;
  const names = [...new Set([...plannedBuilds, ...techUnlocks, ...newlyKnown.map((unlock) => unlock.name)])].slice(0, 3);
  const joinNames = (items: string[]) => items.length === 3 ? `${items[0]}, ${items[1]}${t('advisor.model.era.joinAnd')}${items[2]}` : items.join(t('advisor.model.era.joinAnd'));
  const buildName = item ? itemName(item, factionOf(v)) : null;
  const otherNames = names.filter((name) => name !== buildName);
  const researchNames = tech ? techUnlocks.filter((name) => otherNames.includes(name)).slice(0, buildName ? 2 : 3) : [];
  const extraNames = otherNames.filter((name) => !researchNames.includes(name));
  const queuedTech = v.research.queue?.[0] ?? v.research.current;
  const press = ctx.touch ? t('advisor.press.tap') : t('advisor.press.click');
  const why = buildName && city
    ? researchNames.length && extraNames.length ? t('advisor.model.era.brings', { list: joinNames(names) })
      : t('advisor.model.era.canBuild', { name: buildName, city: city.name })
        + (researchNames.length ? t('advisor.model.era.researchFor', { tech: TECH_NAME[tech!], list: joinNames(researchNames) })
          : tech && effect ? t('advisor.model.era.researchEffect', { tech: TECH_NAME[tech], effect })
            : extraNames.length ? t('advisor.model.era.alsoBrings', { list: joinNames(extraNames) }) : '')
    : tech && researchNames.length ? t('advisor.model.era.researchForSolo', { tech: TECH_NAME[tech], list: joinNames(researchNames) })
        + (extraNames.length ? t('advisor.model.era.alsoBrings', { list: joinNames(extraNames) }) : '')
      : tech ? effect ? t('advisor.model.era.researchEffectSolo', { tech: TECH_NAME[tech], effect }) : t('advisor.model.era.researchNext', { tech: TECH_NAME[tech] })
        : names.length ? t('advisor.model.era.brings', { list: joinNames(names) })
          : queuedTech ? t('advisor.model.era.nextTech', { tech: TECH_NAME[queuedTech] }) : t('advisor.model.era.chooseEraTech', { era: v.research.era_name });
  return { id: `era:${v.me}:${eraUp.era}:${eraUp.hash}`, title: t('advisor.model.era.title', { era: v.research.era_name }), why,
    steps: [city && buildName ? { instruction: t('advisor.model.era.stepBuild', { press, city: city.name, name: buildName }), target: tile(city.pos) }
      : { instruction: tech ? t('advisor.model.era.stepResearch', { press, research: t('ui.game.topbar.research'), tech: TECH_NAME[tech] }) : queuedTech ? t('advisor.model.era.stepReview', { press, research: t('ui.game.topbar.research'), tech: TECH_NAME[queuedTech] }) : t('advisor.model.era.stepChoose', { press, research: t('ui.game.topbar.research') }), target: control('research') }],
    current: 0, acknowledge: true };
}

/** The report names the turn just resolved; its view has already advanced. */
export function eraEntryFromReport(report: Pick<TurnReport, 'turn' | 'events' | 'hash'> | null, view: PlayerView, seat: number,
  history: readonly Pick<TurnReport, 'turn' | 'events' | 'hash'>[] = []): AdvisorContext['eraUp'] {
  const recent = report?.turn === view.turn - 1 ? [report] : [];
  for (const resolved of [...history, ...recent].reverse()) {
    if (resolved.turn >= view.turn) continue;
    const entry = resolved.events[seat]?.flatMap((event) => event.type === 'EraEntered' && event.player === view.me
      && event.era === view.research.era + 1 ? [{ era: event.era, hash: resolved.hash }] : []).at(-1);
    if (entry) return entry;
  }
  return undefined;
}

export function advisorSuggestion(ctx: AdvisorContext, seen: readonly string[], skipped: readonly string[], practice: Practice = {}, tips: TipLog = {}, locks: LockLog = {}): Suggestion | null {
  const v = ctx.view;
  if (v.finished || v.players.find((p) => p.id === v.me)?.alive === false) return null;
  // Touch and phone skip the welcome card and drop straight into the first live step, carrying the pan/zoom line there.
  const skipWelcome = !!(ctx.touch || ctx.phone);
  const welcomeSeen = skipWelcome || seen.includes('welcome');
  // How to look around comes first on desktop: a player who can't move the map takes it for broken.
  if (v.turn === 1 && !welcomeSeen) return { id: 'welcome', title: t('advisor.model.suggestion.welcomeTitle'), why: t('advisor.model.suggestion.welcomeWhy', { verb: ctx.touch ? t('advisor.model.suggestion.welcomeVerbTap') : t('advisor.model.suggestion.welcomeVerbClick') }),
    detail: t('advisor.model.suggestion.welcomeDetail'), steps: [], current: 0, acknowledge: true };
  // It names the map's controls, so it waits while Research covers them; the phone's turn medallion names the report's row.
  if (v.turn > 1 && welcomeSeen && !seen.includes('report') && !ctx.techOpen) return { id: 'report', title: t('advisor.model.suggestion.reportTitle'), why: t('advisor.model.suggestion.reportWhy'), steps: [{ instruction: ctx.shell || ctx.phone
      ? t('advisor.model.suggestion.reportShell', { press: ctx.touch ? t('advisor.press.tap') : t('advisor.press.click'), what: ctx.turnClock ? t('advisor.model.suggestion.reportMedallion') : t('advisor.model.suggestion.turnN', { n: v.turn }), last: t('ui.game.thisTurn.lastTurn') })
      : ctx.touch ? t('advisor.model.suggestion.reportTouch') : t('advisor.model.suggestion.reportMouse'), key: ctx.touch ? undefined : 'L', target: null }], current: 0, acknowledge: true };
  // How to win, early: before the first score check, so a new player knows what VP are for.
  // It targets the Victory race on the map, so it waits while Research covers the screen.
  if (v.turn >= 3 && !v.continued_after_victory && seen.includes('report') && !seen.includes('howToWin') && !ctx.techOpen) return howToWin(v, !!ctx.shell);
  const plan = ctx.plan === undefined ? advisorOrders(v) : ctx.plan;
  const orders = validOrders(ctx);
  const decisions = pendingDecisions(v, orders, ctx.errors ?? [], ctx.local);
  const urgentDecision = decisions.some((d) => d.kind !== 'city' && d.kind !== 'unit' && d.kind !== 'research');
  const era = newEraSuggestion(ctx, plan);
  if (era && !seen.includes(era.id) && !ctx.techOpen && !ctx.selection && !urgentDecision) return era;
  const choice = plan?.find((o): o is Extract<Order, { type: 'SetResearch' | 'SetResearchQueue' }> => o.type === 'SetResearch' || o.type === 'SetResearchQueue');
  const queue = effectiveResearchQueue(orders, v.research);
  const nextTech = v.research.available.find((option) => !queue.includes(option.tech))?.tech;
  if (!seen.includes('researchQueue') && !skipped.includes('researchQueue') &&
      nextTech &&
      ((ctx.techOpen && queue.length === 1) || (ctx.researchQueueDrained && !researchChosen(orders, v.research)))) {
    return { id: 'researchQueue', title: t('advisor.model.suggestion.queueTitle'), acknowledge: true, current: ctx.techOpen ? 1 : 0,
      why: queue.length ? (ctx.shell ? t('advisor.model.suggestion.queueWhyShell') : ctx.touch ? t('advisor.model.suggestion.queueWhyTouch') : t('advisor.model.suggestion.queueWhyMouse')) : t('advisor.model.suggestion.queueWhyEmpty'),
      steps: [{ instruction: t('advisor.model.researchSteps.top', { press: ctx.touch ? t('advisor.press.tap') : t('advisor.press.click'), research: t('ui.game.topbar.research') }), target: control('research') },
        { instruction: queue.length
          ? advisorText('advisor.model.researchSteps.queueNext', { press: ctx.touch ? t('advisor.press.tap') : t('advisor.press.click'), tech: TECH_NAME[nextTech] })
          : t('advisor.model.suggestion.queueStepNext', { press: ctx.touch ? t('advisor.press.tap') : t('advisor.press.click'), tech: TECH_NAME[nextTech] }), target: control('queueTech', nextTech) }] };
  }
  const pendingQueue = pendingResearchQueue(orders);
  if (pendingQueue?.length && choice?.type === 'SetResearchQueue' && !skipped.includes('research')) {
    const recommended = choice.techs.filter((tech) => v.research.available.some((option) => option.tech === tech)).slice(0, 3);
    if (pendingQueue.length < recommended.length && pendingQueue.every((tech, i) => recommended[i] === tech)) return researchSuggestion(ctx, choice);
  }
  // Research is chosen but its panel is still open: closing it is the next step, since the rest of the turn is behind it.
  // Only after a choice made this turn, so opening Research later to browse isn't nagged; "Not now" dismisses it.
  // A goal answers an empty queue too, so choosing one (or clearing the queue under one) also leaves only the closing.
  const firstChosen = pendingResearchQueue(orders)?.[0];
  const heading = !queue.length && orders.some((o) => o.type === 'SetResearchGoal' || o.type === 'SetResearchQueue') ? researchGoal(orders, v.research) : null;
  if (ctx.techOpen && (firstChosen || heading) && !skipped.includes('closeResearch') && !learned(practice, 'closeResearch')) {
    const tech = firstChosen && TECH_NAME[firstChosen];
    return { id: 'closeResearch', title: t('advisor.model.suggestion.closeTitle'), why: heading ? t('advisor.model.suggestion.closeWhyHeading', { tech: TECH_NAME[heading] }) : tech ? t('advisor.model.suggestion.closeWhyTech', { tech }) : t('advisor.model.suggestion.closeWhy'),
      steps: [{ instruction: ctx.phone ? t('advisor.model.suggestion.closeStepPhone', { done: t('ui.account.done') }) : t('advisor.model.suggestion.closeStep', { press: ctx.touch ? t('advisor.press.tap') : t('advisor.press.click'), close: t('ui.common.close') }), key: ctx.touch ? undefined : 'Esc', target: control('closeResearch') }], current: 0 };
  }
  // A city alarm is answered on the map: when the Hard plan supports the city, that order comes before the alarm.
  if (welcomeSeen && !ctx.techOpen && !ctx.placingBuild) {
    const support = supportSuggestion(v, tips, ctx.touch, ctx.selection, orders, plan);
    if (support && !skipped.includes(support.id) && (!ctx.selection || support.current > 0)) return support;
  }
  const handled = (kind: string) => kind === 'city' || kind === 'unit' || kind === 'research' || kind === 'promotion';
  const firstHandled = decisions.findIndex((d) => handled(d.kind));
  const firstUnanswered = decisions.findIndex((d, i) => !handled(d.kind) && (firstHandled < 0 || i < firstHandled) && !skipped.includes(`answer:${d.kind}:${'id' in d ? d.id : ''}`));
  const unanswered = firstUnanswered >= 0 ? decisions[firstUnanswered] : undefined;
  if (unanswered) {
    const d = unanswered, id = `answer:${d.kind}:${'id' in d ? d.id : ''}`;
    if (d.kind === 'air' && ctx.selection?.kind === 'air' && ctx.selection.id === d.id) {
      const discovery = discoverySuggestion({ ...ctx, orders, errors: [] }, seen, skipped, practice);
      if (discovery?.id === 'airOperations' || discovery?.id === 'airHeal') return discovery;
    }
    // Once the player opened the endangered unit or completing city, stop telling them to tap Next: Treasury again.
    if (d.kind === 'treasury' && !ctx.techOpen && d.target && ctx.selection?.kind === d.target.kind && ctx.selection.id === d.target.id) {
      return null;
    }
    // A one-time faction act opens its dialog first, as the advisor's goal tip says ("Click Enact Scorched Earth, then confirm.").
    // The shell's plate names its order on its one filled button, and the toast stays one line at 320 (#2131).
    const confirmAct = !ctx.shell && d.kind === 'goal' && (d.action === 'ScorchedEarth' || d.action === 'Swarm' || d.action === 'Broadcast');
    const peace = d.kind === 'diplomacy' && v.diplomacy.proposals.some((p) => p.id === d.id && (p.kind ?? 'Peace') === 'Peace');
    // Inside Research the turn's button is under the takeover: name only what is on screen, its Close.
    return { id, title: peace ? t('advisor.model.suggestion.answerPeace') : t('advisor.model.suggestion.answer'), why: d.label, current: 0,
      steps: [ctx.techOpen
        ? { instruction: ctx.phone ? t('advisor.model.suggestion.answerStepPhoneDone') : t('advisor.model.suggestion.answerStepClose', { press: ctx.touch ? t('advisor.press.tap') : t('advisor.press.click'), close: t('ui.common.close') }), key: ctx.touch ? undefined : 'Esc', target: control('closeResearch') }
        : { instruction: t('advisor.model.suggestion.answerStep', { press: ctx.touch ? t('advisor.press.tap') : t('advisor.press.click'), label: ctx.turnLabel ?? d.label, tail: confirmAct ? t('advisor.model.suggestion.answerConfirm') : '' }), target: control('turn') }] };
  }
  const garrison = ownUnits(v).find((u) => u.occupation_lock != null);
  if (garrison && !seen.includes('garrisonLock') && !ctx.techOpen && !ctx.selection) {
    const city = occupiedCityName(v, garrison), people = ownerName(v, garrison.occupation_lock!);
    return { id: 'garrisonLock', title: t('advisor.model.suggestion.garrisonTitle', { unit: unitName(v, garrison), city }),
      why: t('advisor.model.suggestion.garrisonWhy', { people }),
      steps: [{ instruction: t('advisor.model.suggestion.garrisonStep', { people }), target: control('diplomacy') }],
      current: 0, acknowledge: true };
  }
  // Barbarian guns fire over terrain once half the empires know Steel (core `barbarians::knows_tech`): say it once,
  // the first time a unit of yours stands within their reach, rather than let the first lost unit teach it.
  const guns = !seen.includes('barbarianGuns') && !ctx.techOpen && !ctx.selection ? campGunsInReach(v) : null;
  if (guns) {
    return { id: 'barbarianGuns', title: t('advisor.model.suggestion.gunsTitle'),
      why: t('advisor.model.suggestion.gunsWhy'),
      steps: [{ instruction: t('advisor.model.suggestion.gunsStep', { unit: unitName(v, guns.unit) }), target: { kind: 'tile', hex: guns.at } }],
      current: 0, acknowledge: true };
  }
  // Situational advice comes before the routine decisions, but never interrupts a unit or panel already in hand.
  if (welcomeSeen && !ctx.techOpen && !ctx.placingBuild) {
    const tip = strategyTip(v, tips, ctx.touch, ctx.selection, validOrders(ctx), ctx.placingTile ?? null, locks, ctx.events ?? [], plan, !!ctx.phone, ctx.shell ? { team: ctx.diplomacyTeam ?? null, clock: !!ctx.turnClock } : null, ctx.placePreview ?? null, ctx.dealPrice);
    // Clicks on a city the tip rings select its own units and aircraft first: keep the tip up until the city opens.
    // (With one of its units in hand, the step rings that unit card's Open city link instead of the tile.)
    const first = tip?.steps[0]?.target;
    const ringed = first?.kind === 'tile' ? first.hex
      : first?.kind === 'control' && first.name === 'openCity' ? v.cities.find((c) => String(c.id) === first.value)?.pos : undefined;
    const garrisonOfTarget = !!tip && tip.current === 0 && !!ctx.selection && !!ringed
      && v.cities.some((c) => c.owner === v.me && hexEq(c.pos, ringed))
      && tileCycle(v, ringed).some((c) => c.kind !== 'city' && c.kind === ctx.selection!.kind && c.id === ctx.selection!.id);
    if (tip && !skipped.includes(tip.id) && (!ctx.selection || tip.current > 0 || garrisonOfTarget)) return tip;
  }
  if (welcomeSeen) {
    const discovery = discoverySuggestion({ ...ctx, orders, errors: [] }, seen, skipped, practice);
    if (discovery) return discovery;
  }
  const withTouchPanHint = (s: Suggestion): Suggestion => (skipWelcome && v.turn === 1
    && !orders.some((o) => o.type === 'MoveUnit' || o.type === 'MoveUnitPath')
    && !ctx.selection && !ctx.techOpen && !ctx.placingBuild && s.current === 0 && !s.detail
    ? { ...s, detail: t('advisor.model.suggestion.panHint') } : s);
  // Follow the screen: the open Research panel or the selected city or unit is the decision in hand.
  const inHand = (d: (typeof decisions)[number]) => (d.kind === 'research' && ctx.techOpen)
    || ((d.kind === 'city' || d.kind === 'unit' || d.kind === 'promotion') && ctx.selection?.kind === (d.kind === 'promotion' ? 'unit' : d.kind) && ctx.selection.id === d.id);
  for (const d of [...decisions.filter(inHand), ...decisions.filter((d) => !inHand(d))]) {
    if (d.kind === 'city') {
      const city = ownCities(v).find((c) => c.id === d.id);
      if (!city || skipped.includes(`city:${d.id}`)) continue;
      const choice = plan?.find((o): o is Extract<Order, { type: 'SetProduction' | 'SetProductionQueue' }> => (o.type === 'SetProduction' || o.type === 'SetProductionQueue') && o.city === city.id);
      return withTouchPanHint(citySuggestion(ctx, city, choice));
    }
    if (d.kind === 'research') {
      if (skipped.includes('research') || researchChosen(orders, v.research)) continue;
      return withTouchPanHint(researchSuggestion(ctx, choice));
    }
    if (d.kind === 'promotion') {
      if (skipped.includes(`promotion:${d.id}`)) continue;
      const unit = ownUnits(v).find((u) => u.id === d.id);
      if (!unit) continue;
      const planned = plan?.find((o) => o.type === 'PromoteUnit' && o.unit === unit.id);
      if (planned) {
        const suggestion = unitSuggestion(ctx, unit, planned);
        if (suggestion) return withTouchPanHint(suggestion);
      }
    }
    if (d.kind === 'unit') {
      if (skipped.includes(`unit:${d.id}`)) continue;
      const unit = ownUnits(v).find((u) => u.id === d.id);
      if (!unit) continue;
      const planned = plan?.find((o) => UNIT_ACTIONS.has(o.type) && 'unit' in o && o.unit === unit.id);
      // The planner skips for reasons the card cannot show (an escort, a held-back unit), so "skip" would teach waiting.
      const choice = planned && (planned.type === 'SkipUnit' || opensWar(v, plan!, planned)) ? undefined : planned;
      if (learned(practice, choice ? practiceKind(choice, v) : unit.kind === 'Settler' ? null : 'move')) continue;
      const suggestion = unitSuggestion(ctx, unit, choice) ?? unitSuggestion(ctx, unit);
      if (suggestion) return withTouchPanHint(suggestion);
    }
  }
  if (decisions.length || learned(practice, 'endTurn')) return null;
  const solo = ctx.humans <= 1 && !ctx.remote; // Matches the turn button's label (SeatBar).
  return { id: 'endTurn', title: solo ? t('advisor.model.suggestion.endTitle') : t('advisor.model.suggestion.readyTitle'), why: ctx.remote ? t('advisor.model.suggestion.endWhyRemote') : t('advisor.model.suggestion.endWhy'),
    steps: [{ instruction: t('advisor.model.suggestion.endStep', { press: ctx.touch ? t('advisor.press.tap') : t('advisor.press.click'), label: solo ? t('ui.game.common.endTurn') : t('ui.game.common.ready') }), key: ctx.touch ? undefined : 'Return', target: control('turn', 'end') }], current: 0 };
}

interface AdvisorPreferences { enabled: boolean; seen: string[]; practice: Practice; tips: TipLog; locks: LockLog }
export function readAdvisorPreferences(): AdvisorPreferences {
  try {
    const raw: unknown = JSON.parse(globalThis.localStorage?.getItem(ADVISOR_KEY) ?? 'null');
    if (raw && typeof raw === 'object') {
      const p = raw as { enabled?: unknown; seen?: unknown; tutorial?: unknown; practice?: unknown };
      return { enabled: p.enabled !== false, practice: readPractice(p.practice), tips: readTips((p as { tips?: unknown }).tips), locks: readTips((p as { locks?: unknown }).locks), seen: Array.isArray(p.seen) ? p.seen.filter((x): x is string => typeof x === 'string') : Array.isArray(p.tutorial) ? p.tutorial.filter((x): x is string => typeof x === 'string') : [] };
    }
  } catch { /* Storage may be unavailable. */ }
  return { enabled: true, seen: [], practice: {}, tips: {}, locks: {} };
}
const PRACTICE_KINDS: readonly PracticeKind[] = ['move', 'fortify', 'skip', 'explore', 'endTurn', 'closeResearch'];
function readPractice(raw: unknown): Practice {
  if (!raw || typeof raw !== 'object') return {};
  const out: Partial<Record<PracticeKind, number>> = {};
  for (const kind of PRACTICE_KINDS) {
    const n = (raw as Record<string, unknown>)[kind];
    if (typeof n === 'number' && Number.isFinite(n) && n > 0) out[kind] = Math.min(Math.floor(n), PRACTICE_TURNS);
  }
  return out;
}
function readTips(raw: unknown): TipLog {
  if (!raw || typeof raw !== 'object') return {};
  return Object.fromEntries(Object.entries(raw as Record<string, unknown>).filter((e): e is [string, number] => typeof e[1] === 'number' && Number.isFinite(e[1])));
}
function savePreferences({ enabled, seen, practice, tips, locks }: AdvisorPreferences) {
  try { globalThis.localStorage?.setItem(ADVISOR_KEY, JSON.stringify({ enabled, seen, practice, tips, locks })); } catch { /* Session state still works. */ }
}
interface AdvisorState extends AdvisorPreferences {
  /** The suggestion the card shows now (null when none), so other parts of the layout can make room for it. */
  showing: string | null;
  /** True when the active advisor step rings a map tile (so a unit card does not fill a competing button). */
  tileTarget: boolean;
  /** True while the advisor is off or must stay silent (paused, the Guide, a takeover, a celebration, no game). */
  quiet: boolean;
  skippedTurn: number;
  skipped: string[];
  markSeen(id: string, turn?: number): void;
  discoveryTurn: number;
  /** Turn-scoped, so a routine done twice in one turn counts once. */
  practisedTurn: number;
  practised: PracticeKind[];
  practise(kinds: readonly PracticeKind[], turn: number): void;
  resetPractice(): void;
  /** Record a tip as shown on this turn. An earlier turn than any logged means a new game: the log starts over. */
  noteTip(key: string, turn: number): void;
  observeLocks(view: PlayerView): void;
  skip(id: string, turn: number): void;
  setEnabled(enabled: boolean): void;
}
export const useAdvisor = create<AdvisorState>((set) => ({
  ...readAdvisorPreferences(), showing: null, tileTarget: false, quiet: true, discoveryTurn: -1, skippedTurn: -1, skipped: [], practisedTurn: -1, practised: [],
  practise: (kinds, turn) => set((s) => {
    const done = s.practisedTurn === turn ? s.practised : [];
    const fresh = [...new Set(kinds)].filter((k) => !done.includes(k));
    if (!fresh.length) return s;
    const practice = { ...s.practice };
    for (const k of fresh) practice[k] = Math.min((practice[k] ?? 0) + 1, PRACTICE_TURNS);
    const next = { ...s, practice, practisedTurn: turn, practised: [...done, ...fresh] };
    savePreferences(next);
    return next;
  }),
  markSeen: (id, turn) => set((s) => { if (s.seen.includes(id)) return s; const next = { ...s, seen: [...s.seen, id], discoveryTurn: turn !== undefined && DISCOVERY_IDS.some((known) => known === id) ? turn : s.discoveryTurn }; savePreferences(next); return next; }),
  skip: (id, turn) => set((s) => ({ skippedTurn: turn, skipped: [...(s.skippedTurn === turn ? s.skipped : []), id] })),
  noteTip: (key, turn) => set((s) => {
    if (s.tips[key] === turn) return s;
    const newGame = Object.entries(s.tips).some(([k, t]) => !k.startsWith('#') && t > turn);
    const log = newGame ? {} : s.tips, count = `#${tipKind(key)}`;
    const next = { ...s, tips: { ...log, [key]: turn, [count]: (log[count] ?? 0) + 1 } };
    savePreferences(next);
    return next;
  }),
  observeLocks: (view) => set((s) => {
    const locks: Record<string, number> = {};
    for (const unit of view.units) {
      if (unit.owner !== view.me || unit.occupation_lock == null) continue;
      const key = `${unit.id}:${unit.occupation_lock}`;
      const since = s.locks[key];
      locks[key] = since !== undefined && since <= view.turn ? since : view.turn;
    }
    if (Object.keys(locks).length === Object.keys(s.locks).length && Object.entries(locks).every(([key, since]) => s.locks[key] === since)) return s;
    const next = { ...s, locks }; savePreferences(next); return next;
  }),
  resetPractice: () => set((s) => { const next = { ...s, practice: {}, practised: [] }; savePreferences(next); return next; }),
  setEnabled: (enabled) => set((s) => { const next = { ...s, enabled }; savePreferences(next); return next; }),
}));
