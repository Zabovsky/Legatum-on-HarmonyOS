// This turn: the sheet the turn medallion opens (docs/design/phone-native/02-spec.md, section 9). Two views under one
// title: what still needs you, one row per decision, and last turn's report, one row per event. Each row is one tap
// target that goes where it happened. The foot ends the turn early on a second tap, with no dialog.
// Someone watching AI empires has no turn to take: for them the sheet is the Turn report alone.
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { endTurn } from '../../gameOutcome';
import { automatedUnits } from '../../automation';
import { calendarLabel, effectiveTurnLimit, itemName, showsTurnLimit } from '../../data';
import { empireOfPlayer } from '../../empires';
import { feel } from '../../feel';
import { contextFromViews, filterLines, keepTurns, lineSegments, toneCounts, type ReportFilter, type ReportLine } from '../../format';
import { describeOrder, orderUnit, removeOrderAt, setUnitOrder } from '../../orders';
import { noConnectionReason } from '../../connectionWords';
import { canResolveToEnd, isSeatEliminated, stepReport, useGame, viewedReport } from '../../store';
import { nextStep, pendingDecisions, queueOrder } from '../../turnFlow';
import { awayLine, awayPlayers, type AwayPlayer } from '../../awayPlayers';
import { commitReady, readyAndPass, requestReady } from '../../turnReady';
import type { UnitKind } from '../../types';
import { unitCardUrl } from '../../unitArt';
import { Amounts } from '../../ui/Amounts';
import { woundedNearEnemies } from '../../ui/forecastWarnings';
import { Glyph } from '../../ui/glyph';
import { Icon } from '../../ui/index';
import { useTwoTap } from '../kit/useTwoTap';
import { openPoints } from '../shared';
import { availableWords, pointsAvailable } from '../../pointsAvailable';
import { useCityAlarms } from '../../ui/useCityAlarms';
import { nextWords } from '../../decisionWords';
import { decisionRows, reportSections, where, type Row } from './turnRows';
import { GoalTurnRow, SeatRows } from './TurnExtras';
import { CampaignRows } from '../campaigns/Campaigns';
import { counted } from '../../plural';
import { t } from '../../l10n';
import { useLanguage } from '../../l10n/useLanguage';

function Art({ row }: { row: Pick<Row, 'unit' | 'icon' | 'alarm'> }) {
  const url = row.unit ? unitCardUrl(row.unit.kind, row.unit.faction as never) : null;
  return url ? <img className="m-row-art" src={url} alt="" width={40} height={40} draggable={false} />
    : <span className={`m-row-art m-emblem${row.alarm ? ' alarm' : ''}`}><Glyph name={row.icon ?? 'mark-move'} size={20} /></span>;
}

/** One report line: its emblem, the sentence with each health change coloured from your side, and where. */
function ReportRowView({ line, icon, place, onGo }: { line: ReportLine; icon: string; place: string | null; onGo: () => void }) {
  const [open, setOpen] = useState(false);
  const goes = !!line.at || !!line.reopenTech || !!line.reopenEra || line.openInboxTeam !== undefined || !!line.openLedger || !!line.reopenHold;
  const more = line.details.length > 0;
  const Tag = goes || more ? 'button' : 'div';
  return (
    <li className={`m-rrow ${line.tone}`} data-tone={line.tone}>
      <Tag className="m-row" {...(Tag === 'button' ? { type: 'button', 'aria-expanded': more ? open : undefined } : {})}
        onClick={() => { if (more) { setOpen(!open); return; } onGo(); }}>
        <span className={`m-row-art m-emblem ${line.tone}`}><Glyph name={icon} size={22} /></span>
        <span className="m-row-text">
          <span className="m-row-line">{lineSegments(line).map((p, k) => p.tone ? <b key={k} className={p.tone === 'good' ? 'm-pos' : p.tone === 'bad' ? 'm-neg' : undefined}>{p.text}</b>
            : p.literal ? <span key={k}>{p.text}</span> : <span key={k}><Amounts text={keepTurns(p.text)} /></span>)}</span>
          {place && <small>{place}</small>}
        </span>
        {more ? <span className="m-row-more" aria-hidden="true">{open ? '−' : '+'}</span> : goes ? <Icon name="ui-chevron-down" size={14} className="m-chev" /> : null}
      </Tag>
      {open && <div className="m-row-details">
        {line.details.map((d, k) => <p key={k}><Amounts text={d} /></p>)}
        {goes && <button type="button" className="m-link" onClick={onGo}>{line.at ? t('ui.game.thisTurn.showOnMap') : t('ui.game.thisTurn.show')}</button>}
      </div>}
    </li>
  );
}

export function ThisTurnSheet({ onClose, extras, focus }: { onClose: () => void; extras?: ReactNode; /** `players`: open scrolled to the away seat's row. */ focus?: 'players' | null }) {
  useLanguage();
  const view = useGame((s) => s.views?.[s.seat]);
  const seat = useGame((s) => s.seat);
  const spectator = useGame((s) => s.spectator);
  const humans = useGame((s) => s.humans);
  const ready = useGame((s) => !!s.ready[s.seat]);
  const orders = useGame((s) => s.orders);
  const errors = useGame((s) => s.errors);
  const busy = useGame((s) => !!s.busy);
  const resolvingToEnd = useGame((s) => s.resolvingToEnd);
  const net = useGame((s) => (s.client?.kind === 'remote' ? s.net : null));
  const siegeSeen = useGame((s) => s.siegeSeen);
  const airHeld = useGame((s) => s.airHeld);
  const goalDecisionSeen = useGame((s) => s.goalDecisionSeen);
  const selection = useGame((s) => s.selection);
  const latest = useGame((s) => s.report);
  const report = useGame(viewedReport);
  const history = useGame((s) => s.reportHistory);
  // Someone watching AI empires has no team and gives no orders: the playback bar picks whose news this is.
  const watching = useGame((s) => s.observer.active);
  const reportTab = useGame((s) => s.reportOpen && !!s.report) || watching;
  const godView = useGame((s) => (s.observer.active && s.observer.perspective === 'god') || (s.spectator.unlocked && s.spectator.perspective === 'god'));
  // The one empire a watcher follows, if any: a quiet turn is quiet for it, not for the world.
  const following = useGame((s) => (s.observer.active && s.observer.perspective !== 'god' ? s.observer.perspective : null));
  const alarms = useCityAlarms();
  // Online: who is away. Ending the turn without them takes a second tap that says so (the desktop asks in a dialog).
  const awayKey = useGame((s) => JSON.stringify(awayPlayers(s)));
  const away = useMemo(() => JSON.parse(awayKey) as AwayPlayer[], [awayKey]);
  // Ready from anywhere else (the End turn plaque, a key) that asked first (turnReady.ts::requestReady) opens this
  // sheet with its end-turn button already armed: the review is this sheet's second tap, not a dialog.
  const review = useGame((s) => {
    const r = s.endTurnConfirmation;
    return !!r && r.seat === s.seat && s.views?.[r.seat] === r.view && s.orders[r.seat] === r.orders && !r.view.finished;
  });
  // Ending early, or with a player away, is a second tap on the same button; a double tap never completes it (kit/useTwoTap.ts).
  const two = useTwoTap();
  const armed = two.armed !== null;
  const [pickedEveryone, setEveryone] = useState(false);
  const everyone = watching || pickedEveryone;
  const [ordersOpen, setOrdersOpen] = useState(false);
  useEffect(() => { setEveryone(godView); }, [godView, report?.turn]);
  const ctx = useMemo(() => (view ? contextFromViews(null, view) : null), [view]);
  const close = () => { useGame.getState().set({ reportOpen: false, reportArrow: null, endTurnConfirmation: null }); onClose(); };
  // A dialog: it takes focus when it opens and Escape puts it away (a keyboard on the web or an iPad).
  const sheet = useRef<HTMLElement>(null);
  const closeNow = useRef(close);
  closeNow.current = close;
  // Opened armed (a review), the foot ignores taps for a moment: a quick second tap on the plaque that opened it lands
  // on the end button, and a double tap must never complete a two-tap action.
  const armedAt = useRef(performance.now());
  useEffect(() => { if (review) armedAt.current = performance.now(); }, [review]);
  const tooSoon = () => review && performance.now() - armedAt.current < 400;
  // Opened from the away plaque: the away seat's row (or the players) in view.
  useEffect(() => {
    if (focus !== 'players') return;
    const el = sheet.current?.querySelector('[data-seats] [data-away]') ?? sheet.current?.querySelector('[data-seats-heading]');
    el?.scrollIntoView({ block: 'nearest' });
  }, [focus]);
  useEffect(() => {
    sheet.current?.focus({ preventScroll: true });
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') closeNow.current(); };
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, []);
  // VP you could still score this turn (pointsAvailable.ts): an Age card to pay is a row below, a faction act its goal
  // row, and an armed end button says it in ink, one line under the away line (an opportunity, not a problem).
  const points = view && !view.finished && !isSeatEliminated(view, spectator) ? pointsAvailable(view, orders[seat] ?? [], errors[seat] ?? []) : null;
  const pointsWhy = points && points.vp > 0
    ? t('ui.game.thisTurn.pointsWhy', {
      what: availableWords(points.vp),
      list: points.sources.map((p) => `${p.title.charAt(0).toLowerCase()}${p.title.slice(1)}`).join(t('ui.game.counts.and')),
    }) : null;
  // The reason lines grow the foot when the end button arms: keep the row they are about in view (the away seat, else
  // the Age card's row, else the faction act's goal row or decision row).
  const whyShown = (armed || review) && !ready && !!view && !view.finished && (away.length > 0 || !!pointsWhy);
  useLayoutEffect(() => {
    if (!whyShown) return;
    const el = sheet.current;
    const target = away.length ? el?.querySelector('[data-seats] [data-away]')
      : el?.querySelector('[data-testid="points-row"]') ?? el?.querySelector('[data-testid="goal-row"]') ?? el?.querySelector('[data-goal-decision]');
    target?.scrollIntoView({ block: 'nearest' });
  }, [whyShown]);
  if (!view || !ctx) return null;

  const remote = !!net;
  const disconnected = remote && net.conn !== 'open';
  const eliminated = isSeatEliminated(view, spectator);
  const seatOrders = orders[seat] ?? [];
  // Listed in the order Next visits them (class by class, then nearest first), so the first row is where Next goes.
  const decisions = eliminated || view.finished ? [] : queueOrder(pendingDecisions(view, seatOrders, errors[seat] ?? [], { humans, orders, errors, siegeSeen, airHeld, seat, report: latest, goalDecisionSeen, selection }), view);
  const rows = decisionRows(view, decisions, alarms);
  const card = points?.sources.find((p) => p.kind === 'age') ?? null;
  const wounded = eliminated ? [] : woundedNearEnemies(view);
  const automated = eliminated ? [] : automatedUnits(view, seatOrders).filter((u) => !seatOrders.some((o) => orderUnit(o) === u.id));
  const solo = !remote && humans.length === 1;
  const tab = (report: boolean) => { useGame.getState().set(report ? { reportOpen: true, reportTurn: null, reportFocus: undefined } : { reportOpen: false, reportArrow: null }); feel.select(); };
  const go = (i: number) => { const d = decisions[rows[i]?.decision ?? -1]; if (!d) return; close(); useGame.getState().openDecision(d); feel.select(); };

  // Report: your team's news first; everyone's is one tap away.
  const filter: ReportFilter = everyone ? 'all' : 'team';
  const allLines = report ? report.lines[seat] ?? [] : [];
  const lines = filterLines(allLines, filter, ctx);
  const sections = reportSections(view, lines);
  const othersCount = everyone ? 0 : filterLines(allLines, 'all', ctx).filter((l) => l.category !== 'movement').length - lines.filter((l) => l.category !== 'movement').length;
  const bad = latest ? toneCounts(filterLines(latest.lines[seat] ?? [], 'team', ctx).filter((l) => l.category !== 'movement')).bad : 0;
  const index = report ? history.findIndex((r) => r.turn === report.turn) : -1;
  const older = index > 0 ? history[index - 1] : null;
  const newer = index >= 0 && index < history.length - 1 ? history[index + 1] : null;
  const goLine = (l: ReportLine) => {
    const s = useGame.getState();
    if (l.reopenTech) { close(); s.reopenUnlock(l.reopenTech); return; }
    if (l.reopenEra) { close(); s.reopenEra(l.reopenEra.era, l.reopenEra.first, l.reopenEra.age); return; }
    if (l.openInboxTeam !== undefined) { close(); s.set({ diplomacyOpen: true, diplomacyTeam: l.openInboxTeam }); return; }
    if (l.openLedger) { close(); s.set({ vpExpanded: true }); return; }
    if (l.reopenHold) { close(); s.set({ holdReopen: l.reopenHold }); return; }
    if (!l.at) return;
    onClose();
    s.set({ reportOpen: false });
    s.jumpTo(l.at, true);
    // A fight of the last turn replays on the map (#2097 Part 2); an older one, or with animations off, gets the arrow.
    const fight = l.category === 'combat' || l.category === 'losses';
    if (fight && !(report === latest && s.replayFight(l.at))) s.set({ reportArrow: { from: l.from ?? null, to: l.at, seq: Date.now() } });
    feel.select();
  };

  // The foot: ending early takes a second tap on the same button; Next is the one filled button.
  // The label names exactly what the store's nextDecision opens (the turn bar's rule: SeatBar.tsx).
  const { next, wrap } = nextStep(decisions, selection, view);
  const blocked = busy || disconnected || resolvingToEnd;
  const hot = armed || review;
  // A tap on an end button: opened armed (a review), it ends; otherwise the first tap arms and a second, past the guard, ends.
  const endTap = () => { if (tooSoon()) return; if (review || two.tap(true)) end(); };
  // The second tap ends planning (a review opened elsewhere is only shown while its plan is unchanged: `review`).
  const end = () => { close(); commitReady(seat); feel.commit(); };
  let foot: ReactNode;
  if (view.finished) {
    foot = <button type="button" className="m-btn pri grow" disabled={!view.history} onClick={() => { close(); useGame.getState().openGameReport(); }}>{t('ui.game.common.gameReport')}</button>;
  } else if (watching) {
    foot = null;
  } else if (eliminated) {
    const can = canResolveToEnd(view, net, spectator);
    foot = can ? <button type="button" className="m-btn pri grow" disabled={blocked || ready} onClick={() => { close(); readyAndPass(); }}>{ready ? t('ui.game.common.waiting') : t('ui.game.common.endTurn')}</button> : null;
  } else if (ready) {
    foot = <button type="button" className="m-btn grow" disabled={busy} onClick={() => requestReady(seat)}>{t('ui.game.common.keepPlanning')}</button>;
  } else if (next) {
    const w = nextWords(view, next, next.kind === 'siege' ? alarms.find((a) => a.cityId === next.id)?.forecast.short : undefined);
    foot = <>
      <button type="button" className={`m-btn grow${hot ? ' armed' : ''}`} data-testid="phone-end-anyway" data-wide={solo ? t('ui.game.seatbar.tapAgainEndTurn') : t('ui.game.seatbar.tapAgainReady')} disabled={blocked}
        onClick={endTap}>{hot ? (solo ? t('ui.game.seatbar.tapAgainEndTurn') : t('ui.game.seatbar.tapAgainReady')) : solo ? t('ui.game.seatbar.endAnyway') : t('ui.game.seatbar.readyAnyway')}</button>
      <button type="button" className="m-btn pri grow" data-primary-action disabled={blocked}
        onClick={() => { close(); useGame.getState().nextDecision(wrap); feel.select(); }}>{t('ui.game.seatbar.nextLabel', { what: w.what })}</button>
    </>;
  } else {
    // Nothing left: Ready ends planning, unless a player is away, when the first tap says so and the second ends it.
    const asks = away.length > 0 || review;
    foot = <button type="button" className={`m-btn pri grow${hot ? ' armed' : ''}`} data-primary-action data-testid="phone-ready" data-wide={asks ? t('ui.game.seatbar.tapAgainReady') : undefined} disabled={blocked}
      onClick={() => { if (asks) { endTap(); return; } if (tooSoon()) return; close(); readyAndPass(); }}>{hot ? t('ui.game.seatbar.tapAgainReady') : solo ? t('ui.game.common.endTurn') : t('ui.game.common.ready')}</button>;
  }
  // Why the second tap is asked for: who is away and what that means for their empires (legatum-ui, dropped players).
  // One line each: the problem (a player away, the host reconnecting) in the accent, the opportunity (VP available) in ink.
  const asking = hot && !view.finished && !eliminated && !ready;
  const why = asking ? (disconnected ? noConnectionReason(net.conn) : away.length ? awayLine(away, 'turn') : null) : null;
  const whyVp = asking && !disconnected ? pointsWhy : null;

  const clock = remote && !view.finished && net.turnSecondsLeft != null
    ? disconnected ? t('ui.game.thisTurn.timerUnavailable') : t('ui.game.thisTurn.timerLeft', { time: `${Math.floor(net.turnSecondsLeft / 60)}:${String(net.turnSecondsLeft % 60).padStart(2, '0')}` }) : null;
  const needLabel = rows.length ? t(rows.length === 1 ? 'ui.game.thisTurn.needOne' : 'ui.game.thisTurn.needMany', { n: rows.length }) : t('ui.game.thisTurn.allDone');
  const faction = view.players.find((p) => p.id === view.me)?.faction;
  return <>
    <div className="m-dim" aria-hidden="true" onClick={close} />
    <section ref={sheet} tabIndex={-1} data-keys-pass="" className="m-fl m-sheet" role="dialog" aria-modal="true" aria-label={watching ? t('ui.game.thisTurn.turnReport') : t('ui.game.thisTurn.thisTurn')} data-testid="this-turn-sheet" data-tab={reportTab ? 'report' : 'need'}>
      <header className="m-sh">
        {watching ? <h2>{t('ui.game.thisTurn.turnReport')}</h2> : <><h2>{!view.continued_after_victory && showsTurnLimit(endTurn(view), effectiveTurnLimit(view.turn_limit))
          ? t('ui.game.common.turnOf', { turn: endTurn(view), limit: effectiveTurnLimit(view.turn_limit) })
          : t('ui.game.common.turnN', { n: endTurn(view) })}</h2>
        <span className="m-mut">{calendarLabel(endTurn(view))}</span></>}
        {clock && <span className="m-mut" role="timer">· {clock}</span>}
        <span className="m-grow" />
        <button type="button" className="m-x" aria-label={watching ? t('ui.game.thisTurn.closeTurnReport') : t('ui.game.thisTurn.closeThisTurn')} onClick={close}><Icon name="ui-cross" size={16} /></button>
      </header>
      {latest && !watching && <div className="m-seg" role="tablist" aria-label={t('ui.game.thisTurn.thisTurn')}>
        <button type="button" role="tab" aria-selected={!reportTab} className={!reportTab ? 'on' : ''} onClick={() => tab(false)}>
          {needLabel}
        </button>
        <button type="button" role="tab" aria-selected={reportTab} className={reportTab ? 'on' : ''} onClick={() => tab(true)}
          aria-label={bad ? t(bad === 1 ? 'ui.game.thisTurn.lastTurnReportBadOne' : 'ui.game.thisTurn.lastTurnReportBadMany', { n: bad }) : t('ui.game.thisTurn.lastTurnReport')}>
          {t('ui.game.thisTurn.lastTurn')}{bad > 0 && <i className="m-count bad" aria-hidden="true">{bad}</i>}
        </button>
      </div>}

      {!reportTab && <div className="m-sheet-body">
        {!latest && rows.length > 0 && <h3 className="m-sec" data-testid="need-count">{needLabel}</h3>}
        {rows.length === 0 && <p className="m-empty">{t('ui.game.thisTurn.nothingNeedsYou')}</p>}
        {rows.length > 0 && <ul className="m-rows" aria-label={t('ui.game.thisTurn.stillNeedsYouAria')}>
          {rows.map((r, i) => <li key={r.key} data-goal-decision={decisions[r.decision]?.kind === 'goal' ? '' : undefined}>
            <button type="button" className={`m-row${r.alarm ? ' alarm' : ''}`} disabled={busy || ready} onClick={() => go(i)}>
              <Art row={r} />
              <span className="m-row-text"><span className="m-row-line"><b>{r.subject}</b>{r.rest ? ` ${r.rest}` : ''}</span>{r.sub && <small><Amounts text={keepTurns(r.sub)} /></small>}</span>
              <Icon name="ui-chevron-down" size={14} className="m-chev" />
            </button>
          </li>)}
        </ul>}
        {card && <ul className="m-rows" aria-label={t('ui.game.thisTurn.vpAvailableAria')}><li data-testid="points-row">
          <button type="button" className="m-row" disabled={busy || ready} onClick={() => { close(); openPoints(card); feel.select(); }}>
            <span className="m-row-art m-emblem good"><Icon name="vp" size={22} /></span>
            <span className="m-row-text"><span className="m-row-line"><b>{availableWords(card.vp)}</b></span><small>{card.title}</small></span>
            <Icon name="ui-chevron-down" size={14} className="m-chev" />
          </button>
        </li></ul>}
        {wounded.length > 0 && <>
          <h3 className="m-sec">{t('ui.game.thisTurn.worthALook')}</h3>
          <ul className="m-rows">{wounded.map(({ unit }) => <li key={unit.id}>
            <button type="button" className="m-row" onClick={() => { close(); useGame.getState().select({ kind: 'unit', id: unit.id }, true); feel.select(); }}>
              <Art row={{ unit: { kind: unit.kind as UnitKind, faction } }} />
              <span className="m-row-text"><span className="m-row-line"><b>{t('ui.game.thisTurn.unitHurt', { unit: itemName({ kind: 'Unit', unit: unit.kind }, faction) })}</b></span>
                <small><b className="m-neg">{unit.hp}</b> {t('ui.game.thisTurn.health')}{where(view, unit.pos) ? ` · ${where(view, unit.pos)}` : ''}</small></span>
              <Icon name="ui-chevron-down" size={14} className="m-chev" />
            </button>
          </li>)}</ul>
        </>}
        <ul className="m-rows" aria-label={t('ui.game.thisTurn.yourGoalAria')}><GoalTurnRow view={view} decisions={decisions} onLeave={close} /></ul>
        {extras}
        <CampaignRows view={view} onGo={close} />
        {seatOrders.length + automated.length > 0 && <div className="m-orders">
          <button type="button" className="m-row quiet" aria-expanded={ordersOpen} onClick={() => setOrdersOpen(!ordersOpen)}>
            <span className="m-row-art m-emblem"><Icon name="ui-check" size={18} /></span>
            <span className="m-row-text"><span className="m-row-line">{t('ui.game.thisTurn.ordersGiven', { count: counted(seatOrders.length + automated.length, t('ui.game.counts.orderOne'), t('ui.game.counts.orderMany'), t('ui.game.counts.orderFew')) })}</span>
              <small>{ordersOpen ? t('ui.game.thisTurn.tapCancelOrder') : t('ui.game.thisTurn.carriedOut')}</small></span>
            <Icon name={ordersOpen ? "ui-chevron-up" : "ui-chevron-down"} size={14} className="m-chev-v" />
          </button>
          {ordersOpen && <ul className="m-order-list">
            {automated.map((u) => <li key={`auto-${u.id}`}><span>{t('ui.game.thisTurn.exploring', { unit: itemName({ kind: 'Unit', unit: u.kind }, faction) })}</span>
              <button type="button" className="m-x" aria-label={t('ui.game.thisTurn.stopExplore', { unit: itemName({ kind: 'Unit', unit: u.kind }, faction) })} disabled={busy || ready}
                onClick={() => { useGame.getState().editOrders((o) => setUnitOrder(o, { type: 'SetAutomation', unit: u.id, automation: null })); feel.select(); }}><Icon name="ui-cross" size={12} /></button></li>)}
            {seatOrders.map((o, i) => { const text = describeOrder(o, view, seatOrders); return <li key={i}><span><Amounts text={text} /></span>
              <button type="button" className="m-x" aria-label={t('ui.game.thisTurn.cancelText', { text })} disabled={busy || ready} onClick={() => useGame.getState().editOrders((ord) => removeOrderAt(ord, i))}><Icon name="ui-cross" size={12} /></button></li>; })}
          </ul>}
        </div>}
        {/* Actions first, the roster last (#2131). */}
        {remote && <SeatRows view={view} />}
      </div>}

      {watching && !report && <div className="m-sheet-body"><p className="m-empty">{t('ui.game.thisTurn.noReportYet')}</p></div>}
      {reportTab && report && <div className="m-sheet-body" data-report-turn={report.turn} aria-label={t('ui.game.thisTurn.turnReport')}>
        {/* A watcher has no Last turn tab to say which turn this is, so the line shows even with one report. */}
        {(history.length > 1 || watching) && <div className="m-stepper" role="group" aria-label={t('ui.game.common.turn')}>
          {history.length > 1 && <button type="button" className="m-x" disabled={!older} aria-label={older ? t('ui.game.thisTurn.previousTurn', { n: older.turn }) : t('ui.game.thisTurn.noEarlierReport')} onClick={() => stepReport(-1)}><Icon name="ui-chevron-down" size={16} className="m-chev-l" /></button>}
          <b>{t('ui.game.common.turnN', { n: report.turn })} · {calendarLabel(report.turn)}</b>
          {history.length > 1 && <button type="button" className="m-x" disabled={!newer} aria-label={newer ? t('ui.game.thisTurn.nextTurn', { n: newer.turn }) : t('ui.game.thisTurn.latestReport')} onClick={() => stepReport(1)}><Icon name="ui-chevron-down" size={16} className="m-chev" /></button>}
        </div>}
        {sections.length === 0 && <p className="m-empty">{following !== null ? t('ui.game.thisTurn.noNewsFor', { empire: empireOfPlayer(view, following), n: report.turn }) : everyone ? t('ui.game.thisTurn.nothingHappened', { n: report.turn }) : t('ui.game.thisTurn.nothingYours', { n: report.turn })}</p>}
        {sections.map((s) => <section key={s.section} className="m-rsec">
          <h3 className={`m-sec${s.section === 'War' ? ' war' : ''}`}>{s.section === 'Empire' && godView ? t('ui.game.thisTurn.empires') : s.section}</h3>
          <ul className="m-rows">{s.rows.map((r, i) => <ReportRowView key={`${s.section}-${i}`} line={r.line} icon={r.icon} place={r.where} onGo={() => goLine(r.line)} />)}</ul>
        </section>)}
        {othersCount > 0 && <button type="button" className="m-link m-more" onClick={() => setEveryone(true)}>{t('ui.game.thisTurn.moreFromOthers', { n: othersCount })}</button>}
        {everyone && !godView && !watching && <button type="button" className="m-link m-more" onClick={() => setEveryone(false)}>{t('ui.game.thisTurn.onlyYourTeam')}</button>}
      </div>}

      {foot && <footer className="m-sheet-foot">{why && <p className="m-foot-why" role="status" data-testid="end-turn-why">{why}</p>}{whyVp && <p className="m-foot-why m-why-ink" role="status" data-testid="end-turn-why-vp">{whyVp}</p>}{foot}</footer>}
    </section>
  </>;
}
