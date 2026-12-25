// Quick deals (the Civ 6 quick-deal mod's idea, in Legatum's look): Treaties grid plus
// Sell and Buy tabs for 30-turn strategic resource leases, sorted best-offer-first with
// Lump Gold or Gold-a-turn payment toggle, 1-click Propose, and Customize in the Deal Table.
import { useEffect, useMemo, useState } from 'react';
import { freeGold, freeGpt, GPT_DEAL_TURNS, RESOURCE_DEAL_TURNS, withDealTerms } from '../deals';
import { queueDiplomacy, sameDiplomaticAction, treatyLabel } from '../diplomacy';
import { empireMembers, empireTitle } from '../empires';
import {
  buildResourceTradeRows,
  buyableResources,
  sellableResources,
  TRADE_TREATIES,
  upkeepNote,
  type PaymentMode,
  type ResourceTradeRow,
  type TradeRow,
} from '../quickTrade';
import { useGame } from '../store';
import { playerColor } from '../theme';
import type { Order, PlayerView, Resource, ResourceTerm, TeamId, TreatyKind } from '../types';
import { useAdvisor } from './advisorModel';
import { Amount, Amounts } from './Amounts';
import { priceSummary, useTradeRows } from './dealQuotes';

export { priceSummary, useTradeRows };
import { EmpireMark } from './EmpireIdentity';
import { StarDivider } from './premium';
import { RelationBadge, TreatyEmblem } from './ringMedallion';
import { useCoarsePointer } from './useCoarsePointer';
import { getLanguage, t } from '../l10n';
import { useLanguage } from '../l10n/useLanguage';
import { counted } from '../plural';
import { withPeople } from '../diploL10n';

type QuickDealsTab = 'treaties' | 'sell' | 'buy';

/** Price summary for a 30-turn strategic resource offer (Lump Gold or Gold a turn). */
function resourcePriceSummary(row: ResourceTradeRow): { tone: 'gain' | 'cost' | 'free' | 'muted'; headline: string; detail?: string } {
  if (row.status === 'queued') {
    const g = row.gold ?? 0;
    const gpt = row.gpt ?? 0;
    const parts: string[] = [];
    if (g < 0) parts.push(t('ui.diplo.trade.goldPlus', { n: -g }));
    else if (g > 0) parts.push(t('ui.diplo.trade.goldMinus', { n: g }));
    if (gpt < 0) parts.push(t('ui.diplo.trade.goldTurn', { n: -gpt }));
    else if (gpt > 0) parts.push(t('ui.diplo.trade.goldTurnCost', { n: gpt }));
    return { tone: 'muted', headline: t('ui.diplo.trade.queued'), detail: parts.length ? parts.join(' · ') : t('ui.diplo.trade.sentEnd') };
  }
  if (row.status === 'willing') {
    if (row.paymentMode === 'gpt' && row.gpt !== null) {
      if (row.gpt < 0) return { tone: 'gain', headline: t('ui.diplo.trade.goldTurn', { n: -row.gpt }), detail: t('ui.diplo.trade.goldOver', { n: -row.gpt * GPT_DEAL_TURNS, turns: GPT_DEAL_TURNS }) };
      if (row.gpt === 0) return { tone: 'free', headline: t('ui.diplo.trade.freeWord'), detail: t('ui.diplo.trade.noGold') };
      return { tone: 'cost', headline: t('ui.diplo.trade.goldTurnCost', { n: row.gpt }), detail: t('ui.diplo.trade.goldOver', { n: row.gpt * GPT_DEAL_TURNS, turns: GPT_DEAL_TURNS }) };
    }
    if (row.gold !== null) {
      if (row.gold < 0) return { tone: 'gain', headline: t('ui.diplo.trade.goldPlus', { n: -row.gold }), detail: t('ui.diplo.trade.theyPayAccept') };
      if (row.gold === 0) return { tone: 'free', headline: t('ui.diplo.trade.freeWord'), detail: t('ui.diplo.trade.noGold') };
      return { tone: 'cost', headline: t('ui.diplo.trade.goldMinus', { n: row.gold }), detail: t('ui.diplo.trade.youPayAccept') };
    }
  }
  if (row.status === 'unaffordable') {
    return {
      tone: 'muted',
      headline: row.paymentMode === 'lump' && row.gold !== null ? t('ui.diplo.trade.goldMinus', { n: row.gold }) : t('ui.diplo.trade.cannotAfford'),
      detail: row.reason ?? undefined,
    };
  }
  if (row.status === 'wont_pay') {
    const headline = row.paymentMode === 'gpt' ? t('ui.diplo.trade.wontPayGptHead') : t('ui.diplo.trade.wontPayGold');
    const detail = row.gold && row.gold > 0 ? row.reason ?? undefined : undefined;
    return { tone: 'muted', headline, detail };
  }
  if (row.status === 'human') return { tone: 'muted', headline: t('ui.diplo.trade.humanPlayer'), detail: t('ui.diplo.trade.customizePropose') };
  if (row.status === 'no_answer') return { tone: 'muted', headline: t('ui.diplo.trade.noAnswerHead'), detail: row.reason ?? undefined };
  if (row.status === 'refused') return { tone: 'muted', headline: t('ui.diplo.trade.notInterested'), detail: row.reason ?? undefined };
  if (row.status === 'no_quotes') return { tone: 'muted', headline: t('ui.diplo.trade.noQuote'), detail: row.reason ?? undefined };
  return { tone: 'muted', headline: t('ui.diplo.trade.notNow'), detail: row.reason ?? undefined };
}

/**
 * One agreement's price with one empire: a button that opens the deal table at that price when
 * there is something to offer, else the reason in place. The leader screen and Quick deals share it.
 */
export function TradeCell({ row, kind, empire, onOpenDeal }: {
  row: TradeRow; kind: TreatyKind; empire: string;
  onOpenDeal: (team: TeamId, kind: TreatyKind, gold: number | null, gpt?: number, resources?: ResourceTerm[]) => void;
}) {
  useLanguage();
  const price = priceSummary(row);
  if (row.status === 'queued' && row.action) {
    const cancel = () => useGame.getState().editOrders((current) => current.filter((o) => !sameDiplomaticAction(o, row.action!.order)));
    return <span className="trade-cell queued" data-testid="trade-cell" data-status="queued">
      <span className="trade-cell-value"><span className="trade-check" aria-hidden="true">✓</span> {price.headline}</span>
      <button type="button" className="trade-cancel" aria-label={t('ui.diplo.trade.cancelOffer', { kind: treatyLabel(kind), empire })} onClick={cancel}>{t('ui.diplo.trade.cancel')}</button>
    </span>;
  }
  // A refusal or a lapse is said in place: a button would only open a deal they turn down.
  const open = (row.canOpenDeal || row.canQuickOffer) && row.status !== 'refused' && row.status !== 'no_answer';
  const upkeep = upkeepNote(row);
  const detail = <>
    {price.detail && <span className="trade-cell-detail"><Amounts text={price.detail} /></span>}
    {upkeep && <span className={`trade-cell-detail ${row.gold ? 'upkeep' : ''}`}><Amounts text={upkeep} /></span>}
  </>;
  if (!open) {
    return <span className={`trade-cell ${price.tone}`} data-testid="trade-cell" data-status={row.status}>
      <span className="trade-cell-value"><Amounts text={price.headline} /></span>{detail}
    </span>;
  }
  return <button type="button" className={`trade-cell trade-cell-btn ${price.tone}`} data-testid="trade-cell" data-status={row.status}
    aria-label={t('ui.diplo.trade.openDeal', { kind: treatyLabel(kind), price: price.headline, detail: price.detail ? `, ${price.detail.replace(/\.$/, '')}` : '', upkeep: upkeep ? `. ${upkeep}` : '' })}
    onClick={() => onOpenDeal(row.team, kind, row.status === 'willing' ? row.gold : null)}>
    <span className="trade-cell-value"><Amounts text={price.headline} /></span>{detail}
  </button>;
}

/** Sell / Buy strategic resource panel inside Quick Deals. */
function ResourceTradeSection({
  view,
  orders,
  side,
  paymentMode,
  onPaymentMode,
  onOpenDeal,
}: {
  view: PlayerView;
  orders: Order[];
  side: 'sell' | 'buy';
  paymentMode: PaymentMode;
  onPaymentMode: (m: PaymentMode) => void;
  onOpenDeal: (team: TeamId, kind: TreatyKind, gold: number | null, gpt?: number, resources?: ResourceTerm[]) => void;
}) {
  useLanguage();
  const client = useGame((s) => s.client);
  const sellable = useMemo(() => sellableResources(view, orders), [view, orders]);
  const buyable = useMemo(() => buyableResources(view, orders), [view, orders]);
  const items = side === 'sell' ? sellable.map((x) => x.resource) : buyable.map((x) => x.resource);
  const [picked, setPicked] = useState<Resource | null>(null);
  const activeResource: Resource | null = picked && items.includes(picked) ? picked : (items[0] ?? null);

  const rows = useMemo(
    () => (activeResource ? buildResourceTradeRows(view, orders, client, side, activeResource, paymentMode) : []),
    [view, orders, client, side, activeResource, paymentMode],
  );

  if (!activeResource) {
    return (
      <div className="trade-empty" data-testid={`trade-${side}-empty`}>
        <p className="muted">
          {side === 'sell' ? t('ui.diplo.trade.noSpareSell') : t('ui.diplo.trade.noSpareBuy')}
        </p>
      </div>
    );
  }

  const sign = side === 'sell' ? 1 : -1;
  const quickPropose = (row: ResourceTradeRow) => {
    if (!row.action || !row.canQuickOffer) return;
    const order = withDealTerms(
      row.action.order,
      row.gold ?? 0,
      row.gpt ?? 0,
      [{ resource: row.resource, amount: sign }],
    );
    useGame.getState().editOrders((current) => queueDiplomacy(current, order, view));
  };
  const cancelQueued = (row: ResourceTradeRow) => {
    if (!row.queuedOrder) return;
    useGame.getState().editOrders((current) => current.filter((o) => o !== row.queuedOrder));
  };
  const openCustom = (row: ResourceTradeRow) => {
    onOpenDeal(
      row.team,
      'Trade',
      row.status === 'willing' ? (row.gold ?? 0) : 0,
      row.status === 'willing' ? (row.gpt ?? 0) : 0,
      [{ resource: row.resource, amount: sign }],
    );
  };

  return (
    <div className="trade-res-wrap" data-testid={`trade-${side}-panel`}>
      <div className="trade-res-controls">
        <div className="trade-res-pills" role="group" aria-label={side === 'sell' ? t('ui.diplo.trade.spareRes') : t('ui.diplo.trade.availRes')}>
          {side === 'sell'
            ? sellable.map((item) => (
                <button
                  key={item.resource}
                  type="button"
                  className={`trade-res-pill${activeResource === item.resource ? ' on' : ''}`}
                  aria-pressed={activeResource === item.resource}
                  data-testid={`trade-res-${item.resource.toLowerCase()}`}
                  onClick={() => setPicked(item.resource)}
                >
                  <strong>{item.resource}</strong>
                  <span className="trade-res-count">{t('ui.diplo.trade.spareCount', { free: item.free, spare: item.spare })}</span>
                </button>
              ))
            : buyable.map((item) => (
                <button
                  key={item.resource}
                  type="button"
                  className={`trade-res-pill${activeResource === item.resource ? ' on' : ''}`}
                  aria-pressed={activeResource === item.resource}
                  data-testid={`trade-res-${item.resource.toLowerCase()}`}
                  onClick={() => setPicked(item.resource)}
                >
                  <strong>{item.resource}</strong>
                  <span className="trade-res-count">{t('ui.diplo.trade.across', { n: item.totalSpare, empires: counted(item.sellerCount, t('ui.diplo.trade.empireWordOne'), t('ui.diplo.trade.empireWordMany'), t('ui.diplo.trade.empireWordFew')) })}</span>
                </button>
              ))}
        </div>
        <div className="trade-pay-toggle" role="group" aria-label={t('ui.diplo.trade.payment')}>
          <button
            type="button"
            className={`trade-pay-btn${paymentMode === 'lump' ? ' on' : ''}`}
            aria-pressed={paymentMode === 'lump'}
            data-testid="trade-pay-lump"
            onClick={() => onPaymentMode('lump')}
          >
            {t('ui.diplo.trade.lump')}
          </button>
          <button
            type="button"
            className={`trade-pay-btn${paymentMode === 'gpt' ? ' on' : ''}`}
            aria-pressed={paymentMode === 'gpt'}
            data-testid="trade-pay-gpt"
            onClick={() => onPaymentMode('gpt')}
          >
            {t('ui.diplo.trade.gptPay', { n: GPT_DEAL_TURNS })}
          </button>
        </div>
      </div>

      <p className="trade-res-hint muted">
        {side === 'sell'
          ? t('ui.diplo.trade.leaseSell', { resource: activeResource, turns: RESOURCE_DEAL_TURNS })
          : t('ui.diplo.trade.leaseBuy', { resource: activeResource, turns: RESOURCE_DEAL_TURNS })}
      </p>

      {rows.length === 0 ? (
        <div className="trade-empty" data-testid="trade-res-empty">
          <p className="muted">{t('ui.diplo.trade.noMetRes', { resource: activeResource })}</p>
        </div>
      ) : (
        <div className="trade-scroll" role="region" aria-label={t('ui.diplo.trade.offersAria', { side: t(side === 'sell' ? 'ui.diplo.trade.sell' : 'ui.diplo.trade.buy'), resource: activeResource })} tabIndex={0}>
          <table className="trade-grid trade-res-grid">
            <thead>
              <tr>
                <th scope="col">{t('ui.diplo.panel.empire')}</th>
                <th scope="col">{side === 'sell' ? t('ui.diplo.trade.theirOffer') : t('ui.diplo.trade.price')}</th>
                <th scope="col">{t('ui.diplo.trade.action')}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => {
                const state = row.relation?.state ?? 'War';
                const empire = empireTitle(view, row.team);
                const price = resourcePriceSummary(row);
                return (
                  <tr
                    key={row.team}
                    data-testid="trade-res-row"
                    data-team={row.team}
                    data-status={row.status}
                    style={{ ['--empire' as string]: playerColor(empireMembers(view, row.team)[0]?.id) }}
                  >
                    <th scope="row">
                      <span className="trade-empire">
                        <EmpireMark view={view} team={row.team} size={26} />
                        <span className="trade-empire-text">
                          <strong>{empire}</strong>
                          <span className="trade-empire-meta">
                            <RelationBadge kind={state} size={13} />
                            {side === 'buy' && row.theirSpare > 0 && (
                              <small className="trade-spare-tag">{t('ui.diplo.trade.spareTag', { n: row.theirSpare, resource: row.resource })}</small>
                            )}
                          </span>
                        </span>
                      </span>
                    </th>
                    <td>
                      <span className={`trade-cell ${price.tone}`} data-testid="trade-res-price" data-status={row.status}>
                        <span className="trade-cell-value"><Amounts text={price.headline} /></span>
                        {price.detail && <span className="trade-cell-detail"><Amounts text={price.detail} /></span>}
                      </span>
                    </td>
                    <td>
                      <div className="trade-res-actions">
                        {row.status === 'queued' ? (
                          <span className="trade-cell queued" data-testid="trade-res-queued">
                            <span className="trade-cell-value"><span className="trade-check" aria-hidden="true">✓</span> {t('ui.diplo.trade.queuedWord')}</span>
                            <button
                              type="button"
                              className="trade-cancel"
                              aria-label={t('ui.diplo.trade.cancelRes', { resource: row.resource, empire })}
                              onClick={() => cancelQueued(row)}
                            >
                              {t('ui.diplo.trade.cancel')}
                            </button>
                          </span>
                        ) : (
                          <>
                            {row.canQuickOffer && (
                              <button
                                type="button"
                                className="btn primary trade-propose-btn"
                                data-testid="trade-res-propose"
                                aria-label={t('ui.diplo.trade.proposeAria', { side: t(side === 'sell' ? 'ui.diplo.trade.sell' : 'ui.diplo.trade.buy'), resource: row.resource, prep: t(side === 'sell' ? 'ui.diplo.trade.to' : 'ui.diplo.trade.from'), empire, price: price.headline })}
                                onClick={() => quickPropose(row)}
                              >
                                {t('ui.diplo.trade.propose')}
                              </button>
                            )}
                            {row.canOpenDeal && row.status !== 'refused' && row.status !== 'no_answer' && (
                              <button
                                type="button"
                                className="btn quiet trade-customize-btn"
                                data-testid="trade-res-customize"
                                aria-label={t('ui.diplo.trade.customizeAria', { resource: row.resource, empire, with: withPeople(empire) })}
                                onClick={() => openCustom(row)}
                              >
                                {t('ui.diplo.trade.customize')}
                              </button>
                            )}
                          </>
                        )}
                      </div>
                      {row.replaces && <p className="trade-note" data-testid="trade-res-replaces">{row.replaces}</p>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export function QuickTradeView({ view, orders, unmetCount, onOpenDeal }: {
  view: PlayerView;
  orders: Order[];
  unmetCount: number;
  onOpenDeal: (team: TeamId, kind: TreatyKind, gold: number | null, gpt?: number, resources?: ResourceTerm[]) => void;
}) {
  useLanguage();
  useEffect(() => { useAdvisor.getState().markSeen('quickTrade', view.turn); }, [view.turn]);
  const touch = useCoarsePointer();
  const [subTab, setSubTab] = useState<QuickDealsTab>('treaties');
  const [paymentMode, setPaymentMode] = useState<PaymentMode>('lump');
  const rows = useTradeRows(view, orders);
  const sellableCount = useMemo(() => sellableResources(view, orders).length, [view, orders]);
  const buyableCount = useMemo(() => buyableResources(view, orders).length, [view, orders]);

  // Empires in the rivals table's order (VP), one row each.
  const firstTreaty = TRADE_TREATIES[0];
  const teams = (firstTreaty ? rows.get(firstTreaty) ?? [] : []).map((r) => r.team)
    .sort((a, b) => view.standings.findIndex((s) => s.team === a) - view.standings.findIndex((s) => s.team === b));
  const cell = (team: TeamId, kind: TreatyKind) => rows.get(kind)?.find((r) => r.team === team);

  return <section className="quick-trade" aria-label={t('ui.diplo.trade.quickAria')} data-testid="quick-trade">
    <div className="trade-toolbar">
      <div className="trade-subtabs" role="tablist" aria-label={t('ui.diplo.trade.sections')}>
        <button
          type="button"
          role="tab"
          aria-selected={subTab === 'treaties'}
          className={`trade-subtab${subTab === 'treaties' ? ' on' : ''}`}
          data-testid="quick-deals-tab-treaties"
          onClick={() => setSubTab('treaties')}
        >
          {t('ui.diplo.trade.treaties')}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={subTab === 'sell'}
          className={`trade-subtab${subTab === 'sell' ? ' on' : ''}`}
          data-testid="quick-deals-tab-sell"
          onClick={() => setSubTab('sell')}
        >
          {t('ui.diplo.trade.sell')}{sellableCount > 0 && <span className="trade-tab-badge">{sellableCount}</span>}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={subTab === 'buy'}
          className={`trade-subtab${subTab === 'buy' ? ' on' : ''}`}
          data-testid="quick-deals-tab-buy"
          onClick={() => setSubTab('buy')}
        >
          {t('ui.diplo.trade.buy')}{buyableCount > 0 && <span className="trade-tab-badge">{buyableCount}</span>}
        </button>
      </div>
      <div className="trade-treasury" data-testid="trade-treasury">
        {t('ui.diplo.trade.youHave')} <Amount n={Math.max(0, freeGold(view, orders))} unit="Gold" /> · +{freeGpt(view, orders)}{t('ui.diplo.chip.turn')}
      </div>
    </div>

    {subTab === 'treaties' ? (
      <>
        <p className="trade-summary">{t('ui.diplo.trade.summary')}<strong>{t('ui.diplo.trade.openPrice', { how: t(touch ? 'ui.diplo.trade.tap' : 'ui.diplo.trade.click') })}</strong></p>
        <p className="trade-legend muted"><span className="gain">{t('ui.diplo.trade.goldPlus', { n: 40 })}</span>{t('ui.diplo.trade.legendPay')}<span className="cost">{t('ui.diplo.trade.goldMinus', { n: 40 })}</span>{t('ui.diplo.trade.legendYou')}<span>{t('ui.diplo.trade.freeWord')}</span>{t('ui.diplo.trade.legendFree')}</p>
        {teams.length === 0 ? <div className="trade-empty" data-testid="trade-empty">
          <span className="diplo-empty-emblem" aria-hidden="true">
            <TreatyEmblem kind="OpenBorders" size={38} />
          </span>
          <StarDivider className="diplo-empty-divider" />
          <p className="muted">{t('ui.diplo.trade.noneMet')}</p>
        </div> : <div className="trade-scroll" role="region" aria-label={t('ui.diplo.trade.prices')} tabIndex={0}>
          <table className="trade-grid">
            <thead><tr>
              <th scope="col">{t('ui.diplo.panel.empire')}</th>
              {TRADE_TREATIES.map((k) => <th scope="col" key={k}><span className="trade-head"><TreatyEmblem kind={k} size={16} />{treatyLabel(k)}</span></th>)}
            </tr></thead>
            <tbody>{teams.map((team) => {
              const relation = firstTreaty ? cell(team, firstTreaty)?.relation : undefined;
              const state = relation?.state ?? 'War';
              const joinWar = cell(team, 'Alliance')?.joinWar;
              return <tr key={team} data-testid="trade-row" data-team={team} style={{ ['--empire' as string]: playerColor(empireMembers(view, team)[0]?.id) }}>
                <th scope="row">
                  <span className="trade-empire">
                    <EmpireMark view={view} team={team} size={26} />
                    <span className="trade-empire-text">
                      <strong>{empireTitle(view, team)}</strong>
                      <RelationBadge kind={state} size={13} />
                      {joinWar && <small className="trade-note" data-testid="trade-join-war">{t('ui.diplo.trade.allianceJoin', { line: getLanguage() === 'ru' ? joinWar : joinWar.charAt(0).toLowerCase() + joinWar.slice(1) })}</small>}
                    </span>
                  </span>
                </th>
                {TRADE_TREATIES.map((k) => {
                  const row = cell(team, k);
                  return <td key={k}>{row && <TradeCell row={row} kind={k} empire={empireTitle(view, team)} onOpenDeal={onOpenDeal} />}</td>;
                })}
              </tr>;
            })}</tbody>
          </table>
        </div>}
      </>
    ) : (
      <ResourceTradeSection
        view={view}
        orders={orders}
        side={subTab}
        paymentMode={paymentMode}
        onPaymentMode={setPaymentMode}
        onOpenDeal={onOpenDeal}
      />
    )}

    {unmetCount > 0 && <p className="trade-unmet muted" data-testid="trade-unmet">
      <span className="relations-unknown" aria-hidden="true">?</span>
      <span><strong>{counted(unmetCount, t('ui.diplo.panel.unmetWordOne'), t('ui.diplo.panel.unmetWordMany'), t('ui.diplo.panel.unmetWordFew'))}{t('ui.diplo.panel.unmetRest')}</strong> {t('ui.diplo.trade.dealsNeed')}</span>
    </p>}
  </section>;
}
