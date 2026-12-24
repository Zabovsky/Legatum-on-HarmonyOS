// A build's detail (docs/design/phone-native/02-spec.md, section 8, Build detail): tapping a card swaps the city tray's
// content for the item. Its painting, name and class in words, its stats as icon-and-number tiles, one line of effect.
// While the city is idle, Build is the one filled button; while it is making something, + Queue is, and Build now
// (which sets the work in progress aside) is quiet: the filled button never throws work away. Buy stays quiet; an item
// not available yet shows only why (and + Queue when it can wait behind what it needs). Replacing a build or buying names what happened with Undo (G17).
import { useMemo } from 'react';
import { isNoGoldPlayer, sameItem } from '../../data';
import { feel } from '../../feel';
import { tombOnAfterOrders } from '../../goalCities';
import { useGame } from '../../store';
import type { CityView, PlayerView } from '../../types';
import { Icon, Tip, YieldIcon } from '../../ui/index';
import { purchasePreviews } from '../../ui/productionPurchases';
import { LineIcon } from '../kit/lineIcons';
import { showsWhereToBuild, whereToBuild } from '../../whereToBuild';
import { detailFacts, greatWork, shortBuyWhy, type BuildCard } from './cityCards';
import { ItemPicture } from './CityTray';
import { QUEUE_MAX, type CityOrders } from './useCityOrders';
import { formatNumber } from '../../l10n/numbers';
import { t } from '../../l10n';
import { useLanguage } from '../../l10n/useLanguage';


export function BuildDetail({ card, city, view, act, onBack, onWhere }: { card: BuildCard; city: CityView; view: PlayerView; act: CityOrders; onBack: () => void; onWhere?: () => void }) {
  useLanguage();
  const client = useGame((s) => s.client);
  const orders = useGame((s) => s.orders[s.seat]) ?? [];
  const errors = useGame((s) => s.errors[s.seat]) ?? [];
  const faction = view.players.find((p) => p.id === city.owner)?.faction;
  const purchases = useMemo(() => purchasePreviews(client, city, view, orders, errors), [client, city, view, orders, errors]);
  const facts = detailFacts(card, view, city);
  const noGold = isNoGoldPlayer(view);
  const done = view.finished;
  const active = card.state === 'active';
  const headOnly = act.queue.length === 0;
  const replacing = !!act.producing && !sameItem(act.producing, card.item);
  const site = card.item.kind === 'Wonder' ? card.item.building : null;
  // A terrain improvement with several free tiles: Build, + Queue and Buy first ask for its tile on the map.
  const aim = card.item.kind === 'Improvement' && card.tiles > 1 ? card.item.improvement : null;
  // A costly building is worth comparing across your cities (the old panel's Where to build).
  const where = useMemo(() => (card.item.kind === 'Building' && onWhere ? whereToBuild(view, card.item, orders) : null), [card.item, view, orders, onWhere]);
  const compare = !!where && showsWhereToBuild(where);

  // Build: an item not ready says why in its place; a tile-placed build asks for its tile first.
  // Walls work under attack starts and collects Production; it only can't finish yet.
  const startable = card.state === 'ready' || !!card.underAttack;
  const canBuild = !done && !active && startable;
  const build = () => {
    if (!canBuild) return;
    if (site && card.unplaced) { act.place(site, 'build'); return; }
    if (aim) { act.placeImprovement(aim, 'build'); return; }
    act.build(card.item);
    feel.commit();
    onBack();
  };
  // + Queue: a build short of supply can wait behind other work, never at the head of an empty queue.
  const canQueue = !done && (card.state !== 'notyet' || card.queueable) && !card.duplicate && !act.full && !(card.state === 'blocked' && !startable && headOnly)
    && act.queue.length + card.chain.length <= QUEUE_MAX;
  // The city is making something else: queueing behind it is the safe default.
  // While the Royal Tomb stops the city nothing is built now, so queueing is the one offer (legatum-ui). A build whose
  // progress already covers its cost still finishes, so it has turns and keeps its buttons.
  const tomb = city.owner === view.me && tombOnAfterOrders(view, orders) && !((card.option?.turns ?? -1) > 0);
  const busy = tomb || (!!act.producing && !active);
  const buildFilled = canBuild && !busy;
  const queueFilled = canQueue && (busy || card.state === 'notyet');
  const notYet = card.state === 'notyet';
  // An upgrade whose building is missing here queues behind it, with it when it is not queued yet ("+ Queue after Granary").
  const queue = () => {
    if (!canQueue) return;
    if (site && card.unplaced) act.place(site, 'queue');
    else if (aim) act.placeImprovement(aim, 'queue');
    else act.append(card.chain.length ? card.chain : [card.item], card.key);
  };
  const queueWord = card.chain.length > 1 && card.after ? t('ui.city.detail.queueAfter', { name: card.after }) : t('ui.city.detail.queue');
  const flash = act.flash?.key === card.key ? act.flash.label : null;
  const allFlash = act.flash?.key === `all:${card.key}` ? act.flash.label : null;

  const purchase = card.option ? purchases.options.get(card.key) : undefined;
  const buyable = !noGold && card.state !== 'notyet' && !greatWork(card.item) && !!purchase;
  const price = purchase?.cost ?? null;
  const buyWhy = purchase && !purchase.selected && purchase.reason ? shortBuyWhy(purchase.reason, price, purchase.gold) : null;
  const buy = () => {
    if (!purchase || done) return;
    if (purchase.selected) { act.cancelBuy(card.item); return; }
    if (buyWhy) return;
    if (site && card.unplaced) { act.place(site, 'buy'); return; }
    if (aim) { act.placeImprovement(aim, 'buy'); return; }
    act.buy(card.item, price);
    onBack();
  };

  // The one line under the buttons: why it cannot start, else what buying leaves in the treasury.
  const needGold = purchase && !purchase.selected && purchase.reason && price !== null
    && /^Not enough Gold|^Costs \d+ Gold\. You have/.test(purchase.reason) ? price - purchase.gold : null;
  const why = card.underAttack && !tomb ? t('ui.city.detail.canFinishUnderAttack')
    : card.state === 'notyet' || card.state === 'blocked' ? card.why
    : active ? tomb ? t('ui.city.detail.tombWait') : t('ui.city.detail.cityBuildingIt', { city: city.name })
    : needGold !== null ? t('ui.city.detail.needMoreGold', { n: needGold })
    : buyable && buyWhy ? buyWhy
    : aim ? (card.tiles === 1 ? t('ui.city.detail.tilesChooseMapOne') : t(card.tiles % 10 >= 2 && card.tiles % 10 <= 4 && (card.tiles % 100 < 12 || card.tiles % 100 > 14) ? 'ui.city.detail.tilesChooseMapFew' : 'ui.city.detail.tilesChooseMapMany', { n: card.tiles }))
    : null;
  // Progress an earlier switch kept for this build (the old panel's "45/320 banked").
  const kept = card.kept > 0 && card.cost !== null ? t('ui.city.detail.keptBefore', { kept: card.kept, cost: card.cost }) : null;
  const after = buyable && !buyWhy && price !== null && !purchase!.selected ? t('ui.city.detail.goldIfBuy', { before: formatNumber(purchase!.gold), after: formatNumber(purchase!.gold - price) }) : null;

  return (
    <section className="m-fl m-tray m-build" data-testid="build-detail" data-advisor-detail="" data-item={card.key} aria-label={card.name}>
      <div className="m-th">
        <button type="button" className="m-x m-back" aria-label={t('ui.city.common.backTo', { name: city.name })} data-testid="build-detail-back" onClick={onBack}><LineIcon name="back" size={20} /></button>
        <h2>{card.name}</h2>
        <span className="m-grow" />
        <button type="button" className="m-x" aria-label={t('ui.city.common.closeNamed', { name: city.name })} onClick={() => useGame.getState().select(null)}><Icon name="ui-cross" size={16} /></button>
      </div>
      <div className="m-build-body">
        <ItemPicture item={card.item} faction={faction} size={84} className="m-build-pic" />
        <div className="m-build-facts">
          <span className="m-mut m-build-class">{facts.classLine}{card.where && card.item.kind !== 'Improvement' ? ` · ${card.where}` : ''}</span>
          <div className="m-tiles m-build-tiles">
            {facts.tiles.map((tile) => (
              <Tip key={tile.key} className="m-tile" content={tile.tip} summary={tile.tip}>
                <span className="m-tile-num">{tile.yieldIcon ? <YieldIcon k={tile.yieldIcon} size={15} /> : tile.icon === 'turns' || tile.icon === 'grow' ? <LineIcon name={tile.icon} size={16} /> : <Icon name={tile.icon} size={15} />}<b className={tile.bad ? 'm-neg' : undefined}>{tile.value}</b></span>
                {tile.word && <span className="m-sr">{tile.word}</span>}
              </Tip>
            ))}
          </div>
          <p className="m-build-effect" data-testid="build-effect">{facts.effect}</p>
        </div>
      </div>
      <div className="m-build-acts" data-advisor-actions="">
        {!notYet && !tomb && <button type="button" className={`m-btn${buildFilled ? ' pri' : ''} grow`} data-primary-action={buildFilled || undefined} data-advisor-action="build" data-testid="build-now"
          aria-label={replacing ? t('ui.city.detail.buildNowNamed', { name: card.name }) : t('ui.city.detail.buildNamed', { name: card.name })} disabled={!canBuild} onClick={build}>{active ? t('ui.city.detail.building') : replacing && startable ? t('ui.city.detail.buildNow') : t('ui.city.detail.build')}</button>}
        {(!notYet || card.queueable) && <button type="button" className={`m-btn${queueFilled ? ' pri' : ''} grow`} data-primary-action={queueFilled || undefined} data-advisor-action="queueBuild" data-testid="build-queue" aria-label={card.chain.length > 1 && card.after ? t('ui.city.detail.queueNamed', { name: card.name, name2: card.after }) : t('ui.city.detail.queueNamedOne', { name: card.name })} disabled={!canQueue} onClick={queue}>
          {flash ?? (card.duplicate ? t('ui.city.tray.queued') : act.full ? t('ui.city.detail.queueFull') : queueWord)}
        </button>}
        {buyable && <button type="button" className={`m-btn grow${purchase!.selected ? ' on' : ''}`} data-advisor-action="buyItem" data-testid="build-buy" aria-pressed={purchase!.selected}
          aria-label={purchase!.selected ? t('ui.city.detail.cancelBuying', { name: card.name }) : price === null ? t('ui.city.detail.buyNamed', { name: card.name }) : t('ui.city.detail.buyFor', { name: card.name, price })} disabled={done || (!purchase!.selected && !!buyWhy)} onClick={buy}>
          {purchase!.selected ? <><Icon name="ui-check" size={13} /> {t('ui.city.common.buying')}</> : <>{t('ui.city.common.buy')}{price !== null && <> <YieldIcon k="gold" size={13} />{formatNumber(price)}</>}</>}
        </button>}
      </div>
      <p className={`m-build-why${(card.state === 'notyet' && !card.queueable) || card.state === 'blocked' || (card.underAttack && !tomb) ? ' bad' : ''}`} data-testid="build-why">
        {kept && <span data-testid="build-kept">{kept}{why ?? after ? ' · ' : ''}</span>}{why ?? after ?? (kept ? '' : ' ')}
        {card.all.length > 1 && !done && <button type="button" className="m-link m-all" data-testid="queue-all" disabled={act.full}
          onClick={() => act.append(card.all, `all:${card.key}`)}>{allFlash ?? card.allLabel ?? t('ui.city.detail.queueAll', { n: card.all.length })}</button>}
        {compare && <button type="button" className="m-link m-all" data-testid="build-where" aria-label={t('ui.city.detail.whereToBuild', { name: card.name })}
          onClick={() => { onWhere!(); feel.select(); }}>{t('ui.city.detail.compare')}<span aria-hidden="true"> ›</span></button>}
      </p>
    </section>
  );
}
