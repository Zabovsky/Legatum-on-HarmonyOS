import { coarsePointer } from './useCoarsePointer';
import { useLayoutEffect } from 'react';
import { isReadOnlyObserver, useGame } from '../store';
import { airOrderPlane, clearAirOrder, describeOrder, errorsWhere, pendingPromoteOrder, pendingRenameOrder, setAirOrder } from '../orders';
import { RULES, itemName, siegeBonusOf, unitStatsFor } from '../data';
import { distance, hexEq } from '../hex';
import { bearing } from '../empires';
import { ownerName } from '../barbarians';
import { healthColor, playerInk } from '../theme';
import { airChoices, airRestingHeal, airUpgrades, noTargetReason, strikeRange, strikeTargets, guardRange, upgradeEffect } from '../airWing';
import { disbandSelected, promptWar } from '../commands';
import type { AirPick, CityView, Hex, Order, PlayerView } from '../types';

import { Amounts } from './Amounts';
import { strikeOutcome } from '../forecastModel';
import { Bar, BreakdownTable, Icon, Tip } from './index';
import { Action, UnitBadge } from './UnitAction';
import { PromotionLine, VeteranNameRow, VeteranPromotionPicker } from './UnitPanel';
import { RecordTally } from './TallyMarks';
import { recordLine } from '../battleRecord';
import { perkName, perkSummary } from '../promotion';
import { ImproveRow } from './UnitImprovements';
import { warForecast } from '../map/targetTags';
import { RelationBadge, RingMedallion } from './ringMedallion';
import { relationKindOf } from '../diplomacy';
import { useScrollHint } from './useScrollHint';
import { t as tr } from '../l10n';
import { useLanguage } from '../l10n/useLanguage';
import { Star } from '../brand/ornaments';
import { PlayerBadge } from './PlayerBadge';
import { UNSUPPLIED_STRENGTH_PERCENT, needText, unitNeed } from '../resources';

/** Opening a picker scrolls it into view, so a long dock card never hides the list it just opened (8.9.25 UI review: the rebase list was clipped at 1000x600). */
const revealPicker = (el: HTMLElement | null) => el?.scrollIntoView?.({ block: 'nearest' });

/**
 * The shared left unit dock for one selected hangar aircraft: what it is doing now and
 * the things it can do: a strike (pick a target with its forecast, on the list or on the map), a recon of a tile
 * (lit tiles on the map), keeping a Fighter on guard, and a rebase to another city of yours with room. One order per aircraft per turn; a
 * Fighter that strikes has used its turn and does not intercept.
 */
/** What a strike that lands does (shared with the phone's target list: forecastModel.ts). */
export { strikeOutcome };

export function AirWing({ city, view, planeId }: { city: CityView; view: PlayerView; planeId: number }) {
  useLanguage();
  const { scroll, overflow } = useScrollHint();
  useLayoutEffect(() => { if (scroll.current) scroll.current.scrollTop = 0; }, [planeId, scroll]);
  const observerActive = useGame(isReadOnlyObserver);
  const planes = (view.aircraft ?? []).filter((a) => a.city === city.id && (observerActive || a.owner === view.me) && a.id === planeId);
  const orders = useGame((s) => s.orders[s.seat]) ?? [];
  const errors = useGame((s) => s.errors[s.seat]) ?? [];
  const client = useGame((s) => s.client);
  const editOrders = useGame((s) => s.editOrders);
  const holdAir = useGame((s) => s.holdAir);
  const sleepAir = useGame((s) => s.sleepAir);
  const healAir = useGame((s) => s.healAir);
  const air = useGame((s) => s.air);
  const held = useGame((s) => s.airHeld[view.me]);
  const plane = planes[0];
  if (!plane) return null;
  const setAir = (plane: number | null, what: AirPick | null, hover: Hex | null = null) => useGame.getState().set({ air: { plane, what, hover } });
  const ring = (at: Hex | null) => { const s = useGame.getState(); s.set({ air: { ...s.air, hover: at } }); };
  const faction = view.players.find((p) => p.id === plane.owner)?.faction;
  const order = (o: Order) => { editOrders((ord) => setAirOrder(ord, o), 'commit'); setAir(null, null); if (o.type !== 'DisbandUnit') useGame.getState().airAnswered(airOrderPlane(o) ?? plane.id); };
  const cancel = (id: number) => editOrders((ord) => clearAirOrder(ord, id));
  const why = errorsWhere(orders, errors, (o) => airOrderPlane(o) === plane.id);
  const range = strikeRange(plane.kind);
  const shown = !observerActive && air.plane === plane.id ? air.what : null;
  // What it can be told and which answer leads (airWing.ts::airChoices, shared with the phone's air tray).
  const { state, fighter, unlimited, reach, inReach, heldNow, asleep, healing, unanswered, answered, rebases, canRebase, reconWhy,
    healOffered, healPrimary, holdLabel, showHold, showSkip, strikePrimary, holdPrimary, status, refused, stopped, holdSleeps } = airChoices(view, city, plane, orders, errors, held, shown, observerActive);
  const name = itemName({ kind: 'Unit', unit: plane.kind }, faction);
  // Air promotions and its nose-art name (core `rules::promotion`, `battle_record::earned_air_name`).
  const pendingPromote = pendingPromoteOrder(orders, plane.id);
  const planeName = pendingRenameOrder(orders, plane.id)?.name ?? plane.name ?? null;
  const canRename = !observerActive && !view.finished && plane.owner === view.me && (plane.level ?? 0) >= 3;
  const supply = unitNeed(plane.kind);
  const based = (view.aircraft ?? []).filter((a) => a.city === city.id);
  const hangar = based.length;
  // Two of a kind in one hangar are told apart by their slot: "Bomber 2 of 2 · Bern".
  const twins = based.filter((a) => a.kind === plane.kind);
  const slot = twins.length > 1 ? tr('ui.unit.air.slot', { name, n: twins.indexOf(plane) + 1, total: twins.length }) : tr('ui.unit.air.slotOnly');
  const hangarCap = view.research.known.includes('StealthTechnology') ? 3 : RULES.airBaseCap;
  // Heal (H): offered to a damaged aircraft (or one already healing, to stop it). It heals in its hangar on any turn it takes no order.
  const restingHeal = airRestingHeal(plane, orders);
  const heal = restingHeal?.total ?? 0;
  const healRate = tr('ui.unit.air.healRate', { heal });
  // What a strike order is aimed at, in words: "the Byzantium Spearman 3 tiles W".
  const struck = (to: Hex) => {
    const spot = [...reach.hostile, ...reach.peaceful].find((s) => hexEq(s.at, to));
    const [what, owner] = spot?.name.split(' · ') ?? [];
    return `${!spot ? tr('ui.unit.air.struckTarget') : spot.city ? spot.name : tr('ui.unit.air.struckUnit', { owner, what })} ${tr('ui.unit.common.tilesBearing', { n: distance(to, city.pos), dir: bearing(city.pos, to) })}`;
  };
  const noTarget = noTargetReason(view, city, plane.kind, orders);
  const hint = healing ? `${healRate} ${tr('ui.unit.air.asksAtFull')}`
    : state.kind === 'ordered'
    ? (state.order.type === 'AirStrike' ? tr('ui.unit.air.strikeHint', { target: struck(state.order.target), n: RULES.reconRadius })
      : state.order.type === 'AirRecon' ? tr('ui.unit.air.reconHint', { where: tr('ui.unit.common.tilesBearing', { n: distance(state.order.target, city.pos), dir: bearing(city.pos, state.order.target) }), n: RULES.reconRadius, guard: fighter ? tr('ui.unit.air.stillGuards') : '' })
      : <Amounts text={describeOrder(state.order, view)} />)
    : state.kind === 'ready'
      ? (fighter ? tr('ui.unit.air.readyFighter') : tr('ui.unit.air.ready', { bonus: siegeBonusOf(plane.kind), tail: tr(plane.kind === 'StealthBomber' ? 'ui.unit.air.onlyStealthStops' : 'ui.unit.air.fighterIntercepts') }))
      : state.kind === 'guard'
        ? (asleep ? tr('ui.unit.air.guardWaiting', { range })
          : heldNow ? tr('ui.unit.air.onGuard', { range: guardRange(plane.kind), tail: tr(plane.kind === 'StealthFighter' ? 'ui.unit.air.stealthIncluded' : 'ui.unit.air.exceptStealth') })
            : `${noTarget} ${tr('ui.unit.air.stayOnGuard', { tail: canRebase ? tr('ui.unit.air.orRebase') : '' })}`)
        : (asleep ? (unlimited ? tr('ui.unit.air.waitingVisible') : tr('ui.unit.air.waitingRange', { range })) : heldNow ? tr('ui.unit.air.waitingTurn') : `${noTarget} ${tr('ui.unit.air.waitForTarget', { rebase: canRebase ? tr('ui.unit.air.rebaseIt') : '' })}`);
  const togglePick = (what: AirPick) => shown === what ? setAir(null, null) : setAir(plane.id, what);
  const toggleHold = () => holdSleeps ? sleepAir(plane.id) : holdAir(plane.id);
  const stats = unitStatsFor(faction ?? 'India', plane.kind);
  // One row per line it can upgrade along (airWing.ts::airUpgrades, shared with the phone's air wing page).
  const { options: upgrades, gold: goldBefore } = airUpgrades(view, plane, state, orders, errors);
  return <section aria-label={tr('ui.unit.air.cardAria')} data-testid="air-wing" className="panel unit-panel refined-unit-panel paper-grain" style={{ ['--pc' as string]: playerInk(plane.owner) }}
    data-selected-plane={planeId} data-plane={plane.id} data-air-state={state.kind}>
    <div className="up-head">
      <UnitBadge unit={{ kind: plane.kind, owner: plane.owner, military: true }} faction={faction} />
      <div className="up-title">
        <div className="up-kind-row"><div className="up-kind" title={name}>{name}</div><PromotionLine unit={plane} faction={faction} inline /></div>
        {planeName && <VeteranNameRow unitId={plane.id} name={planeName} canRename={canRename} />}
        <div className="up-line">
          <div className="up-owner"><PlayerBadge id={plane.owner} /> {ownerName(view, plane.owner)} · {slot}{city.name}</div>
          {!planeName && canRename && <VeteranNameRow unitId={plane.id} canRename />}
        </div>
        {(plane.promotions?.length ?? 0) > 0 && <div className="up-perks" data-testid="air-veteran-perks">
          {plane.promotions!.map((perk) => <Tip key={perk} as="span" className="up-perk-pill" content={tr('ui.unit.common.perkTip', { name: perkName(perk), summary: perkSummary(perk) })}>
            <Star size={9} /> {perkName(perk)}
          </Tip>)}
        </div>}
        {!observerActive && recordLine(plane.record) && <p className="up-record" data-testid="air-battle-record">
          <Tip as="span" content={planeName ? tr('ui.unit.air.recordTip') : tr('ui.unit.air.nameTip')}><RecordTally record={plane.record} /></Tip>
        </p>}
      </div>
      <div className={`up-status ${!observerActive && (why.length || stopped) ? 'bad' : !observerActive && state.kind === 'ordered' ? 'pending' : !observerActive && unanswered ? '' : 'standing'}`}>{status}</div>
      {!observerActive && why.length > 0 && <p className="up-status-why" data-testid="unit-order-error">{why[0]}</p>}
      {plane.unsupplied && <p className="up-status-why up-unsupplied" data-testid="unit-unsupplied"><Icon name="ui-alert" size={12} className="ui-mark" /> {tr('ui.unit.air.unsupplied', { need: plane.unsupplied, percent: UNSUPPLIED_STRENGTH_PERCENT })}</p>}
    </div>
    <div className="unit-panel-body" ref={scroll} tabIndex={overflow ? 0 : undefined} role="region" aria-label={tr('ui.unit.common.detailsActions')}>
      <div className="up-stats">
        <Tip content={tr('ui.unit.panel.healthTip')} className="up-stat">
          <span className="lbl">{tr('ui.city.common.health')}</span>
          <Bar value={plane.hp} max={100} color={healthColor(plane.hp / 100)} className="hp-bar" />
          <b>{plane.hp}</b>
        </Tip>
        <Tip content={unlimited ? tr('ui.unit.air.rangeUnlimited') : fighter ? tr('ui.unit.air.rangeFighter', { range, guard: guardRange(plane.kind) }) : tr('ui.unit.air.range', { range })} className="up-stat">
          <span className="lbl"><RingMedallion icon="unit-archer" tone="neutral" size={22} />{tr('ui.unit.air.rangeLabel')}</span>
          <b>{unlimited ? tr('ui.unit.air.map') : range}</b>
        </Tip>
        <Tip content={tr('ui.unit.air.strengthTip', { strength: stats.ranged, tail: fighter ? tr('ui.unit.air.noCityBonus') : tr('ui.unit.air.cityBonus', { bonus: siegeBonusOf(plane.kind) }) })} className="up-stat">
          <span className="lbl"><RingMedallion icon="unit-spearman" tone="neutral" size={22} />{tr('ui.city.common.strength')}</span>
          <b>{stats.ranged}</b>
        </Tip>
        <Tip content={tr('ui.city.panel.hangarTip', { city: city.name, used: hangar, cap: hangarCap })} className="up-stat">
          <span className="lbl"><RingMedallion icon="unit-bomber" tone="neutral" size={22} />{tr('ui.city.panel.hangar')}</span>
          <b>{hangar}/{hangarCap}</b>
        </Tip>
        {supply && <Tip content={tr('ui.unit.air.supplyTip', { supply })} className="up-stat up-stat-wide">
          <span className="lbl"><RingMedallion icon={`resource-${supply.toLowerCase()}`} tone="neutral" size={22} />{tr('ui.unit.air.supplyLabel')}</span>
          <b><Amounts text={needText(supply)} /></b>
        </Tip>}
      </div>
      {!observerActive && !healing && plane.hp < 100 && heal > 0 && restingHeal && <div data-testid="air-heal-hint"><Tip as="div" className="hint" content={<BreakdownTable b={restingHeal} title={tr('ui.unit.common.restingHealing')} unit="health" />}>
        {tr('ui.unit.air.healHint', { hp: Math.min(heal, 100 - plane.hp) })}
      </Tip></div>}
      {!observerActive && <div className="actions">
        {plane.promotion_choices && !view.finished && <VeteranPromotionPicker unit={plane} pending={pendingPromote} air />}
        {state.kind !== 'ordered' && inReach > 0 && <Action label={tr('ui.unit.air.strike')} hotkey="S" keyShortcuts="S" primary={strikePrimary} expanded={shown === 'strike'} disabled={view.finished}
          onClick={() => togglePick('strike')}
          tip={tr('ui.unit.air.strikeTip', { pick: unlimited ? tr('ui.unit.air.pickVisible') : tr('ui.unit.air.pickWithin', { range }), fighter: fighter ? tr('ui.unit.air.strikerNoIntercept') : '' })} />}
        {state.kind !== 'ordered' && <Action label={tr('ui.unit.air.recon')} icon="unit-scout" hotkey="A" keyShortcuts="A" expanded={shown === 'recon'} disabled={!!reconWhy}
          reason={reconWhy ?? undefined}
          onClick={() => togglePick('recon')}
          tip={unlimited ? tr('ui.unit.air.scoutAny') : tr('ui.unit.air.scoutWithin', { range })} />}
        {upgrades.length > 0 && <section className="unit-improve" aria-label={tr('ui.unit.common.improveUnit')}>
          <h3><Star size={10} /> {tr('ui.unit.common.improve')} <span /></h3>
          {upgrades.length > 1 && <p className="act-reason improve-reason">{tr('ui.unit.air.chooseUpgrade')}</p>}
          {upgrades.map((u) => <div key={u.via}>
            <ImproveRow label={tr('ui.unit.improve.upgradeTo', { unit: u.name })} effect={upgradeEffect(u.to)} icon="ui-trend-up" cost={u.cost} resource={u.need ?? undefined}
              primary={false} active={false} blocked={view.finished || !!u.blocker} reasonId={u.blocker ? `upgrade-why-${plane.id}-${u.via}` : undefined}
              onClick={() => order({ type: 'UpgradeAircraft', plane: plane.id, ...(upgrades.length > 1 ? { to: u.via } : {}) })}
              tip={<>{u.need && <p>{tr('ui.unit.air.newUsesSupply', { unit: u.name, need: u.need })}</p>}<p>{tr('ui.unit.improve.treasury')} <Amounts text={tr('ui.unit.improve.goldArrow', { before: goldBefore, after: goldBefore - u.cost })} />.</p></>} />
            {u.blocker && <p className="act-reason improve-reason" id={`upgrade-why-${plane.id}-${u.via}`}>{u.blocker}</p>}
          </div>)}
        </section>}
        <div className="unit-orders">
          {(showHold || showSkip || healOffered) && <div className={`act-pair${healOffered ? ' has-heal' : ''}${showHold ? '' : ' no-hold'}`}>
            {showHold && <Action label={holdLabel} icon={fighter && !asleep ? 'fortify' : 'mark-sleep'} hotkey="F" keyShortcuts="F" disabled={view.finished}
              primary={holdPrimary} active={answered}
              onClick={toggleHold}
              tip={asleep ? tr('ui.unit.air.askNow') : fighter ? tr('ui.unit.air.holdFighter', { guard: guardRange(plane.kind), range }) : unlimited ? tr('ui.unit.air.holdVisible') : tr('ui.unit.air.holdRange', { range })} />}
            {healOffered && <Action label={tr('ui.unit.common.heal')} icon="mark-heal" hotkey="H" keyShortcuts="H" disabled={view.finished} primary={healPrimary} active={healing}
              onClick={() => healAir(plane.id)}
              tip={tr('ui.unit.air.healTip')} />}
            {showSkip && <Action label={tr('ui.unit.common.skipTurn')} icon="mark-skip" hotkey="Space" keyShortcuts="Space" disabled={view.finished} active={answered}
              onClick={() => holdAir(plane.id)}
              tip={tr('ui.unit.air.skipTip')} />}
          </div>}
          {state.kind !== 'ordered' && <Action label={tr('ui.unit.air.rebase')} icon="mark-move" hotkey="R" keyShortcuts="R" expanded={shown === 'rebase'} disabled={view.finished || !canRebase}
            reason={canRebase ? undefined
              : rebases.length
                ? rebases.some((r) => r.razingFinalTurn)
                  ? rebases.every((r) => r.razingFinalTurn)
                    ? tr('ui.unit.air.rebaseAllRazing')
                    : tr('ui.unit.air.rebaseNoHangar')
                  : tr('ui.unit.air.rebaseHangarsFull')
                : tr('ui.unit.air.rebaseNoOtherCity')}
            onClick={() => togglePick('rebase')}
            tip={tr('ui.unit.air.rebaseTip')} />}
          <div className="unit-dismiss">
            <Action label="Disband" onClick={disbandSelected} danger quiet disabled={view.finished} keyShortcuts="Shift+X"
              active={state.kind === 'ordered' && state.order.type === 'DisbandUnit'}
              tip={tr('ui.unit.air.disbandTip', { supply: supply ? tr('ui.unit.air.disbandSupply', { supply }) : '' })} />
            {(state.kind === 'ordered' || refused) && <Action label={tr('ui.unit.common.cancelOrder')} onClick={() => cancel(plane.id)} quiet tip={tr('ui.unit.air.cancelOrderTip')} />}
          </div>
        </div>
      </div>}
      {shown === 'strike' && client && <ul ref={revealPicker} className="air-targets" aria-label={unlimited ? tr('ui.unit.air.targetsMap', { name }) : tr('ui.unit.air.targetsRange', { name, range })}>
        {(() => {
          // The badge shows the real relation (an ally reads Alliance), apart from whether a strike needs a declaration first.
          const w = warForecast(client, view, orders, errors);
          const promote = pendingPromote ? [{ unit: plane.id, perk: pendingPromote.perk }] : undefined;
          const targets = strikeTargets(reach.hostile, reach.peaceful, (at) => w.forecast(plane.id, at, 'Ranged', promote))
            .map((t) => ({ ...t, relation: t.peace ? relationKindOf(view, t.spot.owner) ?? 'Peace' : 'War' as const }));
          return targets.length === 0
            ? <li className="hint">{noTargetReason(view, city, plane.kind, orders)}</li>
            : targets.map((t) => <li key={`${t.at.q},${t.at.r}`}>
              <button className={`air-target ${t.peace ? 'at-peace' : 'at-war'}${air.hover && hexEq(air.hover, t.at) ? ' lit' : ''}`} data-relation={t.relation} onPointerEnter={() => ring(t.at)} onPointerLeave={() => ring(null)} onFocus={() => ring(t.at)} onBlur={() => ring(null)}
                onClick={() => (t.peace ? promptWar(t.spot.team, plane.id, t.at, true, true) : order({ type: 'AirStrike', plane: plane.id, target: t.at }))}>
                <b>{t.name}</b>
                <span className="muted air-where">{tr('ui.unit.common.tilesBearing', { n: distance(t.at, city.pos), dir: bearing(city.pos, t.at) })}</span>
                <span className="air-forecast">{t.peace ? <RelationBadge kind={t.relation === 'Alliance' ? 'Alliance' : 'Peace'} quiet />
                  : <RelationBadge kind="War" text={t.forecast ? tr('ui.city.look.relationWar') : tr('ui.unit.air.warDeclared')} quiet />}
                  <span className="air-sep" aria-hidden="true">·</span>
                  {t.peace ? tr('ui.unit.air.declareAndStrike')
                  : !t.forecast ? tr('ui.unit.air.strikeWhenWar')
                  : t.forecast.air_defence ? <>{t.forecast.air_defence_teammate ? tr('ui.unit.air.defenceMayStop') : tr('ui.unit.air.defenceStops')} {name} {t.forecast.air_defence.loss_chance >= 100 ? tr('ui.unit.air.isDestroyed') : <>{tr('ui.unit.air.losesHealth', { hp: t.forecast.air_defence.expected_damage_to_attacker })}</>}{t.forecast.air_defence_teammate
                    // Both outcomes, as on the card (#2539): what this strike alone does if the Air Defence meets another first.
                    ? <> {tr('ui.unit.air.strengthAgainstIfNot', { mine: t.forecast.air_defence.striker_strength, theirs: t.forecast.air_defence.interceptor_strength})}<Amounts text={strikeOutcome({ ...t.forecast, ...t.forecast.landed }, view.cities.some((c) => hexEq(c.pos, t.at)), itemName({ kind: 'Building', building: 'Walls' }, view.players.find((p) => p.id === t.spot.owner)?.faction))} /></>
                    : <> {tr('ui.unit.air.strengthAgainst', { mine: t.forecast.air_defence.striker_strength, theirs: t.forecast.air_defence.interceptor_strength})}</>}</>
                  : <><Amounts text={strikeOutcome(t.forecast, view.cities.some((c) => hexEq(c.pos, t.at)), itemName({ kind: 'Building', building: 'Walls' }, view.players.find((p) => p.id === t.spot.owner)?.faction))} />{t.forecast.win_chance < 100 && t.forecast.city_hp_percent != null ? ` · ${tr('ui.unit.air.cityDamage', { unit: name, percent: t.forecast.city_hp_percent })}` : ''}</>}</span>
              </button>
            </li>);
        })()}
      </ul>}
      {shown === 'rebase' && <ul ref={revealPicker} className="air-targets air-rebase-targets" aria-label={tr('ui.unit.air.rebaseCities', { name })}>
        {rebases.map(({ city: destination, count, queued, cap, razingFinalTurn, available }) => <li key={destination.id}>
          <button className="air-target" disabled={!available} onPointerEnter={() => ring(destination.pos)} onPointerLeave={() => ring(null)} onFocus={() => ring(destination.pos)} onBlur={() => ring(null)}
            onClick={() => order({ type: 'Rebase', plane: plane.id, to: destination.id })}>
            <b>{destination.name}</b><span className="muted air-where">{tr('ui.unit.air.tilesAway', { n: distance(destination.pos, city.pos) })}</span>
            {available
              ? <span className="air-forecast">{tr('ui.unit.air.slotsFree', { free: cap - count, cap, queued: queued ? tr('ui.unit.air.afterQueuedRebase') : '' })}</span>
              : razingFinalTurn
                ? <span className="hint warn">{tr('ui.unit.air.beingRazed', { city: destination.name })}</span>
                : <span className="hint warn">{tr('ui.unit.air.hangarFullAt', { city: destination.name, count, cap, tail: queued ? tr('ui.unit.air.withQueuedRebase') : ` ${tr('ui.unit.air.aircraft')}` })}</span>}
          </button>
        </li>)}
      </ul>}
      {shown === 'recon' && <p className="hint" data-testid="recon-hint">{coarsePointer() ? tr('ui.unit.air.tap') : tr('ui.unit.air.click')} {tr('ui.unit.air.reconHintText', { n: RULES.reconRadius })}{coarsePointer() ? '' : tr('ui.unit.air.escCancels')}</p>}
      {!observerActive && <div className="up-hints"><div className="hint" hidden={!!shown}>{hint}</div></div>}
    </div>
    {overflow && <div className="unit-scroll-hint">{tr('ui.unit.panel.scrollHint')}</div>}
  </section>;
}
