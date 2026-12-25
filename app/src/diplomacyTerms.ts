// Diplomacy in words, for every surface that shows it (the desktop Diplomacy panel and peace plates, the phone's
// empire page, deal table, offer sheet and War plate): what an action is called, what it costs and brings from the
// viewer's side, where you stand with an empire, and answering an offer. Pure: no JSX.
import { answerDecision } from './notice';
import { pendingDecisions } from './turnFlow';
import { useGame } from './store';
import { callEnding, otherTeam, proposalCounterparty, queueDiplomacy, relationWith, treatyLabel, offerLabel } from './diplomacy';
import { bordersOpen, goldForViewer, GPT_DEAL_TURNS, gptForViewer, incomingOfferHeadline, RESOURCE_DEAL_TURNS, resourcesForViewer } from './deals';
import { empireTitle, unitsNearOurs, unmetTeam, upkeepPrice, upkeepWaiver } from './empires';
import { counted, possessiveName } from './plural';
import { allianceTerms, TREATY_TERMS } from './treaties';
import { isNoGoldPlayer } from './data';
import { withPeople } from './diploL10n';
import { t } from './l10n';
import { peaceScope, peaceScopeForAction } from './peaceScope';
import type { DiplomaticAction, Order, PeaceProposal, PlayerView, Relation, TeamId, WarCall } from './types';

export const treatyName = (p: Pick<PeaceProposal, 'kind'>) => treatyLabel(p.kind);
/** A Peace offer (a missing kind is Peace): the only kind with a pairwise war scope. */
export const isPeace = (p: Pick<PeaceProposal, 'kind'> | undefined) => !!p && (p.kind ?? 'Peace') === 'Peace';

export function actionLabel(action: DiplomaticAction, view: PlayerView): string {
  const o = action.order;
  const peace = peaceScopeForAction(view, action);
  return o.type === 'RespondToProposal' ? (o.accept ? acceptLabel(view.diplomacy.proposals.find((p) => p.id === o.proposal), view) : declineLabel(view.diplomacy.proposals.find((p) => p.id === o.proposal), view))
    : o.type === 'DeclareWar' ? (relationWith(view, o.against)?.state === 'Alliance' ? t('ui.diplo.terms.declareAlly') : t('ui.diplo.terms.declareWar'))
    : o.type === 'ProposeTreaty' ? (peace ? t('ui.diplo.terms.offerKind', { kind: peace.subject }) : t('ui.diplo.terms.offerKind', { kind: treatyLabel(o.kind) }))
    : o.type === 'BreakTreaty' ? (o.agreement === 'OpenBorders' ? t('ui.diplo.terms.closeBordersBtn') : t('ui.diplo.terms.leaveAlliance')) : t('ui.diplo.terms.withdraw');
}

/** What accepting says. */
export function acceptLabel(p: PeaceProposal | undefined, view: PlayerView): string {
  return isPeace(p) ? t('ui.diplo.panel.acceptKind', { kind: peaceScope(view, p!).subject }) : p ? t('ui.diplo.panel.acceptKind', { kind: treatyName(p) }) : t('ui.diplo.terms.acceptPeace');
}
export function declineLabel(p: PeaceProposal | undefined, view: PlayerView): string {
  return isPeace(p) ? t('ui.diplo.panel.declineKind', { kind: peaceScope(view, p!).subject }) : t('ui.diplo.panel.decline');
}

export type ForYou = { tone: 'cost' | 'gain' | 'note'; text: string; icon?: string };


/**
 * What an Alliance with `partner` costs the viewer: its upkeep, stated once as the cost.
 */
export function allianceCosts(action: DiplomaticAction | undefined, view: PlayerView, partner: TeamId | null = action ? otherTeam(view, action.order) : null): ForYou[] {
  if (isNoGoldPlayer(view)) return [];
  const terms = allianceTerms(view.cities.filter((c) => c.owner === view.me).length);
  const upkeep = action?.upkeep ?? terms.upkeep;
  return [{ tone: 'cost', text: t('ui.diplo.terms.upkeep', { price: upkeepPrice(upkeep, upkeepWaiver(view, partner)) }), icon: 'yield-gold' }];
}

/** Betraying an ally: what it costs and who stops allying with you, in red. */
export function betrayalLines(action: DiplomaticAction, view: PlayerView): ForYou[] {
  const team = otherTeam(view, action.order);
  const them = team === null ? t('ui.diplo.terms.they') : empireTitle(view, team);
  const { protectedTurns, betrayalTurns } = allianceTerms(view.cities.filter((c) => c.owner === view.me).length);
  const lines: ForYou[] = [];
  if (action.cost > 0) lines.push({ tone: 'cost', text: t('ui.diplo.terms.costsWindow', { gold: action.cost, turns: protectedTurns }), icon: 'yield-gold' });
  if (action.betrayal) lines.push({ tone: 'cost', text: t('ui.diplo.terms.betrayal', { them, turns: betrayalTurns }), icon: 'ui-alert' });
  return lines;
}

/** Empires in a sentence. The ones this seat has not met go last, unnamed: "Rome and an unknown empire", "2 unknown empires". */
export const names = (view: PlayerView, teams: TeamId[]): string => {
  const all = [...new Set(teams)], met = all.filter((t) => !unmetTeam(view, t)), hidden = all.length - met.length;
  return [...met.map((team) => empireTitle(view, team)), ...(hidden ? [hidden === 1 ? t('ui.diplo.terms.unknown') : t('ui.diplo.terms.unknownMany', { n: hidden })] : [])].join(t('ui.diplo.terms.and'));
};
/** The same at the start of a sentence: "An unknown empire". */
export const leadNames = (view: PlayerView, teams: TeamId[]): string => {
  const text = names(view, teams);
  return text === t('ui.diplo.terms.unknown') ? t('ui.diplo.terms.anUnknown') : text.replace(/^./, (c) => c.toUpperCase());
};

/**
 * The wars an action starts besides the one it names, from the viewer's side: the allies who
 * defend at once (core `DiplomaticAction.new_wars`) and the calls to arms it raises
 * (`DiplomaticAction.calls`: each ally may decline). Nothing is worked out here.
 */
export function warLines(action: DiplomaticAction, view: PlayerView, withJoin = true): ForYou[] {
  const wars = action.new_wars ?? [], calls = action.calls ?? [];
  const o = action.order;
  const target = o.type === 'DeclareWar' ? o.against : null;
  const lines: ForYou[] = [];
  // "an ally of Rome", but "an ally of theirs" when Rome is not met yet: the title already calls it an unknown empire.
  const whose = target === null ? t('ui.diplo.terms.whoseThem') : unmetTeam(view, target) ? t('ui.diplo.terms.whoseTheirs') : empireTitle(view, target);
  const you = wars.filter((w) => w.team === view.team).map((w) => w.enemy);
  const againstYou = wars.filter((w) => w.enemy === view.team).map((w) => w.team);
  const helpers = wars.filter((w) => w.team !== view.team && w.enemy !== view.team);
  if (you.length && withJoin) lines.push({ tone: 'cost', icon: 'unit-spearman', text: t('ui.diplo.terms.joinWar', { names: names(view, you) }) });
  if (againstYou.length) lines.push({ tone: 'cost', icon: 'unit-spearman', text: o.type === 'DeclareWar'
    ? t('ui.diplo.terms.defend', { names: leadNames(view, againstYou), ally: againstYou.length > 1 ? t('ui.diplo.panel.allies') : t('ui.diplo.panel.anAlly'), whose })
    : t('ui.diplo.terms.alsoWar', { names: leadNames(view, againstYou), ally: againstYou.length > 1 ? t('ui.diplo.panel.allies') : t('ui.diplo.panel.anAlly'), whose }) });
  if (helpers.length) lines.push({ tone: 'gain', icon: 'unit-spearman', text: t('ui.diplo.terms.joinYours', { names: leadNames(view, helpers.map((w) => w.team)), enemies: names(view, helpers.map((w) => w.enemy)) }) });
  const askedMe = calls.filter((c) => c.team === view.team), asked = calls.filter((c) => c.team !== view.team);
  if (askedMe.length) lines.push({ tone: 'note', text: t('ui.diplo.terms.askedJoin', { names: names(view, askedMe.map((c) => c.enemy)) }) });
  if (asked.length) lines.push({ tone: 'note', text: o.type === 'DeclareWar'
    ? t('ui.diplo.terms.alliesAsked', { names: names(view, asked.map((c) => c.team)), ally: asked.length > 1 ? t('ui.diplo.panel.allies') : t('ui.diplo.panel.anAlly'), each: asked.length > 1 ? t('ui.diplo.terms.each') : t('ui.diplo.terms.theyMay') })
    : t('ui.diplo.terms.askedYourWar', { names: names(view, asked.map((c) => c.team)), enemies: names(view, asked.map((c) => c.enemy)) }) });
  return lines;
}

/** An Alliance offer's lead line, right under its button: the war it brings you into ("Joins you to the war against Sparta"). */
export function joinWarLine(action: DiplomaticAction, view: PlayerView): string | null {
  const you = (action.new_wars ?? []).filter((w) => w.team === view.team).map((w) => w.enemy);
  return you.length ? t('ui.diplo.terms.joinAgainst', { names: names(view, you) }) : null;
}

/** Name the single pairwise war this Peace ends and any wars that continue. */
export function agreeLines(action: DiplomaticAction, view: PlayerView): ForYou[] {
  const o = action.order;
  // Only a Peace ends wars: an Alliance or any other offer never prints the Peace rule.
  const kind = o.type === 'ProposeTreaty' ? o.kind
    : o.type === 'RespondToProposal' ? (view.diplomacy.proposals.find((p) => p.id === o.proposal)?.kind ?? 'Peace') : null;
  if (kind !== 'Peace') return [];
  const p = o.type === 'RespondToProposal' ? view.diplomacy.proposals.find((offer) => offer.id === o.proposal) : undefined;
  const scope = p ? peaceScope(view, p) : peaceScopeForAction(view, action);
  if (!scope) return [];
  return [{ tone: 'note', text: [scope.title + '.', scope.reason, t('ui.diplo.terms.bothAgree')].filter(Boolean).join(' ') }];
}

/** The plain consequences of an empire-row action, shown beside its button (never collapsed). */
export function actionLines(action: DiplomaticAction, view: PlayerView): ForYou[] {
  const o = action.order;
  switch (o.type) {
    case 'ProposeTreaty':
      // Open Borders and Trade: the definition above the button already says what they do.
      if (o.kind === 'OpenBorders' || o.kind === 'Trade') return [];
      return o.kind === 'Alliance' ? [...warLines(action, view, false), ...allianceCosts(action, view)]
        : [...agreeLines(action, view), { tone: 'note', text: t('ui.diplo.terms.peaceAfter', { n: TREATY_TERMS.guaranteeTurns }) }];
    case 'BreakTreaty':
      if (o.agreement === 'OpenBorders') return [{ tone: 'note', text: t('ui.diplo.terms.closeBorders') }];
      // Leaving at no cost is said once, in the Alliance's own lines above (allianceLines).
      return [...betrayalLines(action, view),
        { tone: 'note', text: t('ui.diplo.terms.allianceEnds', { turn: action.effective_turn }) }];
    case 'DeclareWar': {
      const allied = relationWith(view, o.against)?.state === 'Alliance';
      return action.betrayal
        ? [
            ...betrayalLines(action, view),
            ...warLines(action, view),
            {
              tone: 'note',
              text: allied
                ? t('ui.diplo.terms.warAllianceEnds', { turn: action.effective_turn })
                : action.effective_turn === view.turn
                  ? t('ui.diplo.terms.warNowDeals')
                  : t('ui.diplo.terms.warTurnDeals', { turn: action.effective_turn }),
            },
          ]
        : [...warLines(action, view), { tone: 'note', text: action.effective_turn === view.turn ? t('ui.diplo.terms.warNow') : t('ui.diplo.terms.warTurn', { turn: action.effective_turn }) }];
    }
    default:
      return [];
  }
}

// A teammate's lower-numbered seat can win this call with a decline.
export function willJoin(view: PlayerView, call: WarCall): boolean {
  const plans = view.diplomacy.queued;
  const reply = plans.find(({ order }) => order.type === 'RespondToProposal' && order.proposal === call.id)?.order;
  return reply?.type === 'RespondToProposal' && reply.accept && !callEnding(view, plans, call);
}


/** Peace closes borders, except where a Yam Relay Station's holder opens its land to every empire. */
export function peaceBorders(relation: Relation, view: PlayerView): string {
  const other = relation.a === view.team ? relation.b : relation.a;
  const holds = (team: number) => (view.courier_halls ?? []).some((h) => view.players.find((p) => p.id === h.holder)?.team === team);
  const theirs = holds(other), ours = holds(view.team);
  // The Open Borders mark beside the relation already names the treaty: the sentence gives only its effect.
  if (bordersOpen(view, other)) return t('ui.diplo.terms.bordersOpen');
  return theirs && ours ? t('ui.diplo.terms.yamBoth')
    : theirs ? t('ui.diplo.terms.yamTheirs')
      : ours ? t('ui.diplo.terms.yamOurs') : t('ui.diplo.terms.closedBorders');
}

/** Where you stand with an empire, in one or two plain sentences. */
/** `security: false` leaves out an Alliance's leaving terms, for a page that says them once on Leave the Alliance. */
export function relationText(relation: Relation, view: PlayerView, { security = true }: { security?: boolean } = {}): string[] {
  if (relation.state === 'War') {
    const other = relation.a === view.team ? relation.b : relation.a;
    return [t('ui.diplo.terms.warSince', { turn: relation.effective_turn }),
      ...(relation.declarers.includes(other) && !relation.declarers.includes(view.team) ? [t('ui.diplo.terms.theyStarted', { name: empireTitle(view, other) })] : [])];
  }
  if (relation.state === 'Peace') {
    return [t('ui.diplo.terms.peaceLine', { borders: peaceBorders(relation, view), rest: relation.guarantee_until > view.turn
      ? t('ui.diplo.terms.peaceGuaranteed', { until: relation.guarantee_until - 1, war: relation.guarantee_until })
      : t('ui.diplo.terms.warAtOnce') })];
  }
  const noGold = isNoGoldPlayer(view);
  const other = relation.a === view.team ? relation.b : relation.a;
  const { breachCost } = allianceTerms(view.cities.filter((c) => c.owner === view.me).length);
  const s = relation.security;
  const waiver = upkeepWaiver(view, other);
  const upkeep = noGold ? '.' : waiver ? `. ${t('ui.diplo.terms.noUpkeep', { rest: waiver.replace(/^none/, '') })}.` : t('ui.diplo.terms.upkeepCities');
  const lines = [t('ui.diplo.terms.allianceLine', { upkeep })];
  if (s && security) {
    // Leaving costs Gold while the exit (next turn) would land before protected_until.
    lines.push(view.turn + 1 < s.protected_until
      ? (noGold
          ? t('ui.diplo.terms.protectedNoGold', { turn: s.protected_until })
          : t('ui.diplo.terms.protectedGold', { turn: s.protected_until, gold: breachCost }))
      : t('ui.diplo.terms.leaveNow'));
  }
  if (relation.guarantee_until > view.turn) {
    lines.push(t('ui.diplo.terms.truceRemains', { name: empireTitle(view, other), with: withPeople(empireTitle(view, other)), until: relation.guarantee_until - 1 }));
  }
  return lines;
}


/** Deals: an offer's Gold, Gold/turn and strategic resource leases as terms for the viewer. */
export function goldTerm(p: PeaceProposal, view: PlayerView): ForYou[] {
  const g = goldForViewer(view, p);
  const gpt = gptForViewer(view, p);
  const out: ForYou[] = [];
  if (g > 0) out.push({ tone: 'gain', text: t('ui.diplo.terms.youGetGold', { n: g }), icon: 'yield-gold' });
  else if (g < 0) out.push({ tone: 'cost', text: t('ui.diplo.terms.youPayGold', { n: -g }), icon: 'yield-gold' });
  if (gpt > 0) out.push({ tone: 'gain', text: t('ui.diplo.terms.youGetGpt', { n: gpt, turns: GPT_DEAL_TURNS }), icon: 'yield-gold' });
  else if (gpt < 0) out.push({ tone: 'cost', text: t('ui.diplo.terms.youPayGpt', { n: -gpt, turns: GPT_DEAL_TURNS }), icon: 'yield-gold' });
  for (const r of resourcesForViewer(view, p)) {
    if (r.amount > 0) out.push({ tone: 'gain', text: t('ui.diplo.terms.youGetRes', { amount: r.amount, resource: r.resource, turns: RESOURCE_DEAL_TURNS }) });
    else if (r.amount < 0) out.push({ tone: 'cost', text: t('ui.diplo.terms.youSupplyRes', { amount: -r.amount, resource: r.resource, turns: RESOURCE_DEAL_TURNS }) });
  }
  return out;
}

/**
 * The concrete consequences for the viewer, costs first (red −: the Gold, the promise not to
 * attack, the protected window), then gains (green +).
 */
export function offerForecast(p: PeaceProposal, view: PlayerView, accept: DiplomaticAction | undefined): ForYou[] {
  const noGold = isNoGoldPlayer(view);
  if (p.kind === 'Trade') {
    const terms = goldTerm(p, view);
    return [
      ...(terms.length ? terms : [{ tone: 'note' as const, text: t('ui.diplo.terms.noTerms') }]),
      { tone: 'note', text: t('ui.diplo.terms.tradeNoChange') },
    ];
  }
  if (p.kind === 'OpenBorders') return [
    ...goldTerm(p, view),
    { tone: 'gain', text: t('ui.diplo.terms.enterLand'), icon: 'mark-move' },
    { tone: 'note', text: t('ui.diplo.terms.theirUnits') },
  ];
  if (p.kind === 'Alliance') {
    const { breachCost, protectedTurns } = allianceTerms(view.cities.filter((c) => c.owner === view.me).length);
    const costs = allianceCosts(accept, view);
    return [
      ...goldTerm(p, view),
      // The wars it brings you into come first, then the upkeep and benefits.
      ...(accept ? warLines(accept, view) : []),
      ...costs.filter((l) => l.tone === 'gain'),
      ...costs.filter((l) => l.tone === 'cost'),
      noGold
        ? { tone: 'cost', text: t('ui.diplo.terms.protectedLeave', { turns: protectedTurns }), icon: 'ui-alert' }
        : { tone: 'cost', text: t('ui.diplo.terms.leavingBetrayal', { turns: protectedTurns, gold: breachCost }), icon: 'yield-gold' },
      ...costs.filter((l) => l.tone === 'note'),
      { tone: 'gain', text: t('ui.diplo.terms.shareSight'), icon: 'effect-insight' },
      { tone: 'gain', text: t('ui.diplo.terms.noAttack'), icon: 'fortify' },
    ];
  }
  const lines: ForYou[] = [];
  const other = proposalCounterparty(view, p, view.team);
  if (relationWith(view, other)?.state !== 'Alliance') {
    const near = unitsNearOurs(view, other);
    const closest = near[0];
    if (closest) lines.push({ tone: 'cost', text: `${closest.tiles <= 1 ? t('ui.diplo.terms.cantAttackNext', { unit: closest.unit, near: closest.near }) : t('ui.diplo.terms.cantAttackTiles', { unit: closest.unit, tiles: closest.tiles, near: closest.near })}${near.length > 1 ? t('ui.diplo.terms.otherUnits', { n: near.length - 1, s: near.length > 2 ? 's' : '', units: counted(near.length - 1, t('ui.diplo.terms.otherUnitOne'), t('ui.diplo.terms.otherUnitMany'), t('ui.diplo.terms.otherUnitFew')) }) : ''}`, icon: 'unit-spearman' });
  }
  const gold = goldTerm(p, view);
  if (gold.length) lines.push(...gold);
  else if (!noGold) lines.push({ tone: 'note' as const, text: t('ui.diplo.terms.costsNoGold') });
  lines.push({ tone: 'gain', text: t('ui.diplo.terms.peaceUntil', { turn: view.turn + TREATY_TERMS.guaranteeTurns }), icon: 'fortify' });
  return lines;
}

/** The offer's headline names its proposer; the scope line gives the pairwise effect. */
export function offerHeadline(p: PeaceProposal, view: PlayerView): string {
  return incomingOfferHeadline(empireTitle(view, p.from), p);
}

export const TEAMMATE_RULE = "Teammates share diplomacy. If teammates give conflicting orders, the lower-numbered seat's order is used and the other is dropped.";
export const RESOLUTION_RULE = 'Your choices take effect when the turn ends. The turn report then shows what happened.';
export const teammateRule = () => t('ui.diplo.terms.teammate');
export const resolutionRule = () => t('ui.diplo.terms.resolution');

/**
 * G17: answering completes the decision. Queue the reply, confirm it over the map with Undo, then
 * go to the next offer still awaiting a reply, or close the inbox so the map shows.
 */
export function respondToOffer(p: PeaceProposal, action: DiplomaticAction, forecastView: PlayerView): void {
  const accepting = action.order.type === 'RespondToProposal' && action.order.accept;
  const what = offerLabel(p);
  const other = proposalCounterparty(forecastView, p, forecastView.team);
  const scope = isPeace(p) ? peaceScope(forecastView, p) : null;
  const done = answerDecision(scope ? [accepting ? t('ui.diplo.terms.acceptedPeace', { subject: scope.subject, ending: scope.ending }) : t('ui.diplo.terms.declinedPeace', { subject: scope.subject }), scope.reason].filter(Boolean).join(' ') : t('ui.diplo.terms.fromAnswer', { what, name: empireTitle(forecastView, other), answer: accepting ? t('ui.diplo.panel.accepted') : t('ui.diplo.panel.declined') }),
    (orders) => queueDiplomacy(orders, action.order, forecastView), other);
  if (done) goToNextAnswer();
}

/** After an answer: the next decision awaiting a reply, or close the inbox so the map shows. */
export function goToNextAnswer() {
  const s = useGame.getState();
  const view = s.views?.[s.seat];
  const next = view && pendingDecisions(view, s.orders[s.seat] ?? [], s.errors[s.seat] ?? [], s).find((d) => d.kind === 'diplomacy');
  if (!next || next.kind !== 'diplomacy') { s.set({ diplomacyOpen: false }); return; }
  s.set({ diplomacyTeam: next.team });
  requestAnimationFrame(() => scrollToTopWithin(document.getElementById(`offer-${next.id}`)?.closest('article')));
}

/** Answer a call to arms: Join or Decline, confirmed over the map with Undo like an offer. */
export function respondToCall(call: WarCall, action: DiplomaticAction, forecastView: PlayerView): void {
  const joining = action.order.type === 'RespondToProposal' && action.order.accept;
  const ally = empireTitle(forecastView, call.ally), target = empireTitle(forecastView, call.target);
  const done = answerDecision(joining ? t('ui.diplo.terms.joining', { ally: possessiveName(ally), target }) : t('ui.diplo.terms.declinedCall', { ally: possessiveName(ally), target }),
    (orders) => queueDiplomacy(orders, action.order, forecastView), call.ally);
  if (done) goToNextAnswer();
}


/** Why an offer needs no reply: the queued order toward its sender that ends it. */
export function endingText(o: Order, empire: string): string {
  return o.type === 'DeclareWar' ? t('ui.diplo.terms.endedWar', { name: empire }) : t('ui.diplo.terms.endedAlliance', { name: empire, with: withPeople(empire) });
}


/** The empire-row actions that fit the relation: one way to War, one way to change the treaty. */
export function fitsRelation(a: DiplomaticAction, relation: Relation, view: PlayerView): boolean {
  const o = a.order;
  const other = relation.a === view.team ? relation.b : relation.a;
  // Deals: Open Borders are offered at Peace while closed, and closed while open.
  if (o.type === 'ProposeTreaty' && o.kind === 'OpenBorders') return relation.state === 'Peace' && !bordersOpen(view, other);
  if (o.type === 'BreakTreaty' && o.agreement === 'OpenBorders') return bordersOpen(view, other);
  if (o.type === 'ProposeTreaty') return o.kind === 'Peace' ? relation.state === 'War' : o.kind === 'Alliance' && relation.state === 'Peace';
  // At Peace a plain declaration; with an ally only the explicit betrayal (the plain one is refused).
  if (o.type === 'DeclareWar') return relation.state !== 'War' && !!o.breach === (relation.state === 'Alliance');
  if (o.type === 'BreakTreaty') return relation.state === 'Alliance';
  return true;
}

/** Bring `el` to the top of the panel's scroll area. scrollIntoView also scrolls overflow-hidden
 * ancestors (the game screen), which shifted the whole UI up at 1000x600: put those back. */
export function scrollToTopWithin(el: Element | null | undefined) {
  el?.scrollIntoView?.({ block: 'start' });
  for (let a = el?.parentElement; a; a = a.parentElement) if (a.scrollTop && !/auto|scroll/.test(getComputedStyle(a).overflowY)) a.scrollTop = 0;
}

