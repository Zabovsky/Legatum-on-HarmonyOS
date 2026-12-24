// Byzantium's Buy a city and the fall of Constantinople (core `buy_city`, rules 85): the words and
// numbers every surface shares (city panel, tile card, turn report, advisor).
// The core owns every rule and number; this file only reads `PlayerView.city_buys` and
// `byzantine_capitals` and says them in the player's terms.
import { isUnseated } from './capitalMark';
import { RULES } from './data';
import { freeGold } from './deals';
import { empireOfPlayer } from './empires';
import { t } from './l10n';
import type { Breakdown, CityBuyView, CityView, CapitalFallView, Order, PlayerView } from './types';

/** Core `buy_city` constants (exported with the rules). */
export const BUY_CITY = RULES.buyCity;
/** Percent added to future city prices per city Byzantium has already bought. */
export const PRIOR_PURCHASE_PERCENT: number = BUY_CITY.priorPurchasePercent;

type Seats = Pick<PlayerView, 'players'>;

/** Core reasons name players by seat ("You are at War with AI 2"): name them by their empire, as everywhere else. */
export function renameSeats(view: Seats, text: string): string {
  return [...view.players].sort((a, b) => b.name.length - a.name.length).reduce((out, p) => {
    const escaped = p.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return out.replace(new RegExp(`(^|[^\\w])${escaped}(?![\\w])`, 'g'), (_, before: string) => `${before}${empireOfPlayer(view, p.id)}`);
  }, text);
}

/** The viewer's own price for a city, as Byzantium (undefined for any other viewer or city). */
export function myCityBuy(view: Pick<PlayerView, 'me'> & Partial<Pick<PlayerView, 'city_buys'>>, city: number): CityBuyView | undefined {
  return view.city_buys?.find((b) => b.city === city && b.buyer === view.me);
}

/** What a Byzantium would pay for a city of someone else's, as public knowledge: the first Byzantium that can buy it now. */
export function publicCityBuy(view: Pick<PlayerView, 'me'> & Partial<Pick<PlayerView, 'city_buys'>>, city: number): CityBuyView | undefined {
  return view.city_buys?.find((b) => b.city === city && b.buyer !== view.me && !b.blocker);
}

/** The BuyCity order queued this turn, if any (one per turn). */
export const queuedBuy = (orders: readonly Order[]): Extract<Order, { type: 'BuyCity' }> | undefined =>
  orders.find((o): o is Extract<Order, { type: 'BuyCity' }> => o.type === 'BuyCity');

/** Queue a purchase for `city`, replacing any other queued purchase (core takes one per turn). */
export const withBuy = (orders: readonly Order[], city: number): Order[] =>
  [...orders.filter((o) => o.type !== 'BuyCity'), { type: 'BuyCity', city }];

/** Drop the queued purchase. */
export const withoutBuy = (orders: readonly Order[]): Order[] => orders.filter((o) => o.type !== 'BuyCity');

/** The price's lines worth reading: the base always, the others only when they add something. */
export function priceLines(b: Breakdown): [string, number][] {
  return b.parts.filter(([, v], i) => i === 0 || v !== 0).map(([label, v]) => [label.replace(/ x (\d)/, ' × $1').replace(/: x(\d)/, ': ×$1'), v]);
}

/** The fall of Constantinople, for a city that is a Byzantine capital. */
export function capitalFallOf(view: Partial<Pick<PlayerView, 'byzantine_capitals'>>, city: number): CapitalFallView | undefined {
  return (view.byzantine_capitals ?? []).find((fall) => fall.capital === city);
}

/** The public line on a Byzantine capital, from the viewer's side. */
export function capitalFallLine(view: Pick<PlayerView, 'me' | 'players' | 'cities'> & Partial<Pick<PlayerView, 'byzantine_capitals'>>, city: CityView | number): string | null {
  const fall = capitalFallOf(view, typeof city === 'number' ? city : city.id);
  if (!fall) return null;
  if (isUnseated(view)) return t('ui.city.buy.fallUnseated');
  return fall.player === view.me ? t('ui.city.buy.fallOwn') : t('ui.city.buy.fallOther');
}

/**
 * Why Byzantium can't buy a city now, as one line: at War it names the way out ("Make Peace with Sparta to buy it", the
 * War not repeated); every other core reason is said with the empires' names.
 */
export function buyBlocker(view: Pick<PlayerView, 'players' | 'me' | 'team'>, city: Pick<CityView, 'owner'>, buy: Pick<CityBuyView, 'blocker'>): string {
  const reason = renameSeats(view, buy.blocker ?? '');
  return /at War with/.test(reason) ? t('ui.city.buy.makePeace', { who: empireOfPlayer(view, city.owner) }) : reason.replace(/\.$/, '');
}

/** The tile card's lines about a city (each `key` becomes a `tile-<key>` test id): the fall of Constantinople and the price. */
export function cityBuyTileLines(view: PlayerView, city: CityView): { key: string; text: string; tone?: 'good' | 'bad'; icon?: string }[] {
  const out: { key: string; text: string; tone?: 'good' | 'bad'; icon?: string }[] = [];
  const fall = capitalFallLine(view, city);
  if (fall) out.push({ key: 'capital-fall', text: fall, icon: 'capital' });
  const mine = myCityBuy(view, city.id);
  if (mine) {
    // A capital is never for sale: its line is the fall above, not a price.
    if (!city.is_capital && !city.original_capital) {
      const why = mine.blocker ? buyBlocker(view, city, mine) : null;
      out.push({ key: 'city-buy', text: why
        ? t(/^Make Peace/.test(why) ? 'ui.city.buy.whyPlain' : 'ui.city.buy.whyNow', { why })
        : t('ui.city.buy.priceLine', { price: mine.price }), icon: 'yield-gold' });
    }
    return out;
  }
  const pub = publicCityBuy(view, city.id);
  if (pub) {
    const buyer = empireOfPlayer(view, pub.buyer);
    out.push({ key: 'city-buy', text: t(city.owner === view.me ? 'ui.city.buy.ownerLine' : 'ui.city.buy.otherLine', { buyer, price: pub.price }), icon: 'yield-gold' });
  }
  return out;
}

/**
 * What the buy button can do for the viewer now: buy `city` for its current price,
 * or the reason it can't (said once, in place). `free` is the Gold left after this turn's other orders.
 */
export function buyChoice(view: PlayerView, city: CityView, orders: readonly Order[]): { price: number; gold: number; free: number; reason: string | null; queued: boolean; never: boolean } | null {
  const buy = myCityBuy(view, city.id);
  if (!buy) return null;
  const mine = queuedBuy(orders);
  const queued = mine?.city === city.id;
  // A capital is never for sale: the panel says so in one quiet line, with no price or button.
  const never = city.is_capital || !!city.original_capital;
  const free = freeGold(view, withoutBuy(orders));
  let reason = buy.blocker ? buyBlocker(view, city, buy) : null;
  if (!reason && !queued) {
    if (mine) reason = t('ui.city.buy.alreadyBuying', { city: view.cities.find((c) => c.id === mine.city)?.name ?? t('ui.city.buy.anotherCity') });
    else if (free < buy.price) reason = t('ui.city.buy.costs', { price: buy.price, have: Math.max(0, free) });
  }
  return { price: buy.price, gold: buy.price, free, reason, queued, never };
}

/** Whether the selected city's purchase is the screen's primary action (the turn's call to action steps back). */
export const buyIsPrimary = (view: PlayerView, city: CityView, orders: readonly Order[]): boolean => {
  const c = buyChoice(view, city, orders);
  return !!c && !c.never && !c.reason && !c.queued;
};
