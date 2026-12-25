// World Age cards as the celebration screens, the advisor and the rival banner word them. A card is a price: an empire
// pays it with an order and keeps the card's VP for good. Everything here reads the public view and the viewer's own
// progress; the prices and the rule text come from the engine, and this file adds no rule.
import { activeAgePayment } from '../ageCards';
import { ageName } from '../data';
import { t } from '../l10n';
import { counted } from '../plural';
import { resourceName } from '../resources';
import type { AgeCardKind, AgePrice, ObjectiveProgress, ObjectiveView, PlayerId, PlayerView } from '../types';

const lowerFirst = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);
const upperFirst = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const sentence = (s: string) => (/[.!?]$/.test(s) ? s : `${s}.`);
/** A localized counted noun: "3 units" / "3 юнита" (`ageCard.unit*`). */
const countedKey = (n: number, one: string, many: string, few: string) => counted(n, t(one), t(many), t(few));

/** A price in a few words, as a table cell or a button would say it: "450 Gold", "All your Iron for 30 turns". */
export function priceLabel(price: AgePrice): string {
  switch (price.price) {
    case 'Gold': return t('moments.ageCard.price.gold', { n: price.amount });
    case 'Food': return t('moments.ageCard.price.food', { n: price.amount });
    case 'Science': return t('moments.ageCard.price.science', { n: price.amount });
    case 'Veterans': return t('moments.ageCard.price.veterans', { units: countedKey(price.units, 'moments.ageCard.unitOne', 'moments.ageCard.unitMany', 'moments.ageCard.unitFew'), level: countedKey(price.level, 'moments.ageCard.promoOne', 'moments.ageCard.promoMany', 'moments.ageCard.promoFew') });
    case 'Supply': return t(price.resources.length === 1 ? 'moments.ageCard.price.supplyOne' : 'moments.ageCard.price.supplyAll',
      { res: price.resources.length === 1 ? resourceName(price.resources[0]!) : '', turns: countedKey(price.turns, 'moments.ageCard.turnOne', 'moments.ageCard.turnMany', 'moments.ageCard.turnFew') });
    case 'People': return price.cities === 1 ? t('moments.ageCard.price.peopleOne') : t('moments.ageCard.price.peopleMany', { n: price.cities });
    case 'Captures': return countedKey(price.cities, 'moments.ageCard.captureOne', 'moments.ageCard.captureMany', 'moments.ageCard.captureFew');
  }
}

/** The card's name from the rule text an event or the view carries: "Tribute: pay 320 Gold" is the Tribute. */
export const cardTitle = (text: string): string => (text.split(':')[0] ?? '').trim();
/** The card's rule as one sentence, without its name: "Pay 320 Gold." */
export const cardRule = (text: string): string => (text.includes(':') ? sentence(upperFirst(text.slice(text.indexOf(':') + 1).trim())) : sentence(text));
/** A card's name with its article, for a sentence: "the Tribute", "the Emigration", "Humble the mighty". */
export const theCard = (name: string): string => (/^(Humble the mighty|Breach)$/i.test(name) ? name : `the ${name}`);
/** Cards that score by themselves at turn end (captures); every other card is paid with an order. */
export const scoresByItself = (kind: AgeCardKind | undefined): boolean => kind === 'Breach' || kind === 'HumbleTheMighty';

/**
 * The engine's `how` ("Paid 320 Gold", "Gave up all its Iron for 30 turns") as a sentence about the viewer
 * ("You paid 320 Gold.") or about a named empire ("Rome gave up all its Iron for 30 turns.").
 */
export function howSentence(how: string | undefined, who: string | null): string {
  const text = (how ?? '').trim();
  if (!text) return who === null ? t('moments.ageCard.how.scoredYou') : t('moments.ageCard.how.scoredWho', { who: upperFirst(who) });
  if (who === null) {
    const yours = text.replace(/\bits\b/g, 'your');
    // "12 people left your largest city" already has its subject.
    return sentence(/^\d/.test(yours) ? yours : `You ${lowerFirst(yours)}`);
  }
  return sentence(/^\d/.test(text) ? text : `${upperFirst(who)} ${lowerFirst(text)}`);
}

/** One begun Age's card as the viewer stands with it. */
export interface AgeCardState {
  /** The Age, 1-based as the engine numbers it. */
  era: number;
  /** "Medieval Age". */
  age: string;
  /** "Tribute". */
  name: string;
  kind: AgeCardKind | undefined;
  vp: number;
  /** "Pay 450 Gold." */
  rule: string;
  price: AgePrice | null;
  /** What it will cost once the next Age begins, when that is dearer. */
  nextPrice: AgePrice | null;
  /** The turn the viewer scored it; null while it is unpaid. */
  paidTurn: number | null;
  /** Science or Food already committed to an active payment. */
  paidAmount: number | null;
  /** Payable now (a paid card), or met and scoring at turn end (a capture card). */
  ready: boolean;
  /** Why the viewer cannot pay now, in the engine's words. */
  blocker: string | null;
  progress: ObjectiveProgress | null;
}

/** Every Age that has begun, oldest first, with its one card. An Age not begun yet has no price and is left out. */
export function ageCards(view: PlayerView, of: PlayerId = view.me): AgeCardState[] {
  const player = view.players.find((p) => p.id === of);
  return (view.eras ?? []).flatMap((era): AgeCardState[] => {
    const o: ObjectiveView | undefined = era.objectives[0];
    if (!o) return [];
    const progress = of === view.me ? (view.objective_progress ?? []).find((p) => p.era === era.era && p.slot === o.slot) ?? null : null;
    const scored = era.scored_by.find((s) => s.player === of);
    // An Age has begun once an empire has entered its era (the first one in begins it).
    const begun = era.entered_by.length > 0 || !!progress?.entered;
    if (!begun) return [];
    const paying = activeAgePayment(player, era.era);
    return [{ era: era.era, age: ageName(era.name), name: o.name ?? cardTitle(o.text), kind: o.objective?.kind, vp: o.vp ?? 1, rule: paying?.rule ?? cardRule(o.text),
      price: paying?.price ?? o.price ?? null, nextPrice: paying ? null : o.next_price ?? null, paidAmount: paying?.paid ?? null,
      paidTurn: scored ? scored.turn : progress?.era_scored ? 0 : null,
      ready: !scored && !paying && !!progress?.ready, blocker: progress?.blocker ?? null, progress }];
  }).sort((a, b) => a.era - b.era);
}

/** The viewer's unpaid cards, the one to go for first: a card ready now, else the one closest to its price, else the oldest. */
export function unpaidCards(view: PlayerView): AgeCardState[] {
  const closeness = (c: AgeCardState): number => {
    if (c.ready) return 2;
    if (c.price?.price === 'Gold') return Math.min(1, Math.max(0, view.economy.gold) / Math.max(1, c.price.amount));
    if (c.progress && c.progress.target > 0) return Math.min(1, c.progress.current / c.progress.target) * 0.9;
    return 0;
  };
  return ageCards(view).filter((c) => c.paidTurn === null).sort((a, b) => closeness(b) - closeness(a) || a.era - b.era);
}

/** Where the viewer stands with an unpaid card, in one short line: "Ready to pay", "You have 468 of 600 Gold". */
export function cardStatus(view: PlayerView, c: AgeCardState): string {
  if (c.paidTurn !== null) return c.paidTurn > 0 ? t('moments.ageCard.status.paidTurn', { n: c.paidTurn }) : t('moments.ageCard.status.paid');
  if (c.paidAmount !== null && c.price) return t('moments.ageCard.status.partial', { paid: c.paidAmount, label: priceLabel(c.price) });
  if (scoresByItself(c.kind)) {
    const p = c.progress;
    if (c.ready) return t('moments.ageCard.status.met');
    return p && p.target > 1 ? t('moments.ageCard.status.captures', { a: Math.min(p.current, p.target), b: p.target }) : t('moments.ageCard.status.notCaptured');
  }
  if (c.price?.price === 'Food' && c.progress && c.progress.current > 0) return t('moments.ageCard.status.food', { a: c.progress.current, b: c.price.amount });
  if (c.ready) return t('moments.ageCard.status.ready');
  if (c.price?.price === 'Gold') return t('moments.ageCard.status.gold', { have: Math.max(0, view.economy.gold), need: c.price.amount });
  if (c.blocker) return sentence(c.blocker).replace(/\.$/, '');
  return t('moments.ageCard.status.notReady');
}

/** Gold still missing for a Tribute, or null when the card is not a Gold price or is affordable. */
export function goldShort(view: PlayerView, c: AgeCardState): number | null {
  if (c.price?.price !== 'Gold') return null;
  const short = c.price.amount - Math.max(0, view.economy.gold);
  return short > 0 ? short : null;
}
