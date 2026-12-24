// The city page (docs/design/phone-native/02-spec.md, section 8, City page): everything the tray leaves out, as 52 px
// rows in the sheet's language. What it makes and its queue, Automate, Gold to spend and Buy a tile, every build by
// kind, then the city itself: growth, defence, tiles, buildings, wonders and whatever its people or its situation add.
// A build row opens the build's detail in the tray (where a costly building is compared across your cities and an
// upgrade queues after its building). A captured city ends with Raze, which lists what it destroys before it is ordered.
// The desktop's full city panel is not opened from here: everything it lets you do is on this page or the tray.
import { useMemo, useState, type ReactNode } from 'react';
import { cityAutomationFocus } from '../../automation';
import { cityExposedLine } from '../../bombard';
import { capitalFallLine, publicCityBuy } from '../../buyCity';
import { capitalLine, capitalMark } from '../../capitalMark';
import { plannedGrowth } from '../../citiesOverview';
import { claimSummary, territoryCounts } from '../../cityProgress';
import { tileBuyState } from '../../cityTileBuy';
import { isGrow, isNoGoldPlayer, itemName, RULES } from '../../data';
import { empireOfPlayer } from '../../empires';
import { feel } from '../../feel';
import { cityDefenceTip, cityFireStatus, cityHealStatus } from '../../format';
import { WALLS_STONE } from '../../map/siegeMark';
import { GOAL_CITY_ICON, goalCitiesAt, goalCityLine, tombCityNote, tombOnAfterOrders } from '../../goalCities';
import { errorsWhere, isProductionOrder, orderCity, refusalLine, toggleBuyTile } from '../../orders';
import { projectedPopulationForRaze, razeLossLines, razeLosses } from '../../razeLosses';
import { captureBounty } from '../../foreignCity';
import { razeOffered, razeStep, withRaze, withoutRaze } from '../../razeOrders';
import { useGame } from '../../store';
import type { CityView, Order, PlayerView } from '../../types';
import { Icon, Tip, YieldIcon } from '../../ui/index';
import { purchasePreviews } from '../../ui/productionPurchases';
import { cityOccupiedLine } from '../../ui/forecastWarnings';
import { lockedWonders, otherWonderSite, ownWonder, yamRelayHint } from '../../wonderLocks';
import { WONDER_INFO, WONDER_PERCENT, cityWonders, wonderArt, wonderYieldWord } from '../../wonders';
import { LineIcon } from '../kit/lineIcons';
import { buildCards, cityNow, KIND_WORD, itemLabel, type BuildCard, type CardKind } from '../trays/cityCards';
import { CityStats, ItemPicture } from '../trays/CityTray';
import type { CityOrders } from '../trays/useCityOrders';
import { formatNumber } from '../../l10n/numbers';
import { t } from '../../l10n';
import { useLanguage } from '../../l10n/useLanguage';
import { counted } from '../../plural';

const turnWord = (n: number) => counted(n, t('names.counted.turn.one'), t('names.counted.turn.many'), t('names.counted.turn.few'));

const Chev = () => <Icon name="ui-chevron-down" size={14} className="m-chev" />;

function Row({ art, line, sub, end, onClick, testId, advisor, tone }: { art: ReactNode; line: ReactNode; sub?: ReactNode; end?: ReactNode; onClick?: () => void; testId?: string; advisor?: string; tone?: 'alarm' }) {
  const inner = <>{art}<span className="m-row-text"><span className="m-row-line">{line}</span>{sub && <small>{sub}</small>}</span>{end}</>;
  return <li data-testid={testId}>{onClick
    ? <button type="button" className={`m-row${tone ? ` ${tone}` : ''}`} data-advisor-target={advisor} onClick={onClick}>{inner}</button>
    : <div className={`m-row${tone ? ` ${tone}` : ''}`}>{inner}</div>}</li>;
}
const Emblem = ({ children, tone }: { children: ReactNode; tone?: 'alarm' | 'good' }) => <span className={`m-row-art m-emblem${tone ? ` ${tone}` : ''}`}>{children}</span>;

export function CityPage({ city, view, act, onClose, onDetail }: { city: CityView; view: PlayerView; act: CityOrders; onClose: () => void; onDetail: (key: string) => void }) {
  useLanguage();
  const client = useGame((s) => s.client);
  const orders = useGame((s) => s.orders[s.seat]) ?? [];
  const errors = useGame((s) => s.errors[s.seat]) ?? [];
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set());
  // Raze asks first, in place: what it destroys, then Keep or Raze.
  const [razeAsk, setRazeAsk] = useState(false);
  const purchases = useMemo(() => purchasePreviews(client, city, view, orders, errors), [client, city, view, orders, errors]);

  const d = city.detail!;
  const owner = view.players.find((p) => p.id === city.owner);
  const faction = owner?.faction;
  /** The Walls bar under the owner's own name ("Alpine Redoubt"), as on every surface that labels it. */
  const wallsName = itemName({ kind: 'Building', building: 'Walls' }, faction);
  const done = view.finished;
  const noGold = isNoGoldPlayer(view);
  const automated = !!cityAutomationFocus(city.id, view, orders);
  const now = cityNow({ view, city, orders }, automated);
  const occupied = cityOccupiedLine(view, city);
  const cards = occupied ? [] : buildCards({ view, city, orders }, null);
  const refused = errorsWhere(orders, errors, (o) => isProductionOrder(o, city.id))[0];
  const buying = orders.find((o): o is Extract<Order, { type: 'BuyItem' }> => o.type === 'BuyItem' && o.city === city.id);
  const buyingPrice = buying ? [...purchases.options.values()].find((p) => p.selected)?.cost ?? null : null;
  const tile = tileBuyState(city, view, orders, errors);
  const { growth, taken: foodTaken, razing, turns: buildTurns } = plannedGrowth(view, city, orders);
  const claim = claimSummary(city, view);
  const counts = territoryCounts(d);
  const mark = capitalMark(view, city);
  const fall = capitalFallLine(view, city);
  const exposed = cityExposedLine(view, city);
  const fire = cityFireStatus(view, city);
  const heal = cityHealStatus(city);
  const wonders = cityWonders(view, city);
  const based = (view.aircraft ?? []).filter((a) => a.city === city.id);
  const idle = d.idle_buildings ?? [];
  const egyptBuilding = faction === 'Egypt' && !!act.producing && !isGrow(act.producing);
  // Offered only while there is surplus Food to grow on instead.
  const growOption = egyptBuilding ? d.options.find((o) => isGrow(o.item) && (!o.yields || o.yields.total.food > 2 * city.population)) : undefined;
  // The catalogue by kind, each folded to its best few (units by upgrade line; an older unit only in the open list,
  // after its line's lead). A kind with a single build joins the others under "Other builds".
  // The world wonders this city can't start and the one you built close the World wonders group, which then stands
  // even with one card or none; the Mongols' Yam Relay line closes Buildings (the old panel's locked list and hint).
  const locked = occupied ? [] : lockedWonders(view, city);
  const built = occupied ? null : ownWonder(view);
  const yam = occupied ? null : yamRelayHint(view, city);
  const otherWonder = otherWonderSite(view, city);
  const wonderRows = locked.length > 0 || !!built;
  const byKind = new Map<CardKind, BuildCard[]>();
  for (const c of cards) byKind.set(c.kind, [...(byKind.get(c.kind) ?? []), c]);
  if (wonderRows && !byKind.has('wonder')) byKind.set('wonder', []);
  const groups: { key: string; title: string; list: BuildCard[] }[] = [];
  const singles: BuildCard[] = [];
  for (const [kind, list] of byKind) {
    if (list.filter((c) => !c.olderOf).length > 1 || (kind === 'wonder' && wonderRows)) groups.push({ key: kind, title: KIND_WORD[kind], list });
    else singles.push(...list);
  }
  if (singles.length) groups.push({ key: 'other', title: groups.length ? t('ui.city.page.otherBuilds') : t('ui.city.page.builds'), list: singles });
  // Projects come last, whatever order the cards arrived in.
  groups.sort((a, b) => Number(a.key === 'project') - Number(b.key === 'project'));
  const yamHome = groups.find((g) => g.key === 'building')?.key ?? groups.find((g) => g.key !== 'project')?.key ?? null;
  // What a captor would take from your treasury with this city (Switzerland), once it is worth defending over.
  const bounty = captureBounty(view, city);
  // The captor's take is a standing fact: alarm only while the city is under attack or an enemy stands next to it.
  const danger = !!(d.attacked_last_turn || d.heal_blocked || d.walls_blocked);
  // A refused order sits under the row it concerns: Raze's in the Raze row, a purchase's under Gold, the rest under
  // Production.
  const refusedOf = (pred: (o: Order) => boolean) => errorsWhere(orders, errors, (o) => orderCity(o) === city.id && !isProductionOrder(o, city.id) && pred(o));
  const razeRefused = refusedOf((o) => o.type === 'Raze');
  const goldRefused = refusedOf((o) => o.type === 'BuyTile' || o.type === 'BuyItem');
  const otherRefused = refusedOf((o) => o.type !== 'Raze' && o.type !== 'BuyTile' && o.type !== 'BuyItem');
  const refusedRows = (list: string[], key: string) => list.map((m, i) => <Row key={`${key}-${i}`} testId="city-order-refused" tone="alarm" art={<Emblem tone="alarm"><Icon name="ui-alert" size={18} /></Emblem>} line={<b>{t('ui.city.page.orderRefused')}</b>} sub={refusalLine(m)} />);
  // A Byzantium that could buy this city now: its price, and what raises it (the old panel's offer line).
  const offer = publicCityBuy(view, city.id);
  // Raze (rules 151 and 160): only a city you captured, never an original capital.
  const raze = razeOffered(city);
  const step = razeStep(city, orders);
  const razePop = projectedPopulationForRaze(city, orders, tombOnAfterOrders(view, orders), view);
  const razeTurns = Math.max(1, razePop);
  const razeLeft = turnWord(razeTurns);
  const goldPerPop = RULES.razeGoldPerPopulation;
  const razeLoss = razeAsk ? razeLossLines(razeLosses(view, city, orders)) : [];
  const editOrders = useGame.getState().editOrders;
  const meter = (value: number, max: number, color: string) => <span className="m-meter m-row-meter" role="img" aria-label={t('ui.city.cards.xOfY', { a: value, b: max })}><i style={{ width: `${Math.min(100, Math.round((100 * value) / Math.max(1, max)))}%`, background: color }} /></span>;
  const kicker = t(city.is_capital ? 'ui.city.page.kickerCapital' : 'ui.city.page.kickerCity', { pop: city.population });
  const gold = formatNumber(purchases.gold);
  // A row past the fold stays mounted, hidden, so the advisor can find it and ring the All row first.
  const buildRow = (c: BuildCard, older = false, hidden = false) => <li key={c.key} hidden={hidden}><button type="button" className={`m-row${c.state === 'notyet' || older ? ' quiet' : ''}${older ? ' m-row-older' : ''}`} data-advisor-build="" data-item={c.key} data-name={c.name} data-unavailable={c.state === 'notyet' || undefined}
    onClick={() => { onDetail(c.key); feel.select(); }}>
    <ItemPicture item={c.item} faction={faction} size={40} className="m-row-art" />
    <span className="m-row-text"><span className="m-row-line"><b>{c.name}</b>{c.state === 'active' ? t('ui.city.page.buildingSuffix') : c.queued ? t('ui.city.page.queuedSuffix') : ''}</span>
      <small>{c.state === 'notyet' ? (c.queueable ? c.why : t('ui.city.page.notYetDot', { why: c.why ?? '' })) : c.state === 'blocked' ? c.why
        : c.rate ?? <span className="m-figs"><YieldIcon k={c.costUnit === 'Food' ? 'food' : 'production'} size={13} />{c.cost}{c.noOutput ? t('ui.city.page.noOutputSuffix') : c.turns !== null && <><LineIcon name="turns" size={13} />{c.turns}</>}
          {c.note ? ` · ${c.note}` : ''}{c.where ? ` · ${c.where}` : ''}{c.tiles > 1 ? t('ui.city.page.tilesToChoose', { n: c.tiles }) : ''}</span>}</small></span>
    <Chev />
  </button></li>;
  const SHOWN = 3;
  // One kind of build as a section, folded to its best few.
  const groupView = (g: { key: string; title: string; list: BuildCard[] }, extra: ReactNode = null) => {
    const leads = g.list.filter((c) => !c.olderOf);
    const all = open.has(g.key) || g.list.length <= SHOWN + 1;
    const folded = all ? [] : [...leads.slice(SHOWN), ...g.list.filter((c) => c.olderOf)];
    return <section key={g.key} aria-label={g.title} data-advisor-fold={all ? undefined : ''}>
      <h3 className="m-sec">{g.title}</h3>
      <ul className="m-rows" data-testid={`city-page-builds-${g.key}`}>
        {leads.flatMap((c, i) => [buildRow(c, false, !all && i >= SHOWN), ...g.list.filter((o) => o.olderOf === c.key).map((o) => buildRow(o, true, !all))])}
        {!all && <li><button type="button" className="m-row" data-testid={`city-page-all-${g.key}`} data-advisor-unfold="" onClick={() => setOpen(new Set([...open, g.key]))}>
          <span className="m-row-art m-emblem"><Icon name="ui-chevron-down" size={16} /></span>
          <span className="m-row-text"><span className="m-row-line"><b>{t('ui.city.page.allOf', { n: g.list.length, title: '' }).trim()}</b> {g.title.toLowerCase()}</span><small>{folded.map((c) => c.name).join(', ')}</small></span>
        </button></li>}
        {extra}
      </ul>
    </section>;
  };
  const yamRow = yam && <Row key="yam" testId="city-yam" art={<ItemPicture item={{ kind: 'Building', building: 'YamRelayStation' }} faction={faction} size={40} className="m-row-art" />} line={<b>{t('ui.city.page.yamStation')}</b>} sub={yam} />;
  const wonderExtra = <>
    {locked.length > 0 && (open.has('locked') ? locked.map((w) => <li key={w.building} data-testid="wonder-locked" data-wonder={w.building}><div className="m-row quiet">
      <ItemPicture item={{ kind: 'Building', building: w.building }} faction={faction} size={40} className="m-row-art" />
      <span className="m-row-text"><span className="m-row-line"><b>{w.name}</b> · <YieldIcon k="production" size={13} />{w.cost}</span><small>{w.blocker}</small></span>
    </div></li>)
      : <li><button type="button" className="m-row" data-testid="city-page-locked" onClick={() => setOpen(new Set([...open, 'locked']))}>
        <span className="m-row-art m-emblem"><Icon name="mark-lock" size={18} /></span>
        <span className="m-row-text"><span className="m-row-line"><b>{t(locked.length === 1 ? 'ui.city.page.lockedWondersOne' : locked.length % 10 >= 2 && locked.length % 10 <= 4 && (locked.length % 100 < 12 || locked.length % 100 > 14) ? 'ui.city.page.lockedWondersFew' : 'ui.city.page.lockedWondersMany', { n: locked.length })}</b></span>
          <small>{otherWonder ? t(otherWonder.now ? 'ui.city.page.otherWonderBuilding' : 'ui.city.page.otherWonderQueued', { city: otherWonder.city.name, building: itemName({ kind: 'Building', building: otherWonder.building }, faction) }) : t('ui.city.page.tapSeeNeeds')}</small></span>
        <Icon name="ui-chevron-down" size={16} />
      </button></li>)}
    {built && <Row testId="wonder-limit-used" art={<ItemPicture item={{ kind: 'Building', building: built }} faction={faction} size={40} className="m-row-art" />} line={<b>{t('ui.city.page.youBuilt', { building: itemName({ kind: 'Building', building: built }, faction) })}</b>}
      sub={t('ui.city.page.oneWonder')} />}
  </>;

  // It covers the map but asks no decision (data-dismissible, as the unit page): the advisor keeps teaching and rings
  // what is on it. Without the mark the advisor hid as the page opened for its ring, and the page shut again, in a loop.
  return <>
    <div className="m-dim" aria-hidden="true" onClick={onClose} />
    <section className="m-fl m-sheet m-city-page" role="dialog" aria-label={city.name} data-testid="city-page" data-game-overlay="" data-dismissible="city-page">
      <header className="m-unit-head">
        <span className="m-unit-who">
          <h2>{city.name}</h2>
          <span className="m-mut">{kicker}</span>
        </span>
        <button type="button" className="m-x" aria-label={t('ui.city.common.closeNamed', { name: city.name })} data-testid="city-page-close" onClick={onClose}><Icon name="ui-cross" size={16} /></button>
      </header>
      <div className="m-sheet-body">
        <div className="m-cstats big" data-testid="city-page-yields"><CityStats city={city} view={view} big /></div>

        <h3 className="m-sec">{t('ui.city.yields.production')}</h3>
        <ul className="m-rows" data-testid="city-page-production">
          {occupied && <Row testId="city-occupied" tone="alarm" art={<Emblem tone="alarm"><Icon name="mark-lock" size={18} /></Emblem>} line={<b>{t('ui.city.page.occupied')}</b>} sub={occupied} />}
          {refused && <Row testId="production-refused" tone="alarm" art={<Emblem tone="alarm"><Icon name="ui-alert" size={18} /></Emblem>} line={<b>{t('ui.city.page.buildRefused')}</b>} sub={t('ui.city.page.refusalTail', { line: refusalLine(refused) })} />}
          {refusedRows(otherRefused, 'other')}
          {now.item ? <li data-testid="city-page-now"><div className="m-row">
            <ItemPicture item={now.item} faction={faction} size={40} className="m-row-art" />
            <span className="m-row-text"><span className="m-row-line"><b>{now.name}</b></span><small>{now.level ? `${now.level} · ` : now.cost !== null ? `${t('ui.city.cards.xOfY', { a: now.stored, b: now.cost })} · ` : ''}{now.status}</small></span>
            {now.cost !== null && meter(now.stored, now.cost, now.underAttack ? 'var(--muted)' : 'var(--y-production)')}
            {!done && <button type="button" className="m-x m-qx" aria-label={t('ui.city.page.stopBuilding', { name: now.name })} onClick={act.stop}><Icon name="ui-cross" size={12} /></button>}
          </div></li>
            : !occupied && <Row art={<Emblem><Icon name="city" size={18} /></Emblem>} line={now.choose ? <b>{t('ui.city.tray.chooseBuilds', { city: city.name })}</b> : <b>{automated ? t('ui.city.cards.nowAutomateAtEnd') : t('ui.city.cards.nowNothing')}</b>} sub={now.choose ? t('ui.city.cards.nowPickBelow') : undefined} />}
          {now.rows.map((r) => <li key={r.key} data-testid="city-page-queue-row"><div className="m-row">
            <ItemPicture item={r.item} faction={faction} size={40} className="m-row-art" />
            <span className="m-row-text"><span className="m-row-line">{r.index + 1}. <b>{r.name}</b></span>{r.note && <small>{r.note}</small>}</span>
            {!done && <button type="button" className="m-x m-qx" aria-label={t('ui.city.page.moveUp', { name: r.name })} onClick={() => act.moveUp(r.index)}><LineIcon name="up" size={16} /></button>}
            {!done && <button type="button" className="m-x m-qx" aria-label={t('ui.city.page.removeFromQueue', { name: r.name })} onClick={() => act.remove(r.index)}><Icon name="ui-cross" size={12} /></button>}
          </div></li>)}
          {now.setAside && <Row testId="city-set-aside" art={<Emblem><Icon name="ui-check" size={18} /></Emblem>} line={<b>{t('ui.city.page.setAside', { name: now.setAside.name, progress: now.setAside.progress, what: t(faction === 'Egypt' ? 'ui.city.yields.food' : 'ui.city.yields.production') })}</b>}
            sub={t('ui.city.page.setAsideSub')} />}
          {now.banked.length > 0 && <Row testId="city-banked" art={<Emblem><YieldIcon k="production" size={18} /></Emblem>} line={<b>{t('ui.city.page.bankedTitle')}</b>}
            sub={now.banked.map((b) => t('ui.city.page.bankedRow', { name: b.name, progress: b.progress, cost: b.cost === null ? '' : t('ui.city.page.bankedCost', { cost: b.cost }), why: b.why ? t('ui.city.page.bankedWhy', { why: `${b.why.charAt(0).toLowerCase()}${b.why.slice(1)}` }) : '' })).join(' · ')} />}
          {d.wonder_lost && !now.item && act.queue.length > 0 && <Row art={<Emblem><Icon name="ui-alert" size={18} /></Emblem>} line={<b>{t('ui.city.page.lostTo', { building: itemName({ kind: 'Building', building: d.wonder_lost.building }, faction), winner: empireOfPlayer(view, d.wonder_lost.winner) })}</b>}
            sub={t('ui.city.page.resume', { name: itemLabel(view, city, act.queue[0]!) })} onClick={done ? undefined : act.resume} />}
          {growOption && <Row advisor="egyptGrow" testId="egypt-grow-instead" art={<ItemPicture item={growOption.item} faction={faction} size={40} className="m-row-art" />} line={<b>{t('ui.city.page.growInstead')}</b>}
            sub={t('ui.city.page.surplusInto', { item: act.producing ? itemName(act.producing, faction) : t('ui.city.page.buildWord') })} onClick={done ? undefined : () => act.build(growOption.item)} end={<Chev />} />}
          {!occupied && <li data-testid="city-automate"><button type="button" className="m-row" data-advisor-target="automate" aria-pressed={automated} disabled={done}
            onClick={() => { act.automate(!automated); feel.select(); }}>
            <span className="m-row-art m-emblem"><YieldIcon k="production" size={18} /></span>
            <span className="m-row-text"><span className="m-row-line"><b>{t('ui.city.page.automate')}</b></span><small>{automated ? t('ui.city.page.automateOnSub') : t('ui.city.page.automateOffSub')}</small></span>
            <span className={`m-switch${automated ? ' on' : ''}`} aria-hidden="true"><i /></span>
          </button></li>}
        </ul>

        {!noGold && <>
          <h3 className="m-sec">{t('ui.city.page.goldSection')}</h3>
          <ul className="m-rows" data-testid="city-page-gold">
            {buying && <Row testId="pending-purchase" art={<ItemPicture item={buying.item} faction={faction} size={40} className="m-row-art" />} line={t('ui.city.page.buyingItem', { item: itemLabel(view, city, buying.item) })}
              sub={`${buyingPrice ? t('ui.city.page.arrivesTurnEndPrice', { price: buyingPrice }) : t('ui.city.page.arrivesTurnEnd')} · ${t('ui.city.page.tapCancel')}`} onClick={done ? undefined : () => act.cancelBuy(buying.item)} />}
            {occupied ? <Row art={<Emblem><YieldIcon k="gold" size={20} /></Emblem>} line={t('ui.city.page.goldToSpend', { gold })} sub={t('ui.city.page.onePurchasePerCity')} />
              : tile.queued
              ? <Row testId="city-buy-tile" advisor="buyTile" art={<Emblem><Icon name="ui-check" size={18} /></Emblem>} line={t('ui.city.page.buyTilePrice', { what: tile.queued.what })} sub={t('ui.city.page.buyTileQueuedSub', { price: tile.queued.price })}
                onClick={done ? undefined : () => useGame.getState().editOrders((o) => toggleBuyTile(o, city.id, tile.queued!.tile))} />
              : <li data-testid="city-buy-tile"><button type="button" className="m-row" data-advisor-target="buyTile" disabled={done || !!tile.reason} onClick={() => { onClose(); act.buyTile(); }}>
                <span className="m-row-art m-emblem"><YieldIcon k="gold" size={18} /></span>
                <span className="m-row-text"><span className="m-row-line"><b>{t('ui.city.page.buyTile')}</b></span><small>{tile.reason ? t('ui.city.page.buyTileReason', { reason: tile.reason, gold }) : t('ui.city.page.buyTileFrom', { cheapest: tile.cheapest ?? '—', gold })}</small></span>
                {!tile.reason && <Chev />}
              </button></li>}
            {refusedRows(goldRefused, 'gold')}
          </ul>
        </>}

        <h3 className="m-sec">{t('ui.city.page.growthDefence')}</h3>
        <ul className="m-rows" data-testid="city-page-city">
          {growth && <li><Tip as="div" className="m-row" content={growth.state === 'growing' ? t('ui.city.page.growTip', { threshold: d.growth_threshold, stored: d.food_stored }) : razing ? t('ui.city.page.razingPaused', { city: city.name }) : foodTaken ? foodTaken.why : t('ui.city.page.growTipRule')}>
            <span className="m-row-art m-emblem"><LineIcon name="grow" size={20} /></span>
            <span className="m-row-text"><span className="m-row-line"><b>{growth.state === 'growing' && growth.turns !== null ? t('ui.city.page.growIn', { to: city.population + 1, turns: turnWord(growth.turns) }) : growth.state === 'starving' ? t('ui.city.growth.starving') : growth.state === 'resisting' ? t('ui.city.page.notGrowingResist') : razing ? t('ui.city.common.paused') : foodTaken ? foodTaken.word : growth.state === 'shortage' ? t('ui.city.growth.shortFood') : t('ui.city.growth.notGrowing')}</b></span>
              <small>{growth.state === 'starving' && growth.turns !== null ? t('ui.city.growth.losesOneIn', { turns: turnWord(growth.turns) }) : claim ? t('ui.city.page.nextTilePlace', { place: claim.place }) : t('ui.city.page.foodStoredOf', { stored: d.food_stored, threshold: d.growth_threshold })}</small></span>
            {meter(d.food_stored, d.growth_threshold, growth.state === 'starving' ? 'var(--bad)' : 'var(--y-food)')}
          </Tip></li>}
          {d.resistance > 0 && <Row tone="alarm" art={<Emblem tone="alarm"><Icon name="mark-lock" size={18} /></Emblem>} line={<b>{t('ui.city.page.resisting')}</b>} sub={t('ui.city.page.resistingSub', { turns: turnWord(d.resistance) })} />}
          <li data-testid="city-defence"><Tip as="div" className="m-row" content={cityDefenceTip(city, faction)}>
            <span className="m-row-art m-emblem"><Icon name="building-walls" size={20} /></span>
            {/* The bar in front is the title; health moves to the line under it, so 320 px never breaks after a dot. */}
            <span className="m-row-text">{(city.walls_max_hp ?? 0) > 0
              ? <><span className="m-row-line" data-testid="city-defence-line">{wallsName} <b>{city.walls_hp ?? 0}</b></span>
                <small>{t('ui.city.page.healthStrengthHeal', { hp: city.hp, strength: city.strength, heal: heal ? ` · ${heal.text}` : '' })}</small></>
              : <><span className="m-row-line" data-testid="city-defence-line">{t('ui.city.common.health')} <b>{city.hp}</b></span>
                <small>{t('ui.city.page.strengthOnly', { strength: city.strength, heal: heal ? ` · ${heal.text}` : '' })}</small></>}</span>
            {(city.walls_max_hp ?? 0) > 0 ? meter(city.walls_hp ?? 0, city.walls_max_hp ?? 0, WALLS_STONE) : meter(city.hp, city.max_hp, 'var(--good)')}
          </Tip></li>
          {bounty !== null && <Row testId="city-bounty" tone={danger ? 'alarm' : undefined} art={<Emblem tone={danger ? 'alarm' : undefined}><YieldIcon k="gold" size={18} /></Emblem>} line={t('ui.city.page.captorTakes', { gold: formatNumber(bounty) })}
            sub={city.is_capital ? t('ui.city.page.captorDoubled') : t('ui.city.page.captorShare')} />}
          <Row art={<Emblem><Icon name="city" size={18} /></Emblem>} line={t('ui.city.page.tilesWorked', { worked: counts.worked, owned: counts.owned })} sub={t('ui.city.page.worksEveryTile')} />
          {fire && <Row art={<Emblem><Icon name="mark-autofire" size={18} /></Emblem>} line={fire.text} />}
          {exposed && <li><Tip as="div" className="m-row alarm" content={t('ui.city.walls.bombardRule')}><span className="m-row-art m-emblem alarm"><Icon name="ui-alert" size={18} /></span><span className="m-row-text"><span className="m-row-line">{exposed}</span></span></Tip></li>}
          {mark && <Row art={<Emblem><Icon name="capital" size={18} /></Emblem>} line={<b>{t('ui.city.capital.originalCapital')}</b>} sub={capitalLine(view, mark)} />}
          {goalCitiesAt(view, city.id).map((g) => <Row key={g.kind} testId={`city-goal-${g.kind}`} art={<Emblem><Icon name={GOAL_CITY_ICON[g.kind]} size={18} /></Emblem>} line={goalCityLine(view, g)} />)}
          {now.tomb && <Row testId="city-tomb-work" art={<Emblem><Icon name="goal-royal-tomb" size={18} /></Emblem>} line={<b>{t('ui.city.goal.tombTitle')}</b>} sub={tombCityNote(growth?.state === 'growing', buildTurns === 1)} />}
          {fall && <Row art={<Emblem><Icon name="capital" size={18} /></Emblem>} line={fall} />}
          {offer && <Row testId="city-buy-owner" art={<Emblem><YieldIcon k="gold" size={18} /></Emblem>} line={t('ui.city.page.buyOwnerCan', { buyer: empireOfPlayer(view, offer.buyer), price: formatNumber(offer.price) })}
            sub={t('ui.city.page.raisePrice')} />}
          {city.greece_captive_at_risk && <Row tone="alarm" art={<Emblem tone="alarm"><Icon name="ui-alert" size={18} /></Emblem>} line={t('ui.city.page.freeTechRival')} />}
          {based.map((a) => <Row key={a.id} art={<ItemPicture item={{ kind: 'Unit', unit: a.kind }} faction={faction} size={40} className="m-row-art" />} line={<b>{itemName({ kind: 'Unit', unit: a.kind }, faction)}</b>} sub={t('ui.city.page.hangarRow', { hp: a.hp })}
            onClick={() => useGame.getState().select({ kind: 'air', id: a.id }, true)} end={<Chev />} />)}
          {wonders.map((w) => <li key={`${w.hex.q},${w.hex.r}`}><div className="m-row">
            <img className="m-row-art" src={wonderArt(w.wonder, 'b', 128)} alt="" width={40} height={40} />
            <span className="m-row-text"><span className="m-row-line"><b>{WONDER_INFO[w.wonder].name}</b></span><small>+{WONDER_PERCENT}% {wonderYieldWord(w.wonder)}{w.amount ? ` (+${w.amount})` : ''}</small></span>
          </div></li>)}
        </ul>
        <h3 className="m-sec">{t('ui.city.page.built')}</h3>
        {d.buildings.length ? <ul className="m-chips m-city-buildings" data-testid="city-buildings">
          {d.buildings.map((b) => {
            const off = idle.find((x) => x.building === b);
            return <li key={b}><span className={`m-chip${off ? ' off' : ''}`}>{itemName({ kind: 'Building', building: b }, faction)}{off ? t('ui.city.page.idleNoResource', { resource: off.resource }) : ''}</span></li>;
          })}
        </ul> : <p className="m-empty">{t('ui.city.page.nothingYet')}</p>}
        <button type="button" className="m-link m-city-compare" data-testid="city-page-compare" onClick={() => { onClose(); useGame.getState().set({ citiesOpen: true }); feel.select(); }}>
          {t('ui.city.page.citiesLink')}<span aria-hidden="true"> ›</span></button>

        {groups.map((g) => groupView(g, <>{g.key === 'wonder' && wonderExtra}{g.key === yamHome && yamRow}</>))}
        {!yamHome && yamRow && <ul className="m-rows">{yamRow}</ul>}



        {raze !== 'no' && <>
          <ul className="m-rows m-city-raze" data-testid="city-raze">
            {raze === 'capital'
              ? <Row testId="city-raze-never" art={<Emblem><Icon name="capital" size={18} /></Emblem>} line={<b>{t('ui.city.page.cantBeRazed')}</b>}
                sub={t('ui.city.page.capitalNeverRazed')} />
              : step === 'on' ? <li data-testid="city-raze-row"><div className="m-row alarm">
                <span className="m-row-art m-emblem alarm"><Icon name="ui-alert" size={18} /></span>
                <span className="m-row-text"><span className="m-row-line"><b>{t('ui.city.page.beingRazed')}</b></span><small>{t('ui.city.page.razeLeft', { turns: razeLeft })}{noGold ? '' : t('ui.city.page.razeGoldTurn', { gold: goldPerPop })}</small></span>
                <button type="button" className="m-btn" data-testid="raze-stop" disabled={done} onClick={() => { editOrders((list) => withRaze(list, city.id, false), 'commit'); feel.commit(); }}>{t('ui.city.common.stop')}</button>
              </div></li>
              : step === 'starting' ? <Row testId="city-raze-row" tone="alarm" art={<Emblem tone="alarm"><Icon name="ui-alert" size={18} /></Emblem>} line={<b>{t('ui.city.page.razeStarts')}</b>}
                sub={t('ui.city.page.razeStartingSub', { turns: razeLeft })} onClick={() => editOrders((list) => withoutRaze(list, city.id))} />
              : step === 'stopping' ? <Row testId="city-raze-row" art={<Emblem><Icon name="ui-check" size={18} /></Emblem>} line={<b>{t('ui.city.page.razeStops')}</b>}
                sub={t('ui.city.page.razeStoppingSub', { pop: city.population })} onClick={() => editOrders((list) => withoutRaze(list, city.id))} />
              : razeAsk ? <li data-testid="raze-confirm" role="group" aria-label={t('ui.city.page.razeQuestion', { city: city.name })}><div className="m-raze-ask">
                <p className="m-raze-q"><b>{t('ui.city.page.razeQuestion', { city: city.name })}</b> {razePop <= 1 ? t('ui.city.page.razeDestroyedEnd') : t('ui.city.page.razeDestroyedIn', { turns: razeLeft })}</p>
                {(razeLoss.length > 0 || !noGold) && <p className="m-raze-loses">{razeLoss.length > 0 && t('ui.city.page.razeAlsoDestroys', { losses: razeLoss.join('; ') })}{razeLoss.length > 0 && !noGold && ' '}{!noGold && t('ui.city.page.razeGoldAll', { gold: razePop * goldPerPop })}</p>}
                <div className="m-raze-buttons">
                  <button type="button" className="m-btn grow" data-testid="raze-keep" autoFocus onClick={() => setRazeAsk(false)}>{t('ui.city.page.razeKeep')}</button>
                  <button type="button" className="m-btn grow danger" data-testid="raze-confirm-go" disabled={done}
                    onClick={() => { editOrders((list) => withRaze(list, city.id, true), 'commit'); setRazeAsk(false); feel.commit(); }}>{t('ui.city.page.razeDo', { city: city.name })}</button>
                </div>
              </div></li>
              : <li data-testid="city-raze-row"><button type="button" className="m-row" disabled={done || !!d.raze_blocker} onClick={() => { setRazeAsk(true); feel.select(); }}>
                <span className="m-row-art m-emblem"><Icon name="ui-alert" size={18} /></span>
                <span className="m-row-text"><span className="m-row-line"><b>{t('ui.city.page.razeDo', { city: city.name })}</b></span>
                  <small>{d.raze_blocker ?? t('ui.city.page.razeGoneIn', { turns: razeLeft, gold: noGold ? '' : t('ui.city.page.razeGoneInGold', { gold: goldPerPop }) })}</small></span>
                {!d.raze_blocker && <Chev />}
              </button></li>}
            {refusedRows(razeRefused, 'raze')}
          </ul>
        </>}
      </div>
    </section>
  </>;
}
