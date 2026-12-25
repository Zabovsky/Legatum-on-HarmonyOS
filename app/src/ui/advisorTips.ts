/**
 * Situational advice: a short reason drawn from what this seat can see, then what to do about it (user, 2026-11-25:
 * "you should think about building up your army or you might get attacked", "build a city to get iron", "purchase a
 * tile to get iron"). The failure mode is repetitive advice, so every tip is rationed: one key per situation, a
 * cooldown per key, a gap between any two tips, and a tip shows only while its situation still holds.
 */
import { distance, hexAt, hexEq, neighbors } from '../hex';
import { attacksInMelee, buildingStatsFor, builtInSiege, isNoGoldPlayer, itemKey, itemName, sameItem, TECH_NAME, UNIT_STATS, unitClass, wallLevelLabel } from '../data';
import { siegeTier } from '../combat';
import { airState, airUpgrades, guardRange } from '../airWing';
import { cityFireIsLethal, upgradeSaves } from '../cityFire';
import { fixClause, withArticle } from '../resources';
import { siegeBlocker, upgradeCheck } from './UnitImprovements';
import { pendingSpend } from './productionPurchases';
import { effectiveProduction, productionQueue } from '../orders';
import { isExploring } from '../automation';
import { clicksTo, clicksToCity, tileCycle } from '../map/tileCycle';
import { empireOfPlayer, empireTitle, headNameIfMet, isTeamAlive, unmetTeam } from '../empires';
import { pluralName, pluralWord, verbFor } from '../plural';
import { getLanguage, t } from '../l10n';
import { displayName, pluralOfUnitName } from '../l10n/display';
import { peopleCase, peopleName } from '../l10n/people';
import { isBarbarian, ownerName } from '../barbarians';
import { atWar, isThreat, relationWith, unqueuedTeams } from '../diplomacy';
import { captureForecast, citiesUnderAttack, forceText } from '../siege';
import type { CityView, Event, Hex, Order, PlayerView, ProductionItem, ProductionOption, Resource, TeamId, TeamStanding, TreatyKind, UnitKind, UnitView } from '../types';
import type { AdvisorStep, Suggestion } from './advisorModel';
import { queuedBuy, withoutBuy } from '../buyCity';
import { freeGold } from '../deals';
import { allianceCost, coalitionLine, coalitionTarget, DECLARE_AND_JOIN, joinButtonLabel } from '../rivalWin';
import { ERA_COUNT, RULES, eraName } from '../data';
import { priceLabel, scoresByItself, theCard, unpaidCards, goldShort, type AgeCardState } from '../celebrate/ageCardText';
import { availableWords, pointsAvailable, recommendedCard, turnsToScore, vpWords } from '../pointsAvailable';
import { ageCards as playCards } from '../ageCards';
import { payDanger, strongerRivalClose, teamArmy } from '../payDanger';
import { isScoreGame, scoreTurnLimit } from '../score';

/** A build a tip may name: one short of a resource, or a unit with no room, can't start or be bought now. */
const canStart = (o: ProductionOption) => !o.resource_blocker && !o.no_room;

export { payDanger } from '../payDanger';

/**
 * Turns before a tip of the same kind may show again (and only if its situation still holds). Each repeat of a kind
 * doubles its wait, so advice the player chose not to follow fades instead of nagging.
 */
export const TIP_COOLDOWN = { card: 8, goal: 20, cardRisk: 15, cardSave: 20, ageNear: 25, army: 25, war: 30, airDefense: 25, heal: 15, food: 20, resource: 20, gold: 20, buy: 20, upgrade: 20, offer: 1, garrison: 25, defender: 20, siege: 25, peace: 25, ally: 25, aid: 20, support: 0, limit: 4 } as const;
/** Turns between any two different tips, so advice never piles up. (An enemy army at a city is This Turn's alarm, not a tip.) */
export const TIP_GAP = 4;
/** Turn last shown, per tip key; `#<kind>` counts how often that kind has shown this game. */
export type TipLog = Readonly<Record<string, number>>;
/** First turn this browser saw each unit locked against a rival, keyed by unit and rival id. */
export type LockLog = Readonly<Record<string, number>>;
export const tipKind = (key: string) => key.split(':')[0];
type TipKind = keyof typeof TIP_COOLDOWN;
interface Tip { key: string; kind: TipKind; title: string; why: string; detail?: string; steps: AdvisorStep[]; current?: number; keepClear?: Hex[] }

const ownCities = (v: PlayerView) => v.cities.filter((c) => c.owner === v.me);
const rivalTeam = (v: PlayerView, owner: number) => v.players.find((p) => p.id === owner)?.team !== v.team;
const nearest = <T extends { pos: Hex }>(items: T[], at: Hex) => [...items].sort((a, b) => distance(a.pos, at) - distance(b.pos, at))[0];
const click = (touch: boolean) => (touch ? t('advisor.press.tap') : t('advisor.press.click'));
/** The war tips' own words for a counted military unit. */
const unitsWord = (n: number) => pluralWord(n, t('advisorWar.counted.unitOne'), t('advisorWar.counted.unitMany'), t('advisorWar.counted.unitFew'));
/** An empire's name to print, and the case a sentence needs of it (Russian declines, English does not). */
const peopleIn = (people: string, gramCase: 'nom' | 'gen' | 'ins' = 'nom') => peopleCase(people, getLanguage() === 'ru' ? gramCase : 'nom');
/** `advisor.model.researchSteps.top`: the Research button's name comes from the shell. */
const researchTop = (touch: boolean) => t('advisor.model.researchSteps.top', { press: click(touch), research: t('ui.game.topbar.research') });

/**
 * The step that opens a city by clicking its tile. Clicks on a tile select its own units and aircraft before the city
 * (`tileCycle`). With one of its units in hand (mouse), the unit card's "Open city" link opens it in one click, so the
 * step rings that link; otherwise (an aircraft, or a touch screen's short unit sheet) it counts the clicks still needed.
 */
function openCityStep(v: PlayerView, touch: boolean, selection: { kind: string; id: number } | null, city: CityView): AdvisorStep {
  const n = selection ? clicksToCity(v, city.pos, selection) : 0;
  const onTile = n > 0 && tileCycle(v, city.pos).some((c) => c.kind === selection!.kind && c.id === selection!.id);
  if (onTile && !touch && selection!.kind === 'unit') return { instruction: t('advisorWar.openCity.clickLink', { press: click(touch), open: t('ui.unit.panel.openCity') }), target: { kind: 'control', name: 'openCity', value: String(city.id) } };
  const press = click(touch);
  const instruction = !onTile ? t('advisor.model.unit.tapTarget', { press, name: city.name })
    : n === 1 ? t('advisorWar.openCity.again', { press, city: city.name }) : t('advisorWar.openCity.more', { press, city: city.name, n });
  return { instruction, target: tile(city.pos) };
}
const tile = (hex: Hex) => ({ kind: 'tile' as const, hex });

function armyTip(v: PlayerView): Tip | null {
  const rival = strongerRivalClose(v);
  if (!rival) return null;
  // One key for every rival: the warning is about your army, not about who is ahead this time.
  return { key: 'army', kind: 'army', title: t('advisorWar.army.title'),
    why: t('advisorWar.army.why', { them: teamArmy(v, rival.team), rival: peopleIn(headNameIfMet(v, rival.team), 'gen'), mine: teamArmy(v, v.team) }),
    steps: [{ instruction: t('advisorWar.army.step', { walls: displayName('building', 'Walls') }), target: null }] };
}

function warTip(v: PlayerView, touch: boolean, selection: { kind: string; id: number } | null, events: readonly Event[], plan: readonly Order[] | null): Tip | null {
  if (armyTip(v)) return null;
  const cities = ownCities(v).filter((city) => city.occupation_lock == null);
  const alarmed = new Set(citiesUnderAttack(v, null).map((a) => a.cityId));
  const eligible = cities.filter((city) => !alarmed.has(city.id));
  const exposed = eligible.filter((city) =>
    !v.units.some((u) => u.military && v.players.some((p) => p.id === u.owner && p.team === v.team) && hexEq(u.pos, city.pos)));
  if (!eligible.length) return null;
  const declaration = events.find((e) => e.type === 'WarDeclared' && [e.relation.a, e.relation.b].includes(v.team)
    && !e.relation.declarers.includes(v.team) && e.relation.declarers.length > 0);
  const declaredTeam = declaration?.type === 'WarDeclared' ? declaration.relation.declarers[0] : null;
  const enemies = v.units.filter((u) => u.military && u.hp > 0 && isThreat(v, u.owner) && v.players.some((p) => p.id === u.owner && p.team !== v.team));
  const threats = exposed.flatMap((city) => enemies.filter((u) => distance(u.pos, city.pos) <= 6)
    .map((u) => ({ city, unit: u, d: distance(u.pos, city.pos) })));
  if (!declaration && !threats.length) return null;
  const closest = [...threats].sort((a, b) => a.d - b.d || a.city.id - b.city.id)[0];
  const city = closest?.city ?? eligible[0];
  const owner = closest?.unit.owner ?? v.players.find((p) => p.team === declaredTeam)?.id;
  if (!city || owner == null) return null;
  const people = peopleName(isBarbarian(owner) ? 'Barbarians' : empireOfPlayer(v, owner));
  const count = enemies.filter((u) => v.players.find((p) => p.id === u.owner)?.team === v.players.find((p) => p.id === owner)?.team
    && distance(u.pos, city.pos) <= 6).length;
  const item = plan?.flatMap((o) => (o.type === 'SetProduction' || o.type === 'SetProductionQueue') && o.city === city.id
    ? o.type === 'SetProduction' ? [o.item] : o.queue : []).find((i) => i.kind === 'Unit' && UNIT_STATS[i.unit].military);
  const build = item?.kind === 'Unit' && UNIT_STATS[item.unit].military && city.detail?.options.some((o) => itemKey(o.item) === itemKey(item) && canStart(o)) ? item : null;
  const fallback = city.detail?.options.find((o) => o.item.kind === 'Unit' && UNIT_STATS[o.item.unit].military && canStart(o))?.item;
  return { key: `war:${city.id}`, kind: 'war', title: closest ? t('advisorWar.war.titleDefend', { city: city.name }) : t(pluralName(people) ? 'advisorWar.war.titleDeclaredMany' : 'advisorWar.war.titleDeclaredOne', { people }),
    why: count === 0 ? t('advisorWar.war.whyDeclared', { people: peopleIn(people, 'gen'), city: city.name })
      : t('advisorWar.war.whyNear', { people: peopleIn(people, 'gen'), have: t(pluralName(people) ? 'advisorWar.word.haveMany' : 'advisorWar.word.haveOne'), n: count, units: unitsWord(count), city: city.name }),
    current: selection?.kind === 'city' && selection.id === city.id ? 1 : 0,
    steps: [openCityStep(v, touch, selection, city),
      { instruction: build ? t('advisorWar.build.buildItem', { item: itemName(build, v.players.find((p) => p.id === v.me)?.faction) }) : t('advisorWar.build.buildMilitary'),
        target: build || fallback ? { kind: 'control', name: 'build', value: itemKey(build ?? fallback!) } : null }] };
}

/** Turns into a game when a War declared on your team still gets its own forecast card. */
export const EARLY_WAR_TURNS = 50;
/** Tiles from a city that count its enemies and its own units in the early-war forecast. */
export const EARLY_WAR_ENEMY_RANGE = 6, EARLY_WAR_OWN_RANGE = 3;

/**
 * An empire declared War on your team early in the game: the card names the city closest to its army, forecasts what
 * that army does if it all attacks (the city alarm's `captureForecast`, as if every unit stood beside the city), and
 * points at one defence: the Hard plan's defender or Walls there, else the first unit or Walls the city can start.
 * It shows only on the turn the declaration arrives, so once per declaration, and skips the tips' rationing.
 */
function earlyWarTip(v: PlayerView, touch: boolean, selection: { kind: string; id: number } | null, events: readonly Event[], plan: readonly Order[] | null): Tip | null {
  if (v.turn > EARLY_WAR_TURNS) return null;
  const declaration = events.find((e) => e.type === 'WarDeclared' && [e.relation.a, e.relation.b].includes(v.team)
    && !e.relation.declarers.includes(v.team) && e.relation.declarers.length > 0);
  if (declaration?.type !== 'WarDeclared') return null;
  const enemy = declaration.relation.declarers[0];
  const teamOf = (owner: number) => v.players.find((p) => p.id === owner)?.team;
  const army = v.units.filter((u) => u.military && u.kind !== 'Scout' && u.hp > 0 && teamOf(u.owner) === enemy);
  // The visible army decides which city it threatens; its known cities stand in only when no army is in sight.
  const marks = army.length ? army : v.cities.filter((c) => teamOf(c.owner) === enemy);
  const reach = (city: CityView) => Math.min(Infinity, ...marks.map((m) => distance(m.pos, city.pos)));
  const city = ownCities(v).filter((c) => c.occupation_lock == null).sort((a, b) => reach(a) - reach(b) || a.id - b.id)[0];
  // A city already under This Turn's alarm has its forecast on screen: a tip never repeats it.
  if (!city || citiesUnderAttack(v, null).some((a) => a.cityId === city.id)) return null;
  const owner = v.players.find((p) => p.team === enemy)?.id;
  if (owner == null) return null;
  const people = peopleName(empireOfPlayer(v, owner));
  const near = army.filter((u) => distance(u.pos, city.pos) <= EARLY_WAR_ENEMY_RANGE);
  const ring = neighbors(city.pos);
  const { forecast } = captureForecast(v, city.id, near.map((u, i) => ({ ...u, pos: ring[i % ring.length] ?? city.pos })));
  // One military unit per tile: a city holds one defender, so only units outside it count, and the rest stand beside it.
  const mine = v.units.filter((u) => u.military && u.kind !== 'Scout' && teamOf(u.owner) === v.team && distance(u.pos, city.pos) <= EARLY_WAR_OWN_RANGE);
  const garrisoned = mine.some((u) => distance(u.pos, city.pos) === 0);
  const own = mine.filter((u) => distance(u.pos, city.pos) > 0).length;
  const pull = !own ? t('advisorWar.early.moveToward', { city: city.name })
    : t('advisorWar.early.have', { n: own, units: unitsWord(own), range: EARLY_WAR_OWN_RANGE, tail: garrisoned ? t(own === 1 ? 'advisorWar.early.tailItBeside' : 'advisorWar.early.tailThemBeside', { city: city.name })
      : t(own === 1 ? 'advisorWar.early.tailItInto' : 'advisorWar.early.tailOneInto', { city: city.name }) });
  const startable = (item: ProductionItem) => city.detail?.options.some((o) => itemKey(o.item) === itemKey(item) && canStart(o));
  const defends = (item: ProductionItem) => (item.kind === 'Unit' && UNIT_STATS[item.unit].military && item.unit !== 'Scout') || (item.kind === 'Building' && item.building === 'Walls');
  const planned = plan?.flatMap((o) => (o.type === 'SetProduction' || o.type === 'SetProductionQueue') && o.city === city.id
    ? o.type === 'SetProduction' ? [o.item] : o.queue : []).find((i) => defends(i) && startable(i));
  const options = (city.detail?.options ?? []).filter((o) => canStart(o) && defends(o.item)).map((o) => o.item);
  const build = planned ?? options.find((i) => i.kind === 'Unit') ?? options[0];
  const faction = v.players.find((p) => p.id === v.me)?.faction;
  return { key: `war:declared:${enemy}`, kind: 'war', title: t(pluralName(people) ? 'advisorWar.early.titleDeclaredMany' : 'advisorWar.early.titleDeclaredOne', { people }),
    why: near.length && forecast.level !== 'quiet' ? t('advisorWar.early.whyArmy', { force: forceText(near.map((u) => ({ kind: u.kind, faction: v.players.find((p) => p.id === u.owner)?.faction }))), verb: t(near.length === 1 ? 'advisorWar.early.stands' : 'advisorWar.early.stand'), city: city.name, is: forecast.text.startsWith('At ') ? t('advisorWar.early.is') : '', forecast: forecast.text.charAt(0).toLowerCase() + forecast.text.slice(1) })
      : t('advisorWar.early.whyNoArmy', { range: EARLY_WAR_ENEMY_RANGE, city: city.name }),
    // The forecast already carries the per-turn loss; the full breakdown is on the city alarm once they arrive.
    detail: pull,
    // The card names these units and the city: it keeps them (and the city's banner) in view where it can.
    keepClear: [city.pos, ...near.map((u) => u.pos)],
    current: selection?.kind === 'city' && selection.id === city.id ? 1 : 0,
    steps: [openCityStep(v, touch, selection, city),
      { instruction: build ? t('advisorWar.build.buildItem', { item: itemName(build, faction) }) : t('advisorWar.early.buildDefender', { walls: displayName('building', 'Walls') }),
        target: build ? { kind: 'control', name: 'build', value: itemKey(build) } : null }] };
}

function healTip(v: PlayerView, touch: boolean, selection: { kind: string; id: number } | null, orders: readonly Order[]): Tip | null {
  const enemies = v.units.filter((u) => u.military && u.hp > 0 && isThreat(v, u.owner) && rivalTeam(v, u.owner));
  const unit = v.units.filter((u) => u.owner === v.me && u.military && u.hp < 40 && u.occupation_lock == null
    // A unit already told to heal needs no reminder (it stays near the enemy while it rests).
    && u.standing_order !== 'Heal' && !orders.some((o) => o.type === 'SleepUnit' && o.unit === u.id)
    // Auto-explore pulls a hurt unit back and rests it by itself (its card offers no Heal).
    && !isExploring(u, [...orders])
    && enemies.some((enemy) => distance(u.pos, enemy.pos) <= 3)
    // City fire destroys it this turn whatever it does: no Heal to point at (the card offers none).
    && !cityFireIsLethal(v, u)).sort((a, b) => a.hp - b.hp || a.id - b.id)[0];
  if (!unit) return null;
  const name = itemName({ kind: 'Unit', unit: unit.kind }, v.players.find((p) => p.id === v.me)?.faction);
  const city = nearest(ownCities(v), unit.pos);
  const canHealHere = (unit.resting_heal?.total ?? 0) > 0;
  const heal = t('ui.unit.common.heal');
  return { key: `heal:${unit.id}`, kind: 'heal', title: t(canHealHere ? 'advisorWar.heal.titleHere' : 'advisorWar.heal.titleBack', { unit: name }),
    why: t('advisorWar.heal.why'),
    current: selection?.kind === 'unit' && selection.id === unit.id ? 1 : 0,
    steps: [{ instruction: t('advisor.model.unit.pressYour', { press: click(touch), unit: name }), target: tile(unit.pos) },
      { instruction: canHealHere ? city ? t('advisorWar.heal.stepHealCity', { heal, city: city.name }) : t('advisorWar.heal.stepHealTerritory', { heal })
        : city ? touch ? t('advisor.model.unit.tapTwice', { press: t('advisor.press.tap'), name: city.name }) : t('advisor.model.unit.rightClick', { name: city.name }) : t('advisorWar.heal.stepMoveTerritory'),
        target: canHealHere ? { kind: 'control', name: 'heal' } : city ? tile(city.pos) : null }] };
}

/** A walled enemy city this close to one of your land units, or to one of your cities, is a siege you are facing. */
export const SIEGE_TIP_RANGE = 8;
const landMilitary = (u: UnitView) => u.military && u.kind !== 'Scout' && unitClass(u.kind) !== 'Air';
const hasSiege = (u: UnitView) => !!u.siege || builtInSiege(u.kind);

const FIGHTER_KINDS = new Set(['Biplane', 'Fighter', 'JetFighter', 'StealthFighter']);
const isAirDefenceItem = (item: ProductionItem | null | undefined) => item?.kind === 'Building' && item.building === 'AirDefence';

/**
 * Struck from the air with no Fighter or Air Defence guarding your cities: Fighters intercept one strike per turn
 * as far as they strike, and Air Defence intercepts one strike per turn on its city (rules, air). When a city was
 * struck, only a Fighter or Air Defence that covers it counts; one on order in any city still quiets the tip.
 */
function airDefenseTip(v: PlayerView, touch: boolean, selection: { kind: string; id: number } | null, orders: readonly Order[], events: readonly Event[]): Tip | null {
  const cities = ownCities(v).filter((c) => c.occupation_lock == null);
  if (!cities.length) return null;
  const strikeEvent = events.find((e) => e.type === 'Battle' && e.air_strike
    && rivalTeam(v, e.attacker_owner)
    && !rivalTeam(v, e.defender.owner));
  const recentContact = (v.air_contacts ?? []).find((c) => rivalTeam(v, c.owner) && atWar(v, c.owner) && v.turn - c.turn <= 2);
  const attackerId = strikeEvent?.type === 'Battle' ? strikeEvent.attacker_owner : recentContact?.owner;
  if (attackerId == null) return null;
  // Only a Stealth Fighter stops a Stealth Bomber, and it stops every other aircraft too. A battle report hides the
  // striker's kind, so a hangar the team has seen is what tells.
  const stealth = (v.air_contacts ?? []).some((c) => c.owner === attackerId && c.kind === 'StealthBomber');
  const hitAt = strikeEvent?.type === 'Battle' ? strikeEvent.at : null;
  const struck = hitAt && cities.find((c) => hexEq(c.pos, hitAt));
  const covers = (base: Hex | undefined, range: number) => !struck || (!!base && distance(base, struck.pos) <= range);
  const guards = (kind: UnitKind) => (stealth ? kind === 'StealthFighter' : FIGHTER_KINDS.has(kind));
  const isGuardItem = (item: ProductionItem | null | undefined) => item?.kind === 'Unit' && guards(item.unit);
  const isDefence = (item: ProductionItem | null | undefined) => isGuardItem(item) || (!stealth && isAirDefenceItem(item));
  // Already has a Fighter guarding there, an Air Defence building, or is building/buying one.
  const hasFighter = (v.aircraft ?? []).some((a) => a.owner === v.me && guards(a.kind) && covers(cities.find((c) => c.id === a.city)?.pos, guardRange(a.kind)));
  const hasAirDef = !stealth && cities.some((c) => c.has_air_defence && covers(c.pos, 0));
  const queuedOrBuilding = cities.some((c) => {
    const queue = productionQueue([...orders], c.id, c.detail?.producing ?? null, c.detail?.production_queue ?? []);
    return queue.some(isDefence);
  }) || orders.some((o) => (o.type === 'BuyItem' && isDefence(o.item))
    || (o.type === 'UpgradeAircraft' && stealth && (v.aircraft ?? []).some((a) => a.id === o.plane && a.owner === v.me && a.kind === 'JetFighter')));
  if (hasFighter || hasAirDef || queuedOrBuilding) return null;
  const people = peopleName(empireOfPlayer(v, attackerId));
  const have = t(pluralName(people) ? 'advisorWar.word.haveMany' : 'advisorWar.word.haveOne');
  const threat = strikeEvent ? t('advisorWar.air.struck', { people: peopleIn(people, 'gen') }) : t('advisorWar.air.hasAircraft', { people: peopleIn(people, 'gen'), have });
  const key = `airDefense:${attackerId}`;
  const faction = v.players.find((p) => p.id === v.me)?.faction;
  const stealthPlural = pluralOfUnitName(itemName({ kind: 'Unit', unit: 'StealthBomber' }, faction)) ?? itemName({ kind: 'Unit', unit: 'StealthBomber' }, faction);
  // Prefer a city near the strike (or capital) that can defend now.
  const ordered = hitAt ? [...cities].sort((a, b) => distance(a.pos, hitAt) - distance(b.pos, hitAt) || a.id - b.id) : cities;
  // Against Stealth Bombers, a Jet Fighter you have becomes the Stealth Fighter for Gold, sooner than one can be built.
  // The one selected comes first, so the tip never sends you from it to another.
  const jets = !stealth ? [] : ordered.filter((c) => covers(c.pos, guardRange('StealthFighter')))
    .flatMap((city) => (v.aircraft ?? []).filter((a) => a.owner === v.me && a.city === city.id).map((plane) => ({ city, plane })));
  const chosen = jets.findIndex(({ plane }) => selection?.kind === 'air' && plane.id === selection.id);
  if (chosen > 0) jets.unshift(...jets.splice(chosen, 1));
  for (const { city, plane } of jets) {
    const upgrade = airUpgrades(v, plane, airState(v, city, plane, [...orders], undefined), [...orders], []).options.find((u) => guards(u.to) && !u.blocker);
    if (!upgrade) continue;
    const name = itemName({ kind: 'Unit', unit: plane.kind }, faction), to = itemName({ kind: 'Unit', unit: upgrade.to }, faction);
    const tos = pluralOfUnitName(to) ?? to;
    const n = clicksTo(v, city.pos, selection, (c) => c.kind === 'air' && c.id === plane.id);
    return {
      key, kind: 'airDefense', title: t('advisorWar.air.titleUpgrade', { unit: name }),
      why: t('advisorWar.air.whyStealth', { people: peopleIn(people, 'gen'), have, stealth: stealthPlural, to: tos, range: guardRange(upgrade.to) }),
      current: n === 0 ? 1 : 0,
      steps: [
        { instruction: t('advisorWar.air.stepSelect', { press: click(touch), city: city.name, times: n > 1 ? t('advisorWar.air.times', { n }) : '', unit: name }), target: tile(city.pos) },
        { instruction: t('advisorWar.air.stepUpgrade', { press: click(touch), upgrade: t('ui.unit.improve.upgrade'), to }), target: { kind: 'control', name: 'upgrade' } },
      ],
    };
  }
  for (const city of ordered) {
    const opts = city.detail?.options ?? [];
    const fighter = opts.find((o) => o.item.kind === 'Unit' && guards(o.item.unit) && canStart(o) && covers(city.pos, guardRange(o.item.unit)));
    const ad = stealth || !covers(city.pos, 0) ? undefined : opts.find((o) => isAirDefenceItem(o.item) && canStart(o));
    const pick = fighter?.item ?? ad?.item;
    if (pick) {
      const label = itemName(pick, faction), labels = pluralOfUnitName(label) ?? label;
      const why = pick.kind === 'Building'
        ? t('advisorWar.air.whyDefence', { threat, defence: label })
        : stealth ? t('advisorWar.air.whyStealth', { people: peopleIn(people, 'gen'), have, stealth: stealthPlural, to: labels, range: guardRange('StealthFighter') })
        : t('advisorWar.air.whyFighters', { threat, to: labels, range: guardRange((pick as Extract<ProductionItem, { kind: 'Unit' }>).unit) });
      return {
        key, kind: 'airDefense', title: t('advisorWar.air.titleDefend'),
        why,
        current: selection?.kind === 'city' && selection.id === city.id ? 1 : 0,
        steps: [
          openCityStep(v, touch, selection, city),
          { instruction: t('advisorWar.build.buildArticle', { item: withArticle(label) }), target: { kind: 'control', name: 'build', value: itemKey(pick) } },
        ],
      };
    }
  }
  if (stealth) return null;
  const tech = !v.research.known.includes('AirPower') ? 'AirPower'
    : !v.research.known.includes('GuidedMissiles') ? 'GuidedMissiles' : null;
  if (!tech || v.research.current === tech || v.research.queue?.includes(tech)) return null;
  const open = v.research.available.some((t) => t.tech === tech);
  return {
    key, kind: 'airDefense', title: t('advisorWar.air.titleResearch', { tech: TECH_NAME[tech] }),
    why: t('advisorWar.air.whyTech', { threat, tech: TECH_NAME[tech], what: tech === 'AirPower' ? t('advisorWar.air.unlocksFighters', { range: guardRange('Fighter') }) : t('advisorWar.air.unlocksDefence') }),
    steps: open
      ? [{ instruction: researchTop(touch), target: { kind: 'control', name: 'research' } },
        { instruction: t('advisor.model.city.pressName', { press: click(touch), name: TECH_NAME[tech] }), target: { kind: 'control', name: 'tech', value: tech } }]
      : [{ instruction: t('advisorWar.research.planPath', { press: click(touch), research: t('ui.game.topbar.research'), tech: TECH_NAME[tech] }), target: { kind: 'control', name: 'research' } }],
  };
}

/**
 * At war beside a walled enemy city with no unit that can break Walls (rules, combat "Breakable Walls"): units without
 * Siege do half damage to Walls. Siege is equipped on a unit in your own territory once Mathematics is known, using 1
 * Iron, and is easy to miss because it sits under the unit's Improve section. The tip names the step that is missing:
 * Mathematics, a unit to equip, Iron, or a unit back in your territory.
 */
function siegeTip(v: PlayerView, touch: boolean, selection: { kind: string; id: number } | null, orders: readonly Order[]): Tip | null {
  const mine = v.units.filter((u) => u.owner === v.me && landMilitary(u) && u.hp > 0);
  if (!mine.length) return null;
  const cities = ownCities(v);
  const walled = v.cities.filter((c) => c.walls && !c.walls_breached && c.owner !== v.me && rivalTeam(v, c.owner) && atWar(v, c.owner)
    && (mine.some((u) => distance(u.pos, c.pos) <= SIEGE_TIP_RANGE) || cities.some((own) => distance(own.pos, c.pos) <= SIEGE_TIP_RANGE)));
  // Nearest walled city to your army first.
  const near = (c: CityView) => Math.min(...mine.map((u) => distance(u.pos, c.pos)));
  const target = [...walled].sort((a, b) => near(a) - near(b) || a.id - b.id)[0];
  if (!target) return null;
  // A unit that already breaks Walls, or one ordered to equip Siege this turn, means the player knows.
  if (mine.some(hasSiege) || orders.some((o) => o.type === 'UpgradeSiege')) return null;
  const faction = v.players.find((p) => p.id === v.me)?.faction;
  const level = target.walls_level ?? 1;
  // The target's Walls under its owner's name ("Bern has Alpine Redoubt II."); Walls are plural, a single fort is not.
  const targetWalls = itemName({ kind: 'Building', building: 'Walls' }, v.players.find((p) => p.id === target.owner)?.faction);
  const them = t(targetWalls === displayName('building', 'Walls') ? 'advisorWar.siege.them' : 'advisorWar.siege.it');
  const walls = t('advisorWar.siege.walls', { city: target.name, walls: targetWalls, level: wallLevelLabel(level) });
  const key = `siege:${target.owner}`;
  const reach = siegeTier(v.research.known);
  if (reach === 0) {
    if (v.research.current === 'Mathematics' || v.research.queue?.includes('Mathematics')) return null;
    const open = v.research.available.some((t) => t.tech === 'Mathematics');
    return { key, kind: 'siege', title: t('advisorWar.siege.titleResearch', { tech: TECH_NAME.Mathematics }),
      why: t('advisorWar.siege.whyResearch', { walls, tech: TECH_NAME.Mathematics, targetWalls }),
      steps: open
        ? [{ instruction: researchTop(touch), target: { kind: 'control', name: 'research' } },
          { instruction: t('advisor.model.city.pressName', { press: click(touch), name: TECH_NAME.Mathematics }), target: { kind: 'control', name: 'tech', value: 'Mathematics' } }]
        : [{ instruction: t('advisorWar.research.planPath', { press: click(touch), research: t('ui.game.topbar.research'), tech: TECH_NAME.Mathematics }), target: { kind: 'control', name: 'research' } }] };
  }
  const byDistance = [...mine].sort((a, b) => distance(a.pos, target.pos) - distance(b.pos, target.pos) || a.id - b.id);
  // Gold and Iron this turn's orders already use can block the button too, as on the unit's card.
  const spend = pendingSpend(v, [...orders], []);
  const ready = byDistance.find((u) => {
    const { gold, supply } = spend.available({ type: 'UpgradeSiege', unit: u.id });
    return u.siege_offer && !siegeBlocker(u, v, gold, supply) && !cityFireIsLethal(v, u);
  });
  if (ready) {
    const name = itemName({ kind: 'Unit', unit: ready.kind }, faction);
    // Siege below the city's level still helps, but only up to its own level is it full damage (rules, combat "Breakable Walls").
    return { key, kind: 'siege', title: t('advisorWar.siege.titleEquip'),
      why: reach >= level ? t('advisorWar.siege.whyFull', { walls, them }) : t('advisorWar.siege.whyMore', { walls, them, targetWalls, level: wallLevelLabel(reach) }),
      current: selection?.kind === 'unit' && selection.id === ready.id ? 1 : 0,
      steps: [{ instruction: t('advisor.model.unit.pressYour', { press: click(touch), unit: name }), target: tile(ready.pos) },
        { instruction: t('advisor.model.unit.pressButton', { press: click(touch), name: t('ui.unit.improve.siege') }), target: { kind: 'control', name: 'siege' } }] };
  }
  const blockers = byDistance.map((u) => u.siege_offer?.blocker ?? '');
  if (blockers.some((b) => b.includes('Iron'))) {
    return { key, kind: 'siege', title: t('advisorWar.siege.titleIron'),
      why: t('advisorWar.siege.whyIron', { walls }),
      steps: [{ instruction: fixClause('Iron', (v.supply?.find((s) => s.resource === 'Iron')?.supplied.total ?? 0) > 0, faction), target: null }] };
  }
  const outside = byDistance.find((u) => u.siege_offer?.blocker?.includes('territory'));
  const home = outside && nearest(cities, outside.pos);
  if (outside && home) {
    const name = itemName({ kind: 'Unit', unit: outside.kind }, faction);
    return { key, kind: 'siege', title: t('advisorWar.siege.titleHome'),
      why: t('advisorWar.siege.whyHome', { walls }),
      current: selection?.kind === 'unit' && selection.id === outside.id ? 1 : 0,
      steps: [{ instruction: t('advisor.model.unit.pressYour', { press: click(touch), unit: name }), target: tile(outside.pos) },
        { instruction: touch ? t('advisor.model.unit.tapTwice', { press: t('advisor.press.tap'), name: home.name }) : t('advisor.model.unit.rightClick', { name: home.name }), target: tile(home.pos) }] };
  }
  return null;
}

function foodTip(v: PlayerView, touch: boolean, selection: { kind: string; id: number } | null, orders: readonly Order[]): Tip | null {
  for (const city of ownCities(v)) {
    const detail = city.detail;
    if (!detail || city.occupation_lock != null) continue;
    const pending = orders.some((o) => (o.type === 'SetProduction' || o.type === 'SetProductionQueue') && o.city === city.id);
    const producing = effectiveProduction([...orders], city.id, detail.producing);
    const changed = pending && !(sameItem(producing, detail.producing) || (!producing && !detail.producing));
    const selected = producing ? detail.options.find((o) => sameItem(o.item, producing)) : null;
    const yields = changed ? producing ? selected?.yields ?? detail.yields : detail.idle_yields ?? detail.yields : detail.yields;
    if (yields.total.food - 2 * city.population >= 0) continue;
    const faction = v.players.find((p) => p.id === v.me)?.faction;
    const option = detail.options.find((o) => o.item.kind === 'Building' && faction && (buildingStatsFor(faction, o.item.building).yields.food ?? 0) > 0)
      ?? detail.options.find((o) => o.item.kind === 'Project' && o.item.project === 'Food' && o.yields.total.food > yields.total.food)
      ?? detail.options.find((o) => o.item.kind === 'Improvement' && (o.improvement?.gain.food ?? 0) > 0);
    if (!option) continue;
    const name = itemName(option.item, v.players.find((p) => p.id === v.me)?.faction);
    return { key: `food:${city.id}`, kind: 'food', title: t('advisorWar.food.title', { city: city.name }),
      why: city.population > 1
        ? t('advisorWar.food.whyLoses', { city: city.name, n: 2 * city.population - yields.total.food, tail: !changed && detail.turns_to_starve ? t('advisorWar.food.tail', { n: detail.turns_to_starve, turns: pluralWord(detail.turns_to_starve, t('advisorWar.food.turnOne'), t('advisorWar.food.turnMany'), t('advisorWar.food.turnFew')) }) : '' })
        : t('advisorWar.food.whyUses', { city: city.name }),
      current: selection?.kind === 'city' && selection.id === city.id ? 1 : 0,
      steps: [{ instruction: t('advisor.model.unit.tapTarget', { press: click(touch), name: city.name }), target: tile(city.pos) },
        { instruction: t('advisorWar.build.buildItem', { item: option.item.kind === 'Project' ? `${t('advisor.word.choose')} ${name}` : name }), target: { kind: 'control', name: 'build', value: itemKey(option.item) } }] };
  }
  return null;
}

/** Hostile military units within two tiles of a city: the ones that can strike it this turn. */
function strikers(v: PlayerView, city: CityView, range = 2) {
  return v.units.filter((u) => u.military && u.hp > 0 && isThreat(v, u.owner) && rivalTeam(v, u.owner) && distance(u.pos, city.pos) <= range);
}
/** "Rome has 3 military units", or "3 enemy military units" when more than one empire is there. */
function enemyCount(v: PlayerView, units: { owner: number }[]): string {
  const owners = [...new Set(units.map((u) => u.owner))];
  const n = units.length, noun = unitsWord(n);
  const onlyOwner = owners.length === 1 ? owners[0] : undefined;
  if (onlyOwner !== undefined && isBarbarian(onlyOwner)) return t('advisorWar.count.barbarians', { n, units: noun });
  if (onlyOwner === undefined) return t('advisorWar.count.enemies', { n, units: noun });
  const owner = empireOfPlayer(v, onlyOwner);
  return t('advisorWar.count.owner', { owner, of: peopleIn(owner, 'gen'), have: t(pluralName(owner) ? 'advisorWar.word.haveMany' : 'advisorWar.word.haveOne'), n, units: noun });
}
const garrisoned = (v: PlayerView, city: CityView, except?: number) =>
  v.units.some((u) => u.owner === v.me && u.military && u.id !== except && hexEq(u.pos, city.pos));
/** Turns this kind has shown before (the count `noteTip` keeps), not counting this turn's showing. */
const shownBefore = (log: TipLog, key: string, kind: TipKind, turn: number) => (log[`#${kind}`] ?? 0) - (log[key] === turn ? 1 : 0);
/** Longer explanation for the first showings of the support tip; after that the short rule is enough. */
export const SUPPORT_EXPLAINED = 2;

/**
 * Supported defence (rules, combat "Supported defence"): the Hard plan for this seat steps a melee unit into its own
 * garrisoned city that enemies can strike this turn. Support lasts one turn, so this shows every turn it holds,
 * unrationed, until the player orders it; the first showings explain what support does and how it differs from attacking.
 */
export function supportMove(v: PlayerView, plan: readonly Order[] | null, orders: readonly Order[]): { unit: UnitView; city: CityView; enemies: UnitView[] } | null {
  for (const o of plan ?? []) {
    if (o.type !== 'MoveUnit' && o.type !== 'MoveUnitPath') continue;
    const unit = v.units.find((u) => u.id === o.unit && u.owner === v.me && u.military && attacksInMelee(u.kind) && u.occupation_lock == null);
    const city = unit && v.cities.find((c) => c.owner === v.me && hexEq(c.pos, o.to) && c.occupation_lock == null);
    if (!unit || !city || hexEq(unit.pos, city.pos) || !garrisoned(v, city, unit.id)) continue;
    // Walled-city fire that destroys the unit before anyone moves: it never arrives to support (#1647).
    if (cityFireIsLethal(v, unit)) continue;
    const enemies = strikers(v, city);
    if (!enemies.length) continue;
    // Already ordered: nothing to teach this turn.
    if (orders.some((x) => (x.type === 'MoveUnit' || x.type === 'MoveUnitPath') && x.unit === unit.id && hexEq(x.to, city.pos))) continue;
    return { unit, city, enemies };
  }
  return null;
}

function supportTip(v: PlayerView, log: TipLog, touch: boolean, selection: { kind: string; id: number } | null, orders: readonly Order[], plan: readonly Order[] | null): Tip | null {
  const found = supportMove(v, plan, orders);
  if (!found) return null;
  const { unit, city, enemies } = found;
  const key = `support:${city.id}`;
  const name = itemName({ kind: 'Unit', unit: unit.kind }, v.players.find((p) => p.id === v.me)?.faction);
  const first = shownBefore(log, key, 'support', v.turn) < SUPPORT_EXPLAINED;
  const count = enemyCount(v, enemies);
  return { key, kind: 'support', title: t('advisorWar.support.title', { city: city.name }),
    why: t(first ? 'advisorWar.support.whyFirst' : 'advisorWar.support.whyAgain', { count, city: city.name, unit: name }),
    detail: first ? t('advisorWar.support.detail') : undefined,
    current: selection?.kind === 'unit' && selection.id === unit.id ? 1 : 0,
    steps: [{ instruction: t('advisor.model.unit.pressYour', { press: click(touch), unit: name }), target: tile(unit.pos) },
      { instruction: touch ? t('advisor.model.unit.moveOrAttackTap', { press: click(touch), verb: unit.military && attacksInMelee(unit.kind) ? t('ui.unit.panel.moveOrAttack') : t('ui.unit.panel.move'), name: city.name }) : t('advisor.model.unit.rightClick', { name: city.name }), target: tile(city.pos) }] };
}

/**
 * Only the garrison stands between a closing enemy army and the city, and the Hard plan builds or buys a melee unit
 * there: that unit appears beside the city (its tile is taken) and can support it. A bought one arrives before combat
 * and supports the city that same turn without an order (rules 95); a built one appears after combat. The support tip
 * takes over once it stands there.
 */
function defenderTip(v: PlayerView, touch: boolean, selection: { kind: string; id: number } | null, orders: readonly Order[], plan: readonly Order[] | null): Tip | null {
  for (const city of ownCities(v)) {
    if (city.occupation_lock != null || !garrisoned(v, city)) continue;
    const enemies = strikers(v, city, 3);
    if (enemies.length < 2) continue;
    if (v.units.some((u) => u.owner === v.me && u.military && attacksInMelee(u.kind) && distance(u.pos, city.pos) === 1)) continue;
    const meleeOption = (item: ProductionItem | undefined) => item?.kind === 'Unit' && UNIT_STATS[item.unit].military && attacksInMelee(item.unit)
      && city.detail?.options.some((o) => itemKey(o.item) === itemKey(item) && canStart(o));
    const bought = plan?.flatMap((o) => (o.type === 'BuyItem' && o.city === city.id ? [o.item] : []))[0];
    if (bought && meleeOption(bought)) {
      if (orders.some((o) => o.type === 'BuyItem' && o.city === city.id)) continue;
      const name = itemName(bought, v.players.find((p) => p.id === v.me)?.faction);
      return { key: `defender:${city.id}`, kind: 'defender', title: t('advisorWar.defender.titleBuy', { city: city.name }),
        why: t('advisorWar.defender.whyBuy', { count: enemyCount(v, enemies), city: city.name }),
        current: selection?.kind === 'city' && selection.id === city.id ? 1 : 0,
        steps: [{ instruction: t('advisor.model.unit.tapTarget', { press: click(touch), name: city.name }), target: tile(city.pos) },
          { instruction: t('advisorWar.defender.stepBuy', { press: click(touch), buy: t('ui.city.common.buy'), item: name }), target: { kind: 'control', name: 'buyItem', value: itemKey(bought) } }] };
    }
    const planned = plan?.flatMap((o) => (o.type === 'SetProduction' || o.type === 'SetProductionQueue') && o.city === city.id
      ? o.type === 'SetProduction' ? [o.item] : o.queue.slice(0, 1) : [])[0];
    if (planned?.kind !== 'Unit' || !UNIT_STATS[planned.unit].military || !attacksInMelee(planned.unit)) continue;
    if (!city.detail?.options.some((o) => itemKey(o.item) === itemKey(planned) && canStart(o))) continue;
    const current = effectiveProduction([...orders], city.id, city.detail?.producing ?? null);
    if (current && sameItem(current, planned)) continue;
    const name = itemName(planned, v.players.find((p) => p.id === v.me)?.faction);
    return { key: `defender:${city.id}`, kind: 'defender', title: t('advisorWar.defender.titleBuild', { city: city.name }),
      why: t('advisorWar.defender.whyBuild', { count: enemyCount(v, enemies), city: city.name }),
      current: selection?.kind === 'city' && selection.id === city.id ? 1 : 0,
      steps: [{ instruction: t('advisor.model.unit.tapTarget', { press: click(touch), name: city.name }), target: tile(city.pos) },
        { instruction: t('advisorWar.defender.stepBuild', { item: name, city: city.name }), target: { kind: 'control', name: 'build', value: itemKey(planned) } }] };
  }
  return null;
}

function garrisonTip(v: PlayerView, locks: LockLog): Tip | null {
  const held = v.units.filter((u) => u.owner === v.me && u.occupation_lock != null
    && v.players.some((p) => p.id === u.occupation_lock && p.alive) && atWar(v, u.occupation_lock));
  const rival = held.find((u) => held.length >= 2
    || v.turn - (locks[`${u.id}:${u.occupation_lock}`] ?? v.turn) >= 10)?.occupation_lock;
  if (rival == null) return null;
  const people = peopleName(ownerName(v, rival));
  const named = peopleIn(people, 'ins');
  return { key: `garrison:${rival}`, kind: 'garrison', title: t('advisorWar.garrison.title'),
    why: t('advisorWar.garrison.why', { people: named }),
    steps: [{ instruction: t('advisorWar.garrison.step', { peace: t('ui.diplo.kind.peace'), people: named, diplomacy: t('ui.diplo.panel.title') }), target: { kind: 'control', name: 'diplomacy' } }] };
}

function resourceTip(v: PlayerView, touch: boolean, selection: { kind: string; id: number } | null, orders: readonly Order[], placingTile: number | null, preview: Hex | null = null): Tip | null {
  const cities = ownCities(v);
  if (!cities.length) return null;
  for (const s of v.supply ?? []) {
    if (!s.revealed) continue;
    const none = !(s.deposits?.length) && s.supplied.total <= 0;
    const short = (s.idle?.length ?? 0) > 0;
    if (!none && !short) continue;
    const r: Resource = s.resource;
    const named = displayName('resource', r), of = getLanguage() === 'ru' ? displayName('resourceGen', r) : named;
    const reason = short ? t('advisorWar.resource.reasonShort', { r: named, item: s.idle![0] }) : t('advisorWar.resource.reasonNone', { of });
    const free = v.tiles.map((t, i) => ({ t, pos: hexAt(i, v.width) })).filter(({ t }) => t.explored && t.resource === r && t.owner === null);
    // Buying a tile beside a city is the quickest way; the cheapest offer wins.
    // Only a purchase the city can make now: Gold in hand, no blocker, no tile already ordered there.
    const tileBought = orders.some((o) => o.type === 'BuyTile' && free.some((f) => hexEq(f.pos, o.tile)));
    if (tileBought) continue;
    const canBuy = (city: CityView) => !isNoGoldPlayer(v) && !city.detail?.buy_tile_blocker && !orders.some((o) => (o.type === 'BuyTile' || o.type === 'BuyItem') && o.city === city.id);
    const offers = cities.filter(canBuy).flatMap((city) => (city.detail?.buyable_tiles ?? []).filter((b) => b.price <= v.economy.gold).filter((b) => free.some((f) => hexEq(f.pos, b.tile))).map((b) => ({ city, ...b })))
      .sort((a, b) => a.price - b.price);
    if (offers[0]) {
      const { city, price, tile: at } = offers[0];
      const inCity = selection?.kind === 'city' && selection.id === city.id;
      // The phone previews the tile first: once it is the advised one, the last step is the aim tray's Buy.
      const previewed = placingTile === city.id && !!preview && hexEq(preview, at);
      return { key: `resource:${r}`, kind: 'resource', title: t('advisorWar.resource.titleBuy', { of, city: city.name }),
        why: t('advisorWar.resource.whyBuy', { reason, city: city.name, price, gold: t('advisorWar.word.gold') }), current: previewed ? 3 : placingTile === city.id ? 2 : inCity ? 1 : 0,
        steps: [{ instruction: t('advisor.model.unit.tapTarget', { press: click(touch), name: city.name }), target: tile(city.pos) },
          { instruction: t('advisorWar.resource.stepBuyTile', { press: click(touch), action: t('ui.city.page.buyTile') }), target: { kind: 'control', name: 'buyTile' } },
          { instruction: t('advisorWar.resource.stepTile', { press: click(touch), of }), target: tile(at) },
          ...(previewed ? [{ instruction: t('advisor.model.unit.pressButton', { press: click(touch), name: t('ui.city.common.buy') }), target: { kind: 'control' as const, name: 'buyConfirm' as const } }] : [])] };
    }
    const site = free.map((f) => ({ ...f, city: nearest(cities, f.pos) })).filter((f): f is typeof f & { city: CityView } => !!f.city && distance(f.city.pos, f.pos) <= 8)
      .sort((a, b) => distance(a.city.pos, a.pos) - distance(b.city.pos, b.pos))[0];
    if (!site) continue;
    const settler = v.units.find((u) => u.owner === v.me && u.kind === 'Settler');
    const settlerName = settler && itemName({ kind: 'Unit', unit: settler.kind }, v.players.find((p) => p.id === v.me)?.faction ?? 'Switzerland');
    return { key: `resource:${r}`, kind: 'resource', title: t('advisorWar.resource.titleFound', { of }),
      why: t('advisorWar.resource.whyFound', { reason, r: named, city: site.city.name }),
      steps: [settler
        ? { instruction: t('advisorWar.resource.stepSend', { unit: settlerName, of }), target: tile(site.pos) }
        : { instruction: t('advisorWar.resource.stepSettler', { unit: itemName({ kind: 'Unit', unit: 'Settler' }, v.players.find((p) => p.id === v.me)?.faction), of }), target: tile(site.pos) }] };
  }
  return null;
}

/** Blitz: the last five turns. It is last in the list, so a defence or war tip always comes first, and it never holds another tip back. */
export function limitTip(v: PlayerView): Tip | null {
  if (!isScoreGame(v) || v.finished || v.continued_after_victory) return null;
  const left = (v.turn_limit ?? scoreTurnLimit()) - v.turn + 1;
  if (left < 1 || left > 5) return null;
  return { key: 'limit', kind: 'limit', title: t('advisorTips.limit.title'), steps: [{ instruction: t('advisorTips.limit.step', { race: t('advisorTips.race') }), target: { kind: 'control', name: 'race' } }],
    why: left === 1 ? t('advisorTips.limit.whyOne') : t('advisorTips.limit.why', { n: left, turns: wordTurns(left) }) };
}

function goldTip(v: PlayerView, touch: boolean, selection: { kind: string; id: number } | null, orders: readonly Order[], plan: readonly Order[] | null): Tip | null {
  const gold = v.economy.gold;
  // Swiss Gold earns interest in the treasury, so saving it is a real plan there; Inca has no Gold.
  if (v.turn < 10 || gold < 250 || isNoGoldPlayer(v) || v.players.find((p) => p.id === v.me)?.faction === 'Switzerland') return null;
  if (orders.some((o) => o.type === 'BuyItem' || o.type === 'BuyTile')) return null;
  const faction = v.players.find((p) => p.id === v.me)?.faction;
  // What the Hard plan would buy for this seat, when the city can buy it now.
  const buy = plan?.flatMap((o) => {
    if (o.type !== 'BuyItem') return [];
    const city = ownCities(v).find((c) => c.id === o.city && c.occupation_lock == null);
    const option = city?.detail?.options.find((x) => itemKey(x.item) === itemKey(o.item) && canStart(x));
    return city && option ? [{ city, item: o.item }] : [];
  })[0];
  if (buy) {
    const named = itemName(buy.item, faction);
    const name = buy.item.kind === 'Unit' || buy.item.kind === 'Building' ? withArticle(named) : named;
    return { key: 'gold', kind: 'gold', title: t('advisorTips.gold.title'),
      why: t('advisorTips.gold.whyBuy', { gold, name, city: buy.city.name }),
      current: selection?.kind === 'city' && selection.id === buy.city.id ? 1 : 0,
      steps: [{ instruction: t('advisor.model.unit.tapTarget', { press: click(touch), name: buy.city.name }), target: tile(buy.city.pos) },
        { instruction: t('advisorWar.defender.stepBuy', { press: click(touch), buy: t('ui.city.common.buy'), item: named }), target: { kind: 'control', name: 'buyItem', value: itemKey(buy.item) } }] };
  }
  // Point at your first city (usually the capital); what to buy there is the player's call.
  const city = ownCities(v)[0];
  if (!city) return null;
  return { key: 'gold', kind: 'gold', title: t('advisorTips.gold.title'),
    why: t('advisorTips.gold.whySpend', { gold }),
    current: selection?.kind === 'city' && selection.id === city.id ? 1 : 0,
    steps: [{ instruction: t('advisor.model.unit.tapTarget', { press: click(touch), name: city.name }), target: tile(city.pos) }, { instruction: t('advisorTips.gold.stepNeeds'), target: null }] };
}

/**
 * The Hard plan upgrades one of your units and you can afford it now (core `rules::units::upgrade`). The upgrade
 * button sits in the unit's Improve section, so players who never select an old unit never see it.
 */
function upgradeTip(v: PlayerView, touch: boolean, selection: { kind: string; id: number } | null, orders: readonly Order[], plan: readonly Order[] | null): Tip | null {
  const planned = (plan ?? []).flatMap((o) => (o.type === 'UpgradeUnit' && !orders.some((q) => 'unit' in q && q.unit === o.unit) ? [o.unit] : []));
  const faction = v.players.find((p) => p.id === v.me)?.faction;
  // What this turn's orders leave, as on the unit's card.
  const spend = pendingSpend(v, [...orders], []);
  for (const id of planned) {
    const unit = v.units.find((u) => u.id === id && u.owner === v.me && u.occupation_lock == null);
    if (!unit) continue;
    // A doomed unit's card offers no Upgrade (#1632), unless the upgrade itself saves it.
    if (cityFireIsLethal(v, unit) && !upgradeSaves(v, unit)) continue;
    const { gold, supply } = spend.available({ type: 'UpgradeUnit', unit: id });
    const check = upgradeCheck(unit, v, gold, supply);
    if (!check || check.blocker || check.cost == null) continue;
    const name = itemName({ kind: 'Unit', unit: unit.kind }, faction), to = itemName({ kind: 'Unit', unit: check.to }, faction);
    const priceText = isNoGoldPlayer(v) ? t('advisorTips.upgrade.free') : t('advisorTips.upgrade.price', { gold: check.cost });
    return { key: 'upgrade', kind: 'upgrade', title: t('advisorTips.upgrade.title', { name }),
      why: t('advisorTips.upgrade.why', { name, to, price: priceText }),
      current: selection?.kind === 'unit' && selection.id === unit.id ? 1 : 0,
      steps: [{ instruction: t('advisorTips.upgrade.stepSelect', { press: click(touch), name }), target: tile(unit.pos) },
        { instruction: t('advisorTips.upgrade.step', { press: click(touch), upgrade: t('ui.unit.improve.upgrade'), to }), key: touch ? undefined : 'U', target: { kind: 'control', name: 'upgrade' } }] };
  }
  return null;
}

const wordTurns = (n: number) => pluralWord(n, t('advisorTips.turn.one'), t('advisorTips.turn.many'), t('advisorTips.turn.few'));
const turnsOf = (n: number) => `${n} ${wordTurns(n)}`;
/** The tips' own words for a counted unit and a counted city. */
const wordUnits = (n: number) => pluralWord(n, t('advisorWar.counted.unitOne'), t('advisorWar.counted.unitMany'), t('advisorWar.counted.unitFew'));
const wordCities = (n: number) => pluralWord(n, t('advisorTips.city.one'), t('advisorTips.city.many'), t('advisorTips.city.few'));
/** An empire's or people's name in the case a sentence needs (`peopleCase`); English keeps the nominative. */
const inCase = (name: string, gramCase: 'gen' | 'dat' | 'acc' | 'ins' | 'prep') => (getLanguage() === 'ru' ? peopleCase(name, gramCase) : name);
/** A press word mid-sentence, where the lowercase one reads. */
const pressLower = (touch: boolean) => lowerFirst(click(touch));
/** What paying costs you beyond the price, in one short sentence: said with every recommendation to pay. */
function payRisk(v: PlayerView, c: AgeCardState): string {
  const p = c.price;
  switch (p?.price) {
    case 'Gold': return t('advisorTips.risk.gold', { gold: Math.max(0, v.economy.gold - p.amount) });
    case 'Food': return t('advisorTips.risk.food');
    case 'Science': return t('advisorTips.risk.science');
    case 'Veterans': return p.units === 1 ? t('advisorTips.risk.veteransOne') : t('advisorTips.risk.veterans', { n: p.units, units: wordUnits(p.units) });
    case 'Supply': return p.resources.length === 1
      ? t('advisorTips.risk.supplyOne', { res: displayName('resource', p.resources[0]!), turns: turnsOf(p.turns) })
      : t('advisorTips.risk.supply', { turns: turnsOf(p.turns) });
    case 'People': return p.cities === 1 ? t('advisorTips.risk.peopleOne') : t('advisorTips.risk.people', { n: p.cities, citiesWord: wordCities(p.cities) });
    default: return '';
  }
}
/** The same cost as a warning while exposed: "A Levy now would weaken your Iron units for 30 turns." */
function payWarning(v: PlayerView, c: AgeCardState): string {
  const p = c.price;
  switch (p?.price) {
    case 'Gold': return t('advisorTips.warn.gold', { n: p.amount, left: Math.max(0, v.economy.gold - p.amount) });
    case 'Food': return t('advisorTips.warn.food', { n: p.amount });
    case 'Science': return t('advisorTips.warn.science', { n: p.amount });
    case 'Veterans': return p.units === 1 ? t('advisorTips.warn.veteransOne') : t('advisorTips.warn.veterans', { n: p.units, units: wordUnits(p.units) });
    case 'Supply': return p.resources.length === 1
      ? t('advisorTips.warn.supplyOne', { res: displayName('resource', p.resources[0]!), turns: turnsOf(p.turns) })
      : t('advisorTips.warn.supply', { turns: turnsOf(p.turns) });
    case 'People': return p.cities === 1 ? t('advisorTips.warn.peopleOne') : t('advisorTips.warn.people', { n: p.cities, citiesWord: wordCities(p.cities) });
    default: return t('advisorTips.warn.default');
  }
}
const payable = (v: PlayerView) => unpaidCards(v).filter((c) => !scoresByItself(c.kind) && c.price);
/** The Age a Pay order names (core `Action::PayAgeCard`), or null for any other order. */
const payEra = (o: Order): number | null => (o.type === 'Action' && o.action.action === 'PayAgeCard' ? o.action.era : null);
const paying = (orders: readonly Order[]) => orders.some((o) => payEra(o) !== null);
const points = (vp: number) => (vp === 1 ? '1 VP' : `${vp} VP`);
const lowerFirst = (text: string) => `${text.charAt(0).toLowerCase()}${text.slice(1)}`;

/**
 * The next point first: an Age card that can be paid now, when paying is safe or the Hard plan pays it this turn.
 * It names the card, the price and what paying costs, and rings the card's Pay button.
 */
function cardTip(v: PlayerView, touch: boolean, orders: readonly Order[], plan: readonly Order[] | null): Tip | null {
  if (paying(orders)) return null;
  // The one choice of card the top bar's chip and the end-turn check make too: the Hard plan's card when it pays one
  // this turn (as every routine recommendation follows it), else one that scores this turn, oldest first.
  const planned = (plan ?? []).map(payEra).find((era) => era !== null) ?? null;
  const pick = recommendedCard(v, playCards(v, orders), plan);
  const card = pick ? payable(v).find((c) => c.ready && c.era === pick.era) : undefined;
  // While exposed the card waits (the `cardRisk` tip), unless the Hard plan pays it this turn: `pointsAvailable` agrees.
  if (!pick || !card?.price || (planned !== pick.era && payDanger(v))) return null;
  const later = card.nextPrice ? t('advisorTips.card.later', { price: priceLabel(card.nextPrice) }) : '';
  // "Available" means this turn; a Treatise or Food Tribute the stores cannot cover yet says when it scores.
  const turns = turnsToScore(v, pick);
  const title = turns === 1 ? availableWords(card.vp) : turns === null ? t('advisorTips.card.titlePay', { card: theCard(card.name), name: card.name }) : t('advisorTips.card.titleIn', { vp: card.vp, turns: turnsOf(turns) });
  return { key: `card:${card.era}`, kind: 'card', title,
    // Emigration's price already says what it costs: no second sentence repeating it.
    why: t('advisorTips.card.why', { card: theCard(card.name), name: card.name, price: lowerFirst(priceLabel(card.price)), vp: points(card.vp), risk: card.price.price === 'People' ? '' : payRisk(v, card) }).trim(),
    detail: t('advisorTips.card.detail', { later }),
    steps: [{ instruction: t('advisorTips.card.step', { press: click(touch), pay: t('ui.race.page.pay'), age: card.age, raceIn: t('advisorTips.raceIn') }), target: { kind: 'control', name: 'ageCardPay', value: String(card.era) } }] };
}

/** What a one-time faction act that scores at once costs you, in one short sentence. */
function actCost(v: PlayerView, action: 'Swarm' | 'Broadcast' | 'ScorchedEarth'): string {
  if (action === 'ScorchedEarth') {
    const n = v.actions?.scorched_earth?.improvements ?? 0;
    return n === 1 ? t('advisorTips.goal.scorchOne', { n }) : t('advisorTips.goal.scorch', { n });
  }
  return action === 'Broadcast' ? t('advisorTips.goal.broadcast', { n: RULES.signalFreeTechs }) : t('advisorTips.goal.swarm', { n: RULES.swarmPopulation });
}

/**
 * A one-time faction act that scores VP at once is ready (Scorched Earth, the New Fire, Share the Learning): say so,
 * with its cost, so the points are never missed (issue 2107). It stays available, so the tip does not press for now.
 * Share the Learning waits for the turn its VP would win (`pointsAvailable`), the window the Hard plan uses.
 */
function goalTip(v: PlayerView, touch: boolean, orders: readonly Order[], shell: ShellPage = null): Tip | null {
  const act = pointsAvailable(v, orders).sources.find((s) => s.kind === 'goal');
  if (act?.kind !== 'goal') return null;
  return { key: `goal:${act.action}`, kind: 'goal', title: availableWords(act.vp),
    why: t('advisorTips.goal.why', { title: lowerFirst(act.title), vp: points(act.vp), cost: actCost(v, act.action) }),
    detail: t('advisorTips.goal.detail'),
    // The phone shell has no goal button: the act is a row in This turn (mobile/sheets/TurnExtras.tsx::GoalTurnRow), ringed
    // once the sheet is open. The toast names the points, so it stays one line at 320 with any act and turn (#2131).
    // A timed game's medallion shows its clock, not "Turn": then it is named by what it is.
    steps: [{ instruction: shell ? (shell.clock ? t('advisorTips.goal.stepMedallion', { press: click(touch), vp: vpWords(act.vp) })
      : t('advisorTips.goal.stepTurn', { press: click(touch), turn: t('ui.game.common.turn'), turnN: v.turn, vp: vpWords(act.vp) }))
      : t('advisorTips.goal.step', { press: click(touch), title: act.title }), target: { kind: 'control', name: 'goalAction' } }] };
}

/**
 * Around the next point, when it cannot simply be paid: a warning before paying while exposed, what an open card
 * still needs, and a reminder that prices rise when a new Age is close.
 */
function cardWatchTip(v: PlayerView, orders: readonly Order[], plan: readonly Order[] | null): Tip | null {
  if (paying(orders)) return null;
  const cards = payable(v);
  // The card the chip and the Pay tip would name (`recommendedCard`), else any ready one.
  const pick = recommendedCard(v, playCards(v, orders), plan);
  const ready = cards.find((c) => c.ready && c.era === pick?.era) ?? cards.find((c) => c.ready);
  const planned = (plan ?? []).map(payEra).find((era) => era !== null) ?? null;
  const danger = payDanger(v);
  if (ready && danger && planned !== ready.era) {
    return { key: `cardRisk:${ready.era}`, kind: 'cardRisk', title: t('advisorTips.watch.riskTitle', { card: theCard(ready.name), name: ready.name }),
      why: `${danger} ${payWarning(v, ready)}`,
      detail: t('advisorTips.watch.riskDetail'),
      steps: [{ instruction: t('advisorTips.watch.stepRace', { age: ready.age, raceIn: t('advisorTips.raceIn') }), target: { kind: 'control', name: 'ageCard', value: String(ready.era) } }] };
  }
  if (ready) return null;
  // A new Age is close when you are at the front of the era race with one or two technologies left in your era.
  const front = Math.max(1, ...(v.eras ?? []).filter((e) => e.entered_by.length > 0).map((e) => e.era));
  const left = v.research.era_total - v.research.era_known;
  const rising = cards.find((c) => c.nextPrice);
  if (rising?.price && rising.nextPrice && v.research.era + 1 >= front && v.research.era + 1 < ERA_COUNT && left >= 1 && left <= 2) {
    const tech = pluralWord(left, t('advisorTips.watch.techOne'), t('advisorTips.watch.techMany'), t('advisorTips.watch.techFew'));
    return { key: `ageNear:${v.research.era + 2}`, kind: 'ageNear', title: t('advisorTips.watch.ageTitle'),
      why: t('advisorTips.watch.ageWhy', { n: left, tech, era: eraName(v.research.era + 1), card: theCard(rising.name), name: rising.name, from: priceLabel(rising.price), to: priceLabel(rising.nextPrice) }),
      steps: [{ instruction: t('advisorTips.watch.stepInRace', { age: rising.age, raceIn: t('advisorTips.raceIn') }), target: { kind: 'control', name: 'ageCard', value: String(rising.era) } }] };
  }
  const card = cards[0];
  if (!card?.price) return null;
  const short = goldShort(v, card);
  const need = short !== null ? t('advisorTips.watch.saveGold', { short, card: theCard(card.name), name: card.name, price: priceLabel(card.price), vp: points(card.vp) })
    : card.blocker ? t('advisorTips.watch.saveBlocker', { blocker: card.blocker.replace(/\.$/, ''), vp: points(card.vp) }) : null;
  if (!need) return null;
  return { key: `cardSave:${card.era}`, kind: 'cardSave', title: t('advisorTips.watch.saveTitle', { card: theCard(card.name), name: card.name }), why: need,
    detail: card.nextPrice ? t('advisorTips.watch.saveDetail', { price: priceLabel(card.nextPrice) }) : undefined,
    steps: [{ instruction: t('advisorTips.watch.stepInRace', { age: card.age, raceIn: t('advisorTips.raceIn') }), target: { kind: 'control', name: 'ageCard', value: String(card.era) } }] };
}

const teamsAtWar = (v: PlayerView, a: TeamId, b: TeamId) => !!v.diplomacy?.relations.some((r) => ((r.a === a && r.b === b) || (r.a === b && r.b === a)) && r.state === 'War');
/** Already talking to `team` this turn: an order queued to it, or an offer either way still open. */
const talking = (v: PlayerView, orders: readonly Order[], team: TeamId) =>
  orders.some((o) => (o.type === 'ProposeTreaty' && o.to === team) || (o.type === 'DeclareWar' && o.against === team)
    || (o.type === 'GiveGold' && v.players.find((p) => p.id === o.to)?.team === team))
  || (v.diplomacy?.proposals ?? []).some((p) => (p.from === v.team && p.to === team) || (p.from === team && p.to === v.team));
/** The race leader other than your team, once it holds half its VP target (the public VP track). An empire you
 * haven't met stays unnamed, as in the Victory race, so it gives no reason here. */
function raceLeader(v: PlayerView): TeamStanding | null {
  const lead = v.standings.filter((s) => s.team !== v.team && isTeamAlive(v, s.team))
    .sort((a, b) => b.vp * a.target - a.vp * b.target)[0];
  return lead && lead.vp * 2 >= lead.target && !unmetTeam(v, lead.team) ? lead : null;
}
// "Race leader: Mongols" reads right for singular and plural empire names alike.
const leads = (v: PlayerView, s: TeamStanding) => t('advisorTips.lead.line', { empire: empireTitle(v, s.team), vp: s.vp, target: s.target });
/** The phone shell's empire page that is open (`{ team }`, null when none), or null off the shell. */
/** The phone shell's page state the tips word their steps by: the open empire, and whether the Turn medallion shows a
 *  turn clock (a timed online game) in place of its "Turn" label. */
type ShellPage = { team: TeamId | null; clock?: boolean } | null;

// Off the phone shell, one step, as the deals lesson: the card hides while Diplomacy is open, so a second step there
// would never show; `touch` chooses only the verb.
// In the phone shell the card stays up over the empire's page, so it takes two: tap the empire's row on the Victory
// race, then the page's own control (`second`), once that empire's page is the one open.
const diplomacySteps = (touch: boolean, team: TeamId, name: string, goal: 'peace' | 'alliance' | 'gold', then: string, shell: ShellPage,
  second: { instruction: string; target: NonNullable<AdvisorStep['target']> }): Pick<Tip, 'steps' | 'current'> => shell ? {
  steps: [
    { instruction: t('advisorTips.steps.shellRow', { goal: t(`advisorTips.goalWord.${goal}`), name: inCase(name, 'ins'), press: pressLower(touch), raceIn: t('advisorTips.raceIn') }), target: { kind: 'control', name: 'rivalRow', value: String(team) } },
    second,
  ],
  current: shell.team === team ? 1 : 0,
} : {
  steps: [{
    instruction: `${t('advisorTips.steps.row', { press: click(touch), name, rivals: t('advisor.word.rivals'), then })}${then.endsWith('?') ? '' : '.'}`,
    target: { kind: 'control', name: 'rivalRow', value: String(team) },
  }],
};

/** What an empire asks for a treaty now (`quickTrade.ts::dealPrice`). In a local game the Peace and Alliance tips
 *  never send you to a sure refusal (the coalition tip isn't checked); online the answer comes later (null), so the tip
 *  shows without a price. */
type DealPrice = (team: TeamId, kind: TreatyKind) => number | 'refused' | null;
const unknownPrice: DealPrice = () => null;
/** The deal table's steps: when they ask for Gold, its own button fills it in. */
const dealAct = (touch: boolean, kind: 'Peace' | 'Alliance', gold: number) => {
  const deal = t('ui.race.empire.makeDeal');
  const kindWord = kind === 'Peace' ? t('ui.diplo.kind.peace') : t('ui.diplo.kind.alliance');
  return gold > 0
    ? t('advisorTips.deal.actGold', { press: click(touch), deal, kind: kindWord, pressLower: pressLower(touch), what: t('ui.diplo.deal.whatTake') })
    : t('advisorTips.deal.act', { press: click(touch), deal, kind: kindWord });
};
/** The Gold in a price (0 when nothing is asked or it isn't known). */
const goldAsked = (price: number | 'refused' | null) => (typeof price === 'number' ? price : 0);
/** `act` after another step in the same sentence. */
const thenAct = (act: string) => act.charAt(0).toLowerCase() + act.slice(1).replace(/\.$/, '');

/** The Hard plan offers Peace to an empire you are at War with (core `diplomacy`; AI `wants_peace`). */
function peaceTip(v: PlayerView, touch: boolean, orders: readonly Order[], plan: readonly Order[] | null, shell: ShellPage = null, dealPrice: DealPrice = unknownPrice): Tip | null {
  const offer = (plan ?? []).find((o): o is Extract<Order, { type: 'ProposeTreaty' }> => o.type === 'ProposeTreaty' && o.kind === 'Peace'
    && relationWith(v, o.to)?.state === 'War' && !talking(v, orders, o.to) && dealPrice(o.to, 'Peace') !== 'refused');
  if (!offer) return null;
  const name = empireTitle(v, offer.to);
  const theirs = teamArmy(v, offer.to), mine = teamArmy(v, v.team);
  const leader = raceLeader(v);
  const gold = goldAsked(dealPrice(offer.to, 'Peace'));
  const costs = gold ? t('advisorTips.peace.costs', { gold }) : '';
  const why = theirs > mine
    ? t('advisorTips.peace.whyStronger', { them: theirs, rival: headNameIfMet(v, offer.to), mine, tail: gold ? t('advisorTips.peace.tailGold', { gold }) : t('advisorTips.peace.tailPeace') })
    : leader && leader.team !== offer.to && relationWith(v, leader.team)?.state !== 'Alliance'
      ? t('advisorTips.peace.whyLeader', { lead: leads(v, leader), name, costs, leader: inCase(empireTitle(v, leader.team), 'acc') })
      : t('advisorTips.peace.whyFrees', { name, costs });
  const act = dealAct(touch, 'Peace', gold);
  return { key: `peace:${offer.to}`, kind: 'peace', title: t('advisorTips.peace.title', { name: inCase(name, 'ins') }), why,
    ...diplomacySteps(touch, offer.to, name, 'peace', thenAct(act), shell,
      { instruction: act, target: { kind: 'control', name: 'makeDeal', value: String(offer.to) } }) };
}

/** The Hard plan offers an Alliance (AI `diplomacy`: allies against the race leader, or for safety). */
function allyTip(v: PlayerView, touch: boolean, phone: boolean, orders: readonly Order[], plan: readonly Order[] | null, shell: ShellPage = null, dealPrice: DealPrice = unknownPrice): Tip | null {
  // The Hard plan declares War on the race panel's coalition target and offers an Alliance to one of its enemies: that
  // is the strip's Join the coalition, one confirm for both (`RivalWin.tsx`).
  const coalition = coalitionTarget(v);
  if (coalition && !v.finished && !v.continued_after_victory && coalition.declare && 'action' in coalition.declare && coalition.offers.length > 0
    && (plan ?? []).some((o) => o.type === 'DeclareWar' && o.against === coalition.team)
    && (plan ?? []).some((o) => o.type === 'ProposeTreaty' && o.kind === 'Alliance' && coalition.offers.some((x) => x.team === o.to))
    && !talking(v, orders, coalition.team)) {
    // Name the button the strip really shows (`joinButtonLabel`): Declare War and join only when the click adds you to the pact.
    const label = joinButtonLabel(v, coalition.team, unqueuedTeams(v, [...orders], coalition.offers.map((o) => o.team)), orders);
    const joins = label === DECLARE_AND_JOIN;
    const them = headNameIfMet(v, coalition.team);
    return { key: `ally:coalition:${coalition.team}`, kind: 'ally', title: joins ? t('advisorTips.ally.joinTitle', { them: inCase(them, 'gen') }) : t('advisorTips.ally.warTitle', { them: inCase(them, 'gen') }),
      why: t('advisorTips.ally.whyCoalition', { line: coalitionLine(v, coalition), word: joins ? t('advisorTips.ally.joinWord') : t('advisorTips.ally.thisWord') }),
      steps: [{ instruction: phone ? t('advisorTips.ally.stepPhone', { race: t('advisorTips.race'), press: pressLower(touch), label }) : t('advisorTips.ally.step', { press: click(touch), label, raceIn: t('advisorTips.raceIn') }), target: { kind: 'control', name: 'coalition' } }] };
  }
  const offer = (plan ?? []).find((o): o is Extract<Order, { type: 'ProposeTreaty' }> => o.type === 'ProposeTreaty' && o.kind === 'Alliance'
    && relationWith(v, o.to)?.state === 'Peace' && !talking(v, orders, o.to) && dealPrice(o.to, 'Alliance') !== 'refused');
  if (!offer) return null;
  const name = empireTitle(v, offer.to);
  const leader = raceLeader(v);
  const why = leader && leader.team !== offer.to && relationWith(v, leader.team)?.state !== 'Alliance'
    ? t('advisorTips.ally.whyLeader', { name, leader: empireTitle(v, leader.team), vp: leader.vp, target: leader.target })
    : t('advisorTips.ally.whyHelp', { name });
  const gold = goldAsked(dealPrice(offer.to, 'Alliance'));
  const act = dealAct(touch, 'Alliance', gold);
  const action = v.diplomacy.actions.find((a) => a.order.type === 'ProposeTreaty' && a.order.to === offer.to && a.order.kind === 'Alliance');
  // What they ask is paid now; the upkeep follows each turn.
  const cost = action ? allianceCost({ ...action, cost: action.cost + gold }, v) : gold ? t('advisorTips.ally.goldNow', { gold }) : '';
  return { key: `ally:${offer.to}`, kind: 'ally', title: t('advisorTips.ally.title', { name: inCase(name, 'ins') }), why: `${why}${cost ? t('advisorTips.ally.costs', { cost }) : ''}`,
    ...diplomacySteps(touch, offer.to, name, 'alliance', thenAct(act), shell,
      { instruction: act, target: { kind: 'control', name: 'makeDeal', value: String(offer.to) } }) };
}

/** Hard's coalition Gold (AI `plan_coalition_gift`): a little Gold to a partner at War with the race leader. */
function aidTip(v: PlayerView, touch: boolean, orders: readonly Order[], plan: readonly Order[] | null, shell: ShellPage = null): Tip | null {
  const leader = raceLeader(v);
  if (!leader) return null;
  for (const o of plan ?? []) {
    if (o.type !== 'GiveGold') continue;
    const team = v.players.find((p) => p.id === o.to && p.alive)?.team;
    if (team === undefined || team === v.team || team === leader.team || !teamsAtWar(v, team, leader.team) || talking(v, orders, team)) continue;
    const name = empireTitle(v, team);
    const give = t('ui.race.empire.giveGold');
    const act = t('advisorTips.aid.step', { press: click(touch), give, amount: o.amount });
    return { key: 'aid', kind: 'aid', title: t('advisorTips.aid.title', { name }),
      why: t('advisorTips.aid.why', { lead: leads(v, leader), amount: o.amount, name: inCase(name, 'dat'), leader: inCase(empireTitle(v, leader.team), 'ins') }),
      ...diplomacySteps(touch, team, name, 'gold', thenAct(t('advisorTips.aid.then', { press: pressLower(touch), give, amount: o.amount })), shell,
        { instruction: act, target: { kind: 'control', name: 'giveGold', value: String(team) } }) };
  }
  return null;
}

/** Byzantium: a rival city it can buy now with the Gold it has (core `buy_city`), cheapest first. */
function buyTip(v: PlayerView, touch: boolean, selection: { kind: string; id: number } | null, orders: readonly Order[]): Tip | null {
  if (queuedBuy(orders)) return null;
  const best = (v.city_buys ?? []).filter((b) => b.buyer === v.me && !b.blocker && b.price <= freeGold(v, withoutBuy([...orders])))
    .sort((a, b) => a.price - b.price || a.city - b.city)[0];
  const city = best && v.cities.find((c) => c.id === best.city);
  if (!best || !city) return null;
  const owner = empireOfPlayer(v, city.owner);
  const inCity = selection?.kind === 'city' && selection.id === city.id;
  return { key: 'buy', kind: 'buy', title: t('advisorTips.buy.title', { city: city.name }),
    why: t('advisorTips.buy.why', { city: city.name, price: best.price, owner, verb: verbFor(owner, 'get') }),
    current: inCity ? 1 : 0,
    steps: [{ instruction: t('advisor.model.unit.tapTarget', { press: click(touch), name: city.name }), target: tile(city.pos) },
      { instruction: t('advisorTips.buy.step', { press: click(touch), buy: t('ui.city.common.buy'), city: city.name }), target: { kind: 'control', name: 'buyCity' } }] };
}

/** The support tip as a suggestion, or null. It answers a city alarm, so the advisor checks it before the turn's alarms too. */
export function supportSuggestion(view: PlayerView, saved: TipLog, touch = false, selection: { kind: string; id: number } | null = null, orders: readonly Order[] = [], plan: readonly Order[] | null = null): Suggestion | null {
  if (view.turn < 3) return null;
  const log: TipLog = Object.entries(saved).some(([k, t]) => !k.startsWith('#') && t > view.turn) ? {} : saved;
  const tip = supportTip(view, log, touch, selection, orders, plan);
  return tip && { id: `tip:${tip.key}`, title: tip.title, why: tip.why, detail: tip.detail, steps: tip.steps, current: tip.current ?? 0, acknowledge: true, tip: true, ...(tip.keepClear ? { keepClear: tip.keepClear } : {}) };
}

/** The tip to show now, or null. A tip already shown this turn keeps showing until the player dismisses it. */
export function strategyTip(view: PlayerView, saved: TipLog, touch = false, selection: { kind: string; id: number } | null = null, orders: readonly Order[] = [], placingTile: number | null = null, locks: LockLog = {}, events: readonly Event[] = [], plan: readonly Order[] | null = null, phone = false, shell: ShellPage = null, preview: Hex | null = null, dealPrice: DealPrice = unknownPrice): Suggestion | null {
  if (view.turn < 3) return null;
  // A log from a later turn than now belongs to another game: start clean (noteTip clears it when the next tip shows).
  const log: TipLog = Object.entries(saved).some(([k, t]) => !k.startsWith('#') && t > view.turn) ? {} : saved;
  const shownThisTurn = (key: string) => log[key] === view.turn;
  const shown = Object.entries(log).filter(([k]) => !k.startsWith('#'));
  const lastOther = (key: string) => Math.max(-Infinity, ...shown.filter(([k]) => k !== key && k !== 'limit').map(([, t]) => t));
  const lastOfKind = (kind: TipKind) => Math.max(-Infinity, ...shown.filter(([k]) => tipKind(k) === kind).map(([, t]) => t));
  const ready = (tip: Tip) => {
    if (shownThisTurn(tip.key)) return true;
    const wait = TIP_COOLDOWN[tip.kind] * 2 ** Math.max(0, (log[`#${tip.kind}`] ?? 0) - 1);
    if (view.turn - lastOfKind(tip.kind) < wait) return false;
    // Points on offer (an Age card, a faction act) skip the gap (#2147): the end-turn check stops on them, so another
    // recent tip must not leave the advisor saying "End the turn" first. Their own cooldowns still apply.
    return tip.kind === 'goal' || tip.kind === 'card' || tip.kind === 'limit' || view.turn - lastOther(tip.key) >= TIP_GAP;
  };
  // Support must be ordered again each turn the city can be struck, so it skips the rationing and goes first.
  const support = supportSuggestion(view, saved, touch, selection, orders, plan);
  if (support) return support;
  // An early War declared on you is shown the turn it arrives, past the rationing: it comes once per declaration.
  const early = earlyWarTip(view, touch, selection, events, plan);
  const tips = [cardTip(view, touch, orders, plan), goalTip(view, touch, orders, shell), garrisonTip(view, locks), armyTip(view), warTip(view, touch, selection, events, plan), airDefenseTip(view, touch, selection, orders, events), defenderTip(view, touch, selection, orders, plan), healTip(view, touch, selection, orders), siegeTip(view, touch, selection, orders), cardWatchTip(view, orders, plan), foodTip(view, touch, selection, orders), resourceTip(view, touch, selection, orders, placingTile, preview), upgradeTip(view, touch, selection, orders, plan), peaceTip(view, touch, orders, plan, shell, dealPrice), allyTip(view, touch, phone, orders, plan, shell, dealPrice), aidTip(view, touch, orders, plan, shell), buyTip(view, touch, selection, orders), goldTip(view, touch, selection, orders, plan), limitTip(view)].filter((t): t is Tip => !!t);
  const tip = early ?? tips.find((t) => shownThisTurn(t.key)) ?? tips.find(ready);
  if (!tip) return null;
  return { id: `tip:${tip.key}`, title: tip.title, why: tip.why, detail: tip.detail, steps: tip.steps, current: tip.current ?? 0, acknowledge: true, tip: true, ...(tip.keepClear ? { keepClear: tip.keepClear } : {}) };
}
