import { recordLine } from '../battleRecord';
import { possessiveName } from '../plural';
import { unseated } from '../capitalMark';
import { classRule, siegeNote, sightSentence } from '../unitNotes';
import { cleanUnitName, unitNameDraftOk, unitNameFits } from '../promotionChoices';
import { RecordTally } from './TallyMarks';
import { ownerName } from '../barbarians';
import { barbariansSpareMe } from '../diplomacy';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useGame } from '../store';
import { t } from '../l10n';
import { useLanguage } from '../l10n/useLanguage';
import { feel } from '../feel';
import type { Faction, Order, PlayerView, UnitKind, UnitView } from '../types';
import { UNSUPPLIED_STRENGTH_PERCENT } from '../resources';
import { improvementName } from '../improvements';
import { ignoresRoughTerrain } from '../path';
import { MovePips } from './MovePips';
import { movesSentence } from '../moveWords';
import { ARTILLERY_HEADLINE, builtInSiege, canAutoExplore, firesIndirect, CLASS_NAME, attacksInMelee, eraName, HARRYING_HEADLINE, isHorseMounted, itemName, minCityGap, RULES, ignoresWounds, unitClass, unitEraTier } from '../data';
import { occupationLead, occupationNote } from './forecastWarnings';
import { toggleAutoExploreSelected, toggleMoveSelected, cancelSelected, disbandSelected, foundCitySelected, pillageSelected, promoteUnit, renameUnit, sleepSelected, healSelected, skipSelected, toggleRangedMode, toggleAutoFireSelected } from '../commands';
import { healthColor } from '../theme';
import { Bar, BreakdownTable, Icon, Tip } from './index';
import { Action, UnitBadge } from './UnitAction';
import { CampaignCard } from './Campaigns';
import { PlayerBadge } from './PlayerBadge';
import { useScrollHint } from './useScrollHint';
import { MAX_LEVEL, STRENGTH_PERCENT, perkName, perkSummary, strengthBonus } from '../promotion';
import { Star } from '../brand/ornaments';
import { unitEra } from '../map/unitEra';
import { EraTab } from './EraTab';
import { coloniaSiteKnown } from '../settlement';
import { COLONIA_REACH, COLONIA_SITE_LEAD, isColoniaFounder } from '../goalCities';
import { UnitImprovements } from './UnitImprovements';
import { cityUpkeepForecast } from './cityUpkeepForecast';
export { upgradeCheck, upgradeStepBreakdown } from './UnitImprovements';
import { RingMedallion } from './ringMedallion';
import './unitPanel.css';
import { Amounts } from './Amounts';
import { FACTION_GOAL, factionGoalVp } from '../data';
import { clearRetire } from '../goalActions';
import { isTopRank } from '../rankInsignia';
import { RankMark } from './RankMark';

/** The Disband tooltip: the Gold a turn the engine says this unit's upkeep frees. */
export function disbandTip(saves: number | undefined): string {
  if (saves === undefined) return t('ui.unit.panel.disbandTip');
  return saves > 0 ? t('ui.unit.panel.disbandSaves', { saves }) : t('ui.unit.panel.disbandFree');
}


export { unitLead, type UnitLead } from './unitCardModel';
import { useUnitCard } from './unitCardModel';

export function UnitPanel({ unit, view }: { unit: UnitView; view: PlayerView }) {
  useLanguage();
  const { scroll, overflow } = useScrollHint();
  useLayoutEffect(() => { if (scroll.current) scroll.current.scrollTop = 0; }, [unit.id, scroll]);
  const { mode, observerActive, mine, over, strengthKey, barbarianStrengthKey, onlyBarbarianStrength, onWater, onHills, canFortify, closed, owner, cityHere, roadOwner, onRoad, moves, moveBonus, level, idleLoss, fullStrength, teammate, exploring, campaignCity, campaignName, joinCampaign, pending, pendingPromote, veteranName, canRename, standing, stats, bow, madeBy, fromLabel, col, veteran, retiring, locked, cityFire, doomed, lastShot, upgradeSavesIt, status, broken, why, gold, siegeGold, upgrade, fireLine, siegeBlocked, movePrimary, canFound, readyToFound, foundBlocked, coloniaHere, foundLabel, healBlocked, healOffered, healForecastText, healReasonId, lead, primaryImprovement } = useUnitCard(unit, view);
  const improvements = <UnitImprovements unit={unit} view={view} check={upgrade} primary={primaryImprovement}
    pending={pending?.type} gold={gold} siegeGold={siegeGold} siegeBlocker={siegeBlocked} noSiege={doomed} />;

  // A Scout leads with it; any other land military unit has it beside Move, never as the primary.
  // A garrison held by the occupation lock is offered no movement orders, and exploring is one (its card leads with the lock).
  const exploreAction = canAutoExplore(unit.kind) && !locked && (
    <Action label={exploring ? t('ui.unit.panel.stopExplore') : t('ui.unit.panel.autoExplore')} hotkey="E" primary={lead === 'explore'} active={exploring}
      onClick={toggleAutoExploreSelected}
      tip={t('ui.unit.panel.autoExploreTip')} />
  );
  const moveAction = movePrimary && !locked && (
    <Action label={mode === 'move' ? t('ui.unit.panel.cancelTargeting') : unit.military && attacksInMelee(unit.kind) ? t('ui.unit.panel.moveOrAttack') : t('ui.unit.panel.move')}
      primary={lead === 'move'} onClick={toggleMoveSelected} active={mode === 'move'} hotkey={mode === 'move' ? 'Esc' : undefined}
      tip={t('ui.unit.panel.moveTip')} />
  );

  const rangedBeside = !locked && unit.ranged > 0 && lead !== 'ranged', rangedBlocked = closed || onWater;
  const rangedAction = (primary: boolean) => (
    <Action label={t('ui.unit.panel.rangedAttack')} primary={primary} disabled={closed || onWater} reason={closed ? t('ui.unit.panel.rangedClosed') : onWater ? t('ui.unit.panel.rangedEmbarked') : undefined} hotkey="R" active={mode === 'ranged' || pending?.type === 'RangedAttack'} onClick={toggleRangedMode} tip={bow ? t('ui.unit.panel.shootTip', { where: unit.range === 1 ? t('ui.unit.panel.nextTo') : t('ui.unit.panel.withinTilesOf', { range: unit.range }), unit: fromLabel }) : t('ui.unit.panel.shootNoBowTip', { range: unit.range })} />);
  return (
    <div className="panel unit-panel refined-unit-panel paper-grain" style={{ ['--pc' as string]: col }}>
      <div className="up-head">
        <UnitBadge unit={unit} faction={madeBy} />
        <div className="up-title">
          <div className="up-kind" title={fromLabel}>{fromLabel}</div>
          {veteranName && <VeteranNameRow unitId={unit.id} name={veteranName} canRename={canRename} />}
          <div className="up-line">
            <div className="up-owner">
              <PlayerBadge id={unit.owner} /> {ownerName(observerActive ? unseated(view) : view, unit.owner)}
              {teammate && <span className="muted"> · {t('ui.unit.panel.teammate')}</span>}
              {unitClass(unit.kind as UnitKind) && <> · <Tip content={<ClassTip kind={unit.kind as UnitKind} bow={bow} />} className="up-class">{CLASS_NAME[unitClass(unit.kind as UnitKind)!]}</Tip></>}
              {unit.military && <> · <Tip content={t('ui.unit.panel.eraTip', { era: eraName(unitEra(unit.kind as UnitKind)) })} className="up-era"><EraTab era={unitEra(unit.kind as UnitKind)} /></Tip></>}
            </div>
            {!veteranName && canRename && <VeteranNameRow unitId={unit.id} canRename />}
          </div>
          {cityHere && <p className="up-city" data-testid="unit-open-city">{t('ui.unit.panel.inCity', { name: cityHere.name })}<span aria-hidden="true"> · </span><button className="link" onClick={() => { useGame.getState().select({ kind: 'city', id: cityHere.id }); feel.select(); }}>{t('ui.unit.panel.openCity')}</button></p>}
          <div className="up-line">
            {unit.military && <PromotionLine unit={unit} faction={owner?.faction} />}
            {(unit.promotions?.length ?? 0) > 0 && (
              <div className="up-perks" data-testid="unit-veteran-perks">
                {unit.promotions!.map((perk) => (
                  <Tip key={perk} as="span" className="up-perk-pill" content={t('ui.unit.common.perkTip', { name: perkName(perk), summary: perkSummary(perk) })}>
                    <Star size={9} /> {perkName(perk)}
                  </Tip>
                ))}
              </div>
            )}
          </div>
          {mine && unit.military && recordLine(unit.record) && (
            <p className="up-record" data-testid="unit-battle-record">
              <Tip as="span" content={t('ui.unit.common.recordTip')}><RecordTally record={unit.record} /></Tip>
            </p>
          )}
          {mine && isColoniaFounder(view, unit.id) && <p className="up-colonia" data-testid="unit-colonia"><Icon name="goal-colonia" size={14} /> {t(coloniaHere ? 'ui.unit.panel.coloniaHere' : 'ui.unit.panel.colonia', { goal: t('ui.city.goal.coloniaTitle'), vp: factionGoalVp('Rome') })}{coloniaHere ? '' : coloniaSiteKnown(view) === false ? t('ui.unit.panel.coloniaNoSite', { reach: COLONIA_REACH }) : t('ui.unit.panel.coloniaSites')}</p>}
        </div>
        {status && <div className={`up-status ${broken ? 'bad' : pending ? 'pending' : exploring || campaignName || unit.goto || standing ? 'standing' : ''}`}><Amounts text={status} />{broken && t('ui.unit.panel.wontResolve')}</div>}
        {locked && <p className="up-status-why up-lock" data-testid="occupation-lock"><Icon name="mark-lock" size={14} className="ui-mark" /> {occupationLead(view, unit)}</p>}
        {locked && <p className="up-status-why up-lock-note" data-testid="occupation-lock-note">{occupationNote(view, unit)}</p>}
        {broken && <p className="up-status-why" data-testid="unit-order-error">{why}</p>}
        {cityFire && <p className="up-status-why up-city-fire" role={doomed ? 'alert' : undefined} data-testid="unit-city-fire"><Icon name="ui-alert" size={12} className="ui-mark" /> {fireLine}</p>}
        {unit.unsupplied && <p className="up-status-why up-unsupplied" data-testid="unit-unsupplied"><Icon name="ui-alert" size={12} className="ui-mark" /> {t('ui.unit.panel.unsupplied', { need: unit.unsupplied, percent: UNSUPPLIED_STRENGTH_PERCENT })}</p>}
        {onRoad && <p className="up-status-why road" data-testid="open-road-note"><Icon name="building-yamrelaystation" size={14} /> {t('ui.unit.panel.openRoad', { owner: possessiveName(ownerName(view, roadOwner!)), station: t('ui.city.page.yamStation') })}</p>}
        {unit.military && unit.fortify > 0 && <Tip className="up-resting" content={t('ui.unit.panel.restingTip')}>{t('ui.unit.panel.resting', { bonus: unit.fortify })}</Tip>}
      </div>
      <div className="unit-panel-body" ref={scroll} tabIndex={overflow ? 0 : undefined} role="region" aria-label={t('ui.unit.common.detailsActions')}>
      <div className="up-stats">
        <Tip content={ignoresWounds(owner?.faction, unit.kind) ? t('ui.unit.panel.healthTipSparta') : t('ui.unit.panel.healthTip')} className="up-stat">
          <span className="lbl">{t('ui.city.common.health')}</span>
          <Bar value={unit.hp} max={100} color={healthColor(unit.hp / 100)} className="hp-bar" />
          <b>{unit.hp}</b>
        </Tip>
        <Tip content={t('ui.unit.panel.movesTip', { sentence: movesSentence(moves, unit.max_moves, moveBonus), terrain: ignoresRoughTerrain(view, unit) ? t('ui.unit.panel.movesRough') : t('ui.unit.panel.movesNormal') })} className="up-stat">
          <span className="lbl"><RingMedallion icon="mark-move" tone="neutral" size={22} />{t('ui.unit.common.moves')}</span>
          <MovePips moves={moves} max={unit.max_moves} bonus={moveBonus} />
        </Tip>
        {unit.military && (
          <>
            <Tip content={t('ui.unit.panel.strengthTip', { strength: unit.strength, level: level ? t('ui.unit.panel.strengthTipLevel', { level, bonus: strengthBonus(unit.strength, level) }) : '', supply: idleLoss ? t('ui.unit.panel.strengthTipSupply', { need: unit.unsupplied, percent: UNSUPPLIED_STRENGTH_PERCENT, loss: idleLoss }) : '' })} className="up-stat">
              <span className="lbl"><RingMedallion icon="unit-spearman" tone="neutral" size={22} />{t('ui.city.common.strength')}</span>
              <b className={idleLoss ? 'bad' : undefined} data-testid={idleLoss ? 'unit-strength-idle' : undefined}>{idleLoss ? fullStrength - idleLoss : fullStrength}</b>
            </Tip>
            {idleLoss > 0 && <div className="up-strength-was muted" data-testid="unit-strength-was">{t('ui.unit.panel.strengthWas', { strength: fullStrength, need: unit.unsupplied })}</div>}
          </>
        )}
        {mine && unit.sight != null && (
          <Tip content={onHills ? t('ui.unit.panel.sightTipHills', { sentence: sightSentence(unit.sight, true) }) : t('ui.unit.panel.sightTip', { sight: unit.sight })} className="up-stat">
            <span className="lbl"><RingMedallion icon="effect-insight" tone="neutral" size={22} />{t('ui.unit.common.sight')}</span>
            <b>{unit.sight}</b>
          </Tip>
        )}
        {unit.ranged > 0 && (
          <Tip content={t('ui.unit.panel.rangedTip', { range: unit.range, base: unit.ranged, level: level ? t('ui.unit.panel.strengthTipLevel', { level, bonus: strengthBonus(unit.ranged, level) }) : '' })} className="up-stat">
            <span className="lbl"><RingMedallion icon="unit-archer" tone="neutral" size={22} />{t('ui.unit.common.ranged')}</span>
            <b>
              {unit.ranged + strengthBonus(unit.ranged, level)} <span className="muted">r{unit.range}</span>
            </b>
          </Tip>
        )}
        {strengthKey && <Tip className="up-strength-key" content={t('ui.unit.panel.strengthKeyTip', { barbarian: barbarianStrengthKey ? t('ui.unit.panel.strengthKeyBarbarian') : '' })}>
          <span data-testid="strength-key">{t('ui.unit.panel.strengthKeyLead')} <b className={onlyBarbarianStrength ? undefined : 'bad'}>▲</b> {t('ui.unit.panel.strengthKeyStronger')} · <b className={onlyBarbarianStrength ? undefined : 'good'}>▼</b> {t('ui.unit.panel.strengthKeyWeaker')}{barbarianStrengthKey && t('ui.unit.panel.strengthKeyNoAttack')}</span>
        </Tip>}
      </div>
      {/* A campaign member takes its orders from the campaign: its card leads with the army, not with orders to give.
          Leave campaign hands it back; a veteran's promotion is a free choice and stays. */}
      {mine && !over && campaignCity !== null && <>
        {unit.promotion_choices && <div className="actions"><VeteranPromotionPicker unit={unit} pending={pendingPromote} /></div>}
        <CampaignCard view={view} unit={unit} />
      </>}
      {mine && !over && campaignCity === null && (
        <div className="actions">
          {primaryImprovement && improvements}
          {unit.promotion_choices && <VeteranPromotionPicker unit={unit} pending={pendingPromote} />}
          {/* A doomed unit (city fire destroys it before anyone moves) is offered no orders: none could save it. */}
          {!doomed && <>
          {unit.kind === 'Scout' && exploreAction}
          {canFound && (
            <Action label={foundLabel} hotkey="B" primary={lead === 'found'} active={pending?.type === 'FoundCity'} onClick={foundCitySelected}
              disabled={!!foundBlocked} reason={foundBlocked ?? undefined}
              tip={coloniaHere ? t('ui.unit.panel.foundColoniaTip', { lead: COLONIA_SITE_LEAD() }) : unit.kind === 'Settler' ? t('ui.unit.panel.foundTip', { gap: minCityGap(owner?.faction ?? 'Athens') }) : t('ui.unit.panel.foundVeteranTip', { level: unit.level })} />
          )}
          {readyToFound && cityUpkeepForecast(view) && <div className="prod-upkeep paid" data-testid="found-city-upkeep"><Amounts text={cityUpkeepForecast(view)!} /></div>}
          {unit.pillage && (() => {
            const p = unit.pillage;
            const imp = improvementName(p.improvement, undefined);
            const healGain = p.heal ? Math.min(p.heal, Math.max(0, 100 - unit.hp)) : 0;
            const food = p.food;
            const foodCity = food ? view.cities.find((c) => c.id === food.city)?.name ?? t('ui.unit.panel.nearestCity') : '';
            const label = p.gold ? t('ui.unit.panel.pillageGold', { imp, gold: p.gold }) : food ? t('ui.unit.panel.pillageFood', { imp, food: food.food }) : healGain > 0 ? t('ui.unit.panel.pillageHealth', { imp, hp: healGain }) : t('ui.unit.panel.pillage', { imp });
            const tip = p.gold
              ? t('ui.unit.panel.pillageGoldTip', { imp, gold: p.gold })
              : food
                ? t('ui.unit.panel.pillageFoodTip', { imp, food: food.food, city: foodCity })
              : healGain > 0
                ? t('ui.unit.panel.pillageHealthTip', { imp, hp: healGain })
                : t('ui.unit.panel.pillageTip', { imp });
            return (
              <Action label={label} hotkey="⇧P" active={pending?.type === 'Pillage'} onClick={pillageSelected}
                tip={tip} />
            );
          })()}
          {lead === 'ranged' && rangedAction(true)}
          {/* A shot that isn't the lead sits with Move: one row in short windows. Blocked, it keeps a row for its reason. */}
          <div className="unit-movement-actions">{moveAction}{unit.kind !== 'Scout' && exploreAction}{rangedBeside && !rangedBlocked && rangedAction(false)}</div>
          {joinCampaign && <Action label={joinCampaign.label} icon="mark-campaign" onClick={joinCampaign.run} tip={joinCampaign.tip} />}
          {rangedBeside && rangedBlocked && rangedAction(false)}
          {!locked && unit.ranged > 0 && view.cities.some((c) => c.owner === view.me && c.pos.q === unit.pos.q && c.pos.r === unit.pos.r) && (
            <Action label={standing === 'AutoFire' ? t('ui.unit.panel.stopAutoFire') : t('ui.unit.panel.autoFire')} icon="mark-autofire" hotkey="V"
              active={standing === 'AutoFire' || pending?.type === 'SetAutoFire' && pending.enabled}
              onClick={toggleAutoFireSelected}
              tip={t('ui.unit.panel.autoFireTip', { barbarian: barbariansSpareMe(view) ? t('ui.unit.panel.autoFireBarbarian') : '' })} />
          )}
          {/* Idle orders follow the unit's immediate actions and come before any secondary improvements. */}
          <div className="unit-orders">
            <div className={`act-pair${healOffered ? ' has-heal' : ''}`}>
              {!locked && <Action label={canFortify ? t('ui.unit.panel.fortify') : t('ui.unit.panel.sleep')} icon={canFortify ? 'fortify' : 'mark-sleep'} hotkey="F" active={standing === 'Sleep'} onClick={sleepSelected}
                tip={t('ui.unit.panel.fortifyTip', { how: canFortify ? t('ui.unit.panel.fortifyHow') : t('ui.unit.panel.restHow'), coast: onWater ? t('ui.unit.panel.fortifyCoast') : '', closed: closed ? t('ui.unit.panel.fortifyClosed') : '', wait: unit.ranged > 0 ? t('ui.unit.panel.fortifyWait') : '' })} />}
              {healOffered && <Action label={t('ui.unit.common.heal')} icon="mark-heal" hotkey="H" active={standing === 'Heal'} onClick={healSelected} disabled={!!healBlocked && standing !== 'Heal'} describedBy={healBlocked ? healReasonId : undefined}
                tip={<>
                  <p>{t('ui.unit.panel.healTip', { forecast: healForecastText ?? t('ui.unit.panel.healNothing') })}</p>
                  <p>{canFortify ? t('ui.unit.panel.healWakesFortify') : t('ui.unit.panel.healWakes')}{t('ui.unit.panel.healTipEarly')}</p>
                </>} />}
              {!locked && <Action label={t('ui.unit.common.skipTurn')} icon="mark-skip" hotkey="Space" active={pending?.type === 'SkipUnit'} onClick={skipSelected} tip={t('ui.unit.panel.skipTip')} />}
            </div>
            {healOffered && healBlocked && standing !== 'Heal' && <p className="act-reason" id={healReasonId} data-testid="heal-blocked">{healBlocked}</p>}
          </div>
          </>}
          {/* ...except its last shot, which lands together with the city's fire: it leads unless an upgrade saves the unit. */}
          {lastShot && rangedAction(!primaryImprovement)}
          {/* Siege can't save a doomed unit, and Upgrade only when the upgraded unit survives the shot (#1632 item 20). */}
          {!primaryImprovement && (!doomed || upgradeSavesIt) && improvements}
          {veteran && <RetireAction unit={unit} view={view} retiring={retiring} blocker={veteran.blocker} />}
          <div className="unit-dismiss">
            {!locked && <Action label={t('ui.unit.common.disband')} onClick={disbandSelected} danger active={pending?.type === 'DisbandUnit'} tip={disbandTip(unit.disband_saves)} quiet />}
            {pending && <Action label={t('ui.unit.common.cancelOrder')} hotkey="⌫" onClick={cancelSelected} quiet tip={t('ui.unit.panel.cancelOrderTip')} />}
          </div>
        </div>
      )}
      {/* Contextual notes stay in the scrolling side panel. */}
      <div className="up-hints">
        {onWater && <div className="hint" data-testid="embarked-note">{t('ui.unit.panel.embarkedNote')}</div>}
        {isHorseMounted(unit.kind as UnitKind) && <div className="hint" data-testid="harrying-note">{HARRYING_HEADLINE}</div>}
        {(unit.siege || builtInSiege(unit.kind as UnitKind)) && <div className="hint" data-testid="siege-note">{siegeNote(view, unit)}</div>}
        {firesIndirect(unit.kind) && <div className="hint">{ARTILLERY_HEADLINE}</div>}
        {closed && <p className="hint warn">{t('ui.unit.panel.closedNote')}</p>}
        {mine && !exploring && !closed && !doomed && unit.resting_heal && unit.hp < 100 && <Tip as="div" className="hint" content={<BreakdownTable b={unit.resting_heal} title={t('ui.unit.common.restingHealing')} unit="health" />}>{t('ui.unit.panel.restHere', { hp: Math.min(unit.resting_heal.total, 100 - unit.hp) })}</Tip>}
        {mode === 'ranged' && <div className="hint warn">{t('ui.unit.panel.chooseTarget')} <span className="mouse-only">{t('ui.unit.panel.escToCancel')}</span><button className="link touch-only" onClick={toggleRangedMode}>{t('ui.unit.panel.cancelTargeting')}</button></div>}
        {teammate && (
          <div className="hint">
            {t('ui.unit.panel.commandedBy', { name: owner?.name })}{' '}
          </div>
        )}
        {!mine && !teammate && <div className="hint">{stats.blurb}</div>}
      </div>

      </div>
      {overflow && <div className="unit-scroll-hint">{t('ui.unit.panel.scrollHint')}</div>}
    </div>
  );
}

/** Honour the Fallen: retire this veteran (at the retire level or higher). Offered only on a veteran; valid only in an own city with an Agoge, which the map marks while he is selected. */
function RetireAction({ unit, view, retiring, blocker }: { unit: UnitView; view: PlayerView; retiring: boolean; blocker: string | null }) {
  const set = useGame((s) => s.set);
  const jumpTo = useGame((s) => s.jumpTo);
  const editOrders = useGame((s) => s.editOrders);
  const r = view.actions!.retire!;
  const goal = FACTION_GOAL.Sparta, vp = factionGoalVp('Sparta');
  const agoge = view.cities.find((c) => r.shrines.includes(c.id));
  const agogeName = itemName({ kind: 'Building', building: 'Agoge' }, view.players.find((p) => p.id === unit.owner)?.faction);
  const reason = blocker && (agoge
    ? <>{blocker.split(':')[0]}. {t('ui.unit.panel.retireMapMarked')} <button className="link" onClick={() => jumpTo(agoge.pos)}>{t('ui.unit.panel.showOnMap')}</button></>
    : t('ui.unit.panel.retireNeedAgoge', { agoge: agogeName }));
  return <div className="unit-retire"><Action label={goal.unitAction ?? t('ui.unit.panel.retire')} active={retiring} disabled={!!blocker && !retiring} reason={retiring ? undefined : reason ?? undefined}
    onClick={() => (retiring ? editOrders((o) => clearRetire(o, unit.id)) : set({ goalDialog: 'RetireVeteran', goalDialogUnit: unit.id }))}
    summary={retiring ? t('ui.unit.panel.retireSummary') : blocker ? undefined : t('ui.unit.panel.retireProgress', { done: r.retired + 1, target: r.target, goal: goal.name, vp })}
    tip={<>
      <p>{t('ui.unit.panel.retireTip', { goal: goal.name, target: r.target, level: r.level, agoge: agogeName, vp })}</p>
      <p>{t('ui.unit.panel.retireSoFar', { done: r.retired, target: r.target })}</p>
    </>} /></div>;
}

/** Level-3+ veteran name display and minimal inline rename control (strictly plain text). */
export function VeteranNameRow({ unitId, name, canRename }: { unitId: number; name?: string | null; canRename: boolean }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(name ?? '');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setEditing(false);
    setDraft(name ?? '');
  }, [unitId]);

  useEffect(() => {
    if (editing && inputRef.current) {
      inputRef.current.focus();
      inputRef.current.select();
    }
  }, [editing]);

  const startEdit = () => {
    setDraft(name ?? '');
    setEditing(true);
  };

  const commit = () => {
    const cleaned = cleanUnitName(draft);
    if (unitNameFits(cleaned)) renameUnit(unitId, cleaned);
    setEditing(false);
  };

  if (editing && canRename) {
    return (
      <form
        className="up-rename-form"
        data-testid="unit-rename-form"
        onSubmit={(e) => { e.preventDefault(); commit(); }}
      >
        <input
          ref={inputRef}
          type="text"
          className="up-rename-input"
          data-testid="unit-rename-input"
          aria-label={t('ui.unit.common.veteranNameAria')}
          value={draft}
          onChange={(e) => {
            const next = e.target.value;
            if (unitNameDraftOk(draft, next)) setDraft(next);
          }}
          onKeyDown={(e) => {
            e.stopPropagation();
            if (e.key === 'Escape') {
              e.preventDefault();
              setEditing(false);
              setDraft(name ?? '');
            }
          }}
        />
        <button type="submit" className="up-rename-save" data-testid="unit-rename-save">{t('ui.unit.common.save')}</button>
      </form>
    );
  }

  return (
    <div className="up-veteran-name">
      {name && <span className="up-veteran-label" data-testid="unit-veteran-name" title={name}>{name}</span>}
      {canRename && (
        <button
          type="button"
          className="up-rename-btn"
          data-testid="unit-rename-btn"
          aria-label={name ? t('ui.unit.common.renameVeteran') : t('ui.unit.common.nameVeteran')}
          title={name ? t('ui.unit.common.renameVeteran') : t('ui.unit.common.nameVeteran')}
          onClick={startEdit}
        >
          <span aria-hidden="true">✎</span>{!name && ` ${t('ui.unit.common.nameUnit')}`}
        </button>
      )}
    </div>
  );
}

/** Inline binary A/B veteran specialization picker shown when a combat unit or an aircraft has an unpicked tier ready. */
export function VeteranPromotionPicker({ unit, pending, air = false }: { unit: Pick<UnitView, 'id' | 'promotions' | 'promotion_choices'>; pending?: Order; air?: boolean }) {
  const choices = unit.promotion_choices;
  if (!choices) return null;
  const tier = (unit.promotions?.length ?? 0) + 1;
  return (
    <section className="unit-promote" aria-label={air ? t('ui.unit.common.airPromotion') : t('ui.unit.common.veteranPromotion')} data-testid="veteran-promotion-picker">
      <div className="promote-head">
        <span><Star size={10} /> {air ? t('ui.unit.common.airPromotion') : t('ui.unit.common.promotion')} · {t('ui.unit.common.tier', { tier })}</span>
      </div>
      <div className="promote-choices">
        {choices.map((perk) => {
          const active = pending?.type === 'PromoteUnit' && pending.perk === perk;
          return (
            <Tip key={perk} className="promote-choice-wrap" content={<>
              <p><b>{perkName(perk)}:</b> {perkSummary(perk)}.</p>
              <p>{air ? t('ui.unit.common.freeAir') : t('ui.unit.common.freeUnit')} {t('ui.unit.common.keptOnUpgrade')}</p>
            </>}>
              <button type="button" className={`promote-choice${active ? ' active' : ''}`} aria-pressed={active} data-testid={`promote-choice-${perk}`} onClick={() => promoteUnit(unit.id, perk)}>
                <span className="promote-choice-name">{perkName(perk)}</span>
                <small className="promote-choice-effect">{perkSummary(perk)}</small>
              </button>
            </Tip>
          );
        })}
      </div>
    </section>
  );
}

/** Level, XP and what the next level needs. Levels are public; XP is the owner's. */
export function PromotionLine({ unit, faction, inline = false }: { unit: Pick<UnitView, 'level' | 'xp' | 'xp_next'>; faction?: Faction; /** The same words beside the unit's name, without the badge, for a card with no height to spare (the aircraft card). */ inline?: boolean }) {
  const level = unit.level ?? 0;
  const own = unit.xp != null;
  if (!level && !own) return null;
  const next = unit.xp_next ?? null;
  const elite = level === 6 || next !== null && level === 5;
  const p = RULES.promotion;
  const rule = t('ui.unit.panel.xpRule', { percent: STRENGTH_PERCENT, max: elite ? p.spartaMaxLevel : MAX_LEVEL });
  const progress = !own ? null : next !== null ? t('ui.unit.panel.xpToNext', { xp: next - unit.xp!, level: level + 1 }) : t('ui.unit.panel.xpMax', { xp: unit.xp });
  const topRank = isTopRank(faction, level);
  const name = topRank && faction === 'Sparta' ? t('ui.unit.panel.rankSpartan') : topRank ? t('ui.unit.panel.rankVeteran') : level ? t('ui.unit.panel.rankLevel', { level, percent: level * STRENGTH_PERCENT }) : t('ui.unit.panel.notPromoted');
  const detail = topRank ? t('ui.unit.panel.rankLevel', { level, percent: level * STRENGTH_PERCENT }) : own ? next !== null ? t('ui.unit.panel.xpOf', { xp: unit.xp, next }) : t('ui.unit.panel.xpMaxShort', { xp: unit.xp }) : '';
  // The card draws progress to the next level as a hairline bar under the rank (the numbers are in the hover).
  const xpBar = !inline && !topRank && own && next !== null && next > 0
    ? <span className="up-xp" role="progressbar" aria-label={t('ui.unit.panel.xpToward', { level: level + 1 })} aria-valuemin={0} aria-valuemax={next} aria-valuenow={Math.min(unit.xp!, next)}><i style={{ width: `${Math.min(100, (unit.xp! / next) * 100)}%` }} /></span>
    : null;
  const tip = <><p>{level ? t('ui.unit.panel.promotedTip', { level, percent: level * STRENGTH_PERCENT }) : t('ui.unit.panel.notPromotedYet')} {xpBar ? t('ui.unit.panel.xpBarTip', { xp: unit.xp, next, more: next! - unit.xp!, level: level + 1 }) : progress}</p><p>{rule}</p></>;
  if (inline) return <Tip as="span" className="up-rank-inline" content={tip}>{name}{detail && ` · ${detail}`}</Tip>;
  return (
    <Tip className={`up-rank${topRank ? ' elite' : ''}`} content={tip}>
      <RankMark level={level} faction={faction} />
      <span className="up-rank-text">
        <span>{name}</span>
        {xpBar ?? <span className="muted">{detail}</span>}
      </span>
    </Tip>
  );
}

/** The class triangle in plain words, with the unit's own role first (pillar 5: the bonus is a number, shown in every forecast). */
function ClassTip({ kind, bow = false }: { kind: UnitKind; bow?: boolean }) {
  const cls = classRule(kind)!;
  // The triangle ends at the World War era (unitNotes.ts::classRule): a Tank, Infantry or Combat Drone has no class bonus, so its tip says only that.
  if (unitEraTier(kind) >= RULES.triangleEndsAtEraTier) return <p><b>{cls.name}.</b> {cls.rule}</p>;
  return <>
    <p><b>{cls.name}.</b> {cls.rule}</p>
    {isHorseMounted(kind) && <p><b>{t('ui.unit.panel.harrying')}</b> {t('ui.unit.panel.harryingRule')} <b>{t('ui.unit.panel.outrider')}</b> {t('ui.unit.panel.outriderRule')}</p>}
    {bow && <p>{t('ui.unit.panel.bowRule')}</p>}
    <p>{t('ui.unit.panel.triangleRule')}</p>
  </>;
}

