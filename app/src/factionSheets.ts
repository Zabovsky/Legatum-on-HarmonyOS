// TI4-style faction sheet content for the full-screen faction picker (ui/FactionPicker.tsx).
// Mechanics numbers here must match .claude/skills/legatum-rules/references/game-rules.md and the
// FACTION_INFO entries in data.ts; where the exact wording already exists there (motto, goal, the
// unique piece's stat line), this file points at it instead of retyping it, so a rule has one
// wording. Ratings and the lore paragraph are new presentation, not duplicates of anything.
// Every sentence is read from the catalog (`l10n/<lang>/factions.json`, area `factions`) in the UI
// language; unit, building and technology names come from the display getters, never from the catalog.
import {
  BUILDING_STATS, INDIA_CAPITAL_RADIUS, INDIA_NETWORK_PERCENT_PER_CITY, INDIA_NETWORK_RADIUS, INDIA_YIELD_PERCENT_PER_HEX,
  KESHIG_KIND, RULES, SPECIAL_UNIT, TECH_NAME, UNIT_NAME, UNIT_STATS, specialUnitEdge, specialUnitName, factionGoalVp, itemName, unitStatsFor,
  FACTIONS, TERRAIN_NAME,
} from './data';
import { pluralOfUnitName } from './l10n/display';
import { catalogText, t, type CatalogVars } from './l10n';
import { pieceAgainst } from './pieceCompare';
import type { BuildingKind, Faction, ProductionItem, TechId, UnitKind } from './types';

/** Tiles from the capital at which an Indian city's Food, Gold and Science reach zero. */
const indiaZeroAt = INDIA_CAPITAL_RADIUS + 100 / INDIA_YIELD_PERCENT_PER_HEX;
const keshig = unitStatsFor('Mongols', KESHIG_KIND);

/** One sentence of the faction sheets and the faction tooltips. */
const ft = (key: string, vars?: CatalogVars): string => t(`factions.${key}`, vars);
/** A unit's display name in the plural ("Settlers", "Поселенцы"). */
const unitPlural = (kind: UnitKind): string => catalogText(`names.unitPlural.${kind}`) ?? UNIT_NAME[kind];
/** A faction's renamed building, as its own people name it ("Royal Granary"). */
const ownBuilding = (faction: Faction, building: BuildingKind): string => itemName({ kind: 'Building', building }, faction);
const specialUnitPlural = (faction: Faction): string => pluralOfUnitName(specialUnitName(faction)) ?? specialUnitName(faction);

const specialRow = (faction: Faction, icon: string): FactionPair =>
  ({ strength: ft('sheet.specialRow', { unit: specialUnitName(faction), plain: UNIT_NAME[SPECIAL_UNIT[faction]], edge: specialUnitEdge(faction) }), strengthIcon: icon, onCard: true });

interface FactionPair {
  /** The strength card (green): what the faction can do that others can't. */
  strength?: string;
  /** The cost-column rule (red). A drawback that only restates a strength is not a cost. */
  price?: string;
  /** The Guide's fuller wording of the strength or price, when the sheet's headline leaves out exceptions and numbers a player can look up (the board-game rule: the card says the rule, the Guide the fine print). */
  strengthDetail?: string;
  priceDetail?: string;
  /** Icon-set names for the medallions on this row (src/assets/icons). */
  strengthIcon?: string;
  priceIcon?: string;
  /** The row states a special unit or building that the faction sheet shows as a painted card; the Guide still prints it. */
  onCard?: true;
}

export interface FactionSheet {
  /** The pair lines already state the unique piece's numbers and what it is compared with, so the Guide's card does not say them again. */
  piecePairs?: boolean;
  /** Three-word identity shown on the gallery tile. */
  identity: string;
  /** An early design, tagged on the tile and sheet: not yet through a playtest, or with no faction goal yet (none now). */
  early?: true;
  /**
   * Who may play it as a human seat once paid factions are switched on (`purchases.ts`): `starter` is free to
   * everyone; `paid` is sold separately or in a bundle. AI seats may always use every faction. Required, so a new
   * faction has to choose (issue #1589).
   */
  tier: 'starter' | 'paid';
  /**
   * Marked Beta on the picker tile and sheet. Random skips beta factions for every seat.
   * Manual picks require host ownership for human seats. AI seats can always use them.
   */
  beta?: true;
  /** 2-3 sentence lore paragraph in the existing voice. */
  lore: string;
  /** 1-5 pips each. */
  ratings: { aggression: number; economy: number; complexity: number };
  /** 2-4 strength/price rows. */
  pairs: FactionPair[];
  /** The one weakness a rival can use that no price card already states. */
  lose?: string;
  /** What a rival does about it; the sheet leaves the line out for a faction that has none yet. */
  counteredBy?: string;
}

/** A special unit or building shown as a painted card on the sheet. */
export interface SheetCard {
  item: ProductionItem;
  name: string;
  /** The standard item it replaces; null for one only this faction can build. */
  replaces: string | null;
  /** The technology it needs and any rule its numbers cannot show. */
  text: string;
}

/** The normal unique buildings only a faction can build, each with painted art (replacements in core `data::building_name_for` and Sparta's Agoge). 2 VP Goal buildings (`ImperialDiwan`, `YamRelayStation`, `RoyalTomb`) live in the Goal block rather than the piece-card row. */
const SPECIAL_BUILDINGS: Partial<Record<Faction, BuildingKind[]>> = {
  Switzerland: ['Walls'],
  India: ['Market'],
  Germany: ['Forge'],
  Egypt: ['Granary'],
  Rome: ['Walls'],
  Sparta: ['Agoge'],
  Athens: ['Library'],
  Russia: ['Mill'],
  Inca: ['Roadworks'],
};

/** Rules a card must state because its numbers cannot: the Agoge's levels. */
const BUILDING_RULE: Partial<Record<BuildingKind, string>> = { Agoge: BUILDING_STATS.Agoge.summary };

const requiresText = (tech: TechId | null): string[] => tech ? [ft('sheet.needs', { tech: TECH_NAME[tech] })] : [];

const sheetCard = (faction: Faction, item: ProductionItem, text: string[]): SheetCard => {
  const against = pieceAgainst(faction, item);
  return { item, name: itemName(item, faction), replaces: against ? itemName(against) : null, text: text.join(' ') };
};

/** The cards under a faction's traits: its special unit first, then its special buildings (none for most). */
export function sheetCards(faction: Faction): SheetCard[] {
  const unit = SPECIAL_UNIT[faction];
  const cards = [sheetCard(faction, { kind: 'Unit', unit }, requiresText(UNIT_STATS[unit].requires))];
  for (const building of SPECIAL_BUILDINGS[faction] ?? []) {
    const rule = BUILDING_RULE[building];
    cards.push(sheetCard(faction, { kind: 'Building', building }, [...requiresText(BUILDING_STATS[building].requires), ...(rule ? [`${rule}.`] : [])]));
  }
  return cards;
}

const egyptSheet = (): FactionSheet => {
  const rate = RULES.egyptNileBuildPercent === 100 ? '' : ft('Egypt.nileRate', { build: RULES.egyptNileBuildPercent });
  const nile = RULES.egyptNileFoodPercent - 100;
  return {
    tier: 'paid',
    identity: ft('Egypt.identity'),
    lore: ft('Egypt.lore'),
    ratings: { aggression: 2, economy: 5, complexity: 5 },
    pairs: [
      { strength: ft('Egypt.nileShort', { nile }), strengthDetail: ft('Egypt.nile', { nile, rate }), price: ft('Egypt.noProduction', { grow: itemName({ kind: 'Project', project: 'Grow' }) }), strengthIcon: 'yield-food', priceIcon: 'yield-production' },
      { strength: ft('Egypt.granary', { royal: ownBuilding('Egypt', 'Granary'), granary: itemName({ kind: 'Building', building: 'Granary' }) }), strengthIcon: 'building-royalgranary', onCard: true },
      specialRow('Egypt', 'unit-chariot-archer'),
    ],
    counteredBy: ft('Egypt.counteredBy', { unit: specialUnitPlural('Egypt'), forest: TERRAIN_NAME.Forest, hills: TERRAIN_NAME.Hills }),
  };
};

const romeSheet = (): FactionSheet => {
  const settlers = unitPlural('Settler');
  const castrum = ft('Rome.castrum', { castrum: ownBuilding('Rome', 'Walls'), walls: itemName({ kind: 'Building', building: 'Walls' }) });
  return {
    tier: 'paid',
    identity: ft('Rome.identity'),
    lore: ft('Rome.lore'),
    ratings: { aggression: 5, economy: 2, complexity: 5 },
    pairs: [
      { strength: ft('Rome.founderShort'), strengthDetail: ft('Rome.founder'), price: ft('Rome.noSettlers', { settlers }), strengthIcon: 'faction-rome', priceIcon: 'unit-settler' },
      { strength: ft('Rome.barbarians', { bonus: RULES.romeBarbarianBonusPercent }), price: ft('Rome.frontier'), strengthIcon: 'ui-camp', priceIcon: 'ui-camp' },
      specialRow('Rome', 'unit-legionary'),
      { strength: `${castrum}.`, strengthDetail: `${castrum}${ft('Rome.castrumDetail')}.`, strengthIcon: 'building-castrum', onCard: true },
    ],
    counteredBy: ft('Rome.counteredBy'),
  };
};

const incaSheet = (): FactionSheet => {
  const food = RULES.incaMitaArmyFoodUpkeep;
  const warakaq = { unit: specialUnitName('Inca'), spearman: UNIT_NAME.Spearman, hills: TERRAIN_NAME.Hills, forest: TERRAIN_NAME.Forest };
  return {
    tier: 'paid',
    identity: ft('Inca.identity'),
    beta: true,
    lore: ft('Inca.lore'),
    ratings: { aggression: 3, economy: 5, complexity: 4 },
    pairs: [
      { strength: ft('Inca.mita'), strengthDetail: ft('Inca.mitaDetail'), price: ft('Inca.noGold', { food }), strengthIcon: 'yield-production', priceIcon: 'yield-food' },
      { strength: ft('Inca.warakaq', warakaq), strengthDetail: ft('Inca.warakaqDetail', warakaq), strengthIcon: 'mark-move' },
      { strength: ft('Inca.tambos', { tambos: ownBuilding('Inca', 'Roadworks'), roadworks: itemName({ kind: 'Building', building: 'Roadworks' }), cost: RULES.tambosCost, range: RULES.tambosRange, rail: RULES.railwaysTambosRange, heal: RULES.tambosHealBonus }), strengthIcon: 'building-roadworks', onCard: true },
      specialRow('Inca', 'unit-archer'),
    ],
    counteredBy: ft('Inca.counteredBy'),
  };
};

const aztecSheet = (): FactionSheet => ({
  tier: 'starter',
  identity: ft('Aztecs.identity'),
  lore: ft('Aztecs.lore'),
  ratings: { aggression: 5, economy: 3, complexity: 2 },
  pairs: [{ strength: ft('Aztecs.flowerWarsShort'), strengthDetail: ft('Aztecs.flowerWars'), price: ft('Aztecs.noHorses'), priceDetail: ft('Aztecs.noHorsesDetail'), strengthIcon: 'milestone-twenty-population', priceIcon: 'unit-horseman' }, specialRow('Aztecs', 'unit-eaglewarrior')],
  lose: ft('Aztecs.lose'),
  counteredBy: ft('Aztecs.counteredBy'),
});

const swissSheet = (): FactionSheet => {
  const strength = `${ft('Switzerland.toll', { pop: RULES.swissTollPopulation })} ${ft('Switzerland.interest', { threshold: RULES.swissInterestThreshold })}`;
  const capture = ft('Switzerland.capture');
  return {
    tier: 'starter',
    identity: ft('Switzerland.identity'),
    lore: ft('Switzerland.lore'),
    ratings: { aggression: 1, economy: 5, complexity: 1 },
    pairs: [
      { strength, price: ft('Switzerland.upkeep'), strengthIcon: 'yield-gold', priceIcon: 'unit-spearman' },
      { strength: ft('Switzerland.cheapBuys'), price: capture, priceDetail: capture, strengthIcon: 'building-market', priceIcon: 'city' },
      specialRow('Switzerland', 'unit-reislaufer'),
    ],
    counteredBy: ft('Switzerland.counteredBy'),
  };
};

const indiaSheet = (): FactionSheet => {
  const office = ownBuilding('India', 'Market');
  const market = itemName({ kind: 'Building', building: 'Market' });
  const diwan = itemName({ kind: 'Building', building: 'ImperialDiwan' });
  const corruption = { pct: INDIA_YIELD_PERCENT_PER_HEX, cap: INDIA_CAPITAL_RADIUS };
  return {
    tier: 'starter',
    identity: ft('India.identity'),
    lore: ft('India.lore'),
    ratings: { aggression: 2, economy: 4, complexity: 4 },
    pairs: [
      { strength: ft('India.network', { pct: INDIA_NETWORK_PERCENT_PER_CITY, radius: INDIA_NETWORK_RADIUS }), price: ft('India.corruption', corruption), priceDetail: ft('India.corruptionDetail', { ...corruption, zero: indiaZeroAt }), strengthIcon: 'city', priceIcon: 'capital' },
      { strength: ft('India.close'), strengthIcon: 'yield-food' },
      { strength: ft('India.officeShort', { office, market, diwan }), strengthDetail: ft('India.officeDetail', { office, market, diwan, vp: factionGoalVp('India') }), strengthIcon: 'building-market-india', onCard: true },
      specialRow('India', 'unit-warelephant'),
    ],
    counteredBy: ft('India.counteredBy', { diwan }),
  };
};

const byzantiumSheet = (): FactionSheet => {
  const collapse = ft('Byzantium.collapse');
  return {
    tier: 'paid',
    identity: ft('Byzantium.identity'),
    lore: ft('Byzantium.lore'),
    ratings: { aggression: 2, economy: 3, complexity: 4 },
    pairs: [
      { strength: ft('Byzantium.buyCity'), price: collapse, priceDetail: ft('Byzantium.collapseDetail'), strengthIcon: 'yield-gold', priceIcon: 'capital' },
      specialRow('Byzantium', 'unit-tagmatic'),
    ],
    counteredBy: ft('Byzantium.counteredBy'),
  };
};

const germanySheet = (): FactionSheet => {
  const projects = ft('Germany.projects', { gold: RULES.germanyProjectGoldPercent, science: RULES.germanyProjectSciencePercent });
  return {
    tier: 'starter',
    identity: ft('Germany.identity'),
    lore: ft('Germany.lore'),
    ratings: { aggression: 2, economy: 5, complexity: 1 },
    piecePairs: true,
    pairs: [
      { strength: ft('Germany.foundry', { foundry: ownBuilding('Germany', 'Forge'), forge: itemName({ kind: 'Building', building: 'Forge' }) }), strengthIcon: 'building-foundry', onCard: true },
      { price: ft('Germany.foodCost'), priceIcon: 'yield-food' },
      { strength: ft('Germany.deposits'), strengthIcon: 'resource-iron' },
      { strength: `${projects}.`, strengthDetail: `${projects}${ft('Germany.projectsOther', { goldBase: RULES.projectGoldPercent, scienceBase: RULES.projectSciencePercent })}`, strengthIcon: 'yield-gold' },
      specialRow('Germany', 'unit-panzer'),
    ],
    counteredBy: ft('Germany.counteredBy'),
  };
};

const celtsSheet = (): FactionSheet => {
  const burn = ft('Celts.burn');
  const noAttack = ft('Celts.noAttack');
  return {
    tier: 'paid',
    identity: ft('Celts.identity'),
    lore: ft('Celts.lore'),
    ratings: { aggression: 4, economy: 3, complexity: 5 },
    pairs: [
      { strength: ft('Celts.sack', { gold: RULES.celtsSackGoldPerPopulation }), price: `${burn}.`, priceDetail: `${burn}${ft('Celts.burnDetail')}`, strengthIcon: 'yield-gold', priceIcon: 'city' },
      { strength: noAttack, price: ft('Celts.camps', { radius: RULES.celtsWarbandFeedRadius, gold: RULES.celtsWarbandFeedGold }), strengthIcon: 'ui-camp', priceIcon: 'yield-gold' },
      specialRow('Celts', 'unit-gaesatae'),
    ],
    counteredBy: ft('Celts.counteredBy', { walls: itemName({ kind: 'Building', building: 'Walls' }) }),
  };
};

const mongolsSheet = (): FactionSheet => {
  const walls = itemName({ kind: 'Building', building: 'Walls' });
  const horse = { horseman: UNIT_NAME.Horseman, spearman: UNIT_NAME.Spearman };
  return {
    tier: 'paid',
    identity: ft('Mongols.identity'),
    lore: ft('Mongols.lore'),
    ratings: { aggression: 4, economy: 2, complexity: 3 },
    pairs: [
      { strength: ft('Mongols.move', { scouts: unitPlural('Scout') }), price: ft('Mongols.noTerrainDefence', { walls }), strengthIcon: 'mark-move', priceIcon: 'fortify' },
      { strength: ft('Mongols.horse', horse), strengthDetail: ft('Mongols.horseDetail', { ...horse, cavalry: UNIT_NAME.Cavalry }), strengthIcon: 'unit-horseman' },
      { strength: ft('Mongols.keshig', { tech: TECH_NAME.Horsemanship, cataphract: UNIT_NAME.Cataphract, ranged: keshig.ranged, range: keshig.range }), price: ft('Mongols.keshigCost', { keshig: itemName({ kind: 'Unit', unit: KESHIG_KIND }, 'Mongols'), cost: Math.floor((keshig.cost * RULES.mongolsHorseCostPercent) / 100) }), strengthIcon: 'unit-keshig', priceIcon: 'yield-production', onCard: true },
      { strength: `${ft('Mongols.market', { market: itemName({ kind: 'Building', building: 'Market' }) })}.`, strengthIcon: 'building-market' },
    ],
    counteredBy: ft('Mongols.counteredBy', { walls, spearmen: unitPlural('Spearman'), archers: unitPlural('Archer') }),
  };
};

const spartaSheet = (): FactionSheet => {
  const shared = { settlers: unitPlural('Settler'), walls: itemName({ kind: 'Building', building: 'Walls' }), agoge: itemName({ kind: 'Building', building: 'Agoge' }) };
  const price = ft('Sparta.price', shared);
  return {
    tier: 'starter',
    identity: ft('Sparta.identity'),
    lore: ft('Sparta.lore'),
    ratings: { aggression: 5, economy: 1, complexity: 3 },
    pairs: [
      { strength: ft('Sparta.levels'), strengthDetail: ft('Sparta.levelsDetail', { veteran: t('ui.unit.panel.rankSpartan'), pct: RULES.promotion.strengthPercent }), strengthIcon: 'unit-spartanhoplite' },
      { strength: ft('Sparta.heal'), strengthDetail: ft('Sparta.healDetail'), strengthIcon: 'mark-heal' },
      { price, priceDetail: ft('Sparta.priceDetail', { ...shared, price }), priceIcon: 'unit-settler' },
    ],
    counteredBy: ft('Sparta.counteredBy', { walls: shared.walls }),
  };
};

const athensSheet = (): FactionSheet => {
  const markets = ft('Athens.markets', { market: itemName({ kind: 'Building', building: 'Market' }) });
  return {
    tier: 'starter',
    identity: ft('Athens.identity'),
    lore: ft('Athens.lore'),
    ratings: { aggression: 1, economy: 4, complexity: 1 },
    pairs: [
      { strength: ft('Athens.ruins'), price: `${markets}.`, priceDetail: `${markets}${ft('Athens.marketsDetail', { cost: BUILDING_STATS.Market.cost })}`, strengthIcon: 'ruin', priceIcon: 'building-market' },
      { strength: ft('Athens.lyceum', { lyceum: ownBuilding('Athens', 'Library'), library: itemName({ kind: 'Building', building: 'Library' }) }), strengthIcon: 'building-lyceum', onCard: true },
      { price: ft('Athens.freeTech'), priceDetail: ft('Athens.freeTechDetail'), priceIcon: 'ui-trend-down' },
      specialRow('Athens', 'unit-peltast'),
    ],
    counteredBy: ft('Athens.counteredBy'),
  };
};

const russiaSheet = (): FactionSheet => ({
  tier: 'paid',
  beta: true,
  identity: ft('Russia.identity'),
  lore: ft('Russia.lore'),
  ratings: { aggression: 4, economy: 3, complexity: 3 },
  pairs: [
    {
      strength: ft('Russia.conscript'),
      strengthDetail: ft('Russia.conscriptDetail'),
      price: ft('Russia.population'),
      strengthIcon: 'unit-spearman',
      priceIcon: 'milestone-twenty-population',
    },
    {
      strength: ft('Russia.capital'),
      strengthDetail: ft('Russia.capitalDetail'),
      strengthIcon: 'capital',
    },
    {
      price: ft('Russia.penalty', { pct: RULES.russiaConscriptPenaltyPercent }),
      priceDetail: ft('Russia.penaltyDetail', { pct: RULES.russiaConscriptPenaltyPercent }),
      priceIcon: 'ui-trend-down',
    },
    {
      strength: ft('Russia.zemstvo', { zemstvo: ownBuilding('Russia', 'Mill'), mill: itemName({ kind: 'Building', building: 'Mill' }) }),
      strengthIcon: 'building-mill',
      onCard: true,
    },
    specialRow('Russia', 'unit-cavalry'),
  ],
  counteredBy: ft('Russia.counteredBy', { zemstvos: pluralOfUnitName(ownBuilding('Russia', 'Mill')) ?? ownBuilding('Russia', 'Mill'), cossacks: specialUnitPlural('Russia') }),
});

const SHEETS: Record<Faction, () => FactionSheet> = {
  Egypt: egyptSheet, Rome: romeSheet, Inca: incaSheet, Aztecs: aztecSheet, Switzerland: swissSheet, India: indiaSheet,
  Byzantium: byzantiumSheet, Germany: germanySheet, Celts: celtsSheet, Mongols: mongolsSheet, Sparta: spartaSheet, Athens: athensSheet, Russia: russiaSheet,
};

/** Every sheet is read in the UI language at access time, so a Settings switch shows at once. */
export const FACTION_SHEETS = {} as Record<Faction, FactionSheet>;
for (const faction of FACTIONS) {
  Object.defineProperty(FACTION_SHEETS, faction, { enumerable: true, configurable: true, get: SHEETS[faction] });
}
