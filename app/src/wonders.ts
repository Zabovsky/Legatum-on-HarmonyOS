import type { CityView, Hex, PlayerView, Terrain, Wonder, Yields } from './types';
import { hexEq, tileIndex } from './hex';
import { t } from './l10n';
import { displayName } from './l10n/display';

export const WONDERS: Wonder[] = [
  'MountFuji', 'VictoriaFalls', 'GrandCanyon', 'GiantsCauseway',
  'Uluru', 'HaLongBay', 'IguazuFalls', 'GreatBarrierReef',
];

/** English wonder names the core puts in a city's yield breakdown. Parsers read these, never the catalog. */
export const ENGINE_WONDER_NAME: Record<Wonder, string> = {
  MountFuji: 'Mount Fuji', VictoriaFalls: 'Victoria Falls', GrandCanyon: 'Grand Canyon', GiantsCauseway: "Giant's Causeway",
  Uluru: 'Uluru', HaLongBay: 'Ha Long Bay', IguazuFalls: 'Iguazu Falls', GreatBarrierReef: 'Great Barrier Reef',
};

const WONDER_META: Record<Wonder, { slug: string; terrain: Terrain[]; yield: keyof Yields }> = {
  MountFuji: { slug: 'mount-fuji', terrain: ['Mountains'], yield: 'science' },
  VictoriaFalls: { slug: 'victoria-falls', terrain: ['Hills'], yield: 'food' },
  GrandCanyon: { slug: 'grand-canyon', terrain: ['Desert'], yield: 'science' },
  GiantsCauseway: { slug: 'giants-causeway', terrain: ['Hills'], yield: 'production' },
  Uluru: { slug: 'uluru', terrain: ['Desert'], yield: 'gold' },
  HaLongBay: { slug: 'ha-long-bay', terrain: ['Hills'], yield: 'food' },
  IguazuFalls: { slug: 'iguazu-falls', terrain: ['Forest'], yield: 'food' },
  GreatBarrierReef: { slug: 'great-barrier-reef', terrain: ['Coast'], yield: 'science' },
};

export const WONDER_INFO: Record<Wonder, { name: string; slug: string; terrain: Terrain[]; yield: keyof Yields }> = Object.fromEntries(
  WONDERS.map((w) => {
    const info = { ...WONDER_META[w], name: ENGINE_WONDER_NAME[w] };
    Object.defineProperty(info, 'name', { enumerable: true, configurable: true, get: () => displayName('wonder', w) });
    return [w, info];
  }),
) as Record<Wonder, { name: string; slug: string; terrain: Terrain[]; yield: keyof Yields }>;

/** The discovery reward; a no-Gold empire takes a Gold reward as the 50 Science (rules 139). */
export function wonderReward(wonder: Wonder, noGold = false): { gold: number; science: number } {
  return noGold || ['MountFuji', 'GrandCanyon', 'HaLongBay', 'GreatBarrierReef'].includes(wonder)
    ? { gold: 0, science: 50 } : { gold: 80, science: 0 };
}

/** Public assets keep this URL usable by the app and Playwright's Node fixtures. Map draws 512 px; tiny UI thumbnails pass 128. */
export function wonderArt(wonder: Wonder, style: 'a' | 'b', size: 128 | 512 = 512): string {
  const { slug } = WONDER_INFO[wonder];
  return `/wonders/${slug}-${style}-${style === 'a' ? '512' : size}.png`;
}

export const WONDER_PERCENT = 25;

/** "Science": the one yield a wonder boosts. */
export const wonderYieldWord = (wonder: Wonder): string => t(`ui.map.yield.${WONDER_INFO[wonder].yield}`);

/** The map badge's text: the bonus in yield icons ("+25%" then the yield's icon). */
export const wonderBadgeText = (): string => `+${WONDER_PERCENT}%`;

/** Plain words: what owning the tile does, in two parts so a screen can set the amount in bold with its icon. */
export const wonderBonusParts = (wonder: Wonder): { lead: string; amount: string } =>
  ({ lead: t('ui.map.wonder.owns'), amount: t('ui.map.wonder.amount', { n: WONDER_PERCENT, yield: wonderYieldWord(wonder) }) });
export const wonderBonusSentence = (wonder: Wonder): string => { const p = wonderBonusParts(wonder); return `${p.lead}${p.amount}.`; };

/** "50 Science" or "80 Gold": the one-time discovery reward. */
export function wonderRewardText(wonder: Wonder, noGold = false): string {
  const r = wonderReward(wonder, noGold);
  return t('ui.map.wonder.reward', { n: r.gold || r.science, yield: t(`ui.map.yield.${r.gold ? 'gold' : 'science'}`) });
}

/** The discovery line: the reward while it is still open, a plain note once it has been paid. */
export function wonderDiscoveryLine(wonder: Wonder, found: boolean, noGold = false, watching = false): string {
  return found
    ? t('ui.map.wonder.paid')
    : watching ? t('ui.map.wonder.firstWatch', { reward: wonderRewardText(wonder) })
    : t('ui.map.wonder.earnFirst', { reward: wonderRewardText(wonder, noGold) });
}

/** The label the core puts on a city's yield breakdown for a wonder ("Grand Canyon (+25%)"), or null. */
export function wonderOfLabel(label: string): Wonder | null {
  const hit = WONDERS.find((w) => label === tCore(w));
  return hit ?? null;
}
const tCore = (w: Wonder) => `${ENGINE_WONDER_NAME[w]} (+${WONDER_PERCENT}%)`;

/** A breakdown row's label, "Grand Canyon +25%". */
export const wonderLineLabel = (wonder: Wonder): string => t('ui.map.wonder.line', { name: WONDER_INFO[wonder].name, n: WONDER_PERCENT });

export interface OwnedWonder { wonder: Wonder; hex: Hex; /** What the city gains per turn, from its own breakdown; null when its detail is not visible. */ amount: number | null }

/** The wonders inside a city's territory, with what each adds to it per turn (from the city's own breakdown). */
export function cityWonders(view: Pick<PlayerView, 'tiles' | 'width' | 'height'>, city: Pick<CityView, 'detail'>): OwnedWonder[] {
  const detail = city.detail;
  if (!detail) return [];
  const out: OwnedWonder[] = [];
  for (const hex of detail.territory) {
    const wonder = view.tiles[tileIndex(hex, view.width, view.height)]?.wonder;
    if (!wonder) continue;
    const row = detail.yields.sources.find((s) => wonderOfLabel(s.label) === wonder);
    out.push({ wonder, hex, amount: row ? row.yields[WONDER_INFO[wonder].yield] : null });
  }
  return out;
}

/** The city whose territory holds a wonder tile, among the cities the viewer can see into (their own). */
export function holdingCity(view: Pick<PlayerView, 'cities'>, hex: Hex): CityView | null {
  return view.cities.find((c) => c.detail?.territory.some((h) => hexEq(h, hex))) ?? null;
}

/** The wonder art's alpha: strong in the default view, quieter under every lens (the lens reads first), and a little quieter with the Yields overlay on so its icons read over the painting. */
export function wonderArtAlpha(visible: boolean, lens: string | undefined, yieldsOn = false): number {
  const base = visible ? 0.95 : 0.68;
  return lens && lens !== 'default' ? base * 0.55 : yieldsOn ? base * 0.8 : base;
}
