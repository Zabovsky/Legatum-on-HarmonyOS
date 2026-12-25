// What an unlock's hovercard says, as plain data (so it is testable without a DOM): units with the class
// triangle and a comparison with the unit they replace, buildings with what they give and why you want them,
// effects with a real icon (an upgrade shows both miniatures). Numbers come from the rules data and the view's
// unlock forecast, never from prose here; the flavour lines live in unlockLore.ts.
import {
  BUILDING_STATS, CLASS_BONUS_PERCENT, MOUNTED_CITY_PENALTY_PERCENT, RULES, MOUNTED_MOVES, hasUnlimitedAirRange, UNIT_STATS, attacksInMelee, buildingBlurb, buildingCardStats,
  effectiveUnitCost, familyNames, itemName, pluralUnit, unitClass, unitEraTier, unitStatsFor, ENGINE_UNIT_NAME, enginePluralUnit,
} from '../data';
import { pieceComparison, type PieceComparison } from '../pieceCompare';
import type { BuildingKind, Faction, UnitClass, UnitKind } from '../types';
import { t } from '../l10n';
import { eraName } from './eraResearch';
import { BUILDING_LORE, PIECE_LORE, UNIT_LORE } from './unlockLore';
import { YIELD_KEYS, type YieldKey } from './yieldKeys';
import { effectText, lockedText, type TechCardUnlock } from './techCardUnlocks';

const catalogEffect = (entry: TechCardUnlock, faction: Faction) => effectText(entry.label, faction);

/** One compared number: "26" against "20", with the change in plain terms. */
export interface HoverStat {
  id: 'strength' | 'ranged' | 'moves' | 'range';
  label: string;
  /** "Map": an aircraft that strikes anywhere has no range in tiles. */
  value: number | string;
  /** The same stat on the unit this one replaces; absent when there is nothing to compare. */
  from?: number;
  /** "+30%" for a stronger unit; null when unchanged or not comparable. */
  delta: { text: string; tone: 'good' | 'bad' | 'neutral' } | null;
}

export interface UnitMatchup {
  /** Plain words: "Holds off mounted units (+8 strength against them)." */
  line: string;
  beats: string[];
  weakTo: string[];
}

export interface UnitHover {
  type: 'unit';
  kind: UnitKind;
  name: string;
  /** "Melee line", "Mounted", ... ; null for a Scout or a Settler. */
  classLabel: string | null;
  era: string;
  flavour: string;
  matchup: UnitMatchup | null;
  /** The unit's own rule line when it is no part of the triangle (siege, air, scout, settler). */
  rule: string | null;
  stats: HoverStat[];
  /** The unit this one upgrades from, with the Gold the upgrade costs. */
  replaces: { kind: UnitKind; name: string } | null;
  upgradeCost: number | null;
  buyCost: number | null;
  cost: number;
  /** Why this faction cannot build it yet (core `locked_note`): the card says it in place of the Build and Buy prices. */
  locked: string | null;
  /** How this faction piece differs from the standard unit it replaces; null for an ordinary unit. */
  piece: PieceComparison | null;
}

export interface BuildingHover {
  type: 'building';
  kind: BuildingKind;
  name: string;
  tag: string;
  flavour: string;
  why: string;
  yields: [YieldKey, number][];
  cityStrength: number;
  /** The building it upgrades, by name. */
  upgradesFrom: string | null;
  minPopulation: number | null;
  cost: number;
  buyCost: number | null;
  locked: string | null;
  rule: string;
  /** How this faction piece differs from the standard building it replaces; null for an ordinary building. */
  piece: PieceComparison | null;
}

export interface EffectHover {
  type: 'effect';
  text: string;
  icon: string;
  /** What it does for you, one plain sentence. */
  why: string;
  /** "Spearmen can upgrade to Phalangites": the two units to draw side by side. */
  upgrade: { from: { kind: UnitKind; name: string }; to: { kind: UnitKind; name: string } } | null;
}

export type UnlockHover = UnitHover | BuildingHover | EffectHover;

const MATCHUP: Record<UnitClass, { beats: UnitClass[]; weakTo: UnitClass[] }> = {
  Melee: { beats: ['Mounted'], weakTo: ['Ranged'] },
  Ranged: { beats: ['Melee'], weakTo: ['Mounted'] },
  Mounted: { beats: ['Ranged'], weakTo: ['Melee'] },
  Air: { beats: [], weakTo: [] },
};
const WORDS: Record<UnitClass, string> = { Melee: 'ui.tech.hover.matchMelee', Ranged: 'ui.tech.hover.matchRanged', Mounted: 'ui.tech.hover.matchMounted', Air: 'ui.tech.hover.matchAir' };
const CLASS_LABEL: Record<UnitClass, string> = { Melee: 'ui.tech.hover.classMelee', Ranged: 'ui.tech.hover.classRanged', Mounted: 'ui.tech.hover.classMounted', Air: 'ui.tech.hover.classAir' };

/** `bow`: a mounted unit that also shoots (the Keshig). Its shot fights as ranged, so the melee line gets no bonus against its arrows. */
export function unitMatchup(cls: UnitClass | null, bow = false, modern = false): UnitMatchup | null {
  if (!cls || cls === 'Air') return null;
  // The triangle ends at the World War era (core `combat::TRIANGLE_END_ERA_TIER`): such a unit has no class bonus, and no class beats it or is beaten by it.
  if (modern) return { line: t('ui.tech.hover.noClass'), beats: [], weakTo: [] };
  const { beats, weakTo } = MATCHUP[cls];
  const line = cls === 'Melee' ? t('ui.tech.hover.matchupMelee', { pct: CLASS_BONUS_PERCENT })
    : cls === 'Ranged' ? t('ui.tech.hover.matchupRanged', { pct: CLASS_BONUS_PERCENT })
    : t('ui.tech.hover.matchupMounted', { pct: CLASS_BONUS_PERCENT, moves: MOUNTED_MOVES, city: MOUNTED_CITY_PENALTY_PERCENT, bow: bow ? t('ui.tech.hover.matchupBow') : '' });
  return { line, beats: beats.map((c) => t(WORDS[c])), weakTo: weakTo.map((c) => t(WORDS[c])) };
}

/** The unit `kind` upgrades from (the one whose upgrade goes to it), if any. */
export function upgradesFromUnit(kind: UnitKind): UnitKind | null {
  return (Object.keys(UNIT_STATS) as UnitKind[]).find((k) => UNIT_STATS[k].upgradesTo === kind) ?? null;
}

const deltaPercent = (now: number, was: number): HoverStat['delta'] => {
  if (!was || now === was) return null;
  const pct = Math.round(((now - was) * 100) / was);
  return { text: `${pct > 0 ? '+' : '−'}${Math.abs(pct)}%`, tone: pct > 0 ? 'good' : 'bad' };
};

function unitHover(entry: TechCardUnlock, unit: UnitKind, faction: Faction): UnitHover {
  const u = entry.unlock;
  const name = itemName({ kind: 'Unit', unit }, faction);
  const now = unitStatsFor(faction, unit);
  const prevKind = upgradesFromUnit(unit);
  const prev = prevKind ? unitStatsFor(faction, prevKind) : null;
  const cls = unitClass(unit);
  const ranged = now.ranged > 0;
  const sameBasis = !!prev && (prev.ranged > 0) === ranged;
  const stats: HoverStat[] = [];
  // A shooter that also charges (the Keshig) shows its melee strength as well as its bow.
  const bow = ranged && attacksInMelee(unit);
  if (bow) stats.push({ id: 'strength', label: t('ui.tech.hover.meleeStrength'), value: now.strength, from: undefined, delta: null });
  if (now.military && (ranged || now.strength)) {
    const value = ranged ? now.ranged : now.strength;
    const from = sameBasis ? (ranged ? prev!.ranged : prev!.strength) : undefined;
    stats.push({ id: ranged ? 'ranged' : 'strength', label: ranged ? t('ui.tech.hover.rangedStrength') : t('ui.tech.hover.strength'), value, from, delta: from === undefined ? null : deltaPercent(value, from) });
  }
  if (ranged && now.range) stats.push({ id: 'range', label: t('ui.tech.hover.range'), value: hasUnlimitedAirRange(unit) ? t('ui.tech.hover.map') : now.range, from: prev?.range ? prev.range : undefined, delta: null });
  // An aircraft flies from its hangar and never moves on the map: its reach is its range.
  if (cls !== 'Air' && (now.military || now.moves)) {
    const from = prev?.moves;
    const moves = u?.unit_moves ?? now.moves;
    stats.push({ id: 'moves', label: t('ui.tech.hover.moves'), value: moves, from, delta: from === undefined || from === moves ? null : { text: `${moves > from ? '+' : '−'}${Math.abs(moves - from)}`, tone: moves > from ? 'good' : 'bad' } });
  }
  const triangle = cls === 'Melee' || cls === 'Ranged' || cls === 'Mounted';
  return {
    type: 'unit', kind: unit, name,
    classLabel: cls ? t(CLASS_LABEL[cls]) : null,
    era: eraName(unitEraTier(unit)),
    flavour: PIECE_LORE[entry.label] ?? UNIT_LORE[unit],
    matchup: unitMatchup(cls, bow, unitEraTier(unit) >= RULES.triangleEndsAtEraTier),
    rule: bow ? t('ui.tech.hover.keshigShot') : !cls || !triangle ? UNIT_STATS[unit].blurb : null,
    stats,
    replaces: prevKind ? { kind: prevKind, name: itemName({ kind: 'Unit', unit: prevKind }, faction) } : null,
    upgradeCost: u?.upgrade_cost ?? null,
    buyCost: u?.buy_cost ?? null,
    cost: u?.cost ?? effectiveUnitCost(faction, unit),
    locked: entry.locked ? lockedText(entry) : null,
    piece: pieceComparison(faction, { kind: 'Unit', unit }),
  };
}

function buildingHover(entry: TechCardUnlock, building: BuildingKind, faction: Faction): BuildingHover {
  const u = entry.unlock;
  const stats = buildingCardStats(faction, building);
  const yields = YIELD_KEYS.filter((k) => stats.yields[k]).map((k): [YieldKey, number] => [k, stats.yields[k] as number]);
  const family = BUILDING_STATS[building].predecessor ?? null;
  return {
    type: 'building', kind: building, name: itemName({ kind: 'Building', building }, faction),
    tag: stats.warBuilding ? t('ui.tech.hover.warBuilding') : t('ui.tech.hover.building'),
    flavour: PIECE_LORE[entry.label] ?? BUILDING_LORE[building],
    why: t(`ui.tech.whyBuilding.${building}`),
    yields,
    cityStrength: stats.cityStrength,
    upgradesFrom: family ? itemName({ kind: 'Building', building: family }, faction) : null,
    minPopulation: u?.min_population ?? stats.minPopulation ?? null,
    cost: u?.cost ?? stats.cost,
    buyCost: u?.buy_cost ?? null,
    locked: entry.locked ? lockedText(entry) : null,
    // Walls and the piece that replaces them differ in strength: the line carries the faction's own number.
    rule: building === 'Walls' ? t('ui.tech.hover.wallsRule', { n: stats.cityStrength }) : buildingBlurb(faction, building),
    piece: pieceComparison(faction, { kind: 'Building', building }),
  };
}

// ---- Effects ----------------------------------------------------------------------------------

const UNIT_BY_WORD = (() => {
  const map = new Map<string, UnitKind>();
  for (const kind of Object.keys(ENGINE_UNIT_NAME) as UnitKind[]) {
    map.set(ENGINE_UNIT_NAME[kind], kind);
    map.set(enginePluralUnit(ENGINE_UNIT_NAME[kind]), kind);
  }
  map.set('Keshigs', 'Cataphract');
  return map;
})();

/** "Spearmen can upgrade to Phalangites": both units named, so both can be drawn. */
export function parseUpgradeEffect(text: string): { from: UnitKind; to: UnitKind } | null {
  const m = /^(.+?) can upgrade to (.+?)( and lose the bow)?$/.exec(text);
  const from = m?.[1] ? UNIT_BY_WORD.get(m[1]) : undefined;
  const to = m?.[2] ? UNIT_BY_WORD.get(m[2]) : undefined;
  return from && to ? { from, to } : null;
}

/** An upgrade line that carries the new unit's own rules: "Fighters can upgrade to Stealth Fighters: strike up to 7 tiles away; ..."
 * (core `data::tech_card_effects`). `from` and `to` are the lines' words ("Fighters"), `unit` the unit that gets the clauses. */
export function parseUpgradeDetail(text: string): { from: string; to: string; fromUnit: UnitKind; unit: UnitKind; clauses: string[] } | null {
  const m = /^(.+?) can upgrade to ([^:]+): (.+)$/.exec(text);
  const fromWord = m?.[1], toWord = m?.[2], rest = m?.[3];
  const fromUnit = fromWord ? UNIT_BY_WORD.get(fromWord) : undefined;
  const unit = toWord ? UNIT_BY_WORD.get(toWord) : undefined;
  return fromWord && toWord && rest !== undefined && fromUnit && unit ? { from: fromWord, to: toWord, fromUnit, unit, clauses: rest.split('; ') } : null;
}

const EFFECT_WHY: [RegExp, string, string?][] = [
  [/^\+(\d+) (Food|Production|Gold|Science) in every city/, 'ui.tech.why.everyCity'],
  [/claims its best (?:available ring-2 tile|tile 2 tiles out)/, 'ui.tech.why.claimsTile'],
  [/^(?:Siege|Units can equip Siege): full damage to Walls/, 'ui.tech.why.siege'],
  [/Upgrade Gold costs/, 'ui.tech.why.upgradeGold'],
  [/Units that start a turn on a road get/, 'ui.tech.why.roads'],
  [/Each (.+) gains \+(\d+)/, 'ui.tech.why.biggerYield'],
  [/(?:per Library family|for each Library, University)/, 'ui.tech.why.library', 'Library'],
  [/Wheat Farms and Pastures upgrade/, 'ui.tech.why.farms'],
  [/Mines upgrade|Quarries upgrade/, 'ui.tech.why.mines'],
  [/(?:per Market family|for each Market and Bank)/, 'ui.tech.why.market', 'Market'],
  [/(?:per Granary family|for each Granary and Mill)/, 'ui.tech.why.granary', 'Granary'],
  [/(?:per Workshop family|for each Workshop, )/, 'ui.tech.why.workshop', 'Workshop'],
  [/^Factories \+2 Production$/, 'ui.tech.why.factories'],
  [/^Factories, Stock Exchanges and Research Labs no longer need Coal or Oil$/, 'ui.tech.why.fusion'],
  [/^Pastures \+1 Production$/, 'ui.tech.why.pastures'],
  [/free of upkeep$/, 'ui.tech.why.upkeep'],
  [/^Technologies others know cost/, 'ui.tech.why.diffusion'],
  [/^Production Gold purchases cost/, 'ui.tech.why.purchases'],
  [/^Ranged land units earn 1 more experience/, 'ui.tech.why.experience'],
  [/^Units heal 5 more outside/, 'ui.tech.why.healOut'],
  [/^Units heal 10 more in your/, 'ui.tech.why.healIn'],
  [/^Cities see 1 tile farther$/, 'ui.tech.why.sight'],
  [/(?:per University family|for each University and Research Lab)/, 'ui.tech.why.university', 'University'],
  [/Oil Wells/, 'ui.tech.why.oil'],
  [/Roadworks link/, 'ui.tech.why.roadworks'],
];

function effectHover(entry: TechCardUnlock, faction: Faction): EffectHover {
  const label = entry.label;
  const text = catalogEffect(entry, faction);
  const up = parseUpgradeEffect(label);
  const revealed = /^Reveals (\w+) on the map/.exec(label);
  const upgradeWhere = faction === 'Inca' ? t('ui.tech.why.upgradeWhereFree') : t('ui.tech.why.upgradeWhereGold');
  const found = EFFECT_WHY.find(([re]) => re.test(label));
  const why = revealed ? t('ui.tech.why.reveal', { resource: revealed[1] }) : up
    ? t('ui.tech.why.upgrade', { units: pluralUnit(itemName({ kind: 'Unit', unit: up.from }, faction)), where: upgradeWhere, bow: / and lose the bow$/.test(label) ? t('ui.tech.why.keshigBow') : '' })
    : entry.upgrades.length
      ? t('ui.tech.why.upgrade', { units: entry.upgrades.map((u) => pluralUnit(itemName({ kind: 'Unit', unit: u.from }, faction))).join(t('ui.tech.why.and')), where: upgradeWhere, bow: '' })
      : found ? t(found[1], found[2] ? { family: familyNames(faction, found[2]) } : undefined)
      : t('ui.tech.why.permanent');
  return {
    type: 'effect', text, icon: entry.icon, why,
    upgrade: up ? {
      from: { kind: up.from, name: itemName({ kind: 'Unit', unit: up.from }, faction) },
      to: { kind: up.to, name: itemName({ kind: 'Unit', unit: up.to }, faction) },
    } : null,
  };
}

/** The hovercard for one unlock entry of a tech card. */
export function unlockHover(entry: TechCardUnlock, faction: Faction): UnlockHover {
  const item = entry.unlock?.item;
  if (item?.kind === 'Unit') return unitHover(entry, item.unit, faction);
  if (item?.kind === 'Building') return buildingHover(entry, item.building, faction);
  return effectHover(entry, faction);
}
