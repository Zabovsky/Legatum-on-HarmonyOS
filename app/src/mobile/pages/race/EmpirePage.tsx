// One empire's page (docs/design/phone-native/02-spec.md, section 11; Civ 6's leader screen): what a rival's row on the
// Victory race opens. Its painting fades into the page (the back control stays pinned over it); its figures; where you
// stand; an offer awaiting your answer; what it would agree to now, each with its price from your side, and what it
// would refuse folded into one line; Give Gold in place; a treaty's ending; and Declare War last, below a rule. The
// dock holds Make a deal, the one filled action unless an offer waits for your answer or the Give Gold panel is open.
import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { largePortraitUrl } from '../../../brand/ornaments';
import { isNoGoldPlayer } from '../../../data';
import { activeGptDealsWith, activeResourceDealsWith, bordersOpen, canGiftTo, dealsOn, freeGold, giftForecast, giftRecipient, giftShort, queuedGift } from '../../../deals';
import type { TradeRow } from '../../../quickTrade';
import { betrayalsBy, blockedByContact, incomingCalls, incomingOffers, notMetText, otherTeam, proposalCounterparty, queueDiplomacy, relationWith, sameDiplomaticAction } from '../../../diplomacy';
import { actionLabel, betrayalLines, fitsRelation, relationText } from '../../../diplomacyTerms';
import { describeLocation, empireLocation, empireMembers, empireTitle } from '../../../empires';
import { feel } from '../../../feel';
import { OUTSTANDING, pendingOfferReason, recentOfferOutcomes } from '../../../offerStatus';
import { firstDealKind, TRADE_TREATIES } from '../../../quickTrade';
import { STRONG_ARMY_RATIO, teamStats } from '../../../raceView';
import { isReadOnlyObserver, useGame } from '../../../store';
import { playerInk } from '../../../theme';
import type { DiplomaticAction, Order, PlayerView, TeamId } from '../../../types';
import { buildVpModel } from '../../../vpModel';
import { useTradeRows } from '../../../ui/dealQuotes';
import { BreakdownTable, Icon } from '../../../ui/index';
import { openDeal } from './RacePage';
import { DealNotes, DealPrice, GoldDelta, Portrait, QueuedLine, RelationTag, TreatyMark, VpTrack, useJustQueued } from './parts';
import { rankWord } from './raceRows';
import { formatNumber } from '../../../l10n/numbers';
import { getLanguage, t } from '../../../l10n';
import { useLanguage } from '../../../l10n/useLanguage';
import { cityWord, raceVerb, relationWord, treatyWord } from '../../../raceCopy';
import { counted } from '../../../plural';


const shortNumber = (n: number) => (n >= 10000 ? `${Math.round(n / 1000)}k` : formatNumber(n));

export function EmpirePage({ view, team, onBack, onAnswer }: { view: PlayerView; team: TeamId; onBack: () => void; onAnswer: (id: number) => void }) {
  const orders = useGame((s) => s.orders[s.seat]) ?? [];
  const editOrders = useGame((s) => s.editOrders);
  const readOnly = useGame(isReadOnlyObserver);
  const reportHistory = useGame((s) => s.reportHistory);
  const seat = useGame((s) => s.seat);
  const [giving, setGiving] = useState(false);
  const [refusalsOpen, setRefusalsOpen] = useState(false);
  // The painting's title has scrolled up to the back control: the bar behind that control takes over the name.
  const [titleGone, setTitleGone] = useState(false);
  const title = useRef<HTMLHeadingElement>(null), bar = useRef<HTMLDivElement>(null);
  useEffect(() => { setGiving(false); setRefusalsOpen(false); }, [team, view.turn]);
  const model = useMemo(() => buildVpModel(view), [view]);
  const rows = useTradeRows(view, orders);
  const row = model.rows.find((r) => r.team === team);
  const mine = model.rows.find((r) => r.isMine);
  const relation = relationWith(view, team);
  const members = empireMembers(view, team);
  const lead = members[0];
  const name = empireTitle(view, team);
  const live = !view.finished && !readOnly;
  const art = lead ? largePortraitUrl(lead.faction) : null;
  useLanguage();
  const lang = getLanguage();
  const ink = lead ? playerInk(lead.id) : undefined;

  const stats = row ? teamStats(view, row) : null;
  const myArmy = mine ? teamStats(view, mine).army : 0;
  const strong = !!stats && stats.army > 0 && stats.army >= myArmy * STRONG_ARMY_RATIO;
  // Rounded down, so it never overstates; with no army of yours there is no ratio to give. The tenth matters only below 10×.
  const ratio = strong && myArmy > 0 ? stats.army / myArmy : null;
  const times = ratio && formatNumber(ratio < 10 ? Math.floor(ratio * 10) / 10 : Math.floor(ratio));
  const rank = row ? rankWord(model, row) : null;

  const d = view.diplomacy;
  const actions = relation ? d.actions.filter((a) => otherTeam(view, a.order) === team && !('proposal' in a.order) && fitsRelation(a, relation, view)) : [];
  const unmet = actions.find(blockedByContact);
  const offers = incomingOffers(view).filter((p) => proposalCounterparty(view, p, view.team) === team || p.from === team);
  const calls = incomingCalls(view).filter((c) => c.ally === team);
  // Your queued answer to an offer or a call: its line with Cancel replaces the Answer row.
  const answerOf = (id: number) => d.actions.find((a) => a.order.type === 'RespondToProposal' && a.order.proposal === id && orders.some((o) => sameDiplomaticAction(o, a.order)));
  const waiting = offers.some((p) => !answerOf(p.id)) || calls.some((c) => !answerOf(c.id));
  const sent = d.proposals.filter((p) => p.from === view.team && p.to === team);
  const queuedOffers = orders.filter((o): o is Extract<Order, { type: 'ProposeTreaty' }> => o.type === 'ProposeTreaty' && o.to === team);
  const warQueued = orders.some((o) => o.type === 'DeclareWar' && o.against === team);
  // Declaring War on them puts an open Give Gold panel away: a filled gift beside a queued War reads as the next step.
  useEffect(() => { if (warQueued) setGiving(false); }, [warQueued]);

  // What they would agree to now, each with its price; what they would refuse folds into one line; one that can't be
  // offered says why below. With War on them queued, an Alliance or open borders is beside the point.
  const kinds = TRADE_TREATIES.filter((k) => (k !== 'OpenBorders' || dealsOn(view)) && !(warQueued && (k === 'Alliance' || k === 'OpenBorders')));
  const listed = kinds.flatMap((k) => { const r = rows.get(k)?.find((x) => x.team === team);
    return r && r.status !== 'unavailable' && r.status !== 'queued' ? [[k, r] as const] : []; });
  const willingRow = (r: TradeRow) => r.status === 'willing' || r.status === 'human';
  const agree = listed.filter(([, r]) => willingRow(r));
  const refuse = listed.filter(([, r]) => !willingRow(r));
  const dealKind = TRADE_TREATIES.find((k) => rows.get(k)?.find((r) => r.team === team)?.status === 'willing') ?? firstDealKind(view, team);
  const notNow = new Map<string, string[]>();
  for (const a of actions.filter((x) => x.blocked_reason && !blockedByContact(x) && x.order.type === 'ProposeTreaty')) {
    // Their offer on this page already says what to do (answer it), or that your answer is queued.
    if (a.blocked_reason === OUTSTANDING && offers.length) continue;
    const why = a.blocked_reason === OUTSTANDING ? pendingOfferReason(view, team, true) ?? a.blocked_reason : a.blocked_reason!;
    notNow.set(why, [...(notNow.get(why) ?? []), a.order.type === 'ProposeTreaty' ? treatyWord(a.order.kind) : '']);
  }
  const endings = actions.filter((a) => a.order.type === 'BreakTreaty');
  const leaving = endings.some((a) => a.order.type === 'BreakTreaty' && a.order.agreement === 'Security');
  const war = actions.find((a) => a.order.type === 'DeclareWar');
  const dealWhy = [...notNow.keys()][0] ?? (offers.length && !waiting ? t('ui.race.empire.answerQueued') : undefined);
  const gift = live && giftRecipient(view, team) !== null && canGiftTo(view, team) && !isNoGoldPlayer(view);
  const loc = empireLocation(view, team);
  const close = () => useGame.getState().set({ diplomacyOpen: false, diplomacyTeam: null, vpExpanded: false });

  return <section className="m-rpage m-empire" role="dialog" aria-label={name} data-testid="empire-page" data-team={team} data-game-overlay="" data-dismissible="diplomacy"
    style={ink ? { ['--empire' as string]: ink } : undefined}>
    {/* Outside the scrolling body, so it stays in view however far the page scrolls. */}
    <div ref={bar} className={`m-ep-bar${titleGone ? ' on' : ''}`} aria-hidden="true" data-testid="empire-bar"><span>{name}</span></div>
    <button type="button" className="m-ep-back" aria-label={t('ui.race.empire.back')} data-testid="empire-back" onClick={() => { onBack(); feel.select(); }}>
      <Icon name="ui-chevron-down" size={20} className="m-chev-l" />
    </button>
    <div className="m-vr-body m-ep-body" onScroll={(e) => setTitleGone(e.currentTarget.scrollTop > 0 && title.current!.getBoundingClientRect().top < bar.current!.getBoundingClientRect().bottom)}>
      <header className="m-ep-hero">
        {art ? <img className="m-ep-art" src={art} alt="" draggable={false} /> : <span className="m-ep-art blank"><Portrait faction={lead?.faction} size={96} /></span>}
        <div className="m-ep-title">
          <h1 ref={title}>{name}</h1>
          {row && <p className="m-ep-rank">{rank && <span>{rank}</span>}<VpTrack vp={row.vp} target={row.target} ink={ink} /><b>{row.vp}</b><span className="m-ep-of">VP</span></p>}
          <p className="m-ep-tags">
            {relation && <RelationTag kind={relation.state.toLowerCase() as 'war' | 'peace' | 'alliance'} text={relation.state !== 'War' && relation.guarantee_until > view.turn ? t('ui.race.rel.truce', { state: relationWord(relation.state), turn: relation.guarantee_until - 1 }) : relationWord(relation.state)} />}
            {bordersOpen(view, team) && <RelationTag kind="peace" text={treatyWord('OpenBorders')} />}
          </p>
        </div>
      </header>

      {stats && <ul className="m-ep-figs" aria-label={t('ui.race.empire.numbers', { who: name })}>
        {!isNoGoldPlayer(view) && <li><Icon name="yield-gold" size={18} /><b>{shortNumber(stats.gold)}</b><small>{t('ui.race.gold')}</small></li>}
        <li className={strong ? 'strong' : undefined} aria-label={`${t('ui.race.empire.armyAria', { n: formatNumber(stats.army) })}${times ? t('ui.race.empire.armyTimes', { times }) : ''}`}><Icon name="title-strongest-army" size={18} /><b>{shortNumber(stats.army)}</b><small>{ratio ? (ratio >= 100 ? t('ui.race.empire.hundred') : t('ui.race.empire.timesYours', { times })) : t('ui.race.armyPoints')}</small></li>
        <li><Icon name="city" size={18} /><b>{stats.cities}</b><small>{cityWord(stats.cities)}</small></li>
        <li><Icon name="yield-science" size={18} /><b>+{shortNumber(stats.science)}</b><small>{t('ui.race.science')}</small></li>
      </ul>}

      <div className="m-ep-where">
        {relation && relationText(relation, view, { security: !(live && leaving) }).map((line) => <p key={line}>{line}</p>)}
        {activeGptDealsWith(view, team).map((g, i) => {
          const paying = view.players.find((p) => p.id === g.from)?.team === view.team;
          return <p key={`gpt-${i}`} data-testid="active-gpt-deal"><GoldDelta n={paying ? -g.gold_per_turn : g.gold_per_turn} suffix={t('ui.race.page.aTurn')} />{t('ui.race.empire.gpt', { turns: g.turns_left, word: counted(g.turns_left, t('ui.race.empire.turn'), t('names.counted.turn.many'), t('names.counted.turn.few')).replace(/^\d+\s/, '') })}</p>;
        })}
        {activeResourceDealsWith(view, team).map((r, i) => {
          const supplying = view.players.find((p) => p.id === r.from)?.team === view.team;
          return <p key={`res-${i}`} className={supplying ? 'm-neg' : 'm-pos'} data-testid="active-resource-deal">{supplying ? t('ui.race.empire.supply', { n: r.amount, resource: r.resource }) : t('ui.race.empire.get', { n: r.amount, resource: r.resource })}{t('ui.race.empire.gpt', { turns: r.turns_left, word: counted(r.turns_left, t('ui.race.empire.turn'), t('names.counted.turn.many'), t('names.counted.turn.few')).replace(/^\d+\s/, '') })}</p>;
        })}
        {betrayalsBy(view, team).map((b) => <p key={`${b.against}-${b.turn}`} className="m-neg">{t('ui.race.empire.broke', { turn: b.turn, who: b.against === view.team ? t('ui.race.empire.yourTeam') : empireTitle(view, b.against), until: b.until })}</p>)}
        {recentOfferOutcomes(view, reportHistory, seat, team).map((o) => <Fragment key={`${o.turn}-${o.text}`}>
          <p data-testid="offer-outcome">{o.text}{o.why && <><br />{o.why}</>}</p>
          {o.score && <details className="m-ep-score" data-testid="offer-score">
            <summary aria-label={t('ui.race.empire.howDecided', { who: name, turn: o.turn })} onClick={() => feel.select()}>{t('ui.race.empire.howDecidedBtn')}<Icon name="ui-chevron-down" size={14} className="m-chev-v" /></summary>
            <BreakdownTable b={o.score.table} signedLabels={o.score.table.parts.map(([label]) => label)} />
            {o.score.note && <p>{o.score.note}</p>}
          </details>}
        </Fragment>)}
        {unmet && <p className="m-vr-why">{(() => { const reason = unmet.blocked_reason!; const prefix = "You haven't met this empire yet"; return reason.startsWith(prefix) ? t('ui.race.empire.notMet', { who: name, rest: reason.slice(prefix.length) }) : notMetText(reason, name); })()}</p>}
      </div>

      {live && <>
        {calls.map((c) => { const a = answerOf(c.id);
          return a ? <AnsweredLine key={`call-${c.id}`} action={a} what={t('ui.race.page.callToArms')} yes={t('ui.race.page.join')} />
            : <div key={`call-${c.id}`} className="m-ep-offer" data-testid="empire-offer">
              <TreatyMark kind="War" size={30} />
              <span className="m-row-text"><b>{t('ui.race.empire.callWarWith', { who: name, verb: raceVerb(name, 'call', t('ui.race.empire.callsYou'), t('ui.race.empire.callYou'), lang), target: empireTitle(view, c.target) })}</b><small>{t('ui.race.empire.answerBy', { turn: c.respond_by })}</small></span>
              <button type="button" className="m-btn pri" data-testid="empire-answer" onClick={() => { onAnswer(c.id); feel.select(); }}>{t('ui.race.page.answer')}</button>
            </div>; })}
        {offers.map((p) => { const a = answerOf(p.id);
          return a ? <AnsweredLine key={p.id} action={a} what={treatyWord(p.kind)} yes={t('ui.race.page.accept')} />
            : <div key={p.id} className="m-ep-offer" data-testid="empire-offer">
              <TreatyMark kind={p.kind ?? 'Peace'} size={30} />
              <span className="m-row-text"><b>{t('ui.race.page.offer', { who: name, verb: raceVerb(name, 'offer', t('ui.race.empire.offers'), t('ui.race.empire.offer'), lang), treaty: treatyWord(p.kind) })}</b><small>{t('ui.race.empire.answerBy', { turn: p.respond_by })}</small></span>
              <button type="button" className="m-btn pri" data-testid="empire-answer" onClick={() => { onAnswer(p.id); feel.select(); }}>{t('ui.race.page.answer')}</button>
            </div>; })}
        {sent.map((p) => <p key={p.id} className="m-ep-sent" data-testid="empire-sent"><TreatyMark kind={p.kind ?? 'Peace'} size={18} />{t('ui.race.empire.offeredBy', { treaty: treatyWord(p.kind), turn: p.respond_by })}</p>)}
        {queuedOffers.map((o) => <QueuedLine key={o.kind} name={t('ui.race.empire.offerName', { treaty: treatyWord(o.kind) })} testId="empire-queued-offer"
          onCancel={() => editOrders((os) => os.filter((x) => !(x.type === 'ProposeTreaty' && x.to === team && x.kind === o.kind)))}>{t('ui.race.page.sentEnd')}</QueuedLine>)}

        {agree.length > 0 && <section className="m-ep-agree" data-testid="empire-agree" aria-label={t('ui.race.empire.wouldAgreeAria', { who: name })}>
          <h2 className="m-vr-sec">{t('ui.race.empire.wouldAgree', { who: name })}</h2>
          <ul className="m-rows">
            {agree.map(([k, r]) => {
              return <li key={k}>
                <button type="button" className="m-row" data-testid={`empire-deal-${k}`} onClick={() => openDeal(team, k, r.status === 'willing' ? r.gold : null)}>
                  <span className="m-row-art m-emblem"><TreatyMark kind={k} size={24} /></span>
                  <span className="m-row-text"><span className="m-row-line"><b>{treatyWord(k)}</b></span>
                    <DealNotes r={r} /></span>
                  <DealPrice r={r} />
                  <Icon name="ui-chevron-down" size={14} className="m-chev" />
                </button>
              </li>;
            })}
          </ul>
        </section>}
        {refuse.length > 0 && <ul className="m-rows m-ep-refuse" data-testid="empire-refuse">
          <li><button type="button" className="m-row m-vr-fold" aria-expanded={refusalsOpen} data-testid="empire-refuse-fold" onClick={() => { setRefusalsOpen((o) => !o); feel.select(); }}>
            <span className="m-row-text"><span className="m-row-line">{t('ui.race.empire.wouldRefuse', { list: refuse.map(([k]) => treatyWord(k)).join(', ') })}</span></span>
            <Icon name={refusalsOpen ? 'ui-chevron-up' : 'ui-chevron-down'} size={14} className="m-chev-v" />
          </button></li>
          {refusalsOpen && refuse.map(([k, r]) => <li key={k}>
            <button type="button" className="m-row m-ep-no" data-testid={`empire-deal-${k}`} onClick={() => openDeal(team, k, null)}>
              <span className="m-row-art m-emblem"><TreatyMark kind={k} size={24} /></span>
              <span className="m-row-text"><span className="m-row-line"><b>{treatyWord(k)}</b></span><small>{r.reason ?? t('ui.race.empire.refuseNow')}</small></span>
              <Icon name="ui-chevron-down" size={14} className="m-chev" />
            </button>
          </li>)}
        </ul>}
        {[...notNow].map(([why, labels]) => <p key={why} className="m-vr-why" data-testid="empire-not-now">{t('ui.race.empire.notNow', { list: labels.join(', '), why })}</p>)}

        {gift && giving && <GiveGold view={view} team={team} orders={orders} primary />}
        {gift && !giving && orders.some((o) => o.type === 'GiveGold' && o.to === giftRecipient(view, team)) && <GiveGold view={view} team={team} orders={orders} />}

        {endings.length > 0 && <ul className="m-rows m-ep-endings">
          {endings.map((a) => <li key={JSON.stringify(a.order)}><Ending view={view} action={a} orders={orders} /></li>)}
        </ul>}

        {war && <div className="m-ep-war" data-testid="empire-war">
          <WarRow view={view} team={team} action={war} orders={orders} />
        </div>}
      </>}

      <p className="m-ep-loc" data-testid="empire-where">
        <span>{describeLocation(loc, true)}</span>
        {loc && <button type="button" className="m-link" data-testid="empire-show" onClick={() => { useGame.getState().jumpTo(loc.at); close(); feel.select(); }}>{t('ui.race.empire.show')}</button>}
      </p>
    </div>
    {live && <footer className="m-vr-dock m-ep-dock" data-testid="empire-dock">
      {!dealKind && !waiting && <p className="m-vr-why" data-testid="make-deal-why">{dealWhy ? t('ui.race.empire.cantDeal', { who: name, why: dealWhy }) : t('ui.race.empire.noDeal', { who: name })}</p>}
      <div className="m-vr-dock-row">
        {gift && <button type="button" className="m-btn grow" aria-expanded={giving} data-testid="give-gold-open" data-advisor-target="give-gold"
          onClick={() => { setGiving((g) => !g); feel.select(); }}>{t('ui.race.empire.giveGold')}</button>}
        <button type="button" className={`m-btn grow${waiting || giving || warQueued ? '' : ' pri'}`} data-testid="make-deal" data-advisor-target="make-deal" disabled={!dealKind}
          onClick={() => openDeal(team, dealKind, null)}>{t('ui.race.empire.makeDeal')}</button>
      </div>
    </footer>}
  </section>;
}

/** Give Gold in place: a stepper, what you keep (counting the Gold already promised this turn) and what they will have. */
function GiveGold({ view, team, orders, primary = false }: { view: PlayerView; team: TeamId; orders: Order[]; primary?: boolean }) {
  const to = giftRecipient(view, team)!;
  const editOrders = useGame((s) => s.editOrders);
  const queued = orders.some((o) => o.type === 'GiveGold' && o.to === to);
  const just = useJustQueued(queued);
  const free = freeGold(view, orders);
  const step = free >= 200 ? 50 : 10;
  const [amount, setAmount] = useState(() => Math.min(50, Math.max(0, free)));
  const name = empireTitle(view, team);
  if (queued) {
    const gift = queuedGift(view, to, orders);
    return <div className="m-ep-gift" data-testid="rival-gift">
      <QueuedLine name={t('ui.race.empire.giftName', { n: formatNumber(gift.arrives) })} testId="gift-queued" focus={just} onCancel={() => editOrders((os) => os.filter((o) => !(o.type === 'GiveGold' && o.to === to)))}>
        {t('ui.race.empire.giftTo', { who: name })}{gift.arrives < gift.promised && `. ${giftShort(gift)}`}
      </QueuedLine>
    </div>;
  }
  const n = Math.min(amount, free);
  const f = giftForecast(view, to, n, orders);
  return <div className="m-ep-gift" data-testid="rival-gift">
    <h2 className="m-vr-sec">{t('ui.race.empire.giveGold')}</h2>
    <div className="m-stepper m-ep-stepper" role="group" aria-label={t('ui.race.empire.goldToGive', { who: name })}>
      <button type="button" className="m-x" aria-label={t('ui.race.empire.less', { n: step })} disabled={n <= 1} onClick={() => { setAmount(Math.max(1, n - step)); feel.select(); }}><b>−</b></button>
      <b className="m-ep-amount" data-testid="gift-amount"><Icon name="yield-gold" size={16} />{n}</b>
      <button type="button" className="m-x" aria-label={t('ui.race.empire.more', { n: step })} disabled={n >= free} onClick={() => { setAmount(Math.min(free, n + step)); feel.select(); }}><b>+</b></button>
    </div>
    {free < 1 ? <p className="m-vr-why" data-testid="gift-forecast">{t('ui.race.empire.noGold')}</p>
      : <p className="m-ep-forecast" data-testid="gift-forecast">{t('ui.race.empire.keep', { n: formatNumber(f.keep) })}{f.theirs !== null && <> {t('ui.race.empire.theyHave', { who: name, n: formatNumber(f.theirs) })}</>} {t('ui.diplo.giftArrives')}</p>}
    <button type="button" className={`m-btn m-vr-wide${primary ? ' pri' : ''}`} data-testid="give-gold" disabled={n < 1 || n > free}
      onClick={() => { editOrders((os) => [...os, { type: 'GiveGold', to, amount: n }]); feel.queue(); }}>{t('ui.race.empire.giveN', { n })}</button>
  </div>;
}

/** Ending a treaty (close the borders, leave the Alliance): a quiet red link, its cost in red under it; queued, its line. */
function Ending({ view, action, orders }: { view: PlayerView; action: DiplomaticAction; orders: Order[] }) {
  const editOrders = useGame((s) => s.editOrders);
  const queued = orders.some((o) => sameDiplomaticAction(o, action.order));
  const just = useJustQueued(queued);
  const label = actionLabel(action, view);
  if (queued) return <QueuedLine name={label} testId="empire-queued-ending" focus={just} onCancel={() => editOrders((os) => os.filter((o) => !sameDiplomaticAction(o, action.order)))}>
    {action.effective_turn === view.turn ? t('ui.race.empire.happensEnd') : t('ui.race.empire.takesTurn', { turn: action.effective_turn })}
  </QueuedLine>;
  // An Alliance's leaving terms are said here once (the page's relation lines leave them out).
  const costs = betrayalLines(action, view);
  const free = action.order.type === 'BreakTreaty' && action.order.agreement === 'Security' && !costs.length;
  return <div className="m-ep-ending">
    <button type="button" className="m-link m-danger m-ep-end" data-testid="empire-ending" disabled={!!action.blocked_reason}
      onClick={() => { editOrders((os) => queueDiplomacy(os, action.order, view)); feel.queue(); }}>{label}</button>
    {action.blocked_reason ? <p className="m-vr-why">{action.blocked_reason}</p>
      : costs.map((c) => <p key={c.text} className="m-ep-cost">{c.text}</p>)}
    {free && !action.blocked_reason && <p className="m-vr-why">{t('ui.race.empire.leaveFree')}</p>}
  </div>;
}

/** Declare War, last and below a rule: red and quiet; it opens the war plate, which asks once more. */
function WarRow({ view, team, action, orders }: { view: PlayerView; team: TeamId; action: DiplomaticAction; orders: Order[] }) {
  const editOrders = useGame((s) => s.editOrders);
  const queued = orders.some((o) => o.type === 'DeclareWar' && o.against === team);
  const just = useJustQueued(queued);
  if (queued) return <QueuedLine name={t('ui.race.empire.warOn', { who: empireTitle(view, team) })} testId="empire-queued-war" focus={just}
    onCancel={() => editOrders((os) => os.filter((o) => !(o.type === 'DeclareWar' && o.against === team)))}>
    {action.effective_turn === view.turn ? t('ui.race.empire.startsThis') : t('ui.race.empire.startsTurn', { turn: action.effective_turn })}
  </QueuedLine>;
  return <>
    <button type="button" className="m-link m-danger m-ep-declare" data-testid="empire-declare-war" disabled={!!action.blocked_reason}
      onClick={() => { useGame.getState().set({ diplomacyTakeover: { mode: 'war', team } }); feel.select(); }}>{actionLabel(action, view)}</button>
    {action.blocked_reason && <p className="m-vr-why" data-testid="empire-war-why">{action.blocked_reason}</p>}
  </>;
}

/** Your answer to an offer or a call, queued: its line with Cancel, in the place of the Answer row. */
function AnsweredLine({ action, what, yes }: { action: DiplomaticAction; what: string; yes: string }) {
  const editOrders = useGame((s) => s.editOrders);
  const accepting = action.order.type === 'RespondToProposal' && action.order.accept;
  return <QueuedLine name={`${accepting ? yes : t('ui.race.page.decline')} ${what}`} testId="empire-answered"
    onCancel={() => editOrders((os) => os.filter((o) => !sameDiplomaticAction(o, action.order)))}>{t('ui.race.page.whenEnd')}</QueuedLine>;
}
