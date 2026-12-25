import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode, type SyntheticEvent } from 'react';
import { endTurn } from '../gameOutcome';
import { isReadOnlyObserver, useGame } from '../store';
import { describeOrder, errorsWhere } from '../orders';
import { betrayalsBy, blockedByContact, callEnding, endsCall, endsOffers, incomingCalls, incomingOffers, notMetText, offerLabel, otherTeam, proposalCounterparty, queueDiplomacy, relationWith, teamName, treatyLabel, withLocalDiplomacy, withoutOrdersTo, sameDiplomaticAction } from '../diplomacy';
import { activeGptDealsWith, activeResourceDealsWith, bordersOpen, canGiftTo, clampDealGold, clampDealGpt, dealsOn, freeGold, freeGpt, giftRecipient, GPT_DEAL_TURNS, sentOfferGold, withDealTerms } from '../deals';
import type { DiplomaticAction, Order, PeaceProposal, PlayerView, ResourceTerm, TeamId, TreatyKind, WarCall } from '../types';
import './DiplomacyPanel.css';
import { replyReason, replyScore } from '../diplomaticReplies';
import { actionLabel, actionLines, allianceCosts, endingText, fitsRelation, goldTerm, isPeace, joinWarLine, leadNames, names, offerForecast, offerHeadline, peaceBorders, relationText, respondToCall, respondToOffer, scrollToTopWithin, treatyName, warLines, willJoin, type ForYou } from '../diplomacyTerms';
import { CostChip, GainChip, diplomacySpends } from './CostChip';
import { pendingDecisions } from '../turnFlow';
import { topDismissible } from '../gameplayKeys';
import { closeTips, Tip } from './Tip';
import { BreakdownTable, Icon, Kbd } from './bits';
import { useCoarsePointer } from './useCoarsePointer';
import { empireMembers, empireOfPlayer, empireTitle, isTeamAlive, upkeepWaiver } from '../empires';
import { playerColor, playerInk } from '../theme';
import { EmpireMark, EmpireWhere } from './EmpireIdentity';
import { allianceTerms, treatyDefinition } from '../treaties';
import { FACTION_INFO, isNoGoldPlayer } from '../data';
import { YIELD_COLORS } from '../theme';
import { PortraitFrame, PortraitRoundel, StarDivider } from './premium';
import { RelationBadge, RingMedallion, TreatyEmblem } from './ringMedallion';
import { Amounts } from './Amounts';
import { GiftControl, TeamGifts } from './GiveGold';
import { QueuedDiplomacyLine, useJustQueued } from './QueuedDiplomacyLine';
import { shownAiLevel } from '../aiLevel';
import { publicRelationsModel } from '../relations';
import { peaceScope } from '../peaceScope';
import { counted, possessiveName } from '../plural';
import { hiddenEmpire, OUTSTANDING, pendingOfferReason, recentOfferOutcomes, replacesText } from '../offerStatus';
import { firstDealKind, TRADE_TREATIES } from '../quickTrade';
import { QuickTradeView, TradeCell, useTradeRows } from './QuickTradeView';
import { VpPips } from './vpParts';
import { t } from '../l10n';
import { useLanguage } from '../l10n/useLanguage';
import { diploVerb, turnsWord, withPeople } from '../diploL10n';
import { resolutionRule, teammateRule } from '../diplomacyTerms';

/** Moved to `diplomacyTerms.ts` (shared with the phone's diplomacy pages); re-exported for the older callers. */
export { actionLines, goldTerm, offerForecast, offerHeadline, peaceBorders, respondToOffer, warLines, type ForYou };

/**
 * A term of a treaty as a medallion row (the faction sheet's language): a red ring and a falling
 * arrow for what it costs you (Gold in its gold ink), a green ring and a rising arrow for what you
 * gain, and a plain muted line for a note. The words stay the same, and the screen-reader prefix.
 */
function TermLine({ tone, icon, children }: ForYou & { children: ReactNode }) {
  useLanguage();
  if (tone === 'note') return <li className="for-you-line term note"><span className="for-you-mark" aria-hidden="true">·</span><span>{children}</span></li>;
  const glyph = icon ?? (tone === 'cost' ? 'ui-alert' : 'ui-check');
  return <li className={`for-you-line term ${tone}`}>
    <span className="term-md" aria-hidden="true"><RingMedallion icon={glyph} tone={tone === 'cost' ? 'bad' : 'good'} size={26} iconColor={glyph === 'yield-gold' ? YIELD_COLORS.gold : undefined} /></span>
    <span className="sr-only">{tone === 'cost' ? t('ui.diplo.panel.costSr') : t('ui.diplo.panel.gainSr')}</span>
    <span>{children}</span>
  </li>;
}
export const Terms = ({ items, className }: { items: ForYou[]; className?: string }) =>
  <ul className={`for-you-list ${className ?? ''}`}>{items.map((l) => <TermLine key={l.text} {...l}><Amounts text={l.text} /></TermLine>)}</ul>;

/**
 * A diplomatic order. `compact` is used by decision cards that explain it
 * themselves. `gold` (deals) is the Gold an offer carries, from our side: positive we pay it,
 * negative we ask for it (`DealGold`).
 */
function Action({ action, view, orders, compact = false, gold = 0, goldPerTurn = 0 }: { action: DiplomaticAction; view: PlayerView; orders: Order[]; compact?: boolean; gold?: number; goldPerTurn?: number }) {
  useLanguage();
  const queuedOrder = orders.find((o) => sameDiplomaticAction(o, action.order));
  const queued = !!queuedOrder;
  const justQueued = useJustQueued(queued);
  const label = actionLabel(action, view);
  const chipId = useId();
  const gptChipId = useId();
  const offer = action.order.type === 'ProposeTreaty';
  const offerKind = action.order.type === 'ProposeTreaty' ? action.order.kind : null;
  const deal = offer ? clampDealGold(gold) : 0;
  const dealGpt = offer ? clampDealGpt(goldPerTurn) : 0;
  // Gold or GPT we would pay that exceeds treasury / net GPT: the offer can't be sent. It replaces any
  // queued order to the same team (`queueDiplomacy`), so that order's Gold is not counted.
  const rest = withoutOrdersTo(view, orders, otherTeam(view, action.order));
  const short = (deal > 0 && deal > freeGold(view, rest)) || (dealGpt > 0 && dealGpt > freeGpt(view, rest));
  // Alliance costs are itemised beneath the button, once.
  const allianceOffer = action.order.type === 'ProposeTreaty' && action.order.kind === 'Alliance';
  const spends = queued || action.blocked_reason || short ? []
    : [...(allianceOffer ? [] : diplomacySpends(action, view, rest)), ...(deal > 0 ? [{ unit: 'Gold' as const, amount: deal }] : [])];
  const queuedTerms = queuedOrder?.type === 'ProposeTreaty' ? sentOfferGold(queuedOrder) : null;
  // "You ask": the Gold we would get shows as a green chip, as "You pay" shows its red one.
  const asks = !queued && !action.blocked_reason && deal < 0 ? -deal : 0;
  const gptChip = !queued && !action.blocked_reason && !short ? dealGpt : 0;
  const describedBy = [spends.length ? chipId : null, gptChip !== 0 ? gptChipId : null].filter(Boolean).join(' ') || undefined;
  const cancel = () => useGame.getState().editOrders((orders) => orders.filter((o) => !sameDiplomaticAction(o, action.order)));
  // Offering Peace and declaring War open their full-screen plates (PeaceTalks.tsx), which show any refusal in place.
  const opensPlate = action.order.type === 'DeclareWar' || (action.order.type === 'ProposeTreaty' && action.order.kind === 'Peace');
  const button = <button className={`btn${spends.length || asks || gptChip !== 0 ? ' spends' : ''}`}
    aria-label={label} aria-describedby={describedBy} disabled={view.finished || (!opensPlate && (!!action.blocked_reason || short))}
    onClick={() => action.order.type === 'ProposeTreaty' && action.order.kind === 'Peace'
      ? useGame.getState().set({ diplomacyTakeover: { mode: 'deal', team: action.order.to, kind: 'Peace' } })
      : action.order.type === 'DeclareWar'
        ? useGame.getState().set({ diplomacyTakeover: { mode: 'war', team: action.order.against } })
        : useGame.getState().editOrders((orders) => queueDiplomacy(orders, withDealTerms(action.order, deal, dealGpt), view))}>
    <span>{label}</span>
    {asks > 0 && <GainChip amount={asks} when={t('ui.diplo.panel.ifAccepted')} />}
    <CostChip id={chipId} spends={spends} when={offer ? t('ui.diplo.panel.ifAccepted') : undefined} />
    {gptChip > 0 && <span id={gptChipId} className="cost-chip" data-gpt-cost-chip>{t('ui.diplo.panel.gptCost', { n: gptChip, turns: GPT_DEAL_TURNS })}</span>}
    {gptChip < 0 && <span id={gptChipId} className="cost-lead-chip gain-chip" data-gpt-gain-chip>{t('ui.diplo.panel.gptGain', { n: Math.abs(gptChip), turns: GPT_DEAL_TURNS })}</span>}
  </button>;
  const queuedLine = queued && <QueuedDiplomacyLine name={offerKind ? t('ui.diplo.panel.offerName', { kind: treatyLabel(offerKind) }) : label} onCancel={cancel} testId="diplomacy-queued" focus={justQueued}>
    <Amounts text={`${offer ? t('ui.diplo.panel.queuedSent') : t('ui.diplo.panel.queuedHappens')}${queuedTerms ? ` ${queuedTerms}` : ''}`} />
  </QueuedDiplomacyLine>;
  if (compact) return queuedLine || button;
  const lines = action.blocked_reason ? [] : actionLines(action, view);
  const lostJoins = !queued && !action.blocked_reason && !view.finished && endsOffers(action.order)
    ? incomingCalls(view).filter((c) => endsCall(action.order, c) && willJoin(view, c)) : [];
  const replaces = !queued && !action.blocked_reason && !view.finished ? replacesText(view, orders, action.order) : null;
  const join = !action.blocked_reason && action.order.type === 'ProposeTreaty' && action.order.kind === 'Alliance' ? joinWarLine(action, view) : null;
  const definition = action.order.type === 'ProposeTreaty' ? treatyDefinition(action.order.kind) : null;
  return <div className="diplomacy-action">
    {definition && <p className="treaty-definition"><strong>{action.order.type === 'ProposeTreaty' && treatyLabel(action.order.kind)}:</strong> {definition}</p>}
    {queued ? queuedLine : button}
    {lostJoins.map((c) => <p key={c.id} className="diplomacy-replaces">{t('ui.diplo.panel.joinLapse', { ally: possessiveName(empireTitle(view, c.ally)), target: empireTitle(view, c.target) })}</p>)}
    {replaces && <p className="diplomacy-replaces" data-testid="diplomacy-replaces"><Icon name="ui-alert" size={12} className="ui-mark" /> {replaces}</p>}
    {join && <p className="diplomacy-join-war" data-testid="join-war"><Icon name="unit-spearman" size={13} className="ui-mark" /> {join}</p>}
    {/* A blocked action's reason is stated once for its empire row, not under each button. */}
    {!action.blocked_reason && !queued && <span>{spends.length || deal !== 0 || dealGpt !== 0 || short || (allianceOffer && (action.cost > 0 || (action.upkeep ?? 0) > 0)) ? '' : t('ui.diplo.panel.free')}{action.effective_turn === view.turn ? t('ui.diplo.panel.thisTurn')
      : action.order.type === 'ProposeTreaty' ? t('ui.diplo.panel.ifAcceptStart', { turn: action.effective_turn }) : t('ui.diplo.panel.takesTurn', { turn: action.effective_turn })}</span>}
    {lines.length > 0 && <Terms items={lines} className="diplomacy-action-lines" />}
  </div>;
}

/**
 * The leader screen's actions (Civ 6's leader screen): Make a deal opens the deal table, Give Gold
 * opens in place, ending a treaty follows, and Declare War comes last, below a rule.
 */
function LeaderActions({ actions, view, forecastView, orders, team }: { actions: DiplomaticAction[]; view: PlayerView; forecastView: PlayerView; orders: Order[]; team: TeamId }) {
  useLanguage();
  const [giving, setGiving] = useState(false);
  const rows = useTradeRows(view, orders);
  useEffect(() => { setGiving(false); }, [team, view.turn]);
  const one = (a: DiplomaticAction) => <Action key={JSON.stringify(a.order)} action={a} view={forecastView} orders={orders} />;
  // Make a deal opens on the first agreement they would take, else the first that can be offered.
  const kind = TRADE_TREATIES.find((k) => rows.get(k)?.find((r) => r.team === team)?.status === 'willing') ?? firstDealKind(view, team);
  const name = empireTitle(view, team);
  const openDeal = (k: TreatyKind | null, gold: number | null) => useGame.getState().set({ diplomacyTakeover: { mode: 'deal', team, kind: k, ...(gold !== null ? { gold } : {}) } });
  const endings = actions.filter((a) => a.order.type === 'BreakTreaty');
  const hostile = actions.filter((a) => a.order.type !== 'ProposeTreaty' && a.order.type !== 'BreakTreaty');
  const gift = giftRecipient(view, team) !== null && canGiftTo(view, team) && !view.finished;
  const agree = TRADE_TREATIES.filter((k) => k !== 'OpenBorders' || dealsOn(view))
    .flatMap((k) => { const row = rows.get(k)?.find((r) => r.team === team);
      // A treaty that can't be offered now is left out: the "Not now" line above says why.
      return row && row.status !== 'unavailable' ? [[k, row] as const] : []; });
  return <>
    {agree.length > 0 && <section className="leader-agree" aria-label={t('ui.diplo.panel.agreeNow', { name })} data-testid="leader-agree">
      <h4 className="diplomacy-section">{t('ui.diplo.panel.agreeNow', { name })}</h4>
      <ul className="leader-agree-list">
        {agree.map(([k, row]) => <li key={k} style={{ display: 'contents' }}>
          <span className="leader-agree-kind"><TreatyEmblem kind={k} size={16} />{treatyLabel(k)}</span>
          <TradeCell row={row} kind={k} empire={name} onOpenDeal={(_t, k2, gold) => openDeal(k2, gold)} />
        </li>)}
      </ul>
    </section>}
    <div className="leader-actions">
      <button type="button" className="btn primary leader-deal" data-testid="make-deal" disabled={!kind || view.finished} onClick={() => openDeal(kind, null)}>{t('ui.diplo.panel.makeDeal')}</button>
      {!kind && !view.finished && <p className="muted" data-testid="make-deal-why">{t('ui.diplo.panel.noDeal', { name })}</p>}
      {gift && <button type="button" className="btn" aria-expanded={giving} data-testid="give-gold-open" onClick={() => setGiving((g) => !g)}>{t('ui.diplo.panel.giveGold')}</button>}
      {gift && giving && <RivalGift view={view} team={team} orders={orders} />}
      {endings.map(one)}
      {hostile.length > 0 && <div className="diplomacy-hostile">{hostile.map(one)}</div>}
    </div>
  </>;
}

/** Deals: Give Gold to a met empire not at War, in its empire detail. */
function RivalGift({ view, team, orders }: { view: PlayerView; team: TeamId; orders: Order[] }) {
  useLanguage();
  const to = giftRecipient(view, team);
  if (to === null || !canGiftTo(view, team) || view.finished) return null;
  return <div className="deal-gift" data-testid="rival-gift">
    <h5 className="deal-gift-title">{t('ui.diplo.panel.giveGold')}</h5>
    <GiftControl key={to} view={view} to={to} orders={orders} />
    <p className="muted">{t('ui.diplo.giftArrives')}</p>
  </div>;
}

/** Unavailable actions keep their reason beside the control. A blocked Declare War never comes here: it stays in
 *  LeaderActions and its war takeover gives the reason, whatever the refusal's words (#2131). */
function Unavailable({ actions, view, team }: { actions: DiplomaticAction[]; view: PlayerView; team: TeamId }) {
  useLanguage();
  const byReason = new Map<string, string[]>();
  // An offer that waits on another open offer says whose answer it waits for, and by when.
  const reasonOf = (a: DiplomaticAction) => a.blocked_reason === OUTSTANDING ? pendingOfferReason(view, team) ?? a.blocked_reason : a.blocked_reason!;
  for (const a of actions) byReason.set(reasonOf(a), [...(byReason.get(reasonOf(a)) ?? []), a.order.type === 'ProposeTreaty' ? treatyLabel(a.order.kind) : actionLabel(a, view)]);
  return <>
    {[...byReason].map(([reason, labels]) => <p className="muted diplomacy-unavailable" key={reason}>{t('ui.diplo.panel.notNow', { labels: labels.join(', ') })}<Amounts text={reason} /></p>)}
  </>;
}

/** The plain-language meaning under an offer's headline. */
function offerMeaning(p: PeaceProposal): ReactNode {
  return p.kind === 'Alliance' ? t('ui.diplo.treaty.allianceShares') : treatyDefinition(p.kind ?? 'Peace')!;
}

/** Join or Decline on a call card; `demoted` is the unchosen choice on an answered card. */
function CallResponse({ call, action, view, demoted = false, hotkey }: { call: WarCall; action: DiplomaticAction; view: PlayerView; demoted?: boolean; hotkey?: string }) {
  useLanguage();
  const joining = action.order.type === 'RespondToProposal' && action.order.accept;
  const touch = useCoarsePointer();
  const label = `${joining ? t(demoted ? 'ui.diplo.panel.joinWarInstead' : 'ui.diplo.panel.joinWar', { target: empireTitle(view, call.target) }) : t(demoted ? 'ui.diplo.panel.declineInstead' : 'ui.diplo.panel.decline')}`;
  return <button className={`btn${joining && !demoted ? ' primary' : ''}${demoted ? ' quiet' : ''}`}
    aria-label={label} disabled={!!action.blocked_reason || view.finished} onClick={() => respondToCall(call, action, view)}>
    <span>{label}</span>
    {hotkey && !touch && <Kbd>{hotkey}</Kbd>}
  </button>;
}

/** Accept or Decline on an offer card; `demoted` is the unchosen choice on an answered card. */
function OfferResponse({ p, action, view, orders, demoted = false, hotkey }: { p: PeaceProposal; action: DiplomaticAction; view: PlayerView; orders: Order[]; demoted?: boolean; hotkey?: string }) {
  useLanguage();
  const accepting = action.order.type === 'RespondToProposal' && action.order.accept;
  const chipId = useId();
  const touch = useCoarsePointer();
  const spends = action.blocked_reason || p.kind === 'Alliance' ? []
    // The other queued orders' Gold comes off first; a reply already queued to this offer is the one this button replaces.
    : diplomacySpends(action, view, orders.filter((o) => !(o.type === 'RespondToProposal' && o.proposal === p.id)));
  const fullLabel = `${actionLabel(action, view)}${demoted ? t('ui.diplo.panel.instead') : ''}`;
  const label = p.kind !== 'Alliance' ? `${accepting ? t(demoted ? 'ui.diplo.panel.acceptKindInstead' : 'ui.diplo.panel.acceptKind', { kind: treatyName(p) }) : t(demoted ? 'ui.diplo.panel.declineInstead' : 'ui.diplo.panel.decline')}` : fullLabel;
  return <button className={`btn${accepting && !demoted ? ' primary' : ''}${demoted ? ' quiet' : ''}${spends.length ? ' spends' : ''}`}
    aria-label={fullLabel} aria-describedby={spends.length ? chipId : undefined} disabled={!!action.blocked_reason || view.finished}
    onClick={() => respondToOffer(p, action, view)}>
    <span>{label}</span>
    {hotkey && !touch && <Kbd>{hotkey}</Kbd>}
    <CostChip id={chipId} spends={spends} />
  </button>;
}

/**
 * G19: A accepts and D declines the first offer still awaiting a reply, while the inbox is the
 * surface on top and focus isn't in a text field. Return stays G15's "close the inbox": it never
 * accepts a costly offer. The inbox pauses map keys, so A and D don't pan while it is open.
 */
function answerKey(e: KeyboardEvent) {
  if (e.defaultPrevented || e.repeat || e.isComposing || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return;
  const key = e.key.toLowerCase();
  if (key !== 'a' && key !== 'd') return;
  if ((e.target as HTMLElement | null)?.closest?.('input, textarea, select, [contenteditable=""], [contenteditable="true"]')) return;
  if (topDismissible(document) !== 'diplomacy') return;
  const s = useGame.getState();
  const view = s.views?.[s.seat];
  if (!view || view.finished || isReadOnlyObserver(s)) return;
  const next = pendingDecisions(view, s.orders[s.seat] ?? [], s.errors[s.seat] ?? [], s).find((d) => d.kind === 'diplomacy');
  const answer = (id: number) => view.diplomacy.actions.find((a) => a.order.type === 'RespondToProposal' && a.order.proposal === id && a.order.accept === (key === 'a'));
  const call = next?.kind === 'diplomacy' ? incomingCalls(view).find((x) => x.id === next.id) : undefined;
  if (call) {
    const action = answer(call.id);
    if (!action || action.blocked_reason) return;
    e.preventDefault();
    e.stopPropagation();
    respondToCall(call, action, withLocalDiplomacy(view, s.humans, s.orders));
    return;
  }
  const p = next?.kind === 'diplomacy' ? view.diplomacy.proposals.find((x) => x.id === next.id) : undefined;
  const action = p && answer(p.id);
  if (!p || !action || action.blocked_reason) return;
  e.preventDefault();
  e.stopPropagation();
  respondToOffer(p, action, withLocalDiplomacy(view, s.humans, s.orders));
}

/** An offer awaiting our reply, as one decision: who, what it means, what it costs us, Accept or Decline. */
function OfferCard({ p, view, forecastView, orders, current, ending }: {
  p: PeaceProposal; view: PlayerView; forecastView: PlayerView; orders: Order[];
  /** The offer A and D answer (G19). */
  current: boolean;
  /** A queued war or exit toward the sender that ends this offer: it needs no reply. */
  ending?: Order;
}) {
  useLanguage();
  const d = view.diplomacy;
  const responses = d.actions.filter((a) => a.order.type === 'RespondToProposal' && a.order.proposal === p.id);
  const accept = responses.find((a) => a.order.type === 'RespondToProposal' && a.order.accept);
  const decline = responses.find((a) => a.order.type === 'RespondToProposal' && !a.order.accept);
  const kind = p.kind ?? 'Peace';
  const scope = kind === 'Peace' ? peaceScope(view, p) : null;
  const queuedAccept = !!accept && orders.some((o) => sameDiplomaticAction(o, accept.order));
  const queuedDecline = !!decline && orders.some((o) => sameDiplomaticAction(o, decline.order));
  const justAnswered = useJustQueued(queuedAccept || queuedDecline);
  // A disabled Accept shows one plain reason ("Can't accept now"), never a warning about accepting.
  const blocked = !!accept?.blocked_reason;
  const members = empireMembers(view, p.from);
  const leader = members[0];
  const color = playerInk(leader?.id);
  const terms = allianceTerms(view.cities.filter((c) => c.owner === view.me).length);
  const start = accept?.effective_turn ?? view.turn + 1;
  const waiver = upkeepWaiver(view, proposalCounterparty(view, p, view.team));
  const firstTerms = kind === 'Alliance' ? [...goldTerm(p, view), ...(accept ? warLines(accept, view) : []), ...allianceCosts(accept, view).filter((line) => line.tone !== 'note')] : offerForecast(p, view, accept);
  const moreTerms = kind === 'Alliance' ? offerForecast(p, view, accept).filter((line) => line.tone === 'gain' && !firstTerms.some((first) => first.text === line.text)) : [];
  const benefits = moreTerms.filter((line) => line.tone === 'gain');
  const termBlock = <div className="offer-for-you"><span className="offer-for-you-label">{t('ui.diplo.panel.forYou')}</span><Terms items={firstTerms} /></div>;
  return <article className="diplomacy-item offer-card" style={{ ['--empire' as string]: color }} aria-labelledby={`offer-${p.id}`}>
    <div className="offer-top">
      {leader
        ? <PortraitFrame faction={leader.faction} crest={false} className="offer-portrait">
            <span className="offer-emblem"><TreatyEmblem kind={kind} size={36} /></span>
          </PortraitFrame>
        : <TreatyEmblem kind={kind} size={44} />}
      <div className="offer-top-text">
        <h4 className="offer-headline" id={`offer-${p.id}`}>
          <EmpireMark view={view} team={p.from} size={26} />
          <span>{offerHeadline(p, view)}</span>
        </h4>
        <EmpireWhere view={view} team={p.from} />
      </div>
    </div>
    {scope && <p className="offer-scope">{[t('ui.diplo.panel.endsWar', { name: empireTitle(view, proposalCounterparty(view, p, view.team)), with: withPeople(empireTitle(view, proposalCounterparty(view, p, view.team))) }), scope.reason].filter(Boolean).join(' ')}</p>}
    {scope && !ending && !queuedAccept && !queuedDecline && <button className="link" onClick={() => useGame.getState().set({ diplomacyTakeover: { mode: 'offer', id: p.id } })}>{t('ui.diplo.panel.openPeace')}</button>}
    {kind === 'Alliance' && termBlock}
    {/* The immediate costs lead, then Accept and Decline stay visible at 1000x600.
        The longer payment rule and other details stay folded below. */}
    {/* An answered offer shows a ready line; the other choice steps back. */}
    {ending && !queuedAccept && !queuedDecline ? <>
      <div className="offer-answered">
        <span className="offer-status offer-answer" role="status"><Icon name="ui-check" size={12} className="ui-mark" /> {endingText(ending, empireTitle(view, proposalCounterparty(view, p, view.team)))}</span>
      </div>
      <p className="muted offer-undo-note">{t('ui.diplo.panel.undoFirst')}</p>
    </> : queuedAccept || queuedDecline ? <>
      <div className="offer-answered">
        <QueuedDiplomacyLine name={queuedAccept ? t('ui.diplo.panel.acceptKind', { kind: treatyName(p) }) : t('ui.diplo.panel.declineKind', { kind: treatyName(p) })} testId="diplomacy-queued" focus={justAnswered}
          onCancel={() => useGame.getState().editOrders((o) => o.filter((x) => !sameDiplomaticAction(x, (queuedAccept ? accept : decline)!.order)))}>
          {queuedAccept ? t('ui.diplo.panel.youAccept') : t('ui.diplo.panel.youDecline')} {t('ui.diplo.panel.whenEnd')}{scope
            ? queuedAccept ? t('ui.diplo.panel.bothAgreePeace', { ending: scope.ending }) : t('ui.diplo.panel.warsContinue')
            : queuedAccept ? t('ui.diplo.panel.startsTurn', { turn: accept!.effective_turn }) : ''}
        </QueuedDiplomacyLine>
        {queuedAccept ? decline && <OfferResponse p={p} action={decline} view={forecastView} orders={orders} demoted />
          : accept && !blocked && <OfferResponse p={p} action={accept} view={forecastView} orders={orders} demoted />}
      </div>
    </> : <div className="offer-actions">
      {accept && <OfferResponse p={p} action={accept} view={forecastView} orders={orders} hotkey={current && !accept.blocked_reason ? 'A' : undefined} />}
      {decline && <OfferResponse p={p} action={decline} view={forecastView} orders={orders} hotkey={current ? 'D' : undefined} />}
      <span className="offer-deadline">{t('ui.diplo.panel.answerBy', { turn: p.respond_by })}</span>
    </div>}
    {scope && accept && !ending && !queuedDecline && <p className="offer-agree" data-testid="offer-agree">{t('ui.diplo.panel.bothAgree')}</p>}
    {accept?.blocked_reason && !queuedDecline && !ending && <p className="muted">{t('ui.diplo.panel.cantAccept', { why: accept.blocked_reason })}</p>}
    {kind !== 'Alliance' && termBlock}
    {benefits.length > 0 && <div className="offer-for-you offer-benefits"><Terms items={benefits} /></div>}
    {leader && members.length === 1 && <p className="offer-quote">“{FACTION_INFO[leader.faction].motto}”</p>}
    <details className="rules-details"><summary>{t('ui.diplo.panel.howOffer')}</summary>
      {/* A Trade's and Open Borders' own lines above already say all of it. */}
      {(kind === 'Peace' || kind === 'Alliance') && <p className="offer-meaning">{offerMeaning(p)}</p>}
      {kind === 'Trade'
        ? <>
          <p>{t('ui.diplo.panel.tradeStart', { turn: start })}</p>
        </>
        : kind === 'OpenBorders'
        ? <>
          <p>{t('ui.diplo.panel.bordersOpen', { turn: start })}{p.gold ? t('ui.diplo.panel.goldMoves') : ''}</p>
        </>
        : kind === 'Alliance'
        ? <>
          <p>{t('ui.diplo.panel.allianceStart', { turn: start })}{isNoGoldPlayer(view) ? '' : `${waiver ? t('ui.diplo.panel.alliancePayWaiver', { waiver }) : t('ui.diplo.panel.alliancePay')}.`}{t('ui.diplo.panel.declineFree')}</p>
          <p>{isNoGoldPlayer(view)
            ? t('ui.diplo.panel.allianceNoGold', { turns: terms.protectedTurns, betrayal: terms.betrayalTurns })
            : t('ui.diplo.panel.allianceLeave', { turns: terms.protectedTurns, gold: terms.breachCost, betrayal: terms.betrayalTurns })}</p>
        </>
        : <>
          <p>{t('ui.diplo.panel.peaceStart', { turn: start })}{p.gold ? t('ui.diplo.panel.peaceGold') : isNoGoldPlayer(view) ? '' : t('ui.diplo.panel.peaceNoGold')}</p>
          <p>{t('ui.diplo.panel.peaceBorders')}</p>
        </>}
      <p>{resolutionRule()}</p>
      <p className="muted">{teammateRule()}</p>
    </details>
  </article>;
}

/**
 * An ally's call to arms, as one decision: who calls, against whom, and what each answer does.
 * Join is the one primary button; Decline sits beside it and keeps the Alliance.
 */
function CallCard({ call, view, forecastView, orders, current }: { call: WarCall; view: PlayerView; forecastView: PlayerView; orders: Order[]; current: boolean }) {
  useLanguage();
  const responses = view.diplomacy.actions.filter((a) => a.order.type === 'RespondToProposal' && a.order.proposal === call.id);
  const join = responses.find((a) => a.order.type === 'RespondToProposal' && a.order.accept);
  const decline = responses.find((a) => a.order.type === 'RespondToProposal' && !a.order.accept);
  const queuedJoin = !!join && orders.some((o) => sameDiplomaticAction(o, join.order));
  const queuedDecline = !!decline && orders.some((o) => sameDiplomaticAction(o, decline.order));
  const justAnswered = useJustQueued(queuedJoin || queuedDecline);
  const members = empireMembers(view, call.ally);
  const leader = members[0];
  const ally = empireTitle(view, call.ally), target = empireTitle(view, call.target);
  const ending = callEnding(view, forecastView.diplomacy.queued, call);
  const otherJoin = incomingCalls(view).filter((c) => c.id !== call.id && c.target === call.target && willJoin(forecastView, c))
    .sort((a, b) => a.id - b.id)[0];
  const joinLapses = ending || (otherJoin && otherJoin.id < call.id);
  const defenders = (join?.new_wars ?? []).map((w) => w.team);
  const lines: ForYou[] = [
    { tone: 'cost', icon: 'unit-spearman', text: t('ui.diplo.panel.joinCost', { target, with: withPeople(target), turn: join?.effective_turn ?? view.turn + 1 }) },
    ...(defenders.length ? [{ tone: 'cost' as const, icon: 'unit-spearman', text: t('ui.diplo.panel.joinAllies', { names: leadNames(view, defenders), ally: defenders.length > 1 ? t('ui.diplo.panel.allies') : t('ui.diplo.panel.anAlly'), target, whose: withPeople(target) }) }] : []),
    { tone: 'gain', icon: 'ui-check', text: otherJoin ? t('ui.diplo.panel.declineKeeps', { ally, with: withPeople(ally) }) : t('ui.diplo.panel.declineKeepsPeace', { ally, target, withAlly: withPeople(ally), withTarget: withPeople(target) }) },
    { tone: 'note', text: t('ui.diplo.panel.declineFreeNote') },
  ];
  return <article className="diplomacy-item offer-card call-card" style={{ ['--empire' as string]: playerInk(leader?.id) }} aria-labelledby={`offer-${call.id}`}>
    <div className="offer-top">
      {leader ? <PortraitFrame faction={leader.faction} crest={false} className="offer-portrait"><span className="offer-emblem"><Icon name="unit-spearman" size={30} /></span></PortraitFrame>
        : <Icon name="unit-spearman" size={44} />}
      <div className="offer-top-text">
        <h4 className="offer-headline" id={`offer-${call.id}`}>
          <EmpireMark view={view} team={call.ally} size={26} />
          <span>{t('ui.diplo.panel.callHeadline', { ally, verb: diploVerb(ally, 'call', t('ui.diplo.panel.callVerbOne'), t('ui.diplo.panel.callVerb')), target, with: withPeople(target) })}</span>
        </h4>
        <EmpireWhere view={view} team={call.ally} />
      </div>
    </div>
    {ending && <p className="offer-meaning" role="status">
      {ending.type === 'DeclareWar' && ending.against === call.target
        ? t('ui.diplo.panel.callWarFirst', { target, with: withPeople(target) })
        : t('ui.diplo.panel.callAllianceEnds', { ally, with: withPeople(ally) })}{' '}
      {queuedDecline ? t('ui.diplo.panel.declineFirst') : t('ui.diplo.panel.noReply')}
    </p>}
    {queuedJoin || queuedDecline ? <>
      <div className="offer-answered">
        <QueuedDiplomacyLine name={queuedJoin ? t('ui.diplo.panel.joinWar', { target }) : t('ui.diplo.panel.declineCall')} testId="diplomacy-queued" focus={justAnswered}
          onCancel={() => useGame.getState().editOrders((o) => o.filter((x) => !sameDiplomaticAction(x, (queuedJoin ? join : decline)!.order)))}>
          {queuedJoin && joinLapses ? t('ui.diplo.panel.joinLapses') : queuedJoin ? t('ui.diplo.panel.youJoin') : t('ui.diplo.panel.youDeclineTurn')}
        </QueuedDiplomacyLine>
        {queuedJoin ? decline && <CallResponse call={call} action={decline} view={forecastView} demoted />
          : !ending && join && !join.blocked_reason && <CallResponse call={call} action={join} view={forecastView} demoted />}
      </div>
    </> : <div className="offer-actions">
      {!ending && join && <CallResponse call={call} action={join} view={forecastView} hotkey={current && !join.blocked_reason ? 'A' : undefined} />}
      {decline && <CallResponse call={call} action={decline} view={forecastView} hotkey={current ? 'D' : undefined} />}
      {!ending && <span className="offer-deadline">{t('ui.diplo.panel.answerBy', { turn: call.respond_by })}</span>}
    </div>}
    {!ending && <>
      {otherJoin && <p className="offer-meaning">{t('ui.diplo.panel.alreadyJoin', { ally: possessiveName(empireTitle(view, otherJoin.ally)), target })}</p>}
      {join?.blocked_reason && !queuedDecline && <p className="muted">{t('ui.diplo.panel.cantJoin', { why: join.blocked_reason })}</p>}
      <p className="offer-meaning">{t('ui.diplo.panel.callRule', { ally })}</p>
      <div className="offer-for-you"><span className="offer-for-you-label">{t('ui.diplo.panel.forYou')}</span>
        <Terms items={lines} />
      </div>
    </>}
    <details className="rules-details"><summary>{t('ui.diplo.panel.howCall')}</summary>
      <p>{t('ui.diplo.panel.callDefend', { target, with: withPeople(target) })}</p>
      <p>{t('ui.diplo.panel.callOpen', { created: call.created_turn, more: call.respond_by > call.created_turn ? t('ui.diplo.panel.callOpenMore', { turn: call.respond_by }) : '' })}</p>
      <p>{resolutionRule()}</p>
      <p className="muted">{teammateRule()}</p>
    </details>
  </article>;
}

/** An offer we made, or a Peace we have agreed to, waiting on the others. */
function SentOffer({ p, view, forecastView, orders }: { p: PeaceProposal; view: PlayerView; forecastView: PlayerView; orders: Order[] }) {
  useLanguage();
  const ours = p.from === view.team;
  const other = proposalCounterparty(view, p, view.team);
  const terms = p.kind === 'Alliance' ? view.diplomacy.actions.find((a) => a.order.type === 'ProposeTreaty' && a.order.to === other && a.order.kind === 'Alliance') : undefined;
  const lead = empireMembers(view, ours ? p.to : other)[0];
  const waiting = (p.needs ?? []).filter((t) => t !== view.team);
  const scope = isPeace(p) ? peaceScope(view, p) : null;
  const gold = ours ? sentOfferGold(p) : null;
  const sentTerms = p.kind === 'Alliance' ? [...(terms ? warLines(terms, view) : []), ...allianceCosts(terms, view, other)] : [];
  return <article className="diplomacy-item sent-offer">
    <div className="sent-top">
      {lead && <PortraitRoundel faction={lead.faction} size={44} />}
      <div className="sent-top-text">
        <strong className="empire-line"><EmpireMark view={view} team={ours ? p.to : other} size={22} />{scope ? t(ours ? 'ui.diplo.panel.offeredScope' : 'ui.diplo.panel.agreedScope', { title: scope.title }) : ours ? t('ui.diplo.panel.offeredTo', { label: offerLabel(p), name: empireTitle(view, p.to) }) : t('ui.diplo.panel.youAgreed', { label: offerLabel(p), name: empireTitle(view, other), with: withPeople(empireTitle(view, other)) })}</strong>
        {scope && <p className="offer-scope">{[scope.reason, t('ui.diplo.panel.bothAgree')].filter(Boolean).join(' ')}</p>}
        <p>{ours ? t('ui.diplo.panel.awaiting', { turn: p.respond_by }) : t('ui.diplo.panel.waitingOthers', { turn: p.respond_by })}{waiting.length > 1 || (!ours && waiting.length) ? t('ui.diplo.panel.stillAgree', { names: names(view, waiting) }) : ''}{gold && ` ${gold}`}</p>
      </div>
      <TreatyEmblem kind={p.kind ?? 'Peace'} size={36} />
    </div>
    {sentTerms.length > 0 && <Terms items={sentTerms} />}
    <div className="diplomacy-actions-row">
      {view.diplomacy.actions.filter((a) => 'proposal' in a.order && a.order.proposal === p.id).map((a, i) => <Action key={i} action={a} view={forecastView} orders={orders} compact />)}
    </div>
  </article>;
}

export function DiplomacyPanel() {
  useLanguage();
  const view = useGame((s) => s.views?.[s.seat]);
  const open = useGame((s) => s.diplomacyOpen);
  const selected = useGame((s) => s.diplomacyTeam);
  const orders = useGame((s) => s.orders[s.seat] ?? []);
  const errors = useGame((s) => s.errors[s.seat] ?? []);
  const localOrders = useGame((s) => s.orders);
  const localErrors = useGame((s) => s.errors);
  const humans = useGame((s) => s.humans);
  const reportHistory = useGame((s) => s.reportHistory);
  const seat = useGame((s) => s.seat);
  const dialog = useRef<HTMLDialogElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const closing = useRef(false);
  const relationRef = useRef<HTMLHeadingElement>(null);
  const openRowRef = useRef<HTMLLIElement>(null);
  const awaitingReply = useGame((s) => { const v = s.views?.[s.seat]; return !!v && (incomingOffers(v).length > 0 || incomingCalls(v).length > 0); });
  const [tab, setTab] = useState<'inbox' | 'trade' | 'relations'>('inbox');
  const visible = open && !!view;
  useEffect(() => { if (open && selected !== null) setTab('inbox'); }, [open, selected]);
  useEffect(() => {
    if (!visible) return;
    window.addEventListener('keydown', answerKey, true);
    return () => window.removeEventListener('keydown', answerKey, true);
  }, [visible]);
  useLayoutEffect(() => {
    const el = dialog.current;
    if (!visible || !el) return;
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    closeTips();
    if (typeof el.showModal === 'function') {
      if (!el.open) el.showModal();
    } else {
      el.setAttribute('open', '');
    }
    closeButton.current?.focus({ preventScroll: true });
    return () => {
      closing.current = true;
      if (typeof el.close === 'function') {
        if (el.open) el.close();
      } else {
        el.removeAttribute('open');
      }
      closing.current = false;
      if (opener?.isConnected) opener.focus({ preventScroll: true });
    };
  }, [visible]);
  useEffect(() => {
    if (!visible) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented || dialog.current?.contains(e.target as Node)) return;
      e.preventDefault();
      useGame.getState().set({ diplomacyOpen: false });
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [visible]);
  // Opened for one empire (its VP-track row or a city card): keep that empire's row visible in the list.
  // An offer awaiting a reply keeps the inbox at top of the main stage; it is the decision.
  useEffect(() => {
    if (visible && selected !== null && !awaitingReply) scrollToTopWithin(openRowRef.current ?? relationRef.current);
  }, [visible, selected, awaitingReply]);
  if (!visible || !view) return null;
  const close = () => useGame.getState().set({ diplomacyOpen: false });
  const d = view.diplomacy;
  // An empire not met yet is hidden, as in the rivals table: one line counts them.
  const living = view.standings.filter((s) => s.team !== view.team && isTeamAlive(view, s.team));
  const teams = living.filter((s) => !hiddenEmpire(view, s.team, orders));
  const unmetCount = living.length - teams.length;
  const team = selected !== null && teams.some((s) => s.team === selected) ? selected : teams[0]?.team;
  const selectedStanding = team === undefined ? undefined : teams.find((s) => s.team === team);
  const relation = team === undefined ? undefined : relationWith(view, team);
  const selectedMembers = team === undefined ? [] : empireMembers(view, team);
  const selectedLeader = selectedMembers[0];
  const selectedAiMembers = selectedMembers.filter((p) => !p.is_human);
  const name = (p: number) => empireOfPlayer(view, p);
  const forecastView = withLocalDiplomacy(view, humans, localOrders, localErrors);
  const queued = forecastView.diplomacy.queued.filter((q) => q.player !== view.me);
  const errs = errorsWhere(orders, errors, (o) => otherTeam(view, o) !== null);
  const incoming = incomingOffers(view);
  const calls = incomingCalls(view);
  const pendingOffers = pendingDecisions(view, orders, errors, { humans, orders: localOrders, errors: localErrors }).flatMap((x) => x.kind === 'diplomacy' ? [x.id] : []);
  const currentOffer = pendingOffers[0];
  const outgoing = d.proposals.filter((p) => !incoming.includes(p));
  const teamActions = relation ? d.actions.filter((a) => otherTeam(view, a.order) === team && !('proposal' in a.order) && fitsRelation(a, relation, view)) : [];
  const unmet = teamActions.find(blockedByContact);
  const showTrade = !d.legacy && dealsOn(view);
  const activeTab = tab === 'trade' && !showTrade ? 'inbox' : tab;
  const openDeal = (targetTeam: TeamId, kind: TreatyKind, gold: number | null, gpt?: number, resources?: ResourceTerm[]) =>
    useGame.getState().set({
      diplomacyTakeover: {
        mode: 'deal',
        team: targetTeam,
        kind,
        ...(gold !== null ? { gold } : {}),
        ...(gpt ? { gpt } : {}),
        ...(resources?.length ? { resources } : {}),
      },
    });
  return <dialog ref={dialog} className="diplomacy-panel diplomacy-takeover paper-grain" aria-label={t('ui.diplo.panel.title')} data-game-overlay data-dismissible="diplomacy" data-testid="diplomacy-takeover"
    onCancel={(e) => { e.preventDefault(); close(); }}
    onClose={(e) => { if (!closing.current && !e.currentTarget.open) close(); }}
    onPointerDown={(e) => {
      if (e.target !== e.currentTarget) return;
      const r = e.currentTarget.getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) close();
    }}
    onKeyDown={(e) => {
      e.stopPropagation();
      if (e.key === 'Escape') { e.preventDefault(); close(); return; }
      if (e.key !== 'Tab') return;
      const stops = [...e.currentTarget.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled), select:not(:disabled), summary, [tabindex="0"]')]
        .filter((el) => {
          if (el.closest('[hidden], [inert]')) return false;
          // Inside a closed section only its own summary shows, and only when no section around that one is closed.
          const shut = el.closest('details:not([open])');
          return !shut || (el.tagName === 'SUMMARY' && el.parentElement === shut && !shut.parentElement?.closest('details:not([open])'));
        });
      const first = stops[0], last = stops.at(-1);
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last?.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first?.focus(); }
    }}>
    <header className="diplo-head">
      <div className="diplo-head-title">
        <h2>{t('ui.diplo.panel.title')}</h2>
      </div>
      <div className="diplomacy-tabs" role="tablist" aria-label={t('ui.diplo.panel.tabs', { turn: endTurn(view) })}>
        <button role="tab" aria-selected={activeTab === 'inbox'} onClick={() => setTab('inbox')}>{t('ui.diplo.panel.empires')}</button>
        {showTrade && <button role="tab" aria-selected={activeTab === 'trade'} onClick={() => setTab('trade')}>{t('ui.diplo.panel.quickDeals')}</button>}
        <button role="tab" aria-selected={activeTab === 'relations'} onClick={() => setTab('relations')}>{t('ui.diplo.panel.relations')}</button>
      </div>
      <button ref={closeButton} className="btn quiet diplo-close" aria-label={t('ui.diplo.panel.close')} onClick={close}>{t('ui.diplo.panel.closeBtn')}<Kbd>Esc</Kbd></button>
    </header>
    <div className="report-body diplo-body">
      {activeTab === 'relations' ? <div className="diplo-relations-wrap"><RelationsView view={view} /></div> : activeTab === 'trade' ? <div className="diplo-trade-wrap"><QuickTradeView view={view} orders={orders} unmetCount={unmetCount} onOpenDeal={openDeal} /></div> : d.legacy ? <div className="diplo-legacy"><p>{t('ui.diplo.panel.legacy')}</p></div> : <div className="diplo-grid">
        <aside className="diplo-sidebar" aria-label={t('ui.diplo.panel.living')}>
          <h4 ref={relationRef} className="diplomacy-section">{t('ui.diplo.panel.empires')}</h4>
          <ul className="empire-list" aria-label={t('ui.diplo.panel.empires')}>
            {teams.map((s) => {
              const rowRelation = relationWith(view, s.team);
              const state = rowRelation?.state ?? 'War';
              const isOpen = s.team === team;
              const aiMembers = empireMembers(view, s.team).filter((p) => !p.is_human);
              return <li key={s.team} ref={isOpen ? openRowRef : undefined} className={`empire-row${isOpen ? ' open' : ''}`} style={{ ['--empire' as string]: playerColor(empireMembers(view, s.team)[0]?.id) }}>
                <button className="empire-pick" aria-expanded={isOpen} aria-controls={isOpen ? 'empire-detail' : undefined}
                  onClick={() => useGame.getState().set({ diplomacyTeam: s.team })}>
                  <EmpireMark view={view} team={s.team} size={26} />
                  <span className="empire-pick-identity">
                    <span className="empire-pick-name">{empireTitle(view, s.team)}</span>
                    {aiMembers.some((p) => shownAiLevel(p, view.players)) && <small className="empire-pick-level">{aiMembers.map((p) => aiMembers.length === 1 ? t('ui.diplo.panel.aiLevel', { level: shownAiLevel(p, view.players) }) : t('ui.diplo.panel.aiNamed', { who: p.name, level: shownAiLevel(p, view.players) })).join(' · ')}</small>}
                    {bordersOpen(view, s.team) && <span className="empire-relation open-borders" title={treatyDefinition('OpenBorders') ?? undefined}><TreatyEmblem kind="OpenBorders" size={16} />{treatyLabel('OpenBorders')}</span>}
                  </span>
                  <RelationBadge kind={state} title={treatyDefinition(state) ?? undefined}>{state !== 'War' && rowRelation && rowRelation.guarantee_until > view.turn && <>{t('ui.diplo.panel.truce', { turn: rowRelation.guarantee_until - 1 })}</>}</RelationBadge>
                  <Tip hoverOnly className="empire-vp" content={t('ui.diplo.panel.vpOf', { vp: s.vp, target: s.target })}><VpPips className="empire-vp-pips" vp={s.vp} target={s.target} perRow={s.target > 10 ? 10 : undefined} ink={playerInk(empireMembers(view, s.team)[0]?.id ?? 0)} /></Tip>
                </button>
                {/* Where it is (nearest city, Show on map) sits on its own page, not on every row of the list. */}
                {/* Our recent offers it turned down or let lapse, for a few turns after. */}
                {recentOfferOutcomes(view, reportHistory, seat, s.team).map((o) => <p className={`offer-outcome ${o.kind}`} data-testid="offer-outcome" key={`${o.turn}-${o.text}`}>{o.text}{o.why && <><br />{o.why}</>}</p>)}
                {/* Public record: an empire that broke an alliance, and how long its victim refuses it. */}
                {betrayalsBy(view, s.team).filter((b) => isTeamAlive(view, b.against)).map((b) => <p className="betrayal-line" key={`${b.against}-${b.turn}`}>
                  {t('ui.diplo.panel.broke', { turn: b.turn, who: b.against === view.team ? t('ui.diplo.panel.yourTeam') : empireTitle(view, b.against), until: b.until })}
                </p>)}
              </li>;
            })}
            {unmetCount > 0 && <li className="empire-row unmet-summary" data-testid="unmet-empires">
              <span className="relations-unknown" aria-hidden="true">?</span>
              <span><strong>{counted(unmetCount, t('ui.diplo.panel.unmetWordOne'), t('ui.diplo.panel.unmetWordMany'), t('ui.diplo.panel.unmetWordFew'))}{t('ui.diplo.panel.unmetRest')}</strong> <span className="muted">{t('ui.diplo.panel.unmetExplore')}</span></span>
            </li>}
          </ul>
          <TeamGifts view={view} />
          <details className="diplomacy-rules"><summary>{t('ui.diplo.panel.howDiplo')}</summary>
            <p><strong>{t('ui.diplo.panel.peaceLabel')}</strong> {treatyDefinition('Peace')}</p>
            <p><strong>{t('ui.diplo.panel.allianceLabel')}</strong> {treatyDefinition('Alliance')}</p>
            <p><strong>{t('ui.diplo.panel.warLabel')}</strong> {treatyDefinition('War')}</p>
            {dealsOn(view) && <p><strong>{t('ui.diplo.panel.openLabel')}</strong> {treatyDefinition('OpenBorders')}</p>}
            {d.exploration && <p>{t('ui.diplo.panel.explore', { land: d.exploration.native_land, tiles: d.exploration.borrowed_current })}</p>}
            <p>{resolutionRule()}</p>
            <p className="muted">{teammateRule()}</p>
          </details>
        </aside>
        <div className="diplo-stage">
          {incoming.length > 0 || calls.length > 0
            ? <section className="diplo-inbox-section" aria-label={t('ui.diplo.panel.needsYou')}>
                <h4 className="diplomacy-section">{t('ui.diplo.panel.needsYou')}</h4>
                {calls.map((c) => <CallCard key={`call-${c.id}`} call={c} view={view} forecastView={forecastView} orders={orders} current={c.id === currentOffer} />)}
                {incoming.map((p) => <OfferCard key={p.id} p={p} view={view} forecastView={forecastView} orders={orders} current={p.id === currentOffer}
                  ending={pendingOffers.includes(p.id) ? undefined : forecastView.diplomacy.queued.find((q) => endsOffers(q.order) && otherTeam(view, q.order) === proposalCounterparty(view, p, view.team))?.order} />)}
              </section>
            : <div className="diplo-inbox-empty"><h4 className="diplomacy-section">{t('ui.diplo.panel.needsYou')}</h4><p className="muted">{t('ui.diplo.panel.noOffers')}</p></div>}
          {outgoing.map((p) => <SentOffer key={p.id} p={p} view={view} forecastView={forecastView} orders={orders} />)}
          {d.superseded.map((s, i) => <article className="diplomacy-item" key={`superseded-${i}`}>
            <strong>{t('ui.diplo.panel.dropped', { who: possessiveName(name(s.player)) })}</strong>
            <p><Amounts text={describeOrder(s.order, { ...view, turn: s.reported_turn - 1 })} /></p>
            <p>{t('ui.diplo.panel.lowerSeat', { who: name(s.winner) })}<Amounts text={describeOrder(s.winner_order, { ...view, turn: s.reported_turn - 1 })} />.</p>
          </article>)}
          {queued.map((s, i) => <p key={`queued-${i}`}>{t('ui.diplo.panel.teammateQueued', { who: name(s.player) })}<Amounts text={describeOrder(s.order, view)} /></p>)}
          {team !== undefined && relation && selectedStanding ? <section className="empire-detail" id="empire-detail" style={{ ['--empire' as string]: playerColor(selectedLeader?.id) }} aria-label={t('ui.diplo.panel.diploWith', { name: empireTitle(view, team) })}>
            <div className="diplo-empire-hero">
              {selectedLeader && (selectedMembers.length === 1
                ? <PortraitFrame faction={selectedLeader.faction} crest={false} className="diplo-hero-portrait" />
                : <PortraitRoundel faction={selectedLeader.faction} size={56} />)}
              <div className="diplo-hero-text">
                <div className="diplo-hero-top">
                  <EmpireMark view={view} team={team} size={30} />
                  <div>
                    <h3 className="diplo-hero-name">{empireTitle(view, team)}</h3>
                    {selectedAiMembers.some((p) => shownAiLevel(p, view.players)) && <small className="empire-pick-level">{selectedAiMembers.map((p) => selectedAiMembers.length === 1 ? t('ui.diplo.panel.aiLevel', { level: shownAiLevel(p, view.players) }) : t('ui.diplo.panel.aiNamed', { who: p.name, level: shownAiLevel(p, view.players) })).join(' · ')}</small>}
                  </div>
                </div>
                {selectedLeader && selectedMembers.length === 1 && <p className="offer-quote">“{FACTION_INFO[selectedLeader.faction].motto}”</p>}
                <EmpireWhere view={view} team={team} />
              </div>
              <div className="diplo-hero-meta">
                <span className="relation-emblems"><TreatyEmblem kind={relation.state} size={42} />{bordersOpen(view, team) && <TreatyEmblem kind="OpenBorders" size={42} />}</span>
                <span className={`empire-relation ${relation.state.toLowerCase()}`} title={treatyDefinition(relation.state) ?? undefined}>{treatyLabel(relation.state)}{relation.state !== 'War' && relation.guarantee_until > view.turn && <>{t('ui.diplo.panel.truce', { turn: relation.guarantee_until - 1 })}</>}</span>
                <Tip hoverOnly className="empire-vp" content={t('ui.diplo.panel.vpOf', { vp: selectedStanding.vp, target: selectedStanding.target })}><VpPips className="empire-vp-pips" vp={selectedStanding.vp} target={selectedStanding.target} perRow={selectedStanding.target > 10 ? 10 : undefined} ink={playerInk(empireMembers(view, team)[0]?.id ?? 0)} /></Tip>
              </div>
            </div>
            <div className="diplo-relation-summary">
              {/* A Peace or an Alliance row's own lines state its terms in one sentence; only a War keeps its definition (how a Peace ends it). */}
              {relation.state === 'War' && treatyDefinition(relation.state) && <p className="treaty-definition"><strong>{treatyLabel(relation.state)}:</strong> {treatyDefinition(relation.state)}</p>}
              {relationText(relation, view).map((line) => <p key={line} className={line.startsWith(t('ui.diplo.panel.protectedPrefix')) ? 'diplomacy-protected' : undefined}><Amounts text={line} /></p>)}
              {activeGptDealsWith(view, team).map((g, idx) => {
                const paying = view.players.find((p) => p.id === g.from)?.team === view.team;
                const text = paying
                  ? t('ui.diplo.panel.payingGpt', { n: g.gold_per_turn, turns: turnsWord(g.turns_left) })
                  : t('ui.diplo.panel.receivingGpt', { n: g.gold_per_turn, turns: turnsWord(g.turns_left) });
                return <p key={`gpt-${g.from}-${g.to}-${idx}`} className={`diplomacy-gpt-deal ${paying ? 'cost' : 'gain'}`} data-testid="active-gpt-deal">
                  <span className="for-you-mark" aria-hidden="true">{paying ? '−' : '+'}</span>{' '}<Amounts text={text} />
                </p>;
              })}
              {activeResourceDealsWith(view, team).map((r, idx) => {
                const supplying = view.players.find((p) => p.id === r.from)?.team === view.team;
                const text = supplying
                  ? t('ui.diplo.panel.supplying', { amount: r.amount, resource: r.resource, turns: turnsWord(r.turns_left) })
                  : t('ui.diplo.panel.receivingRes', { amount: r.amount, resource: r.resource, turns: turnsWord(r.turns_left) });
                return <p key={`res-${r.from}-${r.to}-${r.resource}-${idx}`} className={`diplomacy-gpt-deal ${supplying ? 'cost' : 'gain'}`} data-testid="active-resource-deal">
                  <span className="for-you-mark" aria-hidden="true">{supplying ? '−' : '+'}</span>{' '}<Amounts text={text} />
                </p>;
              })}
              {/* An empire you haven't met: say so once; its Alliance offer shows disabled. */}
              {unmet && <p className="diplomacy-blocked-reason">{notMetText(unmet.blocked_reason!, empireTitle(view, team))}</p>}
            </div>
            <div className="diplo-actions-ledger">
              <Unavailable actions={teamActions.filter((a) => a.blocked_reason && !blockedByContact(a) && a.order.type === 'ProposeTreaty')} view={view} team={team} />
              <LeaderActions key={team} team={team} actions={teamActions.filter((a) => !a.blocked_reason || a.order.type === 'DeclareWar')} view={view} forecastView={forecastView} orders={orders} />
              <Unavailable actions={teamActions.filter((a) => a.blocked_reason && !blockedByContact(a) && a.order.type !== 'ProposeTreaty' && a.order.type !== 'DeclareWar')} view={view} team={team} />
            </div>
          </section> : teams.length === 0 && <div className="diplo-empty-stage">
            <div className="diplo-empty-card">
              <span className="diplo-empty-emblem" aria-hidden="true">
                <TreatyEmblem kind="Peace" size={44} />
              </span>
              <h3 className="diplo-empty-title">{t('ui.diplo.panel.noneMet')}</h3>
              <StarDivider className="diplo-empty-divider" />
              <p className="muted">{t('ui.diplo.panel.exploreMeet')}</p>
            </div>
          </div>}
          {(d.replies ?? []).length > 0 && <details className="diplomatic-replies" onToggle={showFirstReply}><summary>{t('ui.diplo.panel.recentReplies')}</summary>
            {[...(d.replies ?? [])].reverse().slice(0, 8).map((r) => <DiplomaticReply key={`${r.proposal.id}-${r.effective_turn}`} view={view} reply={r} />)}
          </details>}
          {errs.map((e, i) => <p className="order-error" key={i}>{e}</p>)}
        </div>
      </div>}
    </div>
  </dialog>;
}

/** The replies open at the foot of a scrolling stage, often below its fold: bring the newest into view. A score opened inside a reply bubbles here too, and stays put. */
function showFirstReply(e: SyntheticEvent<HTMLDetailsElement>) {
  if (e.target === e.currentTarget && e.currentTarget.open) e.currentTarget.querySelector('article')?.scrollIntoView({ block: 'nearest' });
}

/** One reply: the answer, why in one line, and the AI's score behind How they decided */
function DiplomaticReply({ view, reply }: { view: PlayerView; reply: NonNullable<PlayerView['diplomacy']['replies']>[number] }) {
  useLanguage();
  const { proposal: p, accepted } = reply;
  const reason = replyReason(reply), score = replyScore(reply);
  return <article className="diplomacy-item">
    <strong><Icon name={accepted ? 'ui-check' : 'ui-cross'} size={12} className={`ui-mark ${accepted ? 'pos' : 'neg'}`} /> {t('ui.diplo.panel.replyLine', { who: teamName(view, p.to), answer: accepted ? t('ui.diplo.panel.accepted') : t('ui.diplo.panel.declined'), whose: p.from === view.team ? t('ui.diplo.panel.your') : possessiveName(teamName(view, p.from)), kind: treatyName(p), turn: reply.effective_turn })}</strong>
    {reason && <p>{reason}</p>}
    {score && <details><summary aria-label={t('ui.diplo.panel.howDecidedAria', { who: teamName(view, p.to), turn: reply.effective_turn })}>{t('ui.diplo.panel.howDecided')}</summary>
      <BreakdownTable b={score.table} signedLabels={score.table.parts.map(([label]) => label)} />
      {score.note && <p className="muted">{score.note}</p>}
    </details>}
  </article>;
}

function RelationsView({ view }: { view: PlayerView }) {
  useLanguage();
  const model = publicRelationsModel(view);
  const mark = (team: number) => model.empires.find((e) => e.team === team)?.known
    ? <EmpireMark view={view} team={team} size={24} />
    : <span className="relations-unknown" aria-hidden="true">?</span>;
  return <section className="relations-view" aria-label={t('ui.diplo.panel.relationsAria')}>
    <h4 className="diplomacy-section">{t('ui.diplo.panel.relations')}</h4>
    <p className="muted relations-key"><span className="relations-sample war"><TreatyEmblem kind="War" size={20} /> {treatyLabel('War')}</span><span className="relations-sample alliance"><TreatyEmblem kind="Alliance" size={20} /> {treatyLabel('Alliance')}</span><span className="relations-sample"><TreatyEmblem kind="Peace" size={20} /> {treatyLabel('Peace')}</span></p>
    <div className="relations-scroll" role="region" aria-label={t('ui.diplo.panel.relationsTable')} tabIndex={0}>
      <table className="relations-table" style={{ minWidth: 140 + model.empires.length * 60 }}>
        <thead><tr><th scope="col">{t('ui.diplo.panel.empire')}</th>{model.empires.map((empire) => <th scope="col" key={empire.team} title={empire.name}>{mark(empire.team)}<span className="sr-only">{empire.name}</span></th>)}</tr></thead>
        <tbody>{model.empires.map((empire, row) => <tr key={empire.team}>
          <th scope="row" title={empire.name}>{mark(empire.team)}<span>{empire.name}</span></th>
          {(model.cells[row] ?? []).map((cell) => <td key={cell.b} className={cell.state === 'Self' ? 'relations-self' : undefined}>
            {cell.state === 'Self' ? <span role="img" aria-label={t('ui.diplo.panel.itself', { name: empire.name })} title={empire.name} />
              : cell.state === 'Unknown' ? <Tip hoverOnly content={cell.title}><span className="relations-unknown" aria-label={cell.title}>?</span></Tip>
                : cell.state === 'War' ? <Tip hoverOnly content={cell.title}><span className="relations-cell war" aria-label={cell.title}><TreatyEmblem kind="War" size={23} /></span></Tip>
                  : cell.state === 'Alliance' ? <Tip hoverOnly content={cell.title}><span className="relations-cell alliance" aria-label={cell.title}><TreatyEmblem kind="Alliance" size={23} /></span></Tip>
                    : <Tip hoverOnly content={cell.title}><span className="relations-cell" aria-label={cell.title}><TreatyEmblem kind="Peace" size={23} /></span></Tip>}
          </td>)}
        </tr>)}</tbody>
      </table>
    </div>
    <p className="muted relations-note">{view.ai_alliances && t('ui.diplo.panel.aiNote')}{t('ui.diplo.panel.publicWars')}{model.empires.length > 4 && t('ui.diplo.panel.scroll')}</p>
  </section>;
}
