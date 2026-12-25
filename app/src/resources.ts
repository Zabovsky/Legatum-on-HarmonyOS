// Map resources (G11 increment 1): display data exported from crates/core/src/resources.rs by
// crates/ai/tests/ui_rules.rs, plus the words the UI uses for them. The core is authoritative.
import { IMPROVEMENT_INFO, RULES, TECH_NAME, forgesName, improvementName, itemName, pluralUnit } from './data';
import { improvementGain, improvementKindFor, improvementProductionBonusTech, improvementUpgradeYields } from './improvements';
import { empireOfPlayer, PEOPLE_NAME } from './empires';
import { possessiveName, counted } from './plural';
import { distance, hexAt } from './hex';
import { terrainYields } from './settlement';
import { getLanguage, t } from './l10n';
import { displayName } from './l10n/display';
import { peopleIsPlural, peopleName } from './l10n/people';
import type { BuildingKind, Faction, Hex, ImprovementKind, PlayerView, Resource, ResourceClass, SupplyView, TechId, Terrain, TileView, UnitKind, Yields } from './types';

export interface ResourceInfo {
  name: string;
  class: ResourceClass;
  terrains: Terrain[];
  bonus: Yields;
  revealedBy: TechId | null;
}

export const RESOURCES: Resource[] = ['Wheat', 'Cattle', 'Stone', 'Copper', 'Fish', 'Iron', 'Niter', 'Coal', 'Oil', 'Silicon'];
/** The strategic resources in era order (core `Resource::STRATEGIC`). */
export const STRATEGIC_RESOURCES = RULES.supply.strategic as unknown as Resource[];
/** Strategic resources begin in the Classical era; Ancient has no supply requirement. */
const ERA_RESOURCES = RULES.supply.eraResources as unknown as (Resource | null)[];
/** The resource an era's new units and key building use; the last era's for any later one. */
export const eraResource = (era0: number): Resource | null => ERA_RESOURCES[Math.max(0, Math.min(era0, ERA_RESOURCES.length - 1))];
const RAW_RESOURCES = RULES.resources as unknown as Record<Resource, ResourceInfo>;
/** English resource names from core. Parsers of engine phrases read these, never the catalog. */
export const ENGINE_RESOURCE_NAME = Object.fromEntries(RESOURCES.map((r) => [r, RAW_RESOURCES[r].name])) as Record<Resource, string>;
export const RESOURCE_INFO = Object.fromEntries(RESOURCES.map((r) => {
  const info = { ...RAW_RESOURCES[r] };
  Object.defineProperty(info, 'name', { enumerable: true, configurable: true, get: () => displayName('resource', r) });
  return [r, info];
})) as Record<Resource, ResourceInfo>;
/** Deposits a technology makes visible on the map. Bonus resources are already visible. */
export const revealedByTech = (tech: TechId): Resource[] => STRATEGIC_RESOURCES.filter((r) => RESOURCE_INFO[r].revealedBy === tech);
/** Supply a known strategic deposit inside your borders gives, and what a Mine on it adds. */
export const SUPPLY_PER_DEPOSIT: number = RULES.supply.perDeposit;
export const SUPPLY_PER_MINE: number = RULES.supply.perMine;
/** Percent of base strength an unsupplied unit loses in every fight. */
export const UNSUPPLIED_STRENGTH_PERCENT: number = RULES.supply.unsuppliedStrengthPercent;
export const STRATEGIC_SITE_VALUE: number = RULES.supply.strategicSiteValue;
const UNIT_NEEDS = RULES.supply.unitNeeds as unknown as Partial<Record<UnitKind, Resource>>;
const BUILDING_NEEDS = RULES.supply.buildingNeeds as unknown as Partial<Record<BuildingKind, Resource>>;

export const resourceName = (r: Resource): string => displayName('resource', r);
export const resourceGen = (r: Resource): string => displayName('resourceGen', r);
const yieldWord = (k: keyof Yields): string => t(`ui.map.yield.${k}`);

/** Who needs a resource, in the viewer's faction's building names. */
export const resourceUsers = (resource: Resource, faction?: Faction | string): string | undefined => {
  const key = ({ Iron: 'usersIron', Niter: 'usersNiter', Coal: 'usersCoal', Oil: 'usersOil', Silicon: 'usersSilicon' } as const)[resource as 'Iron'];
  if (!key) return undefined;
  const line = t(`ui.map.resource.${key}`);
  const forges = forgesName(faction as Faction | undefined);
  return line.replace(/\bForges\b/, forges).replace(/Кузницы/, forges);
};

/** Plain language for the units and key building newly using this resource in the current era. */
export function resourceUsersThisEra(resource: Resource, era: number, faction?: Faction | string): string {
  const forges = forgesName(faction as Faction | undefined);
  if (resource === 'Iron') return era === 1
    ? t('ui.map.resource.eraIron1', { forges })
    : era === 2 ? t('ui.map.resource.eraIron2', { forges })
      : t('ui.map.resource.eraIronOther', { forges });
  if (resource === 'Niter') return era === 3 ? t('ui.map.resource.eraNiter3') : t('ui.map.resource.eraNiterOther');
  if (resource === 'Coal') return era === 4 ? t('ui.map.resource.eraCoal4') : t('ui.map.resource.eraCoalOther');
  if (resource === 'Oil') return era === 5 ? t('ui.map.resource.eraOil5')
    : era === 6 ? t('ui.map.resource.eraOil6')
      : era === 7 ? t('ui.map.resource.eraOil7') : t('ui.map.resource.eraOilOther');
  if (resource === ERA_RESOURCES[ERA_RESOURCES.length - 1]) return t('ui.map.resource.eraLast');
  return t('ui.map.resource.eraCopper');
}

/** The building tiers that use supply, lowest era first (core `SUPPLY_TIERS`; also the order of `SupplyUser`). */
export const SUPPLY_TIERS: BuildingKind[] = (['Market', 'Forge', 'University', 'Bank', 'Factory', 'StockExchange', 'ResearchLab'] as BuildingKind[]).filter((b) => b in BUILDING_NEEDS);

export const isStrategic = (r: Resource): boolean => RESOURCE_INFO[r].class === 'Strategic';

/** The supply a unit uses while it exists (Pikeman: Iron). */
export const unitNeed = (u: UnitKind): Resource | null => UNIT_NEEDS[u] ?? null;

const YIELD_KEYS_ORDER: (keyof Yields)[] = ['food', 'production', 'gold', 'science'];

/** "Uses 1 Iron" */
export const needText = (r: Resource): string => t('ui.map.resource.uses', { name: resourceName(r) });

/** "an Iron", "a Coal". Russian names take no article. */
export const withArticle = (name: string): string => {
  if (getLanguage() === 'ru') return name;
  return t(/^[AEIOU]/.test(name) ? 'ui.map.resource.articleAn' : 'ui.map.resource.articleA', { name });
};

/** The improvement a deposit of this resource takes, named by the data ("Mine", "Oil Well"; core `improvements::kind_for`). */
const worksName = (r: Resource): string => improvementName(improvementKindFor(r)) || IMPROVEMENT_INFO[improvementKindFor(r)].name;

/** The same with its article: "a Mine", "an Oil Well", or "Fishing Boats". */
export const aWorks = (r: Resource): string => {
  const name = worksName(r);
  return name.endsWith('s') || getLanguage() === 'ru' ? name : withArticle(name);
};

const engineWorksName = (r: Resource): string => IMPROVEMENT_INFO[improvementKindFor(r)].name;
const engineArticle = (name: string): string => `${/^[AEIOU]/.test(name) ? 'an' : 'a'} ${name}`;
const engineAWorks = (r: Resource): string => {
  const name = engineWorksName(r);
  return name.endsWith('s') ? name : engineArticle(name);
};

/**
 * The fix for a shortage, said the same way everywhere (core `fix_clause`): "Bring another Iron deposit
 * inside your borders, or build a Mine on one for +1 Iron" (an Oil Well for Oil). `any` says "another" (you already have one);
 * with none yet only the deposit is named, because a Mine adds supply only on one (a supply leased out in full is
 * not special-cased).
 */
export const supplyPerDeposit = (faction?: string): number => SUPPLY_PER_DEPOSIT * (faction === 'Germany' ? 2 : 1);
export const supplyPerMine = (faction?: string): number => SUPPLY_PER_MINE * (faction === 'Germany' ? 2 : 1);

/** English shortage fix, for parsers of the engine's refusal. */
export function engineFixClause(r: Resource, any: boolean, faction?: string): string {
  const name = ENGINE_RESOURCE_NAME[r];
  if (!any) return `Bring ${engineArticle(name)} deposit inside your borders.`;
  return `Bring another ${name} deposit inside your borders, or build ${engineAWorks(r)} on one for +${supplyPerMine(faction)} ${name}.`;
}

export function fixClause(r: Resource, any: boolean, faction?: string): string {
  if (!any) return t('ui.map.resource.fixNone', { deposit: getLanguage() === 'ru' ? resourceGen(r) : withArticle(resourceName(r)), gen: resourceGen(r) });
  return t('ui.map.resource.fixAny', { name: resourceName(r), gen: resourceGen(r), works: aWorks(r), n: supplyPerMine(faction) });
}

/**
 * The turn a Levy in force stops taking this resource from the viewer, or null (core `levy_text`; the Levy
 * row in the supply table says the same turn). Only while the Levy takes some supply: a deposit's or an import's
 * row before the Levy's own negative row.
 */
export function levyUntil(view: Pick<PlayerView, 'players' | 'me'>, s: Pick<SupplyView, 'resource' | 'supplied'>): number | null {
  const levy = view.players.find((p) => p.id === view.me)?.levy;
  return levy && levy.resources.includes(s.resource) && s.supplied.parts.some(([, v]) => v > 0) ? levy.until + 1 : null;
}

/** In place of the shortage fix while a Levy holds the supply: "The Levy takes all your Coal until turn 170." */
export const levyClause = (r: Resource, until: number): string => t('ui.map.resource.levy', { name: resourceName(r), until });

/** How much of a supply is at work: everything that wants it, less what is idle. */
export const supplyAtWork = (s: SupplyView): number => s.used.total - (s.idle?.length ?? 0);

/** The yield a resource's improvement adds, named: "Production" for Iron. */
export const bonusYieldName = (r: Resource): string => YIELD_KEYS_ORDER.filter((k) => RESOURCE_INFO[r].bonus[k]).map((k) => yieldWord(k)).join(t('ui.map.and'));

/** "1 building or unit is idle", "3 buildings or units are idle". */
export const idleCountText = (n: number): string => (n === 1 ? t('ui.map.resource.idleOne') : t('ui.map.resource.idleMany', { n }));

/** An idle building or unit named by the core's label ("Forge in Bern", "Pikeman"), with the tile that shows it. */
export interface IdleEntry { label: string; hex: Hex | null }

/**
 * Where each idle entry of a supply is. A building's label ends in its city ("Forge in Bern"); a unit's is its
 * name, so repeated labels take your idle units of that kind from the newest id down. Aircraft route to their
 * hangar city because they have no map tile.
 */
export function idleEntries(view: PlayerView, s: SupplyView): IdleEntry[] {
  const cities = view.cities.filter((c) => c.owner === view.me).sort((a, b) => b.name.length - a.name.length);
  const faction = view.players.find((p) => p.id === view.me)?.faction;
  const units = view.units.filter((u) => u.owner === view.me && u.unsupplied === s.resource).sort((a, b) => b.id - a.id);
  const aircraft = (view.aircraft ?? []).filter((a) => a.owner === view.me && a.unsupplied === s.resource).sort((a, b) => b.id - a.id);
  const taken = new Set<number>();
  return (s.idle ?? []).map((label) => {
    const city = cities.find((c) => label.endsWith(` in ${c.name}`));
    if (city) return { label, hex: city.pos };
    const unit = units.find((u) => !taken.has(u.id) && itemName({ kind: 'Unit', unit: u.kind as UnitKind }, faction) === label);
    if (unit) taken.add(unit.id);
    const plane = aircraft.find((a) => !taken.has(a.id) && itemName({ kind: 'Unit', unit: a.kind }, faction) === label);
    if (plane) taken.add(plane.id);
    return { label, hex: unit?.pos ?? cities.find((c) => c.id === plane?.city)?.pos ?? null };
  });
}

/** Where a supply user is: a unit or aircraft to select, or a city (a building, a build in progress, a plane's hangar). */
export type SupplyTarget = { kind: 'unit' | 'air' | 'city'; id: number; hex: Hex };

/** One line of what uses a supply: "Musketmen" (3) or "Bank in Bern" (1), with each user to step through on the map. */
export interface UsedEntry { label: string; count: number; targets: SupplyTarget[]; /** How many of these are idle for lack of supply. */ idle?: number }

/**
 * The core's "needed" lines ("Bank in Bern": 1, "Musketman ×3": 3, "Spearman with Siege": 1) as the player reads
 * them ("Musketmen": 3), each with the buildings' city or the units it counts, so a click can show them one by one.
 * Units are matched by their name as the viewer's people call them, the same way the idle list is.
 */
export function usedEntries(view: PlayerView, s: SupplyView): UsedEntry[] {
  const faction = view.players.find((p) => p.id === view.me)?.faction;
  const cities = view.cities.filter((c) => c.owner === view.me).sort((a, b) => b.name.length - a.name.length);
  const name = (kind: UnitKind) => itemName({ kind: 'Unit', unit: kind }, faction);
  const units = view.units.filter((u) => u.owner === view.me).sort((a, b) => a.id - b.id);
  const aircraft = (view.aircraft ?? []).filter((a) => a.owner === view.me).sort((a, b) => a.id - b.id);
  const taken = new Set<string>();
  const idleOf = (label: string) => (s.idle ?? []).filter((x) => x === label).length;
  return s.used.parts.map(([raw, count]) => {
    const city = cities.find((c) => raw.endsWith(` in ${c.name}`));
    if (city) return { label: raw, count, idle: idleOf(raw), targets: [{ kind: 'city', id: city.id, hex: city.pos }] };
    const base = raw.replace(/ ×\d+$/, '');
    const siege = base.endsWith(' with Siege');
    const unitName = siege ? base.slice(0, -' with Siege'.length) : base;
    const targets: SupplyTarget[] = [];
    // Idle units first, so Show on map finds the ones short of supply before the rest.
    const ordered = [...units].sort((a, b) => Number(b.unsupplied === s.resource) - Number(a.unsupplied === s.resource));
    for (const u of ordered) {
      if (targets.length >= count) break;
      const key = `${siege ? 's' : 'u'}${u.id}`;
      if (taken.has(key) || !!u.siege !== siege || name(u.kind as UnitKind) !== unitName) continue;
      if (!siege && unitNeed(u.kind as UnitKind) !== s.resource) continue;
      taken.add(key);
      targets.push({ kind: 'unit', id: u.id, hex: u.pos });
    }
    for (const a of siege ? [] : aircraft) {
      if (targets.length >= count) break;
      if (taken.has(`a${a.id}`) || name(a.kind) !== unitName) continue;
      const hangar = view.cities.find((c) => c.id === a.city);
      if (!hangar) continue;
      taken.add(`a${a.id}`);
      targets.push({ kind: 'air', id: a.id, hex: hangar.pos });
    }
    return { label: `${count === 1 ? unitName : pluralUnit(unitName)}${siege ? t('ui.map.resource.withSiege') : ''}`, count, idle: idleOf(base.replace(/ ×\d+$/, '')), targets };
  });
}

/** A build in progress holding supply ("Bank in Bern"), with the city to show. */
export function heldEntries(view: PlayerView, s: SupplyView): UsedEntry[] {
  const cities = view.cities.filter((c) => c.owner === view.me).sort((a, b) => b.name.length - a.name.length);
  return (s.held ?? []).map((label) => {
    const city = cities.find((c) => label.endsWith(` in ${c.name}`));
    return { label, count: 1, targets: city ? [{ kind: 'city', id: city.id, hex: city.pos }] : [] };
  });
}

/** "Each deposit inside your borders supplies 2 Iron, 3 with a Mine." (3 with an Oil Well for Oil.) */
export const supplyRuleText = (r: Resource, faction?: string): string => t('ui.map.resource.supplyRule', {
  name: resourceName(r), gen: resourceGen(r), n: supplyPerDeposit(faction), withMine: supplyPerDeposit(faction) + supplyPerMine(faction), works: aWorks(r),
});

/**
 * The tile card's benefits for a resource, one short line each: what it gives the tile's improvement
 * and, for strategic ones, the supply a deposit inside your borders gives and what uses it. Someone who only
 * watches (`watching`) reads the same lines without "your", with the
 * name of the empire that holds the tile (`holder`).
 */
export function resourceBenefitLines(r: Resource, known: readonly TechId[], faction?: string, watching = false, holder?: string): string[] {
  const info = RESOURCE_INFO[r];
  const gain = nileYields(faction, improvementGain(r, known));
  const bonus = YIELD_KEYS_ORDER.filter((k) => gain[k]).map((k) => `+${gain[k]} ${yieldWord(k)}`).join(', ');
  const lines = bonus ? [t('ui.map.resource.withWorks', { bonus, works: aWorks(r) })] : info.class === 'Strategic' ? [] : [emptyBonusLine(r, faction, watching)];
  if (info.class === 'Strategic') {
    lines.push(t('ui.map.resource.supplies', {
      n: supplyPerDeposit(faction), name: info.name, gen: resourceGen(r),
      whose: !watching ? t('ui.map.resource.your') : holder ? possessiveName(holder) : t('ui.map.resource.anEmpire'),
      withMine: supplyPerDeposit(faction) + supplyPerMine(faction), works: aWorks(r),
    }));
    // What the resource is for, so a first-time player can tell Niter from Coal by the card alone.
    const users = resourceUsers(r, faction);
    if (users) lines.push(t('ui.map.resource.usedBy', { users: watching ? users.replace(/^your /, '').replace(/^ваши /, '') : users }));
  }
  return lines;
}

/** Why a resource gives this faction nothing to build: Egypt has no Production, the Inca use no Gold (core `improvements::gives_nothing`). */
function emptyBonusLine(r: Resource, faction?: string, watching = false): string {
  // Steam Power gives every Mine +1 Production, so a Copper Mine is worth building for the Inca from then on.
  if (faction === 'Inca') return r === 'Copper' ? t('ui.map.resource.incaCopper', { tech: TECH_NAME.SteamPower }) : t('ui.map.resource.incaGold');
  return t('ui.map.resource.egyptProd', { who: watching ? t('ui.map.resource.egyptHas') : t('ui.map.resource.youHave') });
}

/** "Coal: revealed by Machine Tools" for strategic resources the viewer can't see yet. */
export const revealHint = (r: Resource): string => {
  const tech = RESOURCE_INFO[r].revealedBy;
  return t('ui.map.resource.reveal', { name: RESOURCE_INFO[r].name, tech: tech ? TECH_NAME[tech] : t('ui.map.resource.noTech') });
};

const ZERO: Yields = { food: 0, production: 0, gold: 0, science: 0 };

/** A resource's worked-tile bonus (the view only lists resources the viewer knows). */
const resourceBonus = (r: Resource | null | undefined): Yields => (r ? RESOURCE_INFO[r].bonus : ZERO);

/** An improved resource's bonus, with the upgrade's extra yield and a technology's +1 Production (Steam Power on Mines, Horsemanship on Pastures) when applicable. */
function improvedTileBonus(r: Resource, upgraded: boolean, railways = false): Yields {
  const b = resourceBonus(r), up = upgraded ? improvementUpgradeYields(r) : ZERO;
  const rails = railways && improvementProductionBonusTech(r) ? 1 : 0;
  return { food: b.food + up.food, production: b.production + up.production + rails, gold: b.gold + up.gold, science: b.science + up.science };
}

/** An improved non-resource terrain tile's bonus (+1 in all cases, rules 87). */
export function improvedTerrainBonus(kind: ImprovementKind, upgraded: boolean, _railways = false): Yields {
  const info = IMPROVEMENT_INFO[kind];
  const b = info.terrainBaseYields, up = upgraded ? info.terrainUpgradeYields : ZERO;
  return { food: b.food + up.food, production: b.production + up.production, gold: b.gold + up.gold, science: b.science + up.science };
}

/**
 * Faction-adjusted terrain plus any unpillaged improvement bonus: what a citizen working this tile earns.
 * The Yields overlay and the tile card both read this, so the glance and the detail agree. For Egypt
 * that is the Nile's +50% Food and no Production.
 */
export function tileYields(faction: Faction, tile: Pick<TileView, 'terrain' | 'resource' | 'improvement' | 'landmark' | 'river'>): Yields {
  if (tile.landmark) return { food: 0, production: 0, gold: 0, science: 0 };
  if (!tile.terrain) return ZERO;
  // An improvement yields its bonus once built and not pillaged (plus upgrade and Steam Power on Mines).
  const t = terrainYields(faction, tile.terrain);
  const riverFood = tile.river && tile.terrain !== 'Ocean' && tile.terrain !== 'Coast' && tile.terrain !== 'Mountains' ? 1 : 0;
  const imp = tile.improvement;
  const b = !imp || imp.pillaged
    ? ZERO
    : tile.resource && imp.kind === improvementKindFor(tile.resource)
      ? improvedTileBonus(tile.resource, !!imp.upgraded, !!imp.railways)
      : improvedTerrainBonus(imp.kind, !!imp.upgraded, !!imp.railways);
  return nileYields(faction, { food: t.food + riverFood + b.food, production: t.production + b.production, gold: t.gold + b.gold, science: t.science + b.science });
}

/** The Nile (core `economy::nile`) and Inca Mit'a (core `economy::mita_city`): Egypt has no Production (+50% Food); Inca has no Gold (+25% Production). */
export function nileYields(faction: Faction | string | undefined, y: Yields): Yields {
  if (faction === 'Egypt') return { ...y, food: Math.floor((y.food * RULES.egyptNileFoodPercent) / 100), production: 0 };
  if (faction === 'Inca') return { ...y, production: y.production + Math.floor((y.production * RULES.incaMitaProductionPercent) / 100), gold: 0 };
  return y;
}

/** What the viewer has seen of a resource's deposits that it could still take: held by another empire, or nobody's. */
export interface DepositSurvey {
  /** The other empires holding one, by name, in seat order. */
  empires: string[];
  /** How many deposits those empires hold. */
  held: number;
  unclaimed: number;
  /** The nearest unclaimed deposit to your nearest city (else unit), with the nearest of either kind for "Show on map". */
  nearestUnclaimed: Hex | null;
  nearest: Hex | null;
}

/** Where the deposits of a resource the viewer has seen lie. Your own team's deposits are not counted: they already supply you. */
export function depositHolders(view: Pick<PlayerView, 'tiles' | 'players' | 'me' | 'width'> & Partial<Pick<PlayerView, 'cities' | 'units'>>, resource: Resource): DepositSurvey {
  const team = view.players.find((p) => p.id === view.me)?.team;
  const origins: Hex[] = [...(view.cities ?? []).filter((c) => c.owner === view.me).map((c) => c.pos), ...(view.cities?.some((c) => c.owner === view.me) ? [] : (view.units ?? []).filter((u) => u.owner === view.me).map((u) => u.pos))];
  const away = (h: Hex) => (origins.length ? Math.min(...origins.map((o) => distance(o, h))) : 0);
  const holders = new Set<number>();
  let held = 0, unclaimed = 0;
  let nearest: Hex | null = null, nearestUnclaimed: Hex | null = null;
  view.tiles.forEach((tile, i) => {
    if (tile.resource !== resource || !tile.explored) return;
    const hex = hexAt(i, view.width);
    if (tile.owner === null) {
      unclaimed++;
      if (!nearestUnclaimed || away(hex) < away(nearestUnclaimed)) nearestUnclaimed = hex;
    } else if (tile.owner !== view.me && view.players.find((p) => p.id === tile.owner)?.team !== team) {
      held++; holders.add(tile.owner);
    } else return;
    if (!nearest || away(hex) < away(nearest)) nearest = hex;
  });
  return { empires: [...holders].sort((a, b) => a - b).map((id) => empireOfPlayer(view, id)), held, unclaimed, nearestUnclaimed, nearest };
}

const PEOPLES = new Set(Object.values(PEOPLE_NAME));
/** An empire named in a sentence: peoples take "the" (the Mongols, the Celts), countries and cities do not (Switzerland, Athens). */
export const withThe = (name: string): string => {
  if (getLanguage() === 'ru') return peopleName(name);
  return PEOPLES.has(name.split(' · ')[0]) ? t('ui.map.resource.thePeople', { name }) : name;
};

/** "Switzerland holds", "The Mongols hold", "Byzantium and the Celts hold": who holds something, in a sentence. */
export function empireHolds(names: readonly string[]): string {
  const list = listEmpires(names);
  const plural = names.length > 1 || PEOPLES.has(names[0].split(' · ')[0]) || (getLanguage() === 'ru' && peopleIsPlural(names[0]));
  const headed = `${list.replace(/^./, (c) => c.toUpperCase())}`;
  return t(plural ? 'ui.map.resource.holdsMany' : 'ui.map.resource.holdsOne', { list: headed });
}

/** "the Mongols", "the Mongols and Switzerland", "the Mongols, the Celts and Sparta": empires in a sentence. */
export function listEmpires(names: readonly string[]): string {
  const named = names.map(withThe);
  return named.length < 2 ? named.join('') : t('ui.map.resource.listAnd', { head: named.slice(0, -1).join(', '), last: named[named.length - 1] });
}

/** The strategic resources you lack: revealed to you and none supplied, or some of what needs it idle for want of it. */
export function lackedResources(supply: readonly SupplyView[] | undefined): Set<Resource> {
  return new Set((supply ?? []).filter((s) => s.revealed && (s.supplied.total === 0 || (s.idle?.length ?? 0) > 0)).map((s) => s.resource));
}

export const tilesWord = (n: number): string => counted(n, t('ui.map.tiles.one'), t('ui.map.tiles.many'), t('ui.map.tiles.few'));
