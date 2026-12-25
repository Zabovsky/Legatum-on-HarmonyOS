// Deals (core rules 61, `GameSetup::deals`): Gold in Peace, Alliance and Open Borders offers,
// Gold gifts to any met empire not at War, and Open Borders. Pure helpers for the diplomacy
// panel and the report; nothing here works out a rule the core does not state.
import { isNoGoldPlayer } from './data';
import { empireMembers } from './empires';
import { STRATEGIC_RESOURCES } from './resources';
import { goldAfterPurchases } from './ui/productionPurchases';
import { diploVerb, treatyNounWord } from './diploL10n';
import { t } from './l10n';
import type { ActiveGptDeal, ActiveResourceDeal, GameAction, Order, PeaceProposal, PlayerId, PlayerView, Resource, ResourceTerm, TeamId, TreatyKind } from './types';
import { formatNumber } from './l10n/numbers';


/** Core `diplomacy::MAX_DEAL_GOLD`: an offer carries at most this much Gold either way. */
export const MAX_DEAL_GOLD = 999;
/** Core `diplomacy::MAX_DEAL_GPT`: an offer carries at most this much Gold/turn either way. */
export const MAX_DEAL_GPT = 999;
/** Core `diplomacy::MAX_DEAL_RESOURCE`: an offer leases at most this many units of a resource either way. */
export const MAX_DEAL_RESOURCE = 99;
/** Core `data::GPT_DEAL_TURNS`: active GPT deals last 30 turns. */
export const GPT_DEAL_TURNS = 30;
/** When a gift arrives, in one wording for the panel and the Guide (plain-language review of PR 184). */
export const GIFT_ARRIVES = 'It arrives next turn, after this turn’s purchases.';
/** The same sentence in the player's language, for the diplomacy panel and gifts. */
export const giftArrivesText = (): string => t('ui.diplo.giftArrives');

/** The stepper's step for lump-sum Gold. */
export const DEAL_GOLD_STEP = 10;
/** The stepper's step for Gold per turn. */
export const DEAL_GPT_STEP = 5;

/** Deals are on in this game (`DiplomacyView.deals`); old saves and simulations have them off. */
export const dealsOn = (view: Pick<PlayerView, 'diplomacy'>): boolean => view.diplomacy?.deals === true;

/** Whether the viewer's team and `team` have Open Borders (`DiplomacyView.open_borders`, lower id first). */
export function bordersOpen(view: Pick<PlayerView, 'diplomacy' | 'team'>, team: TeamId): boolean {
  const [a, b] = view.team < team ? [view.team, team] : [team, view.team];
  return (view.diplomacy?.open_borders ?? []).some(([x, y]) => x === a && y === b);
}

/** Active GPT deals between the viewer's team and `team`. */
export function activeGptDealsWith(view: Pick<PlayerView, 'diplomacy' | 'players' | 'team'>, team: TeamId): ActiveGptDeal[] {
  const teamOf = (id: PlayerId) => view.players.find((p) => p.id === id)?.team;
  return (view.diplomacy?.gpt_deals ?? []).filter((d) => {
    const tf = teamOf(d.from), tt = teamOf(d.to);
    return (tf === view.team && tt === team) || (tf === team && tt === view.team);
  });
}

/** Whole Gold, inside the core's limit. */
export const clampDealGold = (n: number): number =>
  Number.isFinite(n) ? Math.max(-MAX_DEAL_GOLD, Math.min(MAX_DEAL_GOLD, Math.trunc(n))) : 0;

/** Whole Gold/turn, inside the core's limit. */
export const clampDealGpt = (n: number): number =>
  Number.isFinite(n) ? Math.max(-MAX_DEAL_GPT, Math.min(MAX_DEAL_GPT, Math.trunc(n))) : 0;

/** Whole strategic resource lease units, inside the core's limit. */
export const clampDealResource = (n: number): number =>
  Number.isFinite(n) ? Math.max(-MAX_DEAL_RESOURCE, Math.min(MAX_DEAL_RESOURCE, Math.trunc(n))) : 0;

/** The order with its deal Gold, Gold/turn, and resource leases: each omitted when 0/empty, as core serializes it. */
export function withDealTerms(order: Order, gold: number, goldPerTurn = 0, resources: readonly ResourceTerm[] = []): Order {
  if (order.type !== 'ProposeTreaty') return order;
  const { gold: _old, gold_per_turn: _oldGpt, resources: _oldRes, ...rest } = order;
  const g = clampDealGold(gold);
  const gpt = clampDealGpt(goldPerTurn);
  const res = resources
    .map((t) => ({ resource: t.resource, amount: clampDealResource(t.amount) }))
    .filter((t) => t.amount !== 0);
  return {
    ...rest,
    ...(g !== 0 ? { gold: g } : {}),
    ...(gpt !== 0 ? { gold_per_turn: gpt } : {}),
    ...(res.length > 0 ? { resources: res } : {}),
  };
}

/** The treaty as a noun in a sentence: "Peace", "an Alliance", "Open Borders", "a Trade deal". */
export const treatyNoun = (kind: TreatyKind | null | undefined): string => treatyNounWord(kind);

/**
 * Gold already promised by queued orders: gifts, a Tribute (an Age card paid in Gold), offers we pay
 * for (`gold > 0`), and accepting an offer that asks us for Gold. Every Gold forecast takes it off the treasury (UI review of PR 184).
 */
export function promisedGold(view: Pick<PlayerView, 'team' | 'diplomacy'> & Partial<Pick<PlayerView, 'me' | 'city_buys' | 'eras'>>, orders: Order[]): number {
  return orders.reduce((n, o) => {
    if (o.type === 'GiveGold') return n + o.amount;
    if (isAgePayment(o)) {
      const price = view.eras?.find((e) => e.era === o.action.era)?.objectives[0]?.price;
      return n + (price?.price === 'Gold' ? price.amount : 0);
    }
    // Byzantium's city purchase: its price leaves the treasury when the turn ends.
    if (o.type === 'BuyCity') return n + (view.city_buys?.find((b) => b.city === o.city && b.buyer === view.me)?.price ?? 0);
    if (o.type === 'ProposeTreaty') return n + Math.max(0, o.gold ?? 0);
    if (o.type === 'RespondToProposal' && o.accept) {
      const p = view.diplomacy?.proposals?.find((x) => x.id === o.proposal);
      return n + (p ? Math.max(0, -goldForViewer(view, p)) : 0);
    }
    return n;
  }, 0);
}

/** An order to pay an Age card. */
const isAgePayment = (o: Order): o is Extract<Order, { type: 'Action' }> & { action: Extract<GameAction, { action: 'PayAgeCard' }> } =>
  o.type === 'Action' && o.action.action === 'PayAgeCard';

/** Gold/turn already promised by queued orders (outgoing GPT offers or accepting incoming GPT demands). */
export function promisedGpt(view: Pick<PlayerView, 'team' | 'diplomacy'>, orders: Order[]): number {
  return orders.reduce((n, o) => {
    if (o.type === 'ProposeTreaty') return n + Math.max(0, o.gold_per_turn ?? 0);
    if (o.type === 'RespondToProposal' && o.accept) {
      const p = view.diplomacy?.proposals?.find((x) => x.id === o.proposal);
      return n + (p ? Math.max(0, -gptForViewer(view, p)) : 0);
    }
    return n;
  }, 0);
}

/** The Gold the viewer has free: what this turn's purchases leave, less the Gold queued orders already promise. */
export function freeGold(view: PlayerView, orders: Order[]): number {
  return goldAfterPurchases(view, orders) - promisedGold(view, orders);
}

/** Positive net Gold/turn available for new GPT commitments. */
export function freeGpt(view: PlayerView, orders: Order[]): number {
  return Math.max(0, view.economy.gold_per_turn.total - promisedGpt(view, orders));
}

/** Thousands grouped, as every Gold figure reads ("1,200 Gold"). */
const n = (x: number) => formatNumber(x);

export type DealForecast = { tone: 'cost' | 'gain'; text: string; error?: string };

/**
 * The forecast under the Gold field of an offer we are making (pillar 5): who pays, when, and the
 * treasury it comes from. `gold` is from the proposer's side: positive we pay, negative we ask.
 */
export function offerGoldForecast(view: PlayerView, gold: number, orders: Order[]): DealForecast | null {
  const g = clampDealGold(gold);
  if (g === 0) return null;
  const have = freeGold(view, orders);
  if (g > 0) return {
    tone: 'cost', text: t('ui.diplo.deals.payGold', { n: n(g) }),
    ...(g > have ? { error: t('ui.diplo.deals.goldHave', { n: n(Math.max(0, have)) }) } : {}),
  };
  return { tone: 'gain', text: t('ui.diplo.deals.theyPayGold', { n: n(-g) }) };
}

/**
 * The forecast under the Gold/turn field of an offer we are making: who pays, for 30 turns,
 * and whether it fits inside our positive net Gold/turn solvency cap. Over it, only the error says what we can spare.
 */
export function offerGptForecast(view: PlayerView, goldPerTurn: number, orders: Order[]): DealForecast | null {
  const gpt = clampDealGpt(goldPerTurn);
  if (gpt === 0) return null;
  const cap = freeGpt(view, orders);
  const spare = t('ui.diplo.deals.gptSpare', { n: cap });
  if (gpt > 0) return {
    tone: 'cost', text: `${t('ui.diplo.deals.payGpt', { gpt, turns: GPT_DEAL_TURNS, total: n(gpt * GPT_DEAL_TURNS) })}${gpt > cap ? '' : ` ${spare}`}`,
    ...(gpt > cap
      ? {
          error: cap === 0
            ? t('ui.diplo.deals.noSpareGpt')
            : t('ui.diplo.deals.gptOver', { n: cap }),
        }
      : {}),
  };
  return { tone: 'gain', text: t('ui.diplo.deals.theyPayGpt', { gpt: -gpt, turns: GPT_DEAL_TURNS, total: n(-gpt * GPT_DEAL_TURNS) }) };
}

/** Active strategic resource leases between the viewer's team and `team`. */
export function activeResourceDealsWith(view: Pick<PlayerView, 'diplomacy' | 'players' | 'team'>, team: TeamId): ActiveResourceDeal[] {
  const teamOf = (id: PlayerId) => view.players.find((p) => p.id === id)?.team;
  return (view.diplomacy?.resource_deals ?? []).filter((d) => {
    const tf = teamOf(d.from), tt = teamOf(d.to);
    return (tf === view.team && tt === team) || (tf === team && tt === view.team);
  });
}

/** Units of `resource` already promised to supply by queued orders (outgoing offers or accepting incoming requests). */
export function promisedResources(view: Pick<PlayerView, 'team' | 'diplomacy'>, orders: readonly Order[], resource: Resource): number {
  return orders.reduce((n, o) => {
    if (o.type === 'ProposeTreaty') {
      const term = (o.resources ?? []).find((t) => t.resource === resource);
      return n + Math.max(0, term?.amount ?? 0);
    }
    if (o.type === 'RespondToProposal' && o.accept) {
      const p = view.diplomacy?.proposals?.find((x) => x.id === o.proposal);
      if (!p) return n;
      const term = resourcesForViewer(view, p).find((t) => t.resource === resource);
      return n + Math.max(0, -(term?.amount ?? 0));
    }
    return n;
  }, 0);
}

/** Units of `resource` already pledged in open outgoing proposals sent by the viewer (core `available_resource_for_new_deal`). */
export function pendingOutgoingResources(view: Pick<PlayerView, 'me' | 'diplomacy'>, resource: Resource): number {
  return (view.diplomacy?.proposals ?? []).reduce((n, p) => {
    if (p.proposer !== view.me) return n;
    const term = (p.resources ?? []).find((t) => t.resource === resource);
    return n + Math.max(0, term?.amount ?? 0);
  }, 0);
}

/** Publicly visible exportable spare supply of `resource` for `playerId`, or undefined if not mutually revealed. */
export function spareSupplyOf(view: Pick<PlayerView, 'diplomacy'>, playerId: PlayerId | undefined, resource: Resource): number | undefined {
  if (playerId === undefined) return undefined;
  return view.diplomacy?.spare_supply?.[playerId]?.[resource];
}

/** Free exportable units of `resource` the viewer can still lease out this turn after open proposals and queued orders. */
export function freeExportableResource(view: Pick<PlayerView, 'me' | 'team' | 'diplomacy'>, orders: readonly Order[], resource: Resource): number {
  const spare = spareSupplyOf(view, view.me, resource) ?? 0;
  return Math.max(0, spare - pendingOutgoingResources(view, resource) - promisedResources(view, orders, resource));
}

/**
 * Living members of `team` that individually satisfy core's single-recipient rule for `terms`:
 * the same living member has revealed every resource in `terms` and holds enough public spare
 * supply to cover every requested resource (`amount < 0`).
 */
export function eligibleTeamRecipients(
  view: Pick<PlayerView, 'players' | 'diplomacy'>,
  team: TeamId,
  terms: readonly ResourceTerm[] = [],
): PlayerView['players'][number][] {
  const active = terms.filter((t) => t.amount !== 0);
  return view.players.filter((p) => {
    if (p.team !== team || !p.alive) return false;
    return active.every((t) => {
      const spare = spareSupplyOf(view, p.id, t.resource);
      if (spare === undefined) return false;
      return t.amount < 0 ? spare >= -t.amount : true;
    });
  });
}

/**
 * Exportable spare units of `resource` available from `team`: the highest public spare held by any
 * living member of `team` that is also eligible for `existingTerms` (matching core's single-recipient rule).
 */
export function theirExportableResource(
  view: Pick<PlayerView, 'players' | 'diplomacy'>,
  team: TeamId,
  resource: Resource,
  existingTerms: readonly ResourceTerm[] = [],
): number {
  const candidates = eligibleTeamRecipients(view, team, existingTerms);
  let best = 0;
  for (const p of candidates) {
    const sp = spareSupplyOf(view, p.id, resource);
    if (sp !== undefined && sp > best) best = sp;
  }
  return best;
}

/**
 * Strategic resources mutually revealed with at least one living member of `team` that is also
 * eligible for `existingTerms` (in canonical era order).
 */
export function mutuallyRevealedResources(
  view: Pick<PlayerView, 'players' | 'diplomacy'>,
  team: TeamId,
  existingTerms: readonly ResourceTerm[] = [],
): Resource[] {
  const candidates = eligibleTeamRecipients(view, team, existingTerms);
  if (candidates.length === 0) return [];
  return STRATEGIC_RESOURCES.filter((r) => candidates.some((p) => spareSupplyOf(view, p.id, r) !== undefined));
}

/**
 * Forecasts for each strategic resource lease in an offer we are making: who supplies it, for 30 turns,
 * and whether both sides (including a single living recipient on `team` for bundles) have enough spare supply.
 */
export function offerResourcesForecast(
  view: Pick<PlayerView, 'me' | 'team' | 'players' | 'diplomacy'>,
  team: TeamId,
  resources: readonly ResourceTerm[],
  orders: readonly Order[],
): DealForecast[] {
  const out: DealForecast[] = [];
  const active: ResourceTerm[] = [];
  for (const raw of resources) {
    const amount = clampDealResource(raw.amount);
    if (amount === 0) continue;
    active.push({ resource: raw.resource, amount });
    if (amount > 0) {
      const cap = freeExportableResource(view, orders, raw.resource);
      const pending = pendingOutgoingResources(view, raw.resource);
      out.push({
        tone: 'cost',
        text: t('ui.diplo.deals.supply', { amount, resource: raw.resource, turns: RESOURCE_DEAL_TURNS, cap }),
        ...(amount > cap
          ? {
              error: cap === 0
                ? (pending > 0
                    ? t('ui.diplo.deals.sparePledged', { resource: raw.resource })
                    : t('ui.diplo.deals.noSpare', { resource: raw.resource }))
                : t('ui.diplo.deals.spareCap', { cap, resource: raw.resource }),
            }
          : {}),
      });
    } else {
      const want = -amount;
      const theirCap = theirExportableResource(view, team, raw.resource);
      out.push({
        tone: 'gain',
        text: t('ui.diplo.deals.theySupply', { want, resource: raw.resource, turns: RESOURCE_DEAL_TURNS }),
        ...(want > theirCap
          ? {
              error: theirCap === 0
                ? t('ui.diplo.deals.theyNoSpare', { resource: raw.resource })
                : t('ui.diplo.deals.theySpareCap', { cap: theirCap, resource: raw.resource }),
            }
          : {}),
      });
    }
  }
  if (active.length > 0 && !out.some((f) => f.error) && eligibleTeamRecipients(view, team, active).length === 0) {
    out.push({
      tone: 'cost',
      text: t('ui.diplo.deals.oneEmpire'),
      error: t('ui.diplo.deals.oneEmpire'),
    });
  }
  return out;
}

/** An offer's Gold from the viewer's side: positive the viewer receives it, negative the viewer pays. 0 when none. */
export function goldForViewer(view: Pick<PlayerView, 'team'>, p: Pick<PeaceProposal, 'gold' | 'from'>): number {
  const g = p.gold ?? 0;
  return p.from === view.team ? -g : g;
}

/** Core `data::RESOURCE_DEAL_TURNS`: active strategic resource supply leases last 30 turns. */
export const RESOURCE_DEAL_TURNS = 30;

/** An offer's Gold/turn from the viewer's side: positive the viewer receives it, negative the viewer pays. 0 when none. */
export function gptForViewer(view: Pick<PlayerView, 'team'>, p: Pick<PeaceProposal, 'gold_per_turn' | 'from'>): number {
  const g = p.gold_per_turn ?? 0;
  return p.from === view.team ? -g : g;
}

/** An offer's strategic resource leases from the viewer's side: positive = viewer receives, negative = viewer supplies. */
export function resourcesForViewer(
  view: Pick<PlayerView, 'team'>,
  p: Pick<PeaceProposal, 'resources' | 'from'>,
): { resource: string; amount: number }[] {
  const sign = p.from === view.team ? -1 : 1;
  return (p.resources ?? []).filter((t) => t.amount !== 0).map((t) => ({ resource: t.resource, amount: t.amount * sign }));
}

/** Format non-zero lump-sum Gold, GPT, and/or strategic resource lease terms as a short phrase. */
function formatTerms(lump: number, gpt: number, resources: { resource: string; amount: number }[] = []): string {
  const parts: string[] = [];
  if (lump > 0) parts.push(t('ui.diplo.deals.goldPart', { n: lump }));
  if (gpt > 0) parts.push(t('ui.diplo.deals.gptPart', { gpt, turns: GPT_DEAL_TURNS }));
  for (const r of resources) {
    if (r.amount > 0) parts.push(t('ui.diplo.deals.resPart', { amount: r.amount, resource: r.resource, turns: RESOURCE_DEAL_TURNS }));
  }
  return parts.join(t('ui.diplo.deals.joinAnd'));
}

/**
 * An incoming offer's headline with its Gold, GPT, and/or resource leases: "Sparta offers Peace and 40 Gold.",
 * "Sparta asks 10 Gold a turn for 30 turns for Peace.", or "Sparta offers 1 Iron for 30 turns for 5 Gold a turn for 30 turns".
 */
export function incomingOfferHeadline(empire: string, p: Pick<PeaceProposal, 'gold' | 'gold_per_turn' | 'resources' | 'kind'>): string {
  const g = p.gold ?? 0, gpt = p.gold_per_turn ?? 0, what = treatyNoun(p.kind);
  const res = p.resources ?? [];
  const offers = formatTerms(Math.max(0, g), Math.max(0, gpt), res.filter((r) => r.amount > 0));
  const asks = formatTerms(Math.max(0, -g), Math.max(0, -gpt), res.filter((r) => r.amount < 0).map((r) => ({ resource: r.resource, amount: -r.amount })));
  const offer = diploVerb(empire, 'offer', t('ui.diplo.deals.offerVerb'), t('ui.diplo.deals.offerVerbPl'));
  const ask = diploVerb(empire, 'ask', t('ui.diplo.deals.askVerb'), t('ui.diplo.deals.askVerbPl'));
  if (p.kind === 'Trade') {
    if (offers && asks) return t('ui.diplo.deals.offerFor', { empire, verb: offer, offers, asks });
    if (offers) return t('ui.diplo.deals.offerBare', { empire, verb: offer, offers });
    if (asks) return t('ui.diplo.deals.askBare', { empire, verb: ask, asks });
    return t('ui.diplo.deals.offerWhat', { empire, verb: offer, what });
  }
  if (offers && asks) return t('ui.diplo.deals.offerWhatAndFor', { empire, verb: offer, what, offers, asks });
  if (offers) return t('ui.diplo.deals.offerWhatAnd', { empire, verb: offer, what, offers });
  if (asks) return t('ui.diplo.deals.askForWhat', { empire, verb: ask, asks, what });
  return t('ui.diplo.deals.offerWhat', { empire, verb: offer, what });
}

/** A sent offer's Gold/GPT/resource line ("You pay 40 Gold if they accept."), or null without extra terms. */
export function sentOfferGold(p: Pick<PeaceProposal, 'gold' | 'gold_per_turn' | 'resources'>): string | null {
  const g = p.gold ?? 0, gpt = p.gold_per_turn ?? 0;
  const res = p.resources ?? [];
  const pays = formatTerms(Math.max(0, g), Math.max(0, gpt), res.filter((r) => r.amount > 0));
  const asks = formatTerms(Math.max(0, -g), Math.max(0, -gpt), res.filter((r) => r.amount < 0).map((r) => ({ resource: r.resource, amount: -r.amount })));
  if (pays && asks) return t('ui.diplo.deals.sentPayAsk', { pays, asks });
  if (pays) return t('ui.diplo.deals.sentPay', { pays });
  if (asks) return t('ui.diplo.deals.sentAsk', { asks });
  return null;
}

/** The player a gift to `team` goes to: its first living member (a gift goes to one empire). */
export function giftRecipient(view: PlayerView, team: TeamId): PlayerId | null {
  return empireMembers(view, team).find((p) => p.alive && !isNoGoldPlayer(view, p.id))?.id ?? null;
}

/** A gift to another team is possible: deals on, met, not at War, and both sides have a Gold-using member (core `gifts::gift_blocker`). */
export function canGiftTo(view: PlayerView, team: TeamId): boolean {
  if (!dealsOn(view) || team === view.team || isNoGoldPlayer(view)) return false;
  if (giftRecipient(view, team) === null) return false;
  const relation = view.diplomacy.relations.find((r) => (r.a === view.team && r.b === team) || (r.b === view.team && r.a === team));
  const met = view.diplomacy.met === undefined || view.diplomacy.met.includes(team);
  return met && !!relation && relation.state !== 'War';
}

/**
 * The queued gifts to `to`: the Gold ordered, and what arrives. Core pays this turn's purchases, an Age card
 * and Buy a city first, then moves gifts in list order, each capped at the Gold left (`gifts::apply_gifts`).
 */
export function queuedGift(view: PlayerView, to: PlayerId, orders: Order[]): { promised: number; arrives: number } {
  const promised = orders.reduce((n, o) => n + (o.type === 'GiveGold' && o.to === to ? o.amount : 0), 0);
  const first = orders.findIndex((o) => o.type === 'GiveGold' && o.to === to);
  const before = orders.filter((o, i) => o.type === 'BuyCity' || isAgePayment(o) || (o.type === 'GiveGold' && i < first));
  return { promised, arrives: Math.min(promised, Math.max(0, goldAfterPurchases(view, orders) - promisedGold(view, before))) };
}

/** Why a queued gift arrives short: the Gold ordered against what is left for it. */
export const giftShort = ({ promised, arrives }: { promised: number; arrives: number }): string => arrives === 0
  ? t('ui.diplo.deals.giftNone')
  : t('ui.diplo.deals.giftShort', { n: n(promised) });

/**
 * The forecast for a gift: what you keep and what the teammate has next turn (before either side's
 * income). Gold already promised in queued orders (gifts, a Tribute, Buy a city, offers you pay for) is not yours to keep.
 */
export function giftForecast(view: PlayerView, to: PlayerId, amount: number, orders: Order[]): { keep: number; theirs: number | null } {
  const keep = freeGold(view, orders) - amount;
  const mate = view.players.find((p) => p.id === to);
  const theirs = typeof mate?.gold === 'number' ? mate.gold + amount : null;
  return { keep, theirs };
}
