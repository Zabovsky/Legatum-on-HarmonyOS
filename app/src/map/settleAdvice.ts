import type { Hex, PlayerView, SettlementSite, SiteBlocker, UnitView } from '../types';
import { RULES, TERRAIN_NAME, WORK_RADIUS, minCityGap, unitStatsFor } from '../data';
import { RESOURCE_INFO, STRATEGIC_SITE_VALUE, isStrategic, tilesWord } from '../resources';
import { WONDER_INFO } from '../wonders';
import { empireIfMet } from '../empires';
import { bandRange } from './siteBands';
import { siteBlocker } from '../settlement';
import { getLanguage, t } from '../l10n';
import { counted } from '../plural';

export { SITE_BANDS as SETTLE_BANDS, bandRange } from './siteBands';
export type { SiteBand } from './siteBands';

/** Foreign land costs this many points per tile (core `analyze_sites`: "Foreign borders: −8 per tile"). */
const FOREIGN_TILE_COST = 8;

const tiles = (n: number) => tilesWord(n);
const away = (n: number) => n === 0 ? t('ui.map.settle.onSite') : t('ui.map.settle.away', { tiles: tiles(n) });
const yieldWord = (k: 'food' | 'production' | 'gold' | 'science') => t(`ui.map.yield.${k}`);
const bandWord = (band: string) => t(`ui.map.band.${band}`);

/** "+18 Food, +12 Production": the nonzero yields, signed, in plain numbers. */
export function yieldPhrase(y: SettlementSite['potential_yields']): string {
  const parts = (['food', 'production', 'gold', 'science'] as const).filter((k) => y[k] !== 0).map((k) => t('ui.map.settle.signed', { sign: y[k] > 0 ? '+' : '−', n: Math.abs(y[k]), yield: yieldWord(k) }));
  return parts.join(', ');
}

/** The points of a site's quality, one per cause, in the order the hover lists them. They sum to `site.quality`. */
export interface QualityPart { id: 'land' | 'strategic' | 'foreign' | 'wonder'; label: string; points: number }
export function qualityParts(site: SettlementSite, faction?: string): QualityPart[] {
  const y = site.potential_yields;
  // The Nile: Egypt's site numbers already hold +50% Food and no Production, so its formula names no Production.
  const formula = faction === 'Egypt' ? t('ui.map.settle.landEgypt', { n: RULES.egyptNileFoodPercent - 100 }) : faction === 'Inca' ? t('ui.map.settle.landInca') : t('ui.map.settle.landDefault');
  const parts: QualityPart[] = [{ id: 'land', label: t('ui.map.settle.landPart', { n: WORK_RADIUS, formula }), points: y.food * 4 + y.production * 3 + y.gold * 2 }];
  const strategic = site.resources.filter((r) => isStrategic(r.resource));
  if (strategic.length) parts.push({ id: 'strategic', label: t('ui.map.settle.strategicEach', { names: strategic.map((r) => RESOURCE_INFO[r.resource].name).join(t('ui.map.and')), value: STRATEGIC_SITE_VALUE }), points: strategic.length * STRATEGIC_SITE_VALUE });
  if (site.foreign_tiles) parts.push({ id: 'foreign', label: t('ui.map.settle.foreignPart', { tiles: tiles(site.foreign_tiles), cost: FOREIGN_TILE_COST }), points: -site.foreign_tiles * FOREIGN_TILE_COST });
  for (const w of site.wonders) parts.push({ id: 'wonder', label: t('ui.map.settle.wonderPart', { name: WONDER_INFO[w.wonder].name, away: away(w.distance) }), points: w.value });
  return parts;
}

/** Where "some" and "plenty" start, in the land's Food and Production within reach (the quality scale itself is core's). */
const FOOD_PLENTY = 20, FOOD_SOME = 10, PRODUCTION_PLENTY = 15, PRODUCTION_SOME = 7;
type Level = 'plenty' | 'some' | 'little';
/** Rough words for the Food and Production of the land within reach: only for the opening sentence, never for a decision. */
const levelOf = (n: number, plenty: number, some: number): Level => n >= plenty ? 'plenty' : n >= some ? 'some' : 'little';
const levelWords = (level: Level, yieldName: string) => t(level === 'plenty' ? 'ui.map.settle.plentyOf' : level === 'some' ? 'ui.map.settle.some' : 'ui.map.settle.little', { yield: yieldName });

/** "plenty of Food and Production nearby", "plenty of Food but little Production nearby". */
export function landClause(y: SettlementSite['potential_yields'], faction?: string): string {
  // The Nile: Egypt has no Production and its Food already includes the Nile bonus in the site's numbers, so it hears about Food alone.
  if (faction === 'Egypt') return t('ui.map.settle.nearby', { land: levelWords(levelOf(y.food, FOOD_PLENTY * RULES.egyptNileFoodPercent / 100, FOOD_SOME * RULES.egyptNileFoodPercent / 100), yieldWord('food')) });
  const food = levelOf(y.food, FOOD_PLENTY, FOOD_SOME), production = levelOf(y.production, PRODUCTION_PLENTY, PRODUCTION_SOME);
  if (food === production) return food === 'little' ? t('ui.map.settle.littleOr') : t('ui.map.settle.nearby', { land: levelWords(food, t('ui.map.settle.foodAndProd')) });
  return t('ui.map.settle.nearby', { land: `${levelWords(food, yieldWord('food'))} ${(food === 'little') !== (production === 'little') ? t('ui.map.settle.but') : t('ui.map.settle.and')} ${levelWords(production, yieldWord('production'))}` });
}

const joinWords = (parts: string[]) => parts.length < 2 ? parts.join('') : t('ui.map.resource.listAnd', { head: parts.slice(0, -1).join(', '), last: parts[parts.length - 1] });
/** One entry per kind of resource, at its nearest deposit, nearest first (three Wheat tiles are one "Wheat 3 tiles away"). */
const nearestFirst = (site: Pick<SettlementSite, 'resources'>) => {
  const nearest = new Map<SettlementSite['resources'][number]['resource'], number>();
  for (const r of site.resources) nearest.set(r.resource, Math.min(r.distance, nearest.get(r.resource) ?? Infinity));
  return [...nearest].map(([resource, distance]) => ({ resource, distance })).sort((a, b) => a.distance - b.distance);
};
/** How many resources the sentence names; the rest go on their own line. */
const NAMED_RESOURCES = 2;

/**
 * The hover's first sentence, in plain words (pillar 5, plain-language guide): "Great spot for a city: plenty of Food and
 * Production nearby, Wheat 3 tiles away and the terrain gives units here +3 defence." The numbers follow in `qualityLines`.
 */
export function siteVerdict(site: Pick<SettlementSite, 'band' | 'potential_yields' | 'resources' | 'defense_bonus'> & { border_risk?: boolean }, faction?: string): { head: string; rest: string } {
  const parts = [landClause(site.potential_yields, faction)];
  for (const r of nearestFirst(site).slice(0, NAMED_RESOURCES)) parts.push(`${RESOURCE_INFO[r.resource].name} ${away(r.distance)}`);
  if (site.defense_bonus > 0) parts.push(t('ui.map.settle.defence', { n: site.defense_bonus }));
  return { head: `${t('ui.map.settle.spotHead', { band: bandWord(site.band) })}${site.border_risk ? t('ui.map.settle.unconfirmed') : ''}`, rest: `${joinWords(parts)}.` };
}

/** The key numbers under the sentence, in plain words: what the land gives, then what is missing or risky. */
export interface QualityLine { id: 'land' | 'resources' | 'foreign' | 'unknown' | 'risk'; text: string }
export function qualityLines(site: SettlementSite): QualityLine[] {
  const lines: QualityLine[] = [];
  const land = yieldPhrase(site.potential_yields);
  lines.push({ id: 'land', text: land ? t('ui.map.settle.nearbyLand', { yields: land }) : t('ui.map.settle.noYields') });
  const more = nearestFirst(site).slice(NAMED_RESOURCES);
  if (more.length) lines.push({ id: 'resources', text: t('ui.map.settle.alsoNearby', { list: more.map((r) => `${RESOURCE_INFO[r.resource].name} ${away(r.distance)}`).join(', ') }) });
  if (site.foreign_tiles) lines.push({ id: 'foreign', text: t(site.foreign_tiles === 1 ? 'ui.map.settle.foreignOne' : 'ui.map.settle.foreignMany', { tiles: tiles(site.foreign_tiles) }) });
  if (site.unknown_tiles) lines.push({ id: 'unknown', text: t(site.unknown_tiles === 1 ? 'ui.map.settle.unknownOne' : 'ui.map.settle.unknownMany', { tiles: tiles(site.unknown_tiles) }) });
  if (site.border_risk) lines.push({ id: 'risk', text: t('ui.map.settle.borderRisk') });
  return lines;
}

export function bandTitle(site: Pick<SettlementSite, 'band' | 'quality'>): string {
  return t('ui.map.settle.bandTitle', { band: bandWord(site.band), range: bandRange(site.band), quality: site.quality });
}

/** The relative half: the top-three marker and how far this Settler is from the site. */
export function settleSummary(site: Pick<SettlementSite, 'rank' | 'travel_turns' | 'threats'> & { colonia?: boolean }): string {
  const turns = site.travel_turns;
  const kind = t(site.colonia ? 'ui.map.settle.coloniaSite' : 'ui.map.settle.spot');
  const mark = site.rank === 1 ? t('ui.map.settle.best', { kind }) : site.rank ? t('ui.map.settle.rankKind', { n: site.rank, kind }) : null;
  const parts: string[] = [];
  if (mark) parts.push(mark);
  if (turns === null) parts.push(t('ui.map.settle.noRoute').replace(/^./, (c) => c.toLowerCase()));
  else parts.push(turns === 0 ? t('ui.map.settle.settleNow') : t('ui.map.settle.turnsAway', { turns: counted(turns, t('ui.map.turns.one'), t('ui.map.turns.many'), t('ui.map.turns.few')) }));
  if (site.threats) parts.push(t('ui.map.settle.exposed'));
  const text = parts.join(' · ');
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** Why a tile cannot take a city; hidden-city spacing stays anonymous. */
export function blockerText(view: PlayerView, blocker: SiteBlocker): string {
  if (blocker === 'Unexplored') return t('ui.map.settle.unexplored');
  if (blocker === 'CityTooClose') return t('ui.map.settle.tooCloseUnknown');
  if (blocker === 'FailedBefore') return t('ui.map.settle.failedBefore');
  if ('Water' in blocker) return t('ui.map.settle.water');
  if ('Impassable' in blocker) return t('ui.map.settle.impassable', { terrain: TERRAIN_NAME[blocker.Impassable] ?? blocker.Impassable });
  if ('Wonder' in blocker) return t('ui.map.settle.wonder', { name: WONDER_INFO[blocker.Wonder].name });
  if ('Foreign' in blocker) return t('ui.map.settle.foreign', { who: empireIfMet(view, blocker.Foreign) });
  const { city, owner, distance } = blocker.TooClose;
  const who = owner === view.me ? '' : t('ui.map.settle.ofWho', { who: empireIfMet(view, owner) });
  return distance === 0 ? t('ui.map.settle.alreadyHere', { city, who }) : t('ui.map.settle.tooClose', { city, who, tiles: tiles(distance), gap: tiles(minCityGap(view.players.find((p) => p.id === view.me)?.faction ?? 'Athens') + 1) });
}

/** The core's English suitability breakdown label, in the player's language. Parsers keep the English prefixes. */
export function settleBreakdownLabel(label: string, faction?: string): string {
  if (getLanguage() === 'en') return label;
  if (label.startsWith('Land within')) {
    const formula = faction === 'Egypt' ? t('ui.map.settle.landEgypt', { n: RULES.egyptNileFoodPercent - 100 }) : faction === 'Inca' ? t('ui.map.settle.landInca') : t('ui.map.settle.landDefault');
    return t('ui.map.settle.landPart', { n: WORK_RADIUS, formula });
  }
  if (label.startsWith('Foreign borders:')) return t('ui.map.breakdown.foreign');
  const strategic = label.match(/^Known strategic deposits within 3: \+(\d+) × (\d+)$/);
  if (strategic) return t('ui.map.breakdown.strategic', { value: strategic[1], n: strategic[2] });
  if (label === 'Natural wonder within reach') return t('ui.map.breakdown.wonder');
  const travel = label.match(/^Travel: ×100 \/ \(100 \+ (\d+) × (\d+) turns\)$/);
  if (travel) return t('ui.map.breakdown.travel', { rate: travel[1], turns: travel[2] });
  const distance = label.match(/^Distance: ×100 \/ \(100 \+ 15 × (\d+) hexes beyond 6\)$/);
  if (distance) return t('ui.map.breakdown.distance', { hexes: distance[1] });
  const india = label.match(/^India local network: (\d+) linked cities, \+(\d+)% Food\/Production$/);
  if (india) return t('ui.map.breakdown.india', { linked: india[1], percent: india[2] });
  const corruption = label.match(/^Corruption: (\d+) hexes from the capital \(-(\d+)%\)$/);
  if (corruption) return t('ui.map.breakdown.corruption', { hexes: corruption[1], loss: corruption[2] });
  return label;
}

/** The tile card's founding reason, with the hidden-city signal kept anonymous. */
export function settleTileNote(view: PlayerView, pos: Hex): string | undefined {
  const blocker = siteBlocker(view, pos);
  if (!blocker || blocker === 'Unexplored' || (typeof blocker === 'object' && 'Water' in blocker)) return undefined;
  if (blocker === 'CityTooClose') return blockerText(view, blocker);
  return t('ui.map.settle.cannotSettle', { why: blockerText(view, blocker) });
}

/**
 * With no Settler on the map the lens still advises the whole explored map: a stand-in Settler waits in the
 * capital (or the first city), so travel is counted from there. It lives only in the copy of the view handed to
 * the site scorer (`scored`); it is never selected, ordered or drawn.
 */
export function withProxySettler(view: PlayerView): { view: PlayerView; unit: UnitView } | null {
  const own = view.cities.filter((c) => c.owner === view.me);
  const home = own.find((c) => c.is_capital) ?? own[0];
  if (!home) return null;
  const faction = view.players.find((player) => player.id === view.me)?.faction ?? 'Athens';
  const stats = unitStatsFor(faction, 'Settler');
  const unit = {
    id: Math.max(0, ...view.units.map((u) => u.id)) + 1, owner: view.me, kind: 'Settler', pos: home.pos, hp: 100,
    moves_left: stats.moves, max_moves: stats.moves, goto: null, fortify: 0, strength: stats.strength, ranged: stats.ranged,
    range: stats.range, military: stats.military, upgrade_cost: null,
  } as UnitView;
  return { view: { ...view, units: [...view.units, unit] }, unit };
}
