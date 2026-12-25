// The goal rites that are one-time actions: the Swarm (the Aztecs' New Fire), Japan's Sakoku vow, the Athens' broadcast, the
// Celts's Call the warbands, Egypt's Royal Tomb (built and paused) and Sparta's retirement of a veteran. The race panel carries the
// action row (where the goals live; Sparta also offers retirement on the veteran itself),
// a confirm dialog says what the action does and costs before it is
// ordered (and the map marks it), and the order stays pending, undoable, until the turn ends.
// Rules live in the core (`rules::actions`); every number here comes from the view, and the
// wording of the goal from `FACTION_GOAL`.
import { useEffect, useId, useLayoutEffect, useRef } from 'react';
import { FACTION_GOAL, FACTION_INFO, RULES, SWARM_GOAL, factionGoalRule, factionGoalTerms, factionGoalVp, itemName } from '../data';
import { empireOfPlayer, unmetPlayer } from '../empires';
import { answerDecision } from '../notice';
import { clearAction, pendingRetire, retireEntry, retireProgress, sakokuDiffusion, swarmRows, swarmTotals, wildRows } from '../goalActions';
import { effectiveProduction } from '../orders';
import { tombSiteName } from '../goalCities';
import { useGame } from '../store';
import { goalActionState, goalRow, goalDialogAvailable, goalDialogBlocker, goalDialogButton, goalDialogFor, goalDialogHeading, goalDialogOrder } from '../goalActionModel';
import { playerColor } from '../theme';
import type { PlayerView } from '../types';
import { Amount } from './Amounts';
import { Icon, Kbd } from './bits';
import { CostChip, ForYouLine } from './CostChip';
import { PortraitFrame, PortraitRoundel, Ribbon } from './premium';
import { ProgressBar } from './ProgressBar';
import { RingMedallion } from './ringMedallion';
import { closeTips, Tip } from './Tip';
import { VpSeal } from './vpParts';
import { useCoarsePointer } from './useCoarsePointer';
import { t } from '../l10n';
import { useLanguage } from '../l10n/useLanguage';
import { diploVerb, turnsWord } from '../diploL10n';
import './EndTurnConfirmation.css';
import './goalActions.css';

const dialogFor = goalDialogFor;

/** The race panel's own-goal action: what it is, what it scores, and the one button to take it. */
export function GoalActionRow() {
  useLanguage();
  const view = useGame((s) => (s.views ? s.views[s.seat] : null));
  const orders = useGame((s) => s.orders[s.seat] ?? []);
  const set = useGame((s) => s.set);
  const editOrders = useGame((s) => s.editOrders);
  const touch = useCoarsePointer();
  const me = view?.players.find((p) => p.id === view.me);
  if (!view || !me || view.finished || !me.alive) return null;
  const st = goalActionState(view, orders);
  if (!st) return view.actions?.retire ? <RetireProgressRow view={view} orders={orders} /> : null;
  const goal = st.kind === 'Swarm' ? SWARM_GOAL : FACTION_GOAL[me.faction];
  const wild = view.actions?.wild, sakoku = view.actions?.sakoku, tomb = view.actions?.tomb, se = view.actions?.scorched_earth;
  // A standing tomb has nothing to build: one line and Show on map, like Rome's held Colonia Victrix.
  const standing = st.kind === 'Tomb' && tomb?.tomb != null ? (view.royal_tombs ?? []).find((g) => g.of === view.me) : undefined;
  if (standing) return <TombStandingRow view={view} tomb={standing} />;
  const row = goalRow(view, orders);
  if (row?.type !== 'action') return null;
  const { label, goalName, progress } = row;
  const why = row.why, whyText = row.why;
  // Pausing the tomb or reopening the country scores nothing: those buttons carry no VP.
  const undoing = !row.scores;
  const rule = st.kind === 'Sakoku' ? t('ui.diplo.goal.sakokuRule', { turns: sakoku?.target ?? 30, vp: factionGoalVp(me.faction) }) : factionGoalRule(me.faction);
  const terms = st.kind === 'Sakoku' ? t('ui.diplo.goal.reopenLoses') : factionGoalTerms(me.faction);
  // The button's hover carries everything the short window's one-line row leaves out: the rule, the reason it is blocked and the progress.
  const how = st.kind === 'Tomb' ? t('ui.diplo.goal.howTomb') : t('ui.diplo.goal.howOnce');
  const buttonTip = <><p>{rule}.</p>{whyText && <p>{whyText}</p>}{progress && <p>{progress}</p>}<p className="muted">{terms} · {how}.</p></>;
  return <section className={`goal-action${st.ordered ? ' ordered' : ''}${why ? ' blocked' : ''}`} aria-label={t('ui.diplo.goal.aria', { goal: goalName })} data-goal-action={st.kind}>
    <Tip as="div" className="goal-action-head" content={<><p>{rule}.</p><p className="muted">{terms} · {how}.</p></>}>
      <RingMedallion icon={goal.icon} tone={st.ordered || (st.kind === 'Tomb' && tomb?.tomb != null) ? 'gilt' : 'hollow'} size={28} />
      <h3>{goalName}</h3>
      <VpSeal vp={factionGoalVp(me.faction)} />
    </Tip>
    <Tip as="div" className="goal-action-btn-wrap" content={buttonTip}>
      {st.ordered
        ? <button className="btn goal-action-btn" onClick={() => editOrders((o) => clearAction(o, st.kind))}>{t('ui.diplo.goal.cancel')}</button>
        : <button className="btn goal-action-btn" disabled={!!st.blocker} onClick={() => { closeTips(); set({ goalDialog: dialogFor(view, st.kind), goalDecisionSeen: { ...useGame.getState().goalDecisionSeen, [view.me]: true } }); }}>
          {/* One inline run, so a narrow button wraps "Build the Royal Tomb · +2 VP" as text, keeping "· +2 VP" whole. */}
          <span>{label}{!undoing && <span className="goal-action-vp">{t('ui.diplo.goal.vp', { vp: factionGoalVp(me.faction) })}</span>}</span>{!touch && <> <Kbd>G</Kbd></>}
        </button>}
    </Tip>
    {sakoku && <SakokuMeter view={view} />}
    {tomb && <TombMeter view={view} />}
    {wild && <p className="goal-action-note goal-action-progress" data-testid="wild-progress">{progress}</p>}
    {se && <p className="goal-action-note goal-action-progress" data-testid="scorched-earth-progress">{progress}</p>}
    {st.ordered && <p className="goal-action-note" role="status">{t('ui.diplo.goal.ordered')}</p>}
    {whyText && <p className="goal-action-why">{whyText}</p>}
  </section>;
}

/** Egypt's row once the tomb stands: where, and who holds it (a rival that took the city is named). */
function TombStandingRow({ view, tomb }: { view: PlayerView; tomb: import('../types').GoalCityView }) {
  useLanguage();
  const goal = FACTION_GOAL.Egypt, vp = factionGoalVp('Egypt');
  const held = tomb.holder === view.me;
  const line = held ? t('ui.diplo.goal.tombHeldLine', { city: tomb.name }) : t('ui.diplo.goal.tombLost', { who: empireOfPlayer(view, tomb.holder), verb: diploVerb(empireOfPlayer(view, tomb.holder), t('ui.diplo.goal.holdVerb'), t('ui.diplo.goal.holdOne'), t('ui.diplo.goal.holdMany')), city: tomb.name });
  return <section className={`goal-action${held ? ' ordered' : ''}`} aria-label={t('ui.diplo.goal.aria', { goal: goal.name })} data-goal-action="Tomb" data-tomb-state={held ? 'held' : 'lost'}>
    <Tip as="div" className="goal-action-head" content={<><p>{factionGoalRule('Egypt')}.</p><p className="muted">{factionGoalTerms('Egypt')}.</p></>}>
      <RingMedallion icon={goal.icon} tone={held ? 'gilt' : 'hollow'} size={28} />
      <h3>{goal.name}</h3>
      <VpSeal vp={vp} />
    </Tip>
    <p className="goal-action-note goal-action-progress colonia-status" data-testid="tomb-standing">{line}</p>
    <p className="goal-action-note colonia-compact" data-testid="tomb-standing-compact">{held ? t('ui.diplo.goal.tombCompactHeld', { goal: goal.name, vp, city: tomb.name }) : t('ui.diplo.goal.tombCompactLost', { goal: goal.name, vp, line })}</p>
    <button className="link" onClick={() => useGame.getState().jumpTo(tomb.at)}>{t('ui.diplo.goal.showMap')}</button>
  </section>;
}

/**
 * A count of turns toward a goal as the shared bar: the count, and the turns still needed while the count runs
 * (the exact sentence is its accessible name). Before any progress "0/15 · 15 turns" says one number twice, and
 * beside a paused bar a turns figure reads as a time estimate, so both show the count alone.
 */
function GoalTurnsBar({ label, name, value, target, paused = false }: { label: string; name: string; value: number; target: number; paused?: boolean }) {
  useLanguage();
  const left = Math.max(0, target - value);
  return <ProgressBar className="goal-action-bar" label={label} name={name} value={value} max={target} color="var(--gilt)"
    amount={`${Math.min(value, target)}/${target}`} turns={value > 0 && !paused ? turnsWord(left) : undefined} tone={paused ? 'paused' : 'neutral'} />;
}

/** Sakoku's countdown in the race panel's row: turns closed against the turns needed; once held, the one line says so. */
function SakokuMeter({ view }: { view: PlayerView }) {
  useLanguage();
  const g = view.faction_goal, s = view.actions!.sakoku!;
  if (!g) return null;
  return <div className="goal-action-sakoku" data-testid="sakoku-progress">
    {s.holding
      ? <span className="goal-action-note goal-action-progress">{g.label}</span>
      : <GoalTurnsBar label={s.closed ? t('ui.diplo.goal.turnsClosed') : t('ui.diplo.goal.notClosed')} name={t('ui.diplo.goal.sakokuName', { label: g.label })} value={s.closed ? s.turns : 0} target={s.target} />}
  </div>;
}

/** Egypt's tomb count in the race panel's row: turns of work done against the turns needed (kept across a pause). */
function TombMeter({ view }: { view: PlayerView }) {
  useLanguage();
  const g = view.faction_goal, tomb = view.actions!.tomb!;
  if (!g) return null;
  const standing = tomb.tomb !== null, paused = !standing && !tomb.working && tomb.turns > 0;
  return <>
    <div className="goal-action-sakoku" data-testid="tomb-progress">
      {standing
        ? <span className="goal-action-note goal-action-progress">{g.label}</span>
        : <GoalTurnsBar label={paused ? t('ui.diplo.goal.paused') : tomb.working ? t('ui.diplo.goal.building') : t('ui.diplo.goal.turnsWork')} name={t('ui.diplo.goal.tombName', { paused: paused ? t('ui.diplo.goal.pausedAt') : '', turns: tomb.turns, target: tomb.target })}
          value={tomb.turns} target={tomb.target} paused={paused} />}
    </div>
    {/* The short window hides the bar above; a paused count still shows, since the top bar drops it while paused. */}
    {paused && <p className="goal-action-note goal-compact" data-testid="tomb-compact">{t('ui.diplo.goal.pausedCompact', { turns: tomb.turns, target: tomb.target })}</p>}
  </>;
}

/** Sparta's goal progress and a direct confirm for the first veteran ready to retire. */
function RetireProgressRow({ view, orders }: { view: PlayerView; orders: readonly import('../types').Order[] }) {
  useLanguage();
  const touch = useCoarsePointer();
  const me = view.players.find((p) => p.id === view.me);
  const r = view.actions?.retire;
  if (!me || !r) return null;
  const goal = FACTION_GOAL[me.faction];
  const readyVeteran = r.veterans.find((v) => !v.blocker && !pendingRetire(orders, v.unit));
  // "In place" counts only veterans still free to order: one already ordered to retire is shown as a pip instead.
  const ready = r.veterans.filter((v) => !v.blocker && !pendingRetire(orders, v.unit)).length;
  // Retirements already ordered this turn show as outlined pips after the retired ones, so the order reads in place.
  const ordered = Math.min(r.veterans.filter((v) => pendingRetire(orders, v.unit)).length, Math.max(0, r.target - r.retired));
  const retiredText = t('ui.diplo.goal.retired', { n: r.retired, target: r.target });
  const pipsText = ordered ? t('ui.diplo.goal.retiringMore', { text: retiredText, n: ordered }) : retiredText;
  const statusText = `${r.shrines.length ? (r.shrines.length === 1 ? t('ui.diplo.goal.agogeOne') : t('ui.diplo.goal.agogeMany', { n: r.shrines.length })) : t('ui.diplo.goal.noAgoge')} · ${r.veterans.length ? t('ui.diplo.goal.vets', { vets: r.veterans.length === 1 ? t('ui.diplo.goal.vetOne') : t('ui.diplo.goal.vetMany', { n: r.veterans.length }), level: r.level, ready: ready ? t('ui.diplo.goal.inPlace', { n: ready }) : '' }) : t('ui.diplo.goal.noVet', { level: r.level })}`;
  const progressText = `${retiredText} · ${statusText}`;
  const whyText = r.veterans.some((v) => !v.blocker) ? t('ui.diplo.goal.already') : r.veterans[0]?.blocker ?? (r.shrines.length ? t('ui.diplo.goal.promoteMove', { level: r.level }) : t('ui.diplo.goal.buildAgoge'));
  return <section className="goal-action" aria-label={t('ui.diplo.goal.aria', { goal: goal.name })} data-goal-action="Retire">
      <Tip as="div" className="goal-action-head" content={<><p>{factionGoalRule(me.faction)}.</p><p className="muted">{factionGoalTerms(me.faction)} · {t('ui.diplo.goal.retireHere')}</p></>}>
      <RingMedallion icon={goal.icon} tone={r.retired ? 'gilt' : 'hollow'} size={28} />
      <h3>{goal.name}</h3>
      <VpSeal vp={factionGoalVp(me.faction)} />
    </Tip>
      <Tip as="div" className="goal-action-btn-wrap" content={<><p>{factionGoalRule(me.faction)}.</p>{!readyVeteran && <p>{whyText}</p>}<p>{progressText}</p><p className="muted">{factionGoalTerms(me.faction)} · {t('ui.diplo.goal.retireHere')}</p></>}>
      <button className="btn goal-action-btn" disabled={!readyVeteran} onClick={() => { if (readyVeteran) useGame.getState().set({ goalDecisionSeen: { ...useGame.getState().goalDecisionSeen, [view.me]: true }, goalDialog: 'RetireVeteran', goalDialogUnit: readyVeteran.unit }); }}>{ordered ? t('ui.diplo.goal.retireAnother') : t('ui.diplo.goal.retireThis')} {!touch && <Kbd>G</Kbd>}</button>
    </Tip>
    {/* The retired count as a pip per veteran owed (the confirm draws the same track); the rest of the status below.
        Hovering the count or the pips says it in words. The short window hides the label and the pips, so the
        sentence also sits in a screen-reader line that only that layout shows. */}
    <div className="goal-pips-row" data-testid="retire-pips">
      <span className="pbar-label">{t('ui.diplo.goal.veteransRetired')}</span>
      <Tip className="goal-pips-tip" content={<p>{pipsText}.</p>}>
        <span className="pbar-amount" aria-hidden="true">{Math.min(r.retired, r.target)}/{r.target}</span>
        <ol className="goal-pips is-mini" role="img" aria-label={pipsText}>
          {Array.from({ length: r.target }, (_, i) => <li key={i} className={i < r.retired ? 'done' : i < r.retired + ordered ? 'next' : ''} />)}
        </ol>
        <span className="sr-only goal-pips-compact-name">{pipsText}</span>
      </Tip>
    </div>
    <p className="goal-action-note goal-action-progress" data-testid="retire-progress">{statusText}</p>
    {!readyVeteran && <p className="goal-action-why">{whyText}</p>}
  </section>;
}

/** G opens the confirm when the action is available (the race panel's button names the key). */
export function useGoalActionKey() {
  const set = useGame((s) => s.set);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== 'g' || e.repeat || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return;
      const t = e.target as HTMLElement | null;
      if (t?.closest?.('input, textarea, select, dialog[open], [contenteditable="true"], [data-game-overlay]')) return;
      const s = useGame.getState(), view = s.views?.[s.seat];
      if (s.observer.active) return;
      const st = view && goalActionState(view, s.orders[s.seat] ?? []);
      if (!st && view?.actions?.retire) {
        const veteran = view.actions.retire.veterans.find((v) => !v.blocker && !pendingRetire(s.orders[s.seat] ?? [], v.unit));
        if (veteran) {
          e.preventDefault();
          set({ goalDecisionSeen: { ...s.goalDecisionSeen, [view.me]: true }, goalDialog: 'RetireVeteran', goalDialogUnit: veteran.unit });
        }
        return;
      }
      if (!st || st.blocker || st.ordered) return;
      e.preventDefault();
      set({ goalDialog: dialogFor(view, st.kind), goalDecisionSeen: { ...s.goalDecisionSeen, [view.me]: true } });
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [set]);
}

/** The confirm: what the action does, per city for the New Fire and the warbands, per receiver for the broadcast, the progress for a retirement, what it scores and what it costs. */
export function GoalActionDialog() {
  useLanguage();
  const kind = useGame((s) => s.goalDialog);
  const unitId = useGame((s) => s.goalDialogUnit);
  const view = useGame((s) => (s.views ? s.views[s.seat] : null));
  const set = useGame((s) => s.set);
  const dialog = useRef<HTMLDialogElement>(null);
  const first = useRef<HTMLButtonElement>(null);
  const chip = useId(), title = useId(), description = useId();
  const touch = useCoarsePointer();
  const pending = useGame((s) => s.orders[s.seat]);
  const me = view?.players.find((p) => p.id === view.me);
  const entry = view && kind === 'RetireVeteran' && unitId !== null ? retireEntry(view, unitId) : undefined;
  const available = !!view && !!kind && goalDialogAvailable(view, kind, unitId);
  const up = !!kind && available;
  useLayoutEffect(() => {
    const el = dialog.current;
    if (!up || !el) return;
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    closeTips();
    el.showModal();
    first.current?.focus({ preventScroll: true });
    // showModal() scrolls its own first focus into view: on a phone that opens a tall confirm at its buttons, below the question.
    el.scrollTop = 0;
    return () => { el.close(); if (opener?.isConnected) opener.focus({ preventScroll: true }); };
  }, [up, kind, unitId]);
  if (!up || !view || !me || !kind) return null;
  const close = () => set({ goalDialog: null, goalDialogUnit: null });
  const goal = kind === 'Swarm' ? SWARM_GOAL : FACTION_GOAL[me.faction];
  const vp = factionGoalVp(me.faction);
  const swarm = view.actions?.swarm, broadcast = view.actions?.broadcast, wild = view.actions?.wild, sakoku = view.actions?.sakoku, tomb = view.actions?.tomb, se = view.actions?.scorched_earth;
  const tombLeft = tomb ? Math.max(0, tomb.target - tomb.turns) : 0;
  const tombSite = tombSiteName(view);
  const tombCities = kind === 'Tomb' ? view.cities.filter((c) => c.owner === view.me).sort((a, b) => a.id - b.id) : [];
  // What the city builds after this turn's orders (a build picked or cleared this turn), not what it built last turn.
  const tombWaits = (c: PlayerView['cities'][number]) => effectiveProduction(pending ?? [], c.id, c.detail?.producing ?? null);
  const closing = kind === 'Sakoku';
  const sakokuTurns = sakoku?.target ?? 0;
  const diffusion = kind === 'Sakoku' ? sakokuDiffusion(view) : { techs: 0, science: 0 };
  const retiree = kind === 'RetireVeteran' && unitId !== null ? view.units.find((u) => u.id === unitId) : undefined;
  const blocker = goalDialogBlocker(view, kind, unitId);
  const progress = retireProgress(view);
  const retireCity = retiree ? view.cities.find((c) => c.pos.q === retiree.pos.q && c.pos.r === retiree.pos.r) : undefined;
  const retireName = retiree ? itemName({ kind: 'Unit', unit: retiree.kind }, me.faction) : t('ui.diplo.goal.veteran');
  const confirm = () => {
    set({ goalDialog: null, goalDialogUnit: null });
    const order = goalDialogOrder(view, kind, unitId);
    if (order) answerDecision(order.message, order.edit, undefined, 'commit');
  };
  const rows = kind === 'Swarm' ? swarmRows(view) : [];
  const totals = kind === 'Swarm' ? swarmTotals(view) : null;
  const tiles = rows.reduce((n, r) => n + r.tiles.length, 0);
  const wildSites = kind === 'CallTheWild' ? wildRows(view) : [];
  const noRoom = kind === 'CallTheWild' ? view.cities.filter((c) => c.owner === view.me && !wildSites.some((r) => r.city.id === c.id)) : [];
  const receivers = (broadcast?.receivers ?? []).map((id) => ({ id, p: view.players.find((p) => p.id === id)! })).filter((r) => r.p);
  const heading = goalDialogHeading(view, kind);
  const buttonLabel = goalDialogButton(view, me.faction, kind);
  return <dialog ref={dialog} className="modal end-turn-confirmation war-prompt goal-dialog" aria-labelledby={title} aria-describedby={description} data-goal-dialog={kind}
    onCancel={(e) => { e.preventDefault(); close(); }}
    onKeyDown={(e) => { if (e.key.toLowerCase() === 'c' && !e.repeat && !e.metaKey && !e.ctrlKey && !e.altKey && !e.shiftKey) { e.preventDefault(); close(); } }}>
    <div className="war-prompt-grid">
      <div className="war-prompt-hero" aria-hidden="true">
        <div className="war-prompt-portraits"><PortraitFrame faction={me.faction} crestSize={32} crestColor={playerColor(me.id)} /></div>
        <Ribbon tone="gilt">{FACTION_INFO[me.faction].name}</Ribbon>
      </div>
      <div className="war-prompt-main">
        <h2 id={title} className="war-prompt-head"><RingMedallion icon={goal.icon} tone="gilt" size={30} /><span>{heading}</span></h2>
        <p id={description}>{kind === 'Tomb'
          ? <>{t('ui.diplo.goal.tombWork')}{tomb!.turns > 0 && <> <b data-testid="tomb-count">{t('ui.diplo.goal.tombDone', { turns: tomb!.turns, target: tomb!.target })}</b>{t('ui.diplo.goal.tombDoneRest')}</>}{tombSite && <>{t('ui.diplo.goal.tombStand')}<b>{tombSite}</b>.</>}</>
          : kind === 'TombPause'
          ? <>{t('ui.diplo.goal.tombPause')}<b data-testid="tomb-count">{t('ui.diplo.goal.tombDone', { turns: tomb!.turns, target: tomb!.target })}</b>{t('ui.diplo.goal.tombStay')}</>
          : kind === 'Sakoku'
          ? <>{t('ui.diplo.goal.sakokuVow')}</>
          : kind === 'SakokuReopen'
            ? <>{t('ui.diplo.goal.sakokuOpen', { done: Math.min(sakoku?.turns ?? 0, sakokuTurns), need: sakokuTurns, hold: sakoku?.holding ? t('ui.diplo.goal.sakokuHold') : '' })}</>
            : kind === 'Swarm'
          ? <>{t('ui.diplo.goal.swarmOffer', { n: swarm!.population })}</>
          : kind === 'ScorchedEarth' && se
          ? <>{t('ui.diplo.goal.scorched')}<b data-testid="scorched-earth-count">{se.improvements === 1 ? t('ui.diplo.goal.improvementOne') : t('ui.diplo.goal.improvements', { n: se.improvements })}</b>{t('ui.diplo.goal.scorchedWill')}{se.strategic_deposits > 0 ? <>{t('ui.diplo.goal.scorchedBonus')}<b data-testid="scorched-earth-strategic">{se.strategic_deposits === 1 ? t('ui.diplo.goal.depositCountOne') : t('ui.diplo.goal.deposits', { n: se.strategic_deposits })}</b>{t('ui.diplo.goal.scorchedUntil')}</> : ''}.</>
          : kind === 'Broadcast'
            ? <>{t('ui.diplo.goal.broadcast', { n: broadcast!.techs_each })}</>
            : kind === 'CallTheWild'
              ? <>{wildSites.length === 1 ? t('ui.diplo.goal.wildOne', { vp }) : t('ui.diplo.goal.wildMany', { n: wildSites.length, vp })}</>
              : <>{t('ui.diplo.goal.retireLine')}<b data-testid="retire-progress-line">{t('ui.diplo.goal.retireOf', { after: progress?.after, target: progress?.target })}</b>{t('ui.diplo.goal.toward', { goal: goal.name, vp })}{retireName.charAt(0).toUpperCase()}{retireName.slice(1)}{retiree ? t('ui.diplo.goal.promo', { level: entry?.level }) : ''}{retireCity ? t('ui.diplo.goal.inCity', { city: retireCity.name }) : ''}.</>}</p>
        {kind === 'RetireVeteran' && progress && <ol className="goal-pips" aria-label={t('ui.diplo.goal.retired', { n: progress.retired, target: progress.target })}>
          {Array.from({ length: progress.target }, (_, i) => <li key={i} className={i < progress.retired ? 'done' : i === progress.retired ? 'next' : ''}>
            {i < progress.retired ? t('ui.diplo.goal.retiredPip') : i === progress.retired ? t('ui.diplo.goal.thisVet') : t('ui.diplo.goal.toRetire')}
          </li>)}
        </ol>}
        {closing && <table className="goal-rows tall" aria-label={t('ui.diplo.goal.sakokuBlocks')} data-testid="sakoku-blocks">
          <thead><tr><th scope="col">{t('ui.diplo.goal.whileClosed')}</th><th scope="col">{t('ui.diplo.goal.whatBlocks')}</th></tr></thead>
          <tbody>
            <tr><th scope="row">{t('ui.diplo.goal.war')}</th><td className="cost">{t('ui.diplo.goal.warBlock')}</td></tr>
            <tr><th scope="row">{t('ui.diplo.goal.alliances')}</th><td className="cost">{t('ui.diplo.goal.allianceBlock')}</td></tr>
            <tr><th scope="row">{t('ui.diplo.goal.diffusion')}</th><td className="cost">{diffusion.techs ? <>{t('ui.diplo.goal.diffusionCost')}{diffusion.techs === 1 ? t('ui.diplo.goal.diffusionOne') : t('ui.diplo.goal.diffusionMany', { n: diffusion.techs })}<b>{t('ui.diplo.goal.moreScience', { n: diffusion.science })}</b>.</> : t('ui.diplo.goal.diffusionNone')}</td></tr>
            <tr><th scope="row">{t('ui.diplo.goal.foreign')}</th><td className="cost">{t('ui.diplo.goal.foreignBlock')}</td></tr>
          </tbody>
        </table>}
        {kind === 'Swarm' && <div className="new-fire-torches" aria-label={t('ui.diplo.goal.torches', { n: swarm!.population })}>
          {Array.from({ length: swarm!.population }, (_, i) => <Icon key={i} name="goal-new-fire" size={16} />)}
        </div>}
        {kind === 'Swarm' && <table className="goal-rows" aria-label={t('ui.diplo.goal.popGive')}>
          <thead><tr><th scope="col">{t('ui.diplo.goal.city')}</th><th scope="col">{t('ui.diplo.goal.population')}</th><th scope="col">{t('ui.diplo.goal.territory')}</th></tr></thead>
          <tbody>{rows.map((r) => <tr key={r.city.id}>
            <th scope="row">{r.city.name}</th>
            <td className="cost"><b>−{r.lost}</b> <span>{r.city.population} → {r.population}</span></td>
            <td>{r.tiles.length ? <span className="cost">{t('ui.diplo.goal.releases', { tiles: r.tiles.length === 1 ? t('ui.diplo.goal.tileOne') : t('ui.diplo.goal.tiles', { n: r.tiles.length }) })}</span> : <span className="muted">{t('ui.diplo.goal.keepsLand')}</span>}</td>
          </tr>)}</tbody>
        </table>}
        {kind === 'CallTheWild' && <table className="goal-rows" aria-label={t('ui.diplo.goal.campEach')}>
          <thead><tr><th scope="col">{t('ui.diplo.goal.city')}</th><th scope="col">{t('ui.diplo.goal.camp')}</th></tr></thead>
          <tbody>
            {wildSites.map((r) => <tr key={r.city.id}>
              <th scope="row">{r.city.name}</th>
              <td className="cost"><b>{t('ui.diplo.goal.plusCamp')}</b> <span>{t('ui.diplo.goal.tilesOut', { tiles: r.hexes === 1 ? t('ui.diplo.goal.tileOne') : t('ui.diplo.goal.tiles', { n: r.hexes }) })}</span></td>
            </tr>)}
            {noRoom.map((c) => <tr key={c.id}><th scope="row">{c.name}</th><td><span className="muted">{t('ui.diplo.goal.noCampTile')}</span></td></tr>)}
          </tbody>
        </table>}
        {kind === 'Tomb' && <table className="goal-rows" aria-label={t('ui.diplo.goal.tombStops')}>
          <thead><tr><th scope="col">{t('ui.diplo.goal.city')}</th><th scope="col">{t('ui.diplo.goal.whileWork')}</th></tr></thead>
          <tbody>{tombCities.map((c) => <tr key={c.id}>
            <th scope="row">{c.name}</th>
            <td className="cost">{tombWaits(c) ? t('ui.diplo.goal.waits', { item: itemName(tombWaits(c)!, me.faction) }) : t('ui.diplo.goal.noGrowth')}</td>
          </tr>)}</tbody>
        </table>}
        {kind === 'Broadcast' && <ul className="goal-receivers" aria-label={t('ui.diplo.goal.receivers')}>
          {receivers.map(({ id, p }) => {
            const hidden = unmetPlayer(view, id);
            return <li key={id} data-unmet={hidden ? 'true' : undefined}>
              {hidden
                ? <span className="goal-receiver-unknown" aria-hidden="true">?</span>
                : <PortraitRoundel faction={p.faction} size={30} color={playerColor(id)} />}
              <span>{hidden ? t('ui.diplo.goal.unknown') : empireOfPlayer(view, id)}</span>
            </li>;
          })}
        </ul>}
        <div className="war-prompt-for-you"><span className="war-prompt-label">{t('ui.diplo.panel.forYou')}</span><ul className="for-you-list">
          {kind === 'Tomb'
            ? <ForYouLine tone="gain"><Amount sign="+" n={vp} unit="VP" />{t('ui.diplo.goal.tombGain', { turns: turnsWord(tombLeft) })}</ForYouLine>
            : kind === 'TombPause'
            ? <ForYouLine tone="gain">{t('ui.diplo.goal.pauseGain')}</ForYouLine>
            : kind === 'Sakoku'
            ? <ForYouLine tone="gain"><Amount sign="+" n={vp} unit="VP" />{t('ui.diplo.goal.sakokuGain', { turns: sakokuTurns })}</ForYouLine>
            : kind === 'SakokuReopen'
              ? <ForYouLine tone="cost">{sakoku?.holding ? <><Amount sign="−" n={vp} unit="VP" />{t('ui.diplo.goal.reopenCost', { vp: '', turns: sakoku?.turns ?? 0 })}</> : t('ui.diplo.goal.reopenCostNo', { turns: sakoku?.turns ?? 0 })}</ForYouLine>
              : kind === 'CallTheWild'
            ? <ForYouLine tone="gain"><Amount sign="+" n={vp} unit="VP" />{t('ui.diplo.goal.wildGain', { have: wild!.with_camp, cities: wild!.cities, cool: RULES.wildCooldownTurns })}</ForYouLine>
            : kind === 'RetireVeteran'
              ? <ForYouLine tone="gain">{progress && progress.after >= progress.target
                ? <><Amount sign="+" n={vp} unit="VP" />{t('ui.diplo.goal.lastVet')}</>
                : <>{t('ui.diplo.goal.moreRetire', { n: progress ? progress.target - progress.after : 0 })}<Amount sign="+" n={vp} unit="VP" />{t('ui.diplo.goal.keptGood')}</>}</ForYouLine>
              : <ForYouLine tone="gain"><Amount sign="+" n={vp} unit="VP" />{t('ui.diplo.goal.keptOnce')}</ForYouLine>}
          {kind === 'Swarm' && <>
            <ForYouLine tone="cost">{t('ui.diplo.goal.shrink', { cities: rows.length === 1 ? t('ui.diplo.goal.cityShrinks') : t('ui.diplo.goal.citiesShrink', { n: rows.length }), tiles: tiles ? t('ui.diplo.goal.tilesBack', { tiles: tiles === 1 ? t('ui.diplo.goal.tileOne') : t('ui.diplo.goal.tiles', { n: tiles }) }) : '' })}</ForYouLine>
            <ForYouLine tone="cost">{t('ui.diplo.goal.thin')}</ForYouLine>
          </>}
          {kind === 'ScorchedEarth' && se && <>
            <ForYouLine tone="cost">{t('ui.diplo.goal.destroyed', { imps: se.improvements === 1 ? t('ui.diplo.goal.improvementOne') : t('ui.diplo.goal.improvements', { n: se.improvements }) })}</ForYouLine>
            {se.strategic_deposits > 0 && <ForYouLine tone="cost">{t('ui.diplo.goal.depositLose', { deps: se.strategic_deposits === 1 ? t('ui.diplo.goal.depositOne') : t('ui.diplo.goal.depositMany', { n: se.strategic_deposits }) })}</ForYouLine>}
          </>}
          {kind === 'Tomb' && <ForYouLine tone="cost">{t('ui.diplo.goal.tombStop', { who: tombCities.length === 1 ? t('ui.diplo.goal.yourCityStops') : t('ui.diplo.goal.allCitiesStop', { n: tombCities.length }), turns: turnsWord(tombLeft) })}</ForYouLine>}
          {kind === 'Tomb' && <ForYouLine tone="note">{t('ui.diplo.goal.mayPause')}</ForYouLine>}
          {kind === 'TombPause' && <ForYouLine tone="cost">{t('ui.diplo.goal.tombWaits', { turns: turnsWord(tombLeft) })}</ForYouLine>}
          {kind === 'SakokuReopen' && <ForYouLine tone="gain">{t('ui.diplo.goal.reopenGain')}</ForYouLine>}
          {kind === 'Broadcast' && <ForYouLine tone="cost">{t('ui.diplo.goal.rivalsLearn', { n: broadcast!.techs_each, empires: receivers.length === 1 ? t('ui.diplo.goal.empireOne') : t('ui.diplo.goal.empires', { n: receivers.length }) })}</ForYouLine>}
          {kind === 'CallTheWild' && <>
            <ForYouLine tone="gain">{t('ui.diplo.goal.barbarians')}</ForYouLine>
            {wildSites.length > 0 && <ForYouLine tone="cost">{t('ui.diplo.goal.feed')}<Amount sign="−" n={wildSites.length * RULES.celtsWarbandFeedGold} unit="Gold" />{t('ui.diplo.goal.feedTurn', { n: RULES.celtsWarbandFeedGold })}</ForYouLine>}
            <ForYouLine tone="cost">{t('ui.diplo.goal.campYield')}</ForYouLine>
            <ForYouLine tone="cost">{t('ui.diplo.goal.campClear')}</ForYouLine>
          </>}
          {kind === 'RetireVeteran' && retiree && <ForYouLine tone="cost">{t('ui.diplo.goal.retireCost', { unit: retireName, level: entry?.level, hp: retiree.hp })}</ForYouLine>}
          <ForYouLine tone="note">{t('ui.diplo.goal.happens', { where: kind === 'RetireVeteran' ? t('ui.diplo.goal.unitPanel') : t('ui.diplo.goal.victoryRace') })}</ForYouLine>
        </ul></div>
      </div>
    </div>
    {blocker && <p className="goal-why" role="alert">{blocker}</p>}
    <div className="end-turn-actions">
      <button ref={first} className={`btn primary${kind === 'Swarm' ? ' spends' : ''}`} disabled={!!blocker} aria-label={buttonLabel} aria-describedby={kind === 'Swarm' ? chip : undefined} onClick={confirm}>
        <span>{buttonLabel}{!touch && <> <Kbd>Return</Kbd></>}</span>
        {kind === 'Swarm' && totals && <CostChip id={chip} spends={[{ unit: 'population', amount: swarm!.population, from: totals.before, to: totals.after }]} />}
      </button>
      <button className="btn" aria-label={t('ui.diplo.goal.cancelDlg')} onClick={close}>{t('ui.diplo.goal.cancelDlg')}{!touch && <> <Kbd>Esc</Kbd></>}</button>
    </div>
  </dialog>;
}
