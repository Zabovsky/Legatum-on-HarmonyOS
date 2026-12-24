import { bearing, empireOfPlayer, UNKNOWN_EMPIRE, unmetPlayer } from '../empires';
import { rivalBuilders as rivalsOnWonder, rivalBuilderText } from '../wonderRace';
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { purchasePreviews, tilePurchasePreview } from './productionPurchases';
import { cityUpkeepForecast } from './cityUpkeepForecast';
import { isReadOnlyObserver, useGame } from '../store';
import { AUTOMATION_NO_CHOICE, cityAutomationFocus, cityAutomationPreview, setCityAutomation } from '../automation';
import type { BuildingKind, CityView, Faction, Order, PlayerView, ProductionItem, ProductionOption, Resource, ImprovementKind, UnavailableOption } from '../types';
import { comparisonSentence, pieceAgainst, pieceComparison } from '../pieceCompare';
import { PieceVsLine } from './PieceVs';
import { projectedPopulationForRaze, razeLossLines, razeLosses, razeWorkText } from '../razeLosses';
import { queuedRaze as queuedRazeOrder, withRaze, withoutRaze } from '../razeOrders';
import { BUILDING_NAME, BUILDING_STATS, TERRAIN_NAME, FIRST_GROWTH, GROWTH_BASE, GROWTH_PER_POP, WORK_RADIUS, costInFactionYield, costYield, isGrow, isWallsWork, greatWorkRules, GREAT_WORKS, GREAT_WORK_VP, isGreatWork, isNoGoldPlayer, isProductionBuilding, TECH_NAME, CAPTURE_RESISTANCE_TURNS, itemCardText, itemDescription, itemSummary, moreText, itemKey, itemName as baseItemName, unitIconName, IMPROVEMENT_INFO, sameItem, buildingFamily, RULES, HORSE_MOUNTED, MAX_WALL_UPGRADES, upgradeWallsCost, wallsUpgradeName, wallsRepairing, wallLevelLabel, theName } from '../data';
import { effectiveProduction, errorsWhere, isProductionOrder, refusalLine, orderCity, productionQueue, queueAfterBuild, setProductionQueue, toggleBuy } from '../orders';
import { distance, hexEq, tileIndex } from '../hex';
import { WONDER_INFO, WONDER_PERCENT, cityWonders, wonderArt } from '../wonders';
import { improvementName, improvementShortTitle, improvementTitle, improvementWhere, isDormant } from '../improvements';
import { healthColor, playerInk, YIELD_COLORS } from '../theme';
import { ItemArt } from './ItemArt';
import { BreakdownTable, Tip, YieldIcon, YieldSourceTable } from './index';
import { YieldsAfter } from './bits';
import { CityYieldHover } from './CityYieldHover';
import { OwnDecadenceNote, decadenceLinePercent, isDecadenceLine } from './DecadenceNote';
import { YIELD_KEYS, YIELD_LABEL, signed } from './bits';
import { CityMeter } from './CityMeter';
import { wallsBarRule, wallsBarLine, cityFireStatus, cityHealStatus, cityStrengthRule, upkeepText } from '../format';
import { cityExposedLine } from '../bombard';
import { Icon, ToneIcon } from './bits';
import { PlayerBadge } from './PlayerBadge';
import { cityOccupiedLine, cityProductionWarning, queueHeadBlock, waitingTag } from './forecastWarnings';
import { pendingDecisions } from '../turnFlow';
import { closeTips } from './Tip';
import { CapitalNote, CapitalStarGlyph, KickerDot } from './CapitalStar';
import { capitalLine, capitalMark, replacementKickerLine, unseated } from '../capitalMark';
import { hallCardText, hallStands } from './goalText';
import { lockedWonders, otherWonderSite, yamRelayHint } from '../wonderLocks';
import { captureBounty } from '../foreignCity';
import { foodTakenBy, GOAL_CITY_ICON, goalCitiesAt, goalCityLine, tombCityNote, tombOnAfterOrders } from '../goalCities';
import { plannedGrowth } from '../citiesOverview';
import { shortReason } from '../whereToBuild';
import { cityAfterTombOrder, yieldsAfterTombOrder } from '../tombForecast';
import { ClassLabel, classSentence, classWord } from './ClassLabel';
import './CityPanel.css';
import { isPermanentlyUnavailable, missingForQueue, nestBuildingUpgrades, progressText, unavailableText, unitLines, withUnavailable, type BuildingLineNode } from './productionChoices';
import { feel } from '../feel';
import { answerDecision } from '../notice';
import { RESOURCE_INFO, isStrategic, needText, nileYields, supplyPerMine, supplyRuleText } from '../resources';
import { CostChip } from './CostChip';
import { Amount, Amounts, Quantity } from './Amounts';
import { ResourceReason, openResourceChip } from './ResourceReason';
import type { AmountUnit } from './amountParts';
import { ForeignCityActions } from './ForeignCityActions';
import { CityBuy } from './CityBuy';
import { capitalFallLine } from '../buyCity';
import { CityBorders } from './CityBorders';
import { airHeadline, airState } from '../airWing';
import { ProgressBar } from './ProgressBar';
import { claimSummary, nileBuildFood, tombFood, projectRate as projectRateText, terrainYieldChange, territoryCounts, yieldsText } from '../cityProgress';
import { revealBelowStickyHead, revealIdleProductionPicker } from './cityPanelScroll';
import { WhereToBuild, WhereToBuildLine } from './WhereToBuild';
import { useCoarsePointer } from './useCoarsePointer';
import { CITY_HEAL, CITY_HP } from '../combat';
import { t } from '../l10n';
import { useLanguage } from '../l10n/useLanguage';
import { counted } from '../plural';

const lowerFirst = (text: string) => text.charAt(0).toLowerCase() + text.slice(1);
const upperFirst = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
const turnWord = (n: number) => counted(n, t('names.counted.turn.one'), t('names.counted.turn.many'), t('names.counted.turn.few'));
const tileWord = (n: number) => counted(n, t('ui.city.counted.tile.one'), t('ui.city.counted.tile.many'), t('ui.city.counted.tile.few'));
const upgradeWord = (n: number) => counted(n, t('ui.city.counted.upgrade.one'), t('ui.city.counted.upgrade.many'), t('ui.city.counted.upgrade.few'));
const focusWord = (focus: string) => t(`ui.city.focus.${focus}`);
const tilePriorityInfo = (focus: string) => t(`ui.city.tilePriority.${focus}`);
const queuedFlash = (label: string) => label.startsWith(t('ui.city.tray.queuedPrefix'));

/** How Build and + Queue work, and what happens to progress when you switch (one rule, one wording). */
const buildRule = () => t('ui.city.panel.buildRule');
/** Why a + Queue button is greyed out once the queue holds its 50 items. */
const queueFull = () => t('ui.city.panel.queueFull');

/**
 * Why reaching this population unlocks the item (legatum-ui: never let a change happen
 * unannounced, no hidden math). The Settler is the one item that costs population directly;
 * anything else gated by population (upgrade buildings) just needs a city of that size.
 */
const unlockReason = (item: ProductionItem, name: string, population: number): string =>
  item.kind === 'Unit' && item.unit === 'Settler'
    ? t('ui.city.panel.unlockSettler', { population })
    : item.kind === 'Unit'
      ? t('ui.city.panel.unlockConscription', { name, population })
      : t('ui.city.panel.unlockPopulation', { name, population });


const NO_ORDERS: Order[] = [];

export function CityPanel({ city: standing, view }: { city: CityView; view: PlayerView }) {
  useLanguage();
  const orders = useGame((s) => s.orders[s.seat]) ?? NO_ORDERS;
  const city = useMemo(() => cityAfterTombOrder(view, standing, orders), [view, standing, orders]);
  const [razeConfirm, setRazeConfirm] = useState(false);
  useEffect(() => {
    if (!razeConfirm) return;
    const close = (event: KeyboardEvent) => { if (event.key === 'Escape') { event.preventDefault(); setRazeConfirm(false); } };
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, [razeConfirm]);
  const [unavailableWondersCity, setUnavailableWondersCity] = useState<number | null>(null);
  const unavailableWondersOpen = unavailableWondersCity === city.id;
  const wonderWhere = (tile: CityView['pos']) => { const n = distance(city.pos, tile); return `${tileWord(n)} ${bearing(city.pos, tile)}`; };
  /** An improvement names its tile ("Mine — Iron, 2 tiles NE"); every other item keeps its own name. */
  const itemName = (item: ProductionItem, faction?: Faction): string => item.kind === 'Improvement'
    ? improvementTitle(item, city.pos, view.tiles[tileIndex(item.tile, view.width, view.height)]?.resource)
    : item.kind === 'Wonder'
      ? `${baseItemName(item, faction)} · ${wonderWhere(item.tile)}`
    : baseItemName(item, faction);
  /** Upgrade Walls adds +10% to the era-scaled Walls bar (up to +50%), or repairs at the cap. */
  const repairing = wallsRepairing(city, view.players.find((p) => p.id === city.owner)?.era ?? 1);
  const isUpgradeWalls = (item: ProductionItem): boolean => item.kind === 'Building' && item.building === 'UpgradeWalls';
  /** How many Upgrade Walls the queue may hold: every stack left to +50%, or one repair at the cap (core validates the same). */
  const wallsUpgradesLeft = repairing ? 1 : Math.max(0, MAX_WALL_UPGRADES - (city.walls_upgrades ?? 0));
  /** The name of the `nth` (1-based) Upgrade Walls in the plan: each queued copy adds the next +10%. */
  const nthWallsUpgradeName = (nth: number): string => wallsUpgradeName((city.walls_upgrades ?? 0) + nth - 1, itemName({ kind: 'Building', building: 'Walls' }, view.players.find((p) => p.id === city.owner)?.faction), repairing && nth === 1);
  const summaryOf = (item: ProductionItem, faction?: Faction): string => !isUpgradeWalls(item) ? itemSummary(item, faction)
    : repairing ? t('ui.city.cards.effectRepair', { walls: baseItemName({ kind: 'Building', building: 'Walls' }, faction), hp: city.walls_max_hp ?? 0 })
      : t('ui.city.panel.wallsSummary', { walls: baseItemName({ kind: 'Building', building: 'Walls' }, faction) });
  // The owner's own Walls name in every sentence; the repair timing lives in the Guide (#2183).
  const descriptionOf = (item: ProductionItem, faction?: Faction): string => !isUpgradeWalls(item) ? itemDescription(item, faction)
    : repairing ? t('ui.city.walls.repairNow', { walls: baseItemName({ kind: 'Building', building: 'Walls' }, faction), hp: city.walls_max_hp ?? 0 })
    : t(baseItemName({ kind: 'Building', building: 'Walls' }, faction) === t('names.building.Walls') ? 'ui.city.walls.upgradeDescThem' : 'ui.city.walls.upgradeDescIt', { walls: baseItemName({ kind: 'Building', building: 'Walls' }, faction) });
  /** The production meter's label is one line, so an improvement or a placed site uses the short form ("Quarry, Stone NE", "Yam Relay Station W"). */
  const meterName = (item: ProductionItem): string => item.kind === 'Improvement'
    ? improvementShortTitle(item, city.pos, view.tiles[tileIndex(item.tile, view.width, view.height)]?.resource)
    : item.kind === 'Wonder' ? `${baseItemName(item, owner?.faction)} ${bearing(city.pos, item.tile)}`
    : item.kind === 'Building' && item.building === 'UpgradeWalls' ? nthWallsUpgradeName(1)
    : itemName(item, owner?.faction);
  const improve = useGame((s) => s.improve);
  const place = useGame((s) => s.place);
  useEffect(() => {
    if (place?.city !== city.id) return;
    const cancel = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      useGame.getState().set({ place: null });
    };
    window.addEventListener('keydown', cancel, true);
    return () => window.removeEventListener('keydown', cancel, true);
  }, [place?.city, city.id]);
  const applyPlacePick = useRef<() => void>(() => {});
  useEffect(() => applyPlacePick.current(), [place?.pick]);
  const setImproveHover = (hover: CityView['pos'] | null) => { const s = useGame.getState(); if (s.improve.hover?.q !== hover?.q || s.improve.hover?.r !== hover?.r) s.set({ improve: { ...s.improve, hover } }); };
  useEffect(() => () => { const s = useGame.getState(); if (s.improve.hover || s.improve.pick) s.set({ improve: { hover: null, pick: null } }); }, []);
  /** Why the card just clicked can't be built. A queue confirmation never inserts a line: it shows on the Queue button itself. */
  const [notice, setNotice] = useState<{ city: number; key: string; text: string; tone: 'good' | 'bad' } | null>(null);
  const buildFocus = cityAutomationFocus(city.id, view, orders);
  const automationPlan = buildFocus ? cityAutomationPreview(view, orders) : null;
  const plannedPick = automationPlan?.orders.findLast((o) => o.type === 'SetCityAutomation' && o.city === city.id);
  const autoPick = plannedPick?.type === 'SetCityAutomation' ? plannedPick.picked : null;
  const errors = useGame((s) => s.errors[s.seat]) ?? [];
  const client = useGame((s) => s.client);
  const editOrders = useGame((s) => s.editOrders);
  // Hovering the territory bar highlights the tile its next growth claims.
  const territory = useGame((s) => s.territory);
  const setTerritory = (patch: Partial<typeof territory>) => { const s = useGame.getState(); s.set({ territory: { ...s.territory, ...patch } }); };
  const setTerritoryOpen = (open: boolean) => setTerritory({ open, claimHover: territory.claimHover });
  const setClaimHover = (claimHover: boolean) => setTerritory({ claimHover });
  useEffect(() => () => { const s = useGame.getState(); if (s.territory.open || s.territory.claimHover) s.set({ territory: { open: false, claimHover: false } }); }, []);
  const owner = view.players.find((p) => p.id === city.owner);
  /** The faction whose own names its buildings wear; unknown for an empire you have not met (`unmetTeam`). */
  const shownFaction = unmetPlayer(view, city.owner) ? undefined : owner?.faction;
  const based = (view.aircraft ?? []).filter((a) => a.city === city.id);
  const airHeld = useGame((s) => s.airHeld[view.me]);
  const selection = useGame((s) => s.selection);
  const acceptedOrders = orders.filter((_, i) => !errors.some((e) => e.index === i));
  const hangarCap = view.research.known.includes('StealthTechnology') ? 3 : RULES.airBaseCap;
  const fire = city.visible ? cityFireStatus(view, city) : null;
  const heal = city.visible ? cityHealStatus(city) : null;
  // Rules 141: at 0 health with nobody inside, every hit kills population.
  const observerActive = useGame(isReadOnlyObserver);
  const reader = observerActive ? unseated(view) : view;
  const exposed = cityExposedLine(reader, city);
  const noGold = isNoGoldPlayer(view);
  // Your own city's bounty is what a captor would take: noise until it is worth defending over.
  const bounty = captureBounty(view, city);
  const col = playerInk(city.owner);
  const d = city.detail;
  const purchases = useMemo(() => purchasePreviews(client, city, view, orders, errors), [client, city, view, orders, errors]);
  // A refused build shows under Now producing, where the pick was made; other refusals stay at the foot.
  const productionErrs = errorsWhere(orders, errors, (o: Order) => isProductionOrder(o, city.id));
  const errs = errorsWhere(orders, errors, (o: Order) => orderCity(o) === city.id && !isProductionOrder(o, city.id));
  const panel = useRef<HTMLDivElement>(null);
  const placementReturnScroll = useRef<number | null>(null);
  useLayoutEffect(() => {
    if (place || placementReturnScroll.current === null || !panel.current) return;
    panel.current.scrollTop = placementReturnScroll.current;
    placementReturnScroll.current = null;
  }, [place]);
  /** The Queue button just pressed says "Queued #2" for a moment, in place (no layout change). */
  const [flash, setFlash] = useState<{ city: number; key: string; label: string } | null>(null);
  // Shift+click Build queues with a mouse; a device with a touch screen (even beside a trackpad) keeps a + Queue button per card.
  const touch = useCoarsePointer(true);
  // Words follow the main pointer: a finger taps, a mouse clicks.
  const tap = useCoarsePointer();
  const flashTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(flashTimer.current), []);
  // Queueing grows the queue list above the build cards. Whatever the pointer was on keeps its place: the panel
  // scrolls by exactly how far that card moved (or, if the card left the list, the card after it), so a second
  // click in a row lands where the first one did.
  const anchor = useRef<{ el: HTMLElement; next: HTMLElement | null; top: number; nextTop: number; at: number } | null>(null);
  const keepInPlace = (from: Element | null | undefined) => {
    const el = from?.closest<HTMLElement>('.production-choice, .wtb-row');
    if (!el || !panel.current) { anchor.current = null; return; }
    const cards = [...panel.current.querySelectorAll<HTMLElement>('.production-choice, .wtb-row')];
    const next = cards[cards.indexOf(el) + 1] ?? null;
    anchor.current = { el, next, top: el.getBoundingClientRect().top, nextTop: next?.getBoundingClientRect().top ?? 0, at: Date.now() };
  };
  useLayoutEffect(() => {
    const a = anchor.current;
    if (!a) return;
    anchor.current = null;
    const scroller = panel.current;
    if (!scroller || Date.now() - a.at > 250) return;
    const moved = a.el.isConnected ? a.el.getBoundingClientRect().top - a.top : a.next?.isConnected ? a.next.getBoundingClientRect().top - a.nextTop : 0;
    if (Math.abs(moved) >= 1) scroller.scrollTop += moved;
  });
  // The sticky head's height, published for the sticky "where to build" heads that stack under it.
  useLayoutEffect(() => {
    const scroller = panel.current, head = scroller?.querySelector<HTMLElement>('.cp-head');
    if (!scroller || !head) return;
    const publish = () => scroller.style.setProperty('--cp-head-h', `${head.offsetHeight}px`);
    publish();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(publish);
    observer.observe(head);
    return () => observer.disconnect();
  }, [city.id]);
  // An idle city with nothing queued: choosing is the next decision, so show the picker heading and as many
  // cards as fit below the sticky head. Leave taller panels at their current position when three cards fit.
  useLayoutEffect(() => {
    const scroller = panel.current, dd = city.detail;
    if (city.owner !== view.me || !scroller || !dd || dd.producing || dd.production_queue?.length) return;
    if (orders.some((o) => (o.type === 'SetProduction' || o.type === 'SetProductionQueue') && o.city === city.id)) return;
    revealIdleProductionPicker(scroller);
  }, [city.id, city.owner, view.me]);
  // A production warning that appears while the panel is scrolled to the build list (Ready with an automated
  // city that has nothing to pick) would sit half under the sticky head: scroll it whole into view once.
  const shownWarning = useRef<string | null>(null);
  useLayoutEffect(() => {
    const scroller = panel.current, warning = scroller?.querySelector<HTMLElement>('.production-warning') ?? null;
    const key = warning ? `${city.id}:${warning.textContent}` : null;
    if (key === shownWarning.current) return;
    shownWarning.current = key;
    if (scroller && warning) revealBelowStickyHead(scroller, warning);
  });
  // The star marks the original capital for the whole game (the scoring rule), not the current capital. In the common case, your own
  // founding city, the line is a tooltip so it costs the build list no room; any other original capital prints it under the head.
  const capMark = capitalMark(reader, city);
  const capKicker = (placement: 'right' | 'bottom') => capMark
    ? <Tip content={capitalLine(reader, capMark)} placement={placement}><CapitalStarGlyph mark={capMark} size={11} /></Tip> : <KickerDot />;
  // A replacement capital says what it is on hover: it is the current capital, but capturing it scores nothing.
  const replacedLine = replacementKickerLine(view, city);
  const kickerLabel = !observerActive && city.owner === view.me ? <>{t(city.visible && city.is_capital ? 'ui.city.common.yourCapital' : 'ui.city.common.yourCity')} <PlayerBadge id={city.owner} /></>
    : <>{t('ui.city.panel.cityOf', { kind: t(city.visible && city.is_capital ? 'ui.city.common.capital' : 'ui.city.common.city') })} {unmetPlayer(view, city.owner) ? UNKNOWN_EMPIRE : <><PlayerBadge id={city.owner} /> {owner ? empireOfPlayer(view, owner.id) : t('ui.city.common.unknown')}</>}</>;
  // The sticky head: name, three numbers and, for a city you can see into, its yields row, so scrolling to the build
  // cards never hides what the city makes (the 1000x600 laptop opened an idle city with the yields scrolled away).
  const headWith = (yieldsRow?: ReactNode) => (
    <div className="cp-head">
      <div className="cp-kicker">
        {capKicker('right')}
        {replacedLine ? <Tip content={replacedLine} placement="right"><span data-testid="city-replacement">{kickerLabel}</span></Tip> : kickerLabel}
        {capKicker('bottom')}
      </div>
      <div className="cp-name">{city.name}</div>
      {city.visible && (() => {
        const hasWallsBar = (city.walls_max_hp ?? 0) > 0;
        const breachedConstantinople = Boolean(city.constantinople_walls) && !hasWallsBar;
        const showWallsMeta = hasWallsBar || breachedConstantinople;
        return <div className={showWallsMeta ? 'cp-meta cp-meta-walls' : 'cp-meta'}>
          <span className="cp-population" title={t('ui.city.common.populationCount', { n: city.population })}>
            <span className="cp-pop">{city.population}</span> {t('ui.city.common.populationTail')}
          </span>
          <Tip content={cityStrengthRule(city, shownFaction, owner ? owner.era - 1 : 0)}>
            <span className="lbl">{t('ui.city.common.strength')}</span>
            <b>{city.strength}</b>
          </Tip>
          {showWallsMeta && <span className="cp-break" aria-hidden="true" />}
          {/* With Walls, the two bars line up as label | bar | number columns, however long the faction's name (#2183). */}
          {(() => {
            const wallsName = baseItemName({ kind: 'Building', building: 'Walls' }, shownFaction);
            const health = <Tip content={t('ui.city.walls.cityHealthTip', { hp: city.hp, max: city.max_hp, rule: t('ui.city.walls.healRule', { heal: CITY_HEAL, turns: CITY_HP / CITY_HEAL }) })}>
              <span className="lbl">{t('ui.city.common.health')}</span>
              <CityMeter kind="health" value={city.hp} max={city.max_hp} />
              <b>{city.hp}</b>
            </Tip>;
            if (!showWallsMeta) return health;
            return <span className="cp-bars">
              <Tip content={(hasWallsBar ? `${wallsBarLine(city, wallsName)} ` : '') + wallsBarRule(city, wallsName)}>
                <span className="lbl" data-testid="city-walls-label">{wallsName}</span>
                {hasWallsBar ? <>
                  <CityMeter kind="walls" value={city.walls_hp ?? 0} max={city.walls_max_hp ?? 0} />
                  <b data-testid="city-walls-bar">{city.walls_hp ?? 0}</b>
                </> : <b className="cp-breached" data-testid="city-walls-bar">{t('ui.city.walls.breached')}</b>}
              </Tip>
              {health}
            </span>;
          })()}
        </div>;
      })()}
      {yieldsRow}
    </div>
  );
  const head = headWith();

  // Egypt's Royal Tomb work: none of its cities builds or grows (core `economy`), and every panel says so.
  const tombStopped = city.owner === view.me && tombOnAfterOrders(view, orders);
  const fallLine = capitalFallLine(reader, city);
  const queuedRaze = city.owner === view.me ? queuedRazeOrder(orders, city.id) : undefined;
  const effectiveRazing = queuedRaze ? queuedRaze.razing !== false : Boolean(city.razing);
  const showingRazing = city.owner === view.me ? effectiveRazing : Boolean(city.visible && city.razing);
  const projectedRazePop = city.owner === view.me ? projectedPopulationForRaze(city, orders, tombStopped, view) : city.population;
  const razeTurns = Math.max(1, projectedRazePop);
  // Healing, fire and bounty scroll with the list instead of riding in the sticky head: the head stays a name and three numbers, so the build cards keep the room.
  const status = (
    <>
      {showingRazing && <div className="cp-status cp-exposed" data-testid="city-razing-status">
        <span>{t('ui.city.panel.razingStatus', { turns: turnWord(razeTurns) })}{city.owner === view.me && !noGold ? t('ui.city.panel.razingGoldTurn') : ''}</span>
      </div>}
      {capMark && !(capMark.founder === reader.me && city.owner === reader.me) && <div className="cp-capital"><CapitalNote view={reader} mark={capMark} testId="city-capital" /></div>}
      {/* Rome's Colonia and Egypt's tomb: public goal cities, named with whose goal it is and who scores now. */}
      {goalCitiesAt(view, city.id).map((g) => <div key={g.kind} className="cp-capital cp-goal-city" data-testid={`city-goal-${g.kind}`}>
        <Icon name={GOAL_CITY_ICON[g.kind]} size={16} /><span>{goalCityLine(reader, g)}</span>
      </div>)}
      {tombStopped && (() => {
        const plan = city.detail ? plannedGrowth(view, city, orders) : null;
        return <div className="cp-capital cp-goal-city cp-tomb-work" data-testid="city-tomb-work"><Icon name="goal-royal-tomb" size={16} /><span>{tombCityNote(plan?.growth?.state === 'growing', plan?.turns === 1)}</span></div>;
      })()}
      {/* The fall of Constantinople: a Byzantine capital says what taking it does, to everyone. */}
      {fallLine && <div className="cp-capital cp-goal-city" data-testid="city-capital-fall"><Icon name="capital" size={16} /><span>{fallLine}</span></div>}
      {/* Your own city: an offer running on it, or what a Byzantium would pay for it now. */}
      {city.owner === view.me && <CityBuy view={view} city={city} />}
      {exposed && <Tip as="div" className="cp-status cp-exposed" content={t('ui.city.walls.bombardRule')}><span data-testid="city-exposed">{exposed}</span></Tip>}
      {(fire || heal || bounty !== null || city.greece_captive_at_risk) && <div className="cp-status">
        {heal && <Tip as="div" className="cp-healing-wrap" content={t('ui.city.walls.healRule', { heal: CITY_HEAL, turns: CITY_HP / CITY_HEAL })}>
          <ProgressBar className="cp-healing" testId="city-heal" name={t('ui.city.walls.cityHealing')}
            label={heal.blocked ? t('ui.city.walls.healing') : t('ui.city.walls.healingLabel', { what: heal.text.startsWith(t('ui.city.walls.healsPrefix')) ? heal.text.slice(t('ui.city.walls.healsPrefix').length) : heal.text })} color={healthColor(city.max_hp > 0 ? city.hp / city.max_hp : 1)} tone={heal.blocked ? 'paused' : 'good'}
            value={city.hp} max={city.max_hp} turns={heal.blocked ? heal.text : undefined} />
        </Tip>}
        {fire && <Tip content={t('ui.city.walls.strikeRule')}>
          <span className={`cp-fire ${fire.fires ? 'fires' : 'quiet'}`} data-testid="city-fire">{fire.text}</span>
        </Tip>}
        {bounty !== null && <Tip content={t('ui.city.panel.bountyTip')}>
          {/* From the viewer's side: a prize to take from a rival, a loss to defend at home. */}
          <span className={`cp-bounty ${owner?.team === view.team ? 'risk' : 'gain'}`}>
            <span aria-hidden="true"><ToneIcon tone={owner?.team === view.team ? 'bad' : 'good'} /> </span>{t('ui.city.panel.captureBounty')}<Amount n={bounty} unit="Gold" />
          </span>
        </Tip>}
        {city.greece_captive_at_risk && <span className="cp-captive-risk">{t('ui.city.panel.greeceRisk')}</span>}
      </div>}
    </>
  );

  if (!d) {
    const teammate = owner?.team === reader.team;
    return (
      <div className="panel city-panel" style={{ ['--pc' as string]: col }}>
        {head}
        {status}
        {(teammate || !city.visible) && <div className="hint">
          {teammate ? (
            <>
              {t('ui.city.common.managedBy', { name: owner?.name ?? '' })}{' '}
            </>
          ) : (
            <>{city.walls && <span data-testid="city-fog-walls">{baseItemName({ kind: 'Building', building: 'Walls' }, shownFaction)} {wallLevelLabel(Math.max(1, city.walls_level ?? 1))}. </span>}{t('ui.city.common.outOfSight')}</>
          )}
        </div>}
        {!teammate && !observerActive && <ForeignCityActions city={city} view={view} />}
      </div>
    );
  }

  const queue = productionQueue(orders, city.id, d.producing, d.production_queue);
  const razeGold = projectedRazePop * 10;
  const losses = razeLosses(view, city, orders);
  const lossLines = razeLossLines(losses);
  const razeWorks = [...losses.works, ...losses.goals].map(razeWorkText);
  const turnLabel = turnWord(razeTurns);
  const razeToggleRow = (() => {
    if (city.razing) {
      if (queuedRaze && queuedRaze.razing === false) {
        return <div className="raze-row">
          <p>{t('ui.city.panel.razeStopping', { pop: city.population })}</p>
          <button className="btn" onClick={() => editOrders((list) => withoutRaze(list, city.id))}>{t('ui.city.panel.razeStopUndo')}</button>
        </div>;
      }
      return <div className="raze-row">
        <p>{t('ui.city.panel.razeOn', { turns: turnLabel })}{noGold ? '.' : t('ui.city.panel.razeGoldTurnPeriod')}</p>
        <button className="btn" disabled={view.finished} onClick={() => editOrders((list) => withRaze(list, city.id, false), 'commit')}>{t('ui.city.panel.stopRazing')}</button>
      </div>;
    }
    if (queuedRaze && queuedRaze.razing !== false) {
      return <div className="raze-row">
        <p>{t('ui.city.panel.razeStarts', { turns: turnLabel })}{noGold ? '.' : t('ui.city.panel.razeGoldTurnPeriod')}</p>
        <button className="btn" onClick={() => editOrders((list) => withoutRaze(list, city.id))}>{t('ui.city.panel.razeOrderedUndo')}</button>
      </div>;
    }
    return <div className="raze-row">
      <p>{t('ui.city.panel.razeOff', { turns: turnLabel, works: razeWorks.length ? t('ui.city.panel.razeOffWorks', { works: razeWorks.join(t('ui.game.counts.and')) }) : '' })}{noGold ? '.' : t('ui.city.panel.razeGoldPerPopPeriod')}</p>
      <button className="btn danger" disabled={view.finished || !!d.raze_blocker} onClick={() => setRazeConfirm(true)}>{t('ui.city.panel.razeCity')}</button>
    </div>;
  })();
  // One compact block: the confirm replaces the idle row in place, so a captured city's build list sits no lower than it must.
  const razeControl = d.captured && city.owner === view.me && !city.original_capital && <section className="cp-block cp-raze" data-testid="city-raze">
    <div className="cp-sub">{t('ui.city.panel.razeHeading')}</div>
    {d.raze_blocker && !city.razing && <p role="note" className="prod-blocked">{d.raze_blocker}</p>}
    {razeConfirm && !effectiveRazing ? <div role="alertdialog" aria-label={t('ui.city.page.razeQuestion', { city: city.name })} aria-modal="true" data-testid="raze-confirm">
      <p>{projectedRazePop <= 1
        ? t('ui.city.panel.razeConfirmLast', { city: city.name })
        : t('ui.city.panel.razeConfirmMany', { city: city.name, turns: turnLabel })}</p>
      <ul className="raze-loses">
        {lossLines.length ? lossLines.map((line, i) => <li key={line} className={i < razeWorks.length ? 'raze-vp' : undefined}>{line}</li>) : <li>{t('ui.city.raze.lossCity')}</li>}
      </ul>
      {noGold
        ? <p>{t('ui.city.panel.razeGoldNone')}</p>
        : <p>{t('ui.city.panel.razeGoldGain', { gold: razeGold })}</p>}
      <div className="raze-buttons">
        <button className="btn" onClick={() => setRazeConfirm(false)}>{t('ui.city.common.cancel')}</button>
        <button className="btn danger confirm" autoFocus onClick={() => {
          editOrders((list) => withRaze(list, city.id, true), 'commit');
          setRazeConfirm(false);
        }}>{t('ui.city.panel.razeConfirmButton')}</button>
      </div>
    </div> : razeToggleRow}
  </section>;
  const pendingQueue = orders.some((o) => (o.type === 'SetProductionQueue' || o.type === 'SetProduction') && o.city === city.id);
  const producing = effectiveProduction(orders, city.id, d.producing);
  const waitingQueue = !producing && queue.length > 0;
  /** A rival completed the wonder this city was building: the line names that, not the queue's next item. */
  const raceLost = !producing && !pendingQueue ? d.wonder_lost ?? null : null;
  /** A waiting queue banks Production only up to its first item's cost (core `bank_cap`). */
  const waitingCap = waitingQueue && !raceLost ? d.options.find((o) => sameItem(o.item, queue[0]))?.cost ?? d.idle_production_cap : null;
  const buildChanged = pendingQueue && !(sameItem(producing, d.producing) || (!producing && !d.producing));
  const pendingItem = buildChanged ? producing : null;
  const option = producing ? d.options.find((o) => sameItem(o.item, producing)) : null;
  // The build, a Raze and the Royal Tomb as ordered this turn: the forecast every surface shows.
  const { planned: yields, surplus, growth, turns: buildTurns } = plannedGrowth(view, city, orders);
  // The Nile (core `economy::nile`): while an Egyptian city builds anything but Grow, its surplus Food is already
  // converted in the yields, so the Production total is the progress from Food and the converted Food is on its own line.
  // Food stored earlier can still cover the next growth (a trained Settler lowers the threshold), so it can grow then.
  const egyptBuilding = owner?.faction === 'Egypt' && !!producing && !isGrow(producing);
  const egyptProgress = Math.max(0, yields.total.production);
  /** A project's per-turn result: Germany's Gold or Science, or how soon Grow grows the city. */
  const projectRate = (item: ProductionItem & { kind: 'Project' }, y: typeof yields): string => projectRateText(item.project, y, owner?.faction, city.population, d);
  const growOption = owner?.faction === 'Egypt' ? d.options.find((o) => isGrow(o.item)) ?? null : null;
  // The Royal Tomb also takes it with nothing queued, or on Grow.
  const nileSurplus = (egyptBuilding ? nileBuildFood(yields) : 0) + (tombStopped ? tombFood(yields) : 0);
  // The Inca's Food Tribute: no city grows while it runs (core `rules::cities::process_cities`).
  const payingTribute = city.owner === view.me && !!view.players.find((p) => p.id === view.me)?.food_tribute;
  const storedProduction = pendingItem ? option?.production_stored ?? 0 : d.production_stored;
  const productionWarning = cityProductionWarning(city, orders, owner?.faction, view);
  // A queued build that nothing blocks is not a warning: it is drawn neutral, not red (#2051).
  const headStarts = waitingQueue && !raceLost && !!d.production_queue?.[0] && !queueHeadBlock(d, d.production_queue[0]);
  // Occupation lock: a frozen city's build list is replaced by this note.
  const occupiedLine = cityOccupiedLine(view, city);
  const unlockItems = growth?.unlocks ?? [];
  const unlockNames = unlockItems.map((item) => itemName(item, owner?.faction)).join(', ');
  // One rule, one wording (legatum-ui): "Grows to N · unlocks X" everywhere this is shown
  // (the turn report and the growth celebration moment use the same "unlocks X" phrase).
  // Population is territory: the growth bar is the territory bar, and each growth claims a tile.
  const claim = claimSummary(city, view);
  // The rule behind the claim lives in this phrase's tooltip: ring order, then the focus (an auto focus).
  const focusReason = yields.focus_reason.split(';')[0] ?? '';
  const claimTip = claim ? <Tip content={<span data-testid="claim-rule">
    {t('ui.city.growth.claimRing', { ring: claim.ring }) + (claim.worked ? t('ui.city.growth.claimWorked', { effect: claim.effect }) : claim.handoffTo ? t('ui.city.growth.claimHandoff', { radius: WORK_RADIUS, name: claim.handoffTo }) : t('ui.city.growth.claimUnworked', { radius: WORK_RADIUS })) + ' '}
    {view.players.find((p) => p.id === city.owner)?.faction === 'Egypt'
      ? t('ui.city.growth.claimEgypt', { info: tilePriorityInfo('Growth') })
      : <>
        {t('ui.city.growth.claimFocus', { focus: focusWord(yields.focus), from: t(focusReason.startsWith('building') ? 'ui.city.growth.claimFrom' : 'ui.city.growth.claimFocusReason', { reason: focusReason }) })}
        {t('ui.city.growth.claimFocusExplain', { focus: focusWord(yields.focus), info: tilePriorityInfo(yields.focus) })}
      </>}
    {pendingQueue && t('ui.city.growth.claimPreview')}
  </span>}>{claim.text}</Tip> : null;
  // Under the bar: what the claim adds, as icons with counts (or that it only blocks rivals).
  const claimFoot = growth?.state === 'starving' || !claim ? undefined : claim.worked
    ? <><span className="cp-next-tile">{t('ui.city.growth.nextTile')}</span>{YIELD_KEYS.filter((k) => claim.yields[k] !== 0).map((k) => <span key={k} className="cp-claim-yield"><Quantity plus value={claim.yields[k]} unit={YIELD_LABEL[k] as AmountUnit} /></span>)}
        {YIELD_KEYS.every((k) => claim.yields[k] === 0) && <span className="muted">{t('ui.city.growth.noYield')}</span>}</>
    : <span className="muted">{t('ui.city.growth.nextTileEffect', { effect: claim.effect })}</span>;
  const growthLabel = growth?.state === 'starving' ? t('ui.city.growth.starving')
    : <span className="cp-grow-label">{t('ui.city.growth.growsTo', { n: city.population + 1 })}{claimTip && <> · {claimTip}</>}{unlockItems.length > 0 && <> · <Tip content={unlockItems.map((item) => unlockReason(item, itemName(item, owner?.faction), city.population + 1)).join(' ')}>{t('ui.city.growth.unlocks', { names: unlockNames })}</Tip></>}</span>;
  const growthLabelText = growth?.state === 'starving' ? t('ui.city.growth.starving') : `${t('ui.city.growth.growsTo', { n: city.population + 1 })}${claim ? ` · ${claim.text}` : ''}${unlockNames ? ` · ${t('ui.city.growth.unlocks', { names: unlockNames })}` : ''}`;
  const counts = territoryCounts(d);
  const ownedWonders = cityWonders(view, city);
  // The Inca's Food Tribute (core `rules::cities`): every city's surplus Food goes to it, so none grows.
  // `tributeHolds`: no growth because of the Tribute (any surplus, not starving or resisting);
  // `tributeTaking`: it also takes Food this turn (the transfer rows).
  const tributeHolds = payingTribute && !effectiveRazing && d.resistance === 0 && growth?.state !== 'starving' && growth?.state !== 'shortage';
  const tributeTaking = tributeHolds && surplus > 0;
  const foodTaken = foodTakenBy(city.name, { tomb: tombStopped && growth?.state !== 'shortage', tribute: tributeHolds, build: nileSurplus > 0 });
  const growthTurns = effectiveRazing && d.resistance === 0 ? t('ui.city.common.paused')
    : growth?.state === 'resisting' ? t('ui.city.common.paused')
    : growth?.state === 'starving' ? t('ui.city.growth.starveIn', { turns: turnWord(growth.turns ?? 0) })
    : growth?.state === 'growing' && !tributeHolds ? turnWord(growth.turns ?? 0)
    : foodTaken ? foodTaken.word
    : growth?.state === 'shortage' ? t('ui.city.growth.shortFood') : t('ui.city.growth.notGrowing');
  const growthDecadence = d.growth_breakdown?.parts.find(([label]) => isDecadenceLine(label));
  // Egypt builds with surplus Food, so a city without any can only buy what adds Food.
  const granary: ProductionItem = { kind: 'Building', building: 'Granary' };
  const foodAdvice = owner?.faction !== 'Egypt' ? t('ui.city.growth.adviceFarm')
    : d.options.some((o) => sameItem(o.item, granary) && o.buy_cost !== null) ? t('ui.city.growth.adviceBuyGranary', { granary: itemName(granary, 'Egypt') }) : '';
  // Why the city isn't growing, or null while it grows: the breakdown's note and the bar's hover line.
  const growthHeld = effectiveRazing && d.resistance === 0 ? t('ui.city.growth.whyRazing', { city: city.name })
    : growth?.state === 'starving' ? t('ui.city.growth.whyStarving', { city: city.name, turns: turnWord(growth.turns ?? 0), advice: foodAdvice })
    : growth?.state === 'resisting' ? t(d.resistance === 1 ? 'ui.city.growth.whyResistOne' : d.resistance % 10 >= 2 && d.resistance % 10 <= 4 && (d.resistance % 100 < 12 || d.resistance % 100 > 14) ? 'ui.city.growth.whyResistFew' : 'ui.city.growth.whyResistMany', { n: d.resistance })
    : growth?.state === 'growing' && !tributeHolds ? null
    : foodTaken ? foodTaken.why
    : owner?.faction === 'Egypt' ? t('ui.city.growth.whyNoSurplusEgypt', { city: city.name, advice: foodAdvice })
    : t('ui.city.growth.whyRule', { advice: foodAdvice });
  const growthTip = (
    <div className="bd">
      <div className="bd-title">{t('ui.city.growth.tipTitle')}</div>
      <div className="bd-row"><span>{t('ui.city.growth.foodPerTurn')}</span><span>{yields.total.food + nileSurplus}</span></div>
      <div className="bd-row"><span>{t('ui.city.growth.eaten')}</span><span className="neg">−{2 * city.population}</span></div>
      <div className="bd-row bd-total"><span>{t('ui.city.growth.surplus')}</span><span>{surplus + nileSurplus}</span></div>
      {nileSurplus > 0 && <div className="bd-row"><span>{t('ui.city.growth.goesInto', { item: tombStopped ? t('ui.city.goal.tombTitle') : itemName(producing!, owner?.faction) })}</span><span>{t('ui.city.growth.goesIntoFood', { n: nileSurplus })}{tombStopped ? '' : t('ui.city.growth.goesIntoProgress', { n: egyptProgress })}</span></div>}
      {nileSurplus > 0 && <div className="bd-row bd-total"><span>{t('ui.city.growth.leftToGrow')}</span><span>{surplus}</span></div>}
      {tributeTaking && <div className="bd-row"><span>{t('ui.city.growth.goesToTribute')}</span><span className="neg">{t('ui.city.growth.goesIntoFood', { n: surplus })}</span></div>}
      {tributeTaking && <div className="bd-row bd-total"><span>{t('ui.city.growth.leftToGrow')}</span><span>0</span></div>}
      <div className="bd-row"><span>{t('ui.city.growth.stored')}</span><span><Amount n={`${d.food_stored}/${d.growth_threshold}`} unit="Food" /></span></div>
      <div className="bd-note"><Amounts text={growthHeld ?? t('ui.city.growth.growsAt', { threshold: d.growth_threshold, first: FIRST_GROWTH, base: GROWTH_BASE, perPop: GROWTH_PER_POP })} /></div>
      {unlockItems.map((item) => <div className="bd-note" key={itemKey(item)}>{unlockReason(item, itemName(item, owner?.faction), city.population + 1)}</div>)}
      {d.growth_breakdown && <BreakdownTable b={d.growth_breakdown} title={t('ui.city.growth.growthThresholdTitle')} unit="Food" />}
      {growthDecadence && <OwnDecadenceNote fallback={decadenceLinePercent(growthDecadence[0])} />}
    </div>
  );
  const faction = owner?.faction;
  // The Mongols's Yam Relay Station in its own city: a greyed card too, so the Station reads as built where it is bought.
  const hallHere = city.owner === view.me && faction === 'Mongols' && d.buildings.includes('YamRelayStation');
  const unavailable: UnavailableOption[] = [...(d.unavailable ?? []), ...(hallHere && !(d.unavailable ?? []).some((u) => sameItem(u.item, { kind: 'Building', building: 'YamRelayStation' })) ? [{ item: { kind: 'Building' as const, building: 'YamRelayStation' as const }, cost: 0, reason: t('ui.city.panel.yamStandsHere', { city: city.name }), production_banked: 0 }] : [])];
  const listOptions = d.options;
  const listUnavailable = unavailable;
  const permanentLine = (items: UnavailableOption[], options: ProductionOption[] = []) => {
    const excluded = items.filter((u) => isPermanentlyUnavailable(u, faction));
    const hasAztecHorse = faction === 'Aztecs' && [...items.map((u) => u.item), ...options.map((o) => o.item), ...d.options.map((o) => o.item)].some((item) => item.kind === 'Unit' && HORSE_MOUNTED.includes(item.unit));
    if ((!excluded.length && !hasAztecHorse) || !faction) return null;
    if (hasAztecHorse || (faction === 'Aztecs' && excluded.some((u) => u.item.kind === 'Unit' && HORSE_MOUNTED.includes(u.item.unit))))
      return t('ui.city.panel.aztecNoHorses');
    const rules = [...new Set(excluded.map((u) => u.reason))];
    return t('ui.city.panel.factionRuleUnavailable', { rules: rules.join('; ') });
  };
  const banks = d.production_banked ?? [];
  const costOf = (item: ProductionItem) => d.options.find((o) => sameItem(o.item, item))?.cost ?? unavailable.find((u) => sameItem(u.item, item))?.cost ?? null;
  const bankOf = (item: ProductionItem) => banks.find((b) => sameItem(b.item, item))?.progress ?? 0;
  // Only a different unit can receive the active unit's progress. The engine's preview already
  // accounts for upgrade branches and excludes legacy purchased progress; don't rebuild that graph here.
  const carryTo = (next: ProductionOption | null | undefined) => d.producing?.kind === 'Unit' && next?.item.kind === 'Unit' && !sameItem(d.producing, next.item)
    ? Math.max(0, next.production_stored - next.production_banked) : 0;
  const pendingCarry = buildChanged ? carryTo(option) : 0;
  const whyUnavailable = (u: UnavailableOption) => unavailableText(u, city.name, city.population, growth, itemName(u.item, faction), foodTaken?.short);
  const changeQueue = (items: ProductionItem[]) => editOrders((o) => setProductionQueue(o, city.id, items), 'queue');
  const append = (item: ProductionItem, from?: Element | null) => {
    const next = [...queue, item];
    keepInPlace(from);
    changeQueue(next);
    const count = next.filter((queued) => sameItem(queued, item)).length;
    setNotice(null);
    setFlash({ city: city.id, key: itemKey(item), label: count > 1 ? t('ui.city.tray.queuedTimes', { n: count }) : t('ui.city.tray.queuedPos', { n: next.length }) });
    clearTimeout(flashTimer.current);
    flashTimer.current = setTimeout(() => setFlash(null), 1500);
  };
  /** A Shift+click that can't queue says why on the card, in place of a greyed-out + Queue. */
  const refuseQueue = (item: ProductionItem, label: string) => {
    setFlash({ city: city.id, key: itemKey(item), label });
    clearTimeout(flashTimer.current);
    flashTimer.current = setTimeout(() => setFlash(null), 1500);
  };
  const shiftQueue = (item: ProductionItem, from: Element, duplicate = false) => {
    if (duplicate) refuseQueue(item, t('ui.city.panel.inQueue'));
    else if (queue.length >= 50) refuseQueue(item, t('ui.city.tray.queueFull'));
    else append(item, from);
  };
  /** "Queue all N": adds every item at once (up to the 50-item queue), with one flash on the card. */
  const appendAll = (items: ProductionItem[], key: string, from?: Element | null) => {
    const room = Math.max(0, 50 - queue.length);
    const added = items.slice(0, room);
    if (added.length === 0) { setFlash({ city: city.id, key, label: t('ui.city.tray.queueFull') }); clearTimeout(flashTimer.current); flashTimer.current = setTimeout(() => setFlash(null), 1500); return; }
    keepInPlace(from);
    setImproveHover(null);
    changeQueue([...queue, ...added]);
    setNotice(null);
    setFlash({ city: city.id, key, label: t('ui.city.tray.queuedCount', { n: added.length }) });
    clearTimeout(flashTimer.current);
    flashTimer.current = setTimeout(() => setFlash(null), 1500);
  };
  /** True when it replaced the current build: that shows the G17 notice, which must not be hidden by the next decision. */
  const buildNow = (item: ProductionItem, from?: Element | null): boolean => {
    setNotice(null);
    keepInPlace(from);
    const next = queueAfterBuild(queue, producing, item);
    // Misclick guard: replacing the current build names both, with Undo (G17).
    if (producing && !sameItem(producing, item)) {
      answerDecision(t('ui.city.tray.nowBuildsInstead', { city: city.name, item: itemName(item, faction), old: itemName(producing, faction) }), (o) => setProductionQueue(o, city.id, next), undefined, 'queue');
      return true;
    }
    changeQueue(next);
    return false;
  };
  /** Buying names the city, with Undo (G17): a buy in the wrong city is easy to miss before End Turn. */
  const buy = (item: ProductionItem, price: number | null) => answerDecision(
    t(price === null ? 'ui.city.tray.buyingNotice' : 'ui.city.tray.buyingNoticePrice', { item: itemName(item, faction), city: city.name, price: price ?? 0 }), (ord) => toggleBuy(ord, city.id, item), undefined, 'purchase');
  /** A greyed-out item never adds an order; clicking it says why, on the card (never a silent bounce). */
  const refuse = (u: UnavailableOption) => {
    const why = whyUnavailable(u);
    feel.invalid();
    setNotice({ city: city.id, key: itemKey(u.item), tone: 'bad', text: `${t('ui.city.panel.cantBuildYet', { name: itemName(u.item, faction), why: lowerFirst(why.short) })}${why.growth ? ` ${why.growth}.` : ''}` });
  };
  // A queued purchase is said under "Now producing": it lands only when the turn ends, so the panel names what the Gold buys.
  const pendingBuy = (orders ?? []).find((o): o is Extract<Order, { type: 'BuyItem' }> => o.type === 'BuyItem' && o.city === city.id);
  const pendingBuyPrice = pendingBuy ? purchases.options.get(itemKey(pendingBuy.item))?.cost ?? null : null;
  const pendingBuyText = pendingBuy ? t(pendingBuyPrice === null ? 'ui.city.panel.pendingBuyText' : 'ui.city.panel.pendingBuyTextPrice', { item: itemName(pendingBuy.item, faction), price: pendingBuyPrice ?? 0 }) : null;
  // A newer form receives the active unit's progress; other switches keep it with the old item.
  const oldItem = d.producing;
  // Said only when progress moves somewhere: an old build's banks, or a new one resuming or carrying some.
  const switchNote = buildChanged && ((oldItem && oldItem.kind !== 'Project' && d.production_stored > 0) || (option?.production_stored ?? 0) > 0) ? upperFirst([
    pendingCarry > 0 && oldItem && producing ? t('ui.city.panel.switchCarry', { n: pendingCarry, old: theName(itemName(oldItem, faction)), item: theName(itemName(producing, faction)) })
      : oldItem && oldItem.kind !== 'Project' && d.production_stored > 0 ? t('ui.city.panel.switchKeeps', { city: city.name, n: d.production_stored, what: t(faction === 'Egypt' && oldItem.kind === 'Building' ? 'ui.city.panel.foodFundedProgress' : 'ui.city.yields.production'), item: theName(itemName(oldItem, faction)) }) : null,
    !producing ? t('ui.city.panel.chooseNewBuild') : producing.kind !== 'Project' && option ? t(option.production_banked > 0 ? 'ui.city.panel.switchResumes' : 'ui.city.panel.switchStarts', { item: itemName(producing, faction), stored: option.production_stored, cost: option.cost }) : null,
  ].filter(Boolean).join('; ')) : '';
  // No build because the city can't make what it banked (e.g. a Settler after the city shrank to 1).
  const parked = !producing && !waitingQueue ? banks.find((b) => unavailable.some((u) => sameItem(u.item, b.item))) : undefined;
  const parkedText = (() => {
    if (!parked) return null;
    const u = unavailable.find((x) => sameItem(x.item, parked.item));
    if (!u) return null;
    const why = whyUnavailable(u);
    const growsPrefix = t('ui.city.panel.growsToPrefix', { city: city.name });
    const until = why.growth?.startsWith(growsPrefix) ? why.growth : t('ui.city.panel.canBuildAgain', { city: city.name, why: lowerFirst(why.short), growth: why.growth ? `; ${why.growth}` : '' });
    return t('ui.city.panel.keepsUntil', { city: city.name, n: parked.progress, what: t(faction === 'Egypt' && parked.item.kind === 'Building' ? 'ui.city.panel.foodFundedProgress' : 'ui.city.yields.production'), item: theName(itemName(parked.item, faction)), until });
  })();
  // The Banked line skips what another line already states (the resumed build, the parked item).
  const shownBanks = banks.filter((b) => !(buildChanged && sameItem(b.item, producing)) && b !== parked);
  /** Build completes this decision; the Cities list keeps this panel reachable. */
  const advanceAfterBuild = () => {
    const s = useGame.getState();
    const pending = pendingDecisions(view, s.orders[s.seat] ?? [], s.errors[s.seat] ?? [], s);
    if (pending.some((decision) => decision.kind === 'city' && decision.id === city.id)) return;
    closeTips();
    document.querySelector<HTMLElement>('[data-game-map]')?.focus({ preventScroll: true });
    s.nextDecision();
    if (!pending.length) s.select(null);
  };
  // Tile-chosen builds (the Yam Relay Station, world wonders) are placed the way Civ places a district:
  // one card per building, whose Build, Queue or Buy lights the eligible tiles on the map to click.
  const siteOptions = (building: BuildingKind) => d.options.filter((o) => o.item.kind === 'Wonder' && o.item.building === building);
  const siteChosen = (o: ProductionOption) => queue.some((item) => sameItem(item, o.item)) || (orders ?? []).some((x) => x.type === 'BuyItem' && x.city === city.id && sameItem(x.item, o.item));
  /** One building's card: the tile already in the queue, else any eligible tile, standing for them all. */
  const siteCard = (building: BuildingKind) => { const all = siteOptions(building); return all.find(siteChosen) ?? all[0]; };
  /** "Plains, Wheat, 3 tiles SW": the chosen tile, as the card names it. */
  const sitePlace = (tile: CityView['pos']) => { const t = view.tiles[tileIndex(tile, view.width, view.height)]; return [t?.terrain ? TERRAIN_NAME[t.terrain] : null, t?.resource ? RESOURCE_INFO[t.resource].name : null, wonderWhere(tile)].filter(Boolean).join(', '); };
  const yamCard = listOptions.some((o) => o.item.kind === 'Wonder' && o.item.building === 'YamRelayStation') ? siteCard('YamRelayStation') : undefined;
  const placing = (building: BuildingKind) => place?.city === city.id && place.building === building;
  const startPlace = (building: BuildingKind, intent: 'build' | 'queue' | 'buy') => {
    setImproveHover(null);
    const s = useGame.getState();
    const cancel = placing(building) && place!.intent === intent;
    if (!cancel) placementReturnScroll.current = panel.current?.scrollTop ?? 0;
    s.set({ place: cancel ? null : { city: city.id, building, intent, pick: null } });
    if (!cancel) s.jumpTo(city.pos);
  };
  /** "Buy a tile" opens the same placement mode: the map prices every buyable tile and a click on one queues the purchase. */
  const startBuyTile = () => {
    setImproveHover(null);
    const s = useGame.getState();
    placementReturnScroll.current = panel.current?.scrollTop ?? 0;
    s.set({ place: { city: city.id, building: null, intent: 'tile', pick: null } });
    s.jumpTo(city.pos);
  };
  const buyTile = (slot: 'row' | 'inline' | 'territory') => !noGold && !observerActive && city.owner === view.me ? <CityBorders city={city} view={view} onChoose={startBuyTile} slot={slot} /> : null;
  // A lit tile clicked on the map becomes the order the placement was opened for (run by the effect above the early return).
  applyPlacePick.current = () => {
    if (!place?.pick || place.city !== city.id) return;
    const o = place.building
      ? siteOptions(place.building).find((x) => x.item.kind === 'Wonder' && hexEq(x.item.tile, place.pick!))
      : undefined;
    useGame.getState().set({ place: null });
    if (!o) return;
    if (place.intent === 'queue') { if (queue.length < 50) append(o.item); else refuseQueue(o.item, t('ui.city.tray.queueFull')); }
    else if (place.intent === 'buy') buy(o.item, null);
    // Placing a world wonder keeps the city panel open so the player sees it in Great Works.
    else if (!buildNow(o.item) && o.item.kind !== 'Wonder') advanceAfterBuild();
  };
  // Short of a strategic resource, the newest buildings that need it yield nothing: say so beside the building list.
  const idleBuildings = d.idle_buildings ?? [];
  const noSupply = (resource: Resource) => !view.supply?.find((x) => x.resource === resource)?.supplied.total;
  const idleNote = idleBuildings.length > 0 && <div className="idle-building-note" role="note">
    <Icon name="ui-alert" size={12} className="ui-mark" />{' '}
    {idleBuildings.map((x) => {
      const short = noSupply(x.resource);
      return t(short ? 'ui.city.panel.idleNoResource' : 'ui.city.panel.idleShortResource', {
        building: itemName({ kind: 'Building', building: x.building }, owner?.faction),
        resource: x.resource,
        tail: short ? t('ui.city.panel.idleGetSome') : t('ui.city.panel.idleGetMore'),
      });
    }).join(' ')}
  </div>;
  const industryFood = (item: ProductionItem) =>
    owner?.faction === 'Germany' && (item.kind === 'Building' || item.kind === 'Wonder') && isProductionBuilding(item.building);
  const renderOption = (o: ProductionOption, keeps?: string) => {
    // A tile-chosen build not yet placed stands for every eligible tile, so it goes by its plain name.
    const name = o.item.kind === 'Building' && o.item.building === 'UpgradeWalls' ? wallsUpgradeName(city.walls_upgrades ?? 0, itemName({ kind: 'Building', building: 'Walls' }, owner?.faction), wallsRepairing(city, owner?.era ?? 1)) : o.item.kind === 'Wonder' && !siteChosen(o) ? baseItemName(o.item, owner?.faction) : itemName(o.item, owner?.faction);
    if (o.item.kind === 'Project') {
      const grow = isGrow(o.item);
      const positions = grow ? queue.flatMap((item, i) => sameItem(item, o.item) ? [i + 1] : []) : [];
      const key = itemKey(o.item);
      return <div className={`production-choice${grow ? '' : ' project-choice'}`} key={key} data-item={key}>
        <Tip as="div" placement="right" summary={descriptionOf(o.item, owner?.faction)} content={descriptionOf(o.item, owner?.faction)}>
          <button className="prod" aria-label={t('ui.city.panel.runAria', { name })} onClick={(event) => { if (grow && event.shiftKey) { shiftQueue(o.item, event.currentTarget); } else { buildNow(o.item, event.currentTarget); } }} disabled={view.finished}>
            <span className="prod-icons"><ItemArt item={o.item} faction={owner?.faction} size={20} /></span>
            <span className="prod-name">{name} {positions.length > 1
              ? <span className="queue-badge queue-count" title={t('ui.city.panel.queueTimes', { n: positions.length, positions: positions.join(', ') })}>×{positions.length}</span>
              : positions.map((n) => <span className="queue-badge" key={n} title={t('ui.city.panel.queuePosition', { n })}>{n}</span>)}</span>
            <span className="prod-cost">{projectRate(o.item, o.yields)}</span>
            <span className={`prod-go${!touch && flash?.key === key && flash.city === city.id && !queuedFlash(flash.label) ? ' refused' : ''}`}>{!touch && flash?.key === key && flash.city === city.id ? <>{queuedFlash(flash.label) && <><Icon name="ui-check" size={11} className="ui-mark" /> </>}{flash.label}</> : sameItem(producing, o.item) ? t('ui.city.panel.active') : grow ? t('ui.city.panel.growArrow') : t('ui.city.panel.runProjectArrow')}</span>
          </button>
        </Tip>
        {grow && touch && <div className="production-secondary">
          <button className={`queue-add ${flash?.key === key && flash.city === city.id ? 'queued' : ''}`} aria-label={t('ui.city.panel.queueAria', { name })} title={t('ui.city.panel.growQueueTip')} disabled={view.finished || queue.length >= 50} onClick={(event) => append(o.item, event.currentTarget)}>
            {flash?.key === key && flash.city === city.id ? <>{queuedFlash(flash.label) && <><Icon name="ui-check" size={11} className="ui-mark" /> </>}{flash.label}</> : queue.length >= 50 ? t('ui.city.tray.queueFull') : t('ui.city.detail.queue')}
          </button>
        </div>}
        <EffectMore effect={summaryOf(o.item, owner?.faction)}><Amounts text={moreText(descriptionOf(o.item, owner?.faction), summaryOf(o.item, owner?.faction))} /></EffectMore>
        {grow && flash?.key === key && flash.city === city.id && <span className="sr-only" role="status">{queuedFlash(flash.label) ? t('ui.city.panel.flashInQueue', { name, label: flash.label }) : t('ui.city.panel.flashLabel', { name, label: flash.label })}</span>}
      </div>;
    }
    const imp = o.item.kind === 'Improvement' ? o.item : null;
    const site = o.item.kind === 'Wonder' ? o.item : null;
    const terrainAuto = !!imp && !o.improvement?.resource && !o.improvement?.repair;
    const terrainCount = terrainAuto ? (terrainCounts.get(imp!.improvement) ?? 1) : 0;
    const positions = terrainAuto
      ? queue.flatMap((item, i) => item.kind === 'Improvement' && item.improvement === imp!.improvement && !view.tiles[tileIndex(item.tile, view.width, view.height)]?.resource ? [i + 1] : [])
      : queue.flatMap((item, i) => sameItem(item, o.item) ? [i + 1] : []);
    const active = !!producing && positions.includes(1);
    const chosen = pendingQueue && positions.length > 0;
    const unlock = view.research.unlocks.find((u) => sameItem(u.item, o.item));
    const after = unlock?.cities?.find((c) => c.city === city.id);
    const afterYields = after && yieldsAfterTombOrder(view, city, orders, after.yields_after);
    const purchase = purchases.options.get(itemKey(o.item))!;
    const { cost: price, reason, selected: selectedBuy } = purchase;
    // Upgrade Walls stacks: it can be queued once per upgrade left, each copy starting when the last one completes.
    const duplicate = !terrainAuto && (o.item.kind === 'Building' || o.item.kind === 'Improvement' || o.item.kind === 'Wonder') && positions.length >= (isUpgradeWalls(o.item) ? wallsUpgradesLeft : 1);
    // G11: an item short of its strategic resource can't start now, but can wait behind other work.
    const resourceBlocked = !!o.resource_blocker && !active;
    const headOnly = queue.length === 0;
    // The card shows the item's own progress: the active build's, or what an earlier switch banked.
    const wasActive = sameItem(o.item, d.producing);
    const progress = wasActive && !buildChanged ? progressText(d.production_stored, 0, o.cost, true)
      : wasActive ? pendingCarry > 0 ? null : progressText(d.production_stored, d.production_stored, o.cost, false)
        : (o.production_banked ?? 0) > 0 ? progressText(o.production_stored, o.production_banked, o.cost, false) : null;
    const key = itemKey(o.item);
    // G53: every build card shows its ongoing cost. Gold/turn after sits in the tooltip, not the
    // card, to keep the card's fixed set of rows from growing per item (legatum-ui: must fit at
    // 1000x600).
    const upkeepLine = !noGold && o.upkeep ? t('ui.city.panel.upkeepLine', { upkeep: upkeepText(o.upkeep), now: signed(view.economy.gold_per_turn.total), after: signed(o.upkeep.gold_per_turn_after) }) : null;
    // Met rivals on the same wonder, with their public pace, fastest first (before the choice, not after the loss).
    const rivalBuilders = site && isGreatWork(site.building) ? rivalsOnWonder(view, site.building).map(rivalBuilderText) : []; // engine-wise pace text
    // A tile-chosen build (Yam Relay Station, world wonders) opens the map placement picker; terrain improvements auto-pick.
    const unplaced = !!site && !siteChosen(o);
    const placingHere = !!site && placing(site.building);
    // A full queue refuses before the map opens, so a tile is never picked for an order the core would reject.
    const openPlace = (intent: 'build' | 'queue' | 'buy') => { if (intent === 'queue' && queue.length >= 50) refuseQueue(o.item, t('ui.city.tray.queueFull')); else startPlace(site!.building, intent); };
    // "Queue all N": every free tile of a terrain improvement (nearest first), every Walls stack left,
    // or unbuilt Walls with all their stacks. Shown only when it saves a click.
    const wallsLeft = isUpgradeWalls(o.item) ? Math.max(0, wallsUpgradesLeft - positions.length) : 0;
    const wallsUpgradeNext = o.item.kind === 'Building' && o.item.building === 'Walls' && positions.length === 0 && !repairing
      && unavailable.some((u) => isUpgradeWalls(u.item) && u.prerequisite_building === 'Walls');
    const allItems: ProductionItem[] = view.finished || observerActive || city.owner !== view.me || unplaced || resourceBlocked || !!o.improvement?.repair ? []
      : terrainAuto ? terrainRemaining.get(imp!.improvement) ?? []
        : wallsLeft > 0 ? Array.from({ length: wallsLeft }, () => o.item)
          : wallsUpgradeNext ? [o.item, ...Array.from({ length: wallsUpgradesLeft - queue.filter(isUpgradeWalls).length }, (): ProductionItem => ({ kind: 'Building', building: 'UpgradeWalls' }))]
            : [];
    // Keyed by kind for terrain cards (their item changes tile once the first is claimed), by item otherwise.
    const allKey = terrainAuto ? `all:terrain:${imp!.improvement}` : `all:${key}`;
    const allFlash = flash?.key === allKey && flash.city === city.id ? flash.label : null;
    // A card whose every copy was just queued stays for the confirmation, with nothing left to click.
    const spent = !!allFlash && allItems.length === 0;
    const allWhat = terrainAuto ? t('ui.city.panel.allTerrain', { n: allItems.length, name: improvementName(imp!.improvement, null) })
      : wallsUpgradeNext ? t('ui.city.panel.allWallsNext', { name, upgrades: upgradeWord(allItems.length - 1) }) : t('ui.city.panel.allWallsUpgrades', { upgrades: upgradeWord(allItems.length) });
    // The label says what it counts where the card's name doesn't (a Walls card queues Walls and its upgrades).
    const allLabel = terrainAuto ? t('ui.city.panel.queueAllCount', { n: allItems.length })
      : wallsUpgradeNext ? t('ui.city.panel.queueWallsAll', { upgrades: upgradeWord(allItems.length - 1) })
        : t('ui.city.cards.queueUpgrades', { upgrades: upgradeWord(allItems.length) });
    const queueAll = allItems.length > 1 || allFlash ? <button className={`queue-all${allFlash && queuedFlash(allFlash) ? ' queued' : ''}`} data-testid="queue-all"
      aria-label={t('ui.city.detail.queueAllAria', { what: allWhat })} title={queue.length >= 50 ? queueFull() : t('ui.city.detail.queueAllTitle', { what: allWhat })}
      disabled={queue.length >= 50 || allItems.length < 2} onClick={(event) => appendAll(allItems, allKey, event.currentTarget)}>
      {allFlash ? <>{queuedFlash(allFlash) && <><Icon name="ui-check" size={11} className="ui-mark" /> </>}{allFlash}</> : queue.length >= 50 ? t('ui.city.tray.queueFull') : allLabel}
    </button> : null;
    const tile = imp?.tile ?? (unplaced ? undefined : site?.tile);
    const picked = !!tile && !!improve.pick && hexEq(improve.pick, tile);
    // Map-first: an improvement card lights its target tile on the map while hovered or focused.
    const mapHover = tile ? { onPointerEnter: () => setImproveHover(tile), onPointerMove: () => setImproveHover(tile), onPointerLeave: () => setImproveHover(null), onFocus: () => setImproveHover(tile), onBlur: () => setImproveHover(null) } : {};
    const preview = o.improvement;
    const info = imp ? IMPROVEMENT_INFO[imp.improvement] : null;
    // "+2 Production when built" (the number already includes a known upgrade), "+2 Production and +1 Iron supply when built" on the improvement of a strategic deposit,
    // or "+1 Food when built · Later: Irrigated Farm with Crop Rotation, +1 Food".
    const impGain = imp && preview ? nileYields(owner?.faction, preview.gain) : null;
    const terrainTile = terrainAuto && imp ? view.tiles[tileIndex(imp.tile, view.width, view.height)] : undefined;
    const terrainChange = terrainAuto && preview ? terrainYieldChange(owner?.faction, terrainTile?.terrain, preview.gain) : null;
    const supplyGain = imp && preview?.resource && isStrategic(preview.resource) ? t('ui.city.panel.supplyGain', { n: supplyPerMine(view.players.find((p) => p.id === view.me)?.faction), resource: RESOURCE_INFO[preview.resource].name }) : '';
    const gainYields = impGain && YIELD_KEYS.some((k) => impGain[k]) ? yieldsText(impGain) : '';
    const gains = [gainYields, supplyGain].filter(Boolean).join(t('ui.game.counts.and'));
    const repair = !!preview?.repair;
    const upgradeGain = imp && preview?.upgrade ? nileYields(owner?.faction, preview.upgrade.gain) : null;
    const effect = site && o.wonder && !unplaced ? t(view.tiles[tileIndex(site.tile, view.width, view.height)]?.improvement ? 'ui.city.panel.effectReplacesAndRemoves' : 'ui.city.panel.effectReplaces', { yields: yieldsText(o.wonder.lost) }) : imp && preview && info ? [
      terrainChange ? t('ui.city.panel.thisTile', { change: terrainChange }) : gains ? (repair ? t('ui.city.panel.gainsRepair', { gains }) : t('ui.city.panel.gainsBuilt', { gains })) : null,
      ...(preview.upgrade && upgradeGain && YIELD_KEYS.some((k) => upgradeGain[k]) ? [t('ui.city.panel.laterUpgrade', { name: preview.upgrade.name, tech: TECH_NAME[preview.upgrade.tech], yields: yieldsText(upgradeGain) })] : []),
    ].filter(Boolean).join(' · ') : null;
    const against = owner ? pieceAgainst(owner.faction, o.item) : null;
    // A piece that renames its standard item (the Alpine Redoubt) has one quote, so only a distinct item gives a second price.
    const againstCost = against && !sameItem(against, o.item) ? costOf(against) : null;
    // The gap is between the two prices this city quotes now (faction prices included), not the static tables.
    const vs = owner ? pieceComparison(owner.faction, o.item, againstCost !== null ? { now: o.cost, was: againstCost } : null) : null;
    const description = descriptionOf(o.item, owner?.faction);
    // Upgrade Walls' text is computed for this city, so its static card text would repeat it.
    const cardText = isUpgradeWalls(o.item) ? description : itemCardText(o.item, owner?.faction);
    const fullCopy = cardText === description ? description : `${cardText} ${description}`;
    const hallDetail = o.item.kind === 'Building' && o.item.building === 'YamRelayStation' ? hallCardText() : null;
    const detail = [fullCopy, effect, hallDetail, site && isGreatWork(site.building) ? t(rivalBuilders.length ? 'ui.city.panel.greatWorkRivals' : 'ui.city.panel.greatWorkNoRivals', { builders: rivalBuilders.join(', ') }) : null].filter(Boolean).join(' ');
    const cardLineBase = site && isGreatWork(site.building) ? `${summaryOf(o.item, owner?.faction).replace(/^World wonder: /, '').replace(/^whoever holds its tile scores (\+\d+ VP)$/, '$1 to its tile holder')}${t('ui.city.panel.oneInWorld', { builders: rivalBuilders.length ? t('ui.city.panel.alsoBuilding', { builders: rivalBuilders.join(', ') }) : '' })}` : [keeps, terrainChange || gains || summaryOf(o.item, owner?.faction)].filter(Boolean).join(' · ');
    const cardLine = industryFood(o.item) ? t('ui.city.panel.cardLineMinusFood', { line: cardLineBase }) : cardLineBase;
    const costLine = <span className="prod-cost">{progress ? <span className="prod-progress">{progress}</span> : <>{costInFactionYield(owner?.faction ?? 'India', o.cost)} <YieldIcon k={costYield(owner?.faction ?? 'India') === 'Food' ? 'food' : 'production'} size={11} /></>}{o.supply_need && <span className="prod-supply-need" title={`${needText(o.supply_need)} for as long as it exists. ${supplyRuleText(o.supply_need, view.players.find((p) => p.id === view.me)?.faction)}`}><Amounts text={needText(o.supply_need)} /></span>}</span>;
    // A build that can't start has no turns to give: the reason on the card, or the tomb line above the list, says why.
    const stopped = resourceBlocked || (!active && !!d.walls_blocked && isWallsWork(o.item)) || (tombStopped && o.turns <= 0);
    const turnLine = !stopped && <span className="prod-turns">{o.turns > 0 ? turnWord(o.turns) : t('ui.city.growth.noOutput')}</span>;
    const card = <>
        <button className={`prod ${active ? 'active' : ''} ${chosen ? 'pending' : ''}`} aria-label={t(repair ? 'ui.city.panel.repairAria' : 'ui.city.panel.buildAria', { name })} aria-pressed={active}
        aria-disabled={resourceBlocked || undefined}
        aria-description={resourceBlocked ? `${o.resource_blocker}${o.supply_need ? ` Open ${o.supply_need} supply.` : ''}` : undefined}
        title={imp || site ? detail : undefined}
        disabled={view.finished || spent} onClick={(event) => { if (unplaced) { openPlace(event.shiftKey ? 'queue' : 'build'); return; } if (resourceBlocked) { if (headOnly) { if (o.supply_need) openResourceChip(o.supply_need); return; } if (!duplicate && queue.length < 50) append(o.item, event.currentTarget); return; } if (event.shiftKey) { shiftQueue(o.item, event.currentTarget, duplicate); } else if (!buildNow(o.item, event.currentTarget)) advanceAfterBuild(); }}>
        <span className="prod-icons"><ItemArt item={o.item} faction={owner?.faction} size={20} />{imp && preview?.resource && <Icon name={`resource-${preview.resource.toLowerCase()}`} size={18} label={RESOURCE_INFO[preview.resource].name} />}</span>
        <span className="prod-name">{imp ? <><span className="prod-what">{repair ? t('ui.city.cards.repairName', { name: improvementName(imp.improvement, preview?.resource) }) : improvementName(imp.improvement, preview?.resource)}</span><span className="prod-where">{improvementWhere(imp, city.pos)}{terrainCount > 1 ? t('ui.city.panel.toImproveCount', { n: terrainCount }) : ''}</span></> : site ? <><span className="prod-what">{baseItemName(site, owner?.faction)}</span>{unplaced && !isGreatWork(site.building) && <span className="prod-where place-where">{placingHere ? t('ui.city.panel.clickTileMap') : t('ui.city.panel.chooseTileMap')}</span>}{!unplaced && <><span className="prod-where">{sitePlace(site.tile)}</span>{o.wonder && <span className="prod-where site-cost"><Amounts text={t('ui.city.panel.givesUp', { yields: yieldsText(o.wonder.lost) })} /></span>}</>}</> : name} {positions.length > 1
          ? <span className="queue-badge queue-count" title={t('ui.city.panel.queueTimes', { n: positions.length, positions: positions.join(', ') })}>×{positions.length}</span>
          : positions.map((n) => <span className="queue-badge" key={n} title={t('ui.city.panel.queuePosition', { n })}>{n}</span>)}</span>
        {o.item.kind === 'Unit' && classWord(o.item.unit)
          ? <span className="prod-unit-facts">{costLine}<ClassLabel kind={o.item.unit} />{turnLine}</span>
          : <>{costLine}{turnLine}</>}
        {!noGold && o.item.kind === 'Unit' && o.item.unit === 'Settler' && cityUpkeepForecast(view) ? <span className="prod-upkeep paid" data-testid="settler-city-upkeep"><Amounts text={cityUpkeepForecast(view)!} /></span>
          : o.item.kind === 'Unit' && (!noGold || (o.consumes_population && o.item.unit !== 'Settler')) && <span className={`prod-upkeep ${!noGold && o.upkeep ? o.upkeep.free ? 'free' : 'paid' : 'none'}`}>{!noGold && <Amounts text={upkeepText(o.upkeep)} />}{o.consumes_population && o.item.unit !== 'Settler' && <span className="prod-upkeep-after" data-testid="conscription-pop-cost">{t(noGold ? 'ui.city.panel.minusOnePop' : 'ui.city.panel.minusOnePopSpaced')}</span>}{!noGold && o.upkeep && o.upkeep.gold_per_turn_after < 0 && <span className="prod-upkeep-after" title={t('ui.city.panel.totalGoldAfter')}> → <Amounts text={t('ui.city.panel.goldPerTurnAfter', { n: signed(o.upkeep.gold_per_turn_after) })} /></span>}</span>}
        {o.item.kind === 'Building' && o.item.building === 'Market' && owner?.faction === 'India' && !!city.revenue_office_upkeep_savings && <span className="prod-upkeep gain" data-testid="office-city-upkeep">{t('ui.city.panel.indiaUpkeepSave', { n: city.revenue_office_upkeep_savings })}</span>}
        {imp && (repair || !noGold) && <span className="prod-upkeep none">{repair ? t('ui.city.panel.repairHalfCost') : t('ui.city.walls.noUpkeep')}</span>}
        <span className={`prod-go${!touch && flash?.key === key && flash.city === city.id && !queuedFlash(flash.label) ? ' refused' : ''}`} title={chosen ? t('ui.city.panel.chosenStartsEnd') : undefined}>{!touch && flash?.key === key && flash.city === city.id ? <>{queuedFlash(flash.label) && <><Icon name="ui-check" size={11} className="ui-mark" /> </>}{flash.label}</> : placingHere ? t('ui.city.common.cancel') : resourceBlocked ? headOnly ? t('ui.city.panel.blocked') : t('ui.city.panel.queueArrow') : chosen && !terrainAuto ? active ? t('ui.city.panel.chosen') : t('ui.city.tray.queued') : tombStopped ? t('ui.city.common.queue') : repair ? t('ui.city.panel.repairArrow') : t('ui.city.panel.buildArrow')}</span>
      </button>
    </>;
    const hasBuy = !noGold && (!site || !isGreatWork(site.building));
    const hasSecondary = touch || hasBuy || !!queueAll;
    const choice = <div className={`production-choice ${picked ? ' picked' : ''}${resourceBlocked ? ' supply-blocked' : ''}${site ? ' wonder-site' : ''}${hasSecondary ? '' : ' no-secondary'}`} key={terrainAuto ? `terrain-auto:${imp!.improvement}` : key} data-item={key} data-picked={picked || undefined} data-terrain-place={terrainAuto ? imp!.improvement : undefined}
      ref={picked ? (el) => el?.scrollIntoView?.({ block: 'nearest' }) : undefined} {...mapHover}>
      {imp || site ? <div className="tip-trigger">{card}</div> : <Tip as="div" placement="right" summary={description} content={<><p><Amounts text={`${detail} ${t('ui.city.panel.buildTimeNote')}`} /></p>{o.consumes_population && !(o.item.kind === 'Unit' && o.item.unit === 'Settler') && <p>{t('ui.city.panel.massConscription')}</p>}{o.item.kind === 'Unit' && classSentence(o.item.unit) && <p className="class-sentence"><Amounts text={classSentence(o.item.unit)!} /></p>}{vs && <p><Amounts text={comparisonSentence(vs)} /></p>}{upkeepLine && <p><Amounts text={upkeepLine} /></p>}{after && o.item.kind === 'Building' && <><YieldsAfter now={d.yields.total} after={afterYields!} /><p>{t('ui.city.panel.foodLeftAfter', { n: afterYields!.total.food - 2 * city.population })}</p></>}</>}>{card}</Tip>}
      {hasSecondary && <div className="production-secondary">
        {touch && <button className={`queue-add ${flash?.key === key && flash.city === city.id ? 'queued' : ''}`} aria-label={t('ui.city.panel.queueAria', { name })} title={duplicate ? isUpgradeWalls(o.item) ? t('ui.city.panel.everyUpgradeQueued') : t('ui.city.panel.alreadyInQueue') : resourceBlocked && headOnly ? t('ui.city.panel.queueBehindTip') : t('ui.city.panel.addQueueTip')} disabled={view.finished || duplicate || queue.length >= 50 || (resourceBlocked && headOnly)} onClick={(event) => unplaced ? openPlace('queue') : append(o.item, event.currentTarget)}>
          {/* A greyed-out + Queue names its state on the button itself: already queued, or the queue is full. */}
          {flash?.key === key && flash.city === city.id ? <>{queuedFlash(flash.label) && <><Icon name="ui-check" size={11} className="ui-mark" /> </>}{flash.label}</> : duplicate ? t('ui.city.panel.inQueue') : queue.length >= 50 ? t('ui.city.tray.queueFull') : t('ui.city.detail.queue')}
        </button>}
        {queueAll}
        {hasBuy ? <>
        <Tip content={`${reason ? `${reason}${reason.endsWith('.') ? ' ' : '. '}` : price !== null && !selectedBuy ? `${t('ui.city.panel.buyCosts', { price, gold: purchase.gold, left: purchase.gold - price })} ` : ''}${o.consumes_population && !(o.item.kind === 'Unit' && o.item.unit === 'Settler') ? `${t('ui.city.panel.consumesPop')} ` : ''}${purchase.breakdown}`}>
          <button className={`btn-buy ${selectedBuy ? 'active' : ''}`} aria-pressed={selectedBuy}
            aria-label={price === null ? t('ui.city.detail.buyNamed', { name }) : t('ui.city.detail.buyFor', { name, price })}
            aria-describedby={`purchase-status-${city.id}`}
            disabled={view.finished || (!selectedBuy && !!reason)} onClick={() => unplaced && !selectedBuy ? openPlace('buy') : selectedBuy ? editOrders((ord) => toggleBuy(ord, city.id, o.item)) : buy(o.item, price)}>
            {/* G16: the price is a spend chip; a chosen buy keeps it, with ✓ (clicking again cancels). */}
            <>{selectedBuy ? <Icon name="ui-check" size={13} className="ui-mark" label={t('ui.city.common.buying')} /> : t('ui.city.common.buy')} {price === null ? '—' : resourceBlocked && !selectedBuy ? null : <CostChip spends={[selectedBuy ? { unit: 'Gold', amount: price, from: purchase.gold, to: purchase.gold - price } : { unit: 'Gold', amount: price }]} />}</>
          </button>
        </Tip>
        </> : null}
      </div>}
      {resourceBlocked && <div className="production-blocker prod-blocked"><Icon name="ui-alert" size={11} className="ui-mark" /><Amounts text={o.resource_blocker!} /></div>}
      {d?.walls_blocked && isWallsWork(o.item) &&
        <div className="production-blocker prod-blocked" data-testid="walls-under-attack"><Icon name="ui-alert" size={11} className="ui-mark" />{t('ui.city.walls.underAttackNote')}</div>}
      <EffectMore effect={cardLine}><Amounts text={moreText(detail, cardLine, summaryOf(o.item, owner?.faction))} />{vs && <PieceVsLine comparison={vs} />}</EffectMore>
      {!noGold && reason === "Walls must be built with Production; they can't be bought." && o.item.kind === 'Building' && buildingFamily(o.item.building) === 'Walls' &&
        <div className="production-refusal"><Amounts text={t('ui.city.panel.wallsBuyRefusal')} /></div>}
      {o.item.kind === 'Building' && <WhereToBuild item={o.item} here={city.id} onEdit={keepInPlace} />}
      {flash?.key === key && flash.city === city.id && <span className="sr-only" role="status">{queuedFlash(flash.label) ? t('ui.city.panel.flashInQueue', { name, label: flash.label }) : t('ui.city.panel.flashLabel', { name, label: flash.label })}</span>}
      {allFlash && <span className="sr-only" role="status">{queuedFlash(allFlash) ? t('ui.city.panel.flashInQueueTail', { label: allFlash }) : allFlash}</span>}
    </div>;
    return choice;
  };
  /** The newer unit of a line that its strategic resource holds back: one line under the unit the city can build now. */
  const renderBetter = (o: ProductionOption) => {
    const name = itemName(o.item, owner?.faction);
    const key = itemKey(o.item);
    const short = o.supply_need ? t('ui.city.panel.unitNeeds', { name, need: o.supply_need }) : t('ui.city.panel.unitCantStart', { name });
    const headOnly = queue.length === 0;
    const flashed = flash?.key === key && flash.city === city.id;
    return <div className="upgrade-line unit-better" key={key} data-better={key}>
      <Tip as="span" className="upgrade-detail" placement="right" summary={o.resource_blocker!} content={<><p><Amounts text={`${o.resource_blocker} ${itemDescription(o.item, owner?.faction)}`} /></p>{o.item.kind === 'Unit' && classSentence(o.item.unit) && <p className="class-sentence">{classSentence(o.item.unit)}</p>}</>}>
        <ItemArt item={o.item} faction={owner?.faction} size={14} />
        <span>{o.supply_need ? <ResourceReason text={short} resource={o.supply_need} /> : short}{o.item.kind === 'Unit' && <ClassLabel kind={o.item.unit} />}</span>
      </Tip>
      <button className="upgrade-queue" aria-label={t('ui.city.panel.queueAria', { name })} disabled={view.finished || headOnly || queue.length >= 50}
        title={headOnly ? t('ui.city.panel.nothingToQueue') : t('ui.city.panel.queueSpare', { supply: o.supply_need ?? t('ui.city.panel.supplyWord') })}
        onClick={(event) => append(o.item, event.currentTarget)}>{/* A greyed-out + Queue names its state on the button, like the build cards. */}{flashed ? <><Icon name="ui-check" size={11} className="ui-mark" /> {flash.label}</> : headOnly ? t('ui.city.panel.queueAfterBuild') : queue.length >= 50 ? t('ui.city.tray.queueFull') : t('ui.city.detail.queue')}</button>
    </div>;
  };
  /** A researched item this city can't choose yet: greyed out in its section, with the reason. */
  const renderUnavailable = (u: UnavailableOption) => {
    const name = u.item.kind === 'Building' && u.item.building === 'UpgradeWalls' ? wallsUpgradeName(city.walls_upgrades ?? 0, itemName({ kind: 'Building', building: 'Walls' }, faction), wallsRepairing(city, owner?.era ?? 1)) : itemName(u.item, faction);
    const why = whyUnavailable(u);
    const wallsOnly = u.item.kind === 'Building' && buildingFamily(u.item.building) === 'Walls';
    const buyReason = wallsOnly ? t('ui.city.panel.wallsBuyRefusal') : t('ui.city.panel.cantBuyYet', { name, why: lowerFirst(why.short) });
    const key = itemKey(u.item);
    const hasBuy = !noGold && !(u.item.kind === 'Wonder' && isGreatWork(u.item.building));
    const hasSecondary = touch || hasBuy;
    const choice = <div className={`production-choice unavailable${hasSecondary ? '' : ' no-secondary'}`} key={key} data-item={key} data-unavailable="true">
      <Tip as="div" placement="right" summary={why.full} content={<><p><Amounts text={`${why.full} ${descriptionOf(u.item, faction)}`} /></p>{u.item.kind === 'Unit' && classSentence(u.item.unit) && <p className="class-sentence"><Amounts text={classSentence(u.item.unit)!} /></p>}</>}>
        <button className="prod" aria-label={t('ui.city.panel.buildAria', { name })} aria-disabled="true" aria-description={why.line} disabled={view.finished} onClick={() => refuse(u)}>
          <ItemArt item={u.item} faction={owner?.faction} size={20} />
          <span className="prod-name">{u.item.kind === 'Unit' && classWord(u.item.unit) ? <><span className="prod-what">{name}</span><ClassLabel kind={u.item.unit} /></> : name}</span>
          {/* One statement of why not: a clicked card says it in red below, so the grey line steps aside. */}
          <span className="prod-cost">{u.reason.startsWith('Already built') || hallStands(u.reason) ? <><Icon name="ui-check" size={11} className="ui-mark" /> {t('ui.city.common.built')}</> : u.production_banked > 0 ? <span className="prod-progress">{t('ui.city.choices.progressBanked', { stored: u.production_banked, cost: u.cost })}</span> : <>{costInFactionYield(owner?.faction ?? 'India', u.cost)} <YieldIcon k={costYield(owner?.faction ?? 'India') === 'Food' ? 'food' : 'production'} size={11} /></>}</span>
          <span className="prod-go">{u.reason.startsWith('Already built') || hallStands(u.reason) ? t('ui.city.common.built') : isPermanentlyUnavailable(u, faction) ? t('ui.city.panel.neverAvailable') : t('ui.city.tray.notYet')}</span>
        </button>
      </Tip>
      {hasSecondary && <div className="production-secondary">
        {touch && <button className="queue-add" aria-label={t('ui.city.panel.queueAria', { name })} aria-disabled="true" disabled={view.finished} onClick={() => refuse(u)}>{t('ui.city.detail.queue')}</button>}
        {hasBuy && <Tip content={buyReason}>
          <button className="btn-buy" aria-label={t('ui.city.detail.buyNamed', { name })} aria-description={wallsOnly ? buyReason : undefined} disabled>{t('ui.city.common.buy')}</button>
        </Tip>}
      </div>}
      {/* The reason sits in one place: the clicked refusal replaces the grey line where it stood, never below the yield line. */}
      {notice?.key === key && notice.city === city.id
        ? <div className={`production-notice ${notice.tone}`} role="status"><Amounts text={notice.text} /></div>
        : <div className="production-blocker prod-unavailable"><Amounts text={why.line} /></div>}
      <EffectMore effect={industryFood(u.item) ? t('ui.city.panel.cardLineMinusFood', { line: summaryOf(u.item, faction) }) : summaryOf(u.item, faction)}><Amounts text={moreText(descriptionOf(u.item, faction), summaryOf(u.item, faction))} /></EffectMore>
      {!noGold && wallsOnly && <div className="production-refusal"><Amounts text={buyReason} /></div>}
      {u.item.kind === 'Building' && <WhereToBuild item={u.item} here={city.id} onEdit={keepInPlace} hideNone />}
    </div>;
    return choice;
  };

  const queueUpgrade = (node: BuildingLineNode, ancestors: ProductionItem[]) => {
    const upgrade = node.entry.unavailable;
    if (!upgrade) return null;
    const parentItem = [...ancestors].reverse().find((item) => item.kind === 'Building' && item.building === upgrade.prerequisite_building);
    if (!parentItem) return null;
    const parentName = itemName(parentItem, faction);
    const path = [...ancestors, upgrade.item];
    const missing = missingForQueue(path, d?.buildings ?? [], queue, wallsUpgradesLeft);
    const next = [...queue, ...missing];
    if (next.length === queue.length) return;
    changeQueue(next);
    setNotice(null);
    setFlash({ city: city.id, key: itemKey(upgrade.item), label: t('ui.city.panel.queuedAfter', { name: parentName }) });
    clearTimeout(flashTimer.current);
    flashTimer.current = setTimeout(() => setFlash(null), 1500);
  };
  function renderUpgradeBranch(node: BuildingLineNode, ancestors: ProductionItem[]): ReactNode {
    const locked = node.entry.unavailable;
    if (!locked) return renderBuildingNode(node, ancestors);
    const parent = ancestors[ancestors.length - 1];
    if (!parent) return renderBuildingNode(node, ancestors);
    const name = itemName(locked.item, faction);
    const parentName = itemName(parent, faction);
    const path = [...ancestors, locked.item];
    const missing = missingForQueue(path, d?.buildings ?? [], queue, wallsUpgradesLeft);
    return <div className="upgrade-branch" key={itemKey(locked.item)}>
      <div className="upgrade-line">
        <Tip as="span" className="upgrade-detail" placement="right" summary={t('ui.city.panel.leadsSummary', { name, cost: locked.cost })} content={<><p><Amounts text={`${descriptionOf(locked.item, faction)} ${whyUnavailable(locked).full}`} /></p><WhereToBuildLine item={locked.item} /></>}>
          <ItemArt item={locked.item} faction={owner?.faction} size={14} />
          <span>{t('ui.city.panel.leadsTo', { name })} <span style={{ whiteSpace: 'nowrap' }}>({locked.cost} <YieldIcon k="production" size={11} />)</span></span>
        </Tip>
        <button className="upgrade-queue" disabled={view.finished || missing.length === 0 || queue.length + missing.length > 50} aria-label={t('ui.city.detail.queueNamed', { name, name2: parentName })} title={queue.length + missing.length > 50 ? queueFull() : undefined} onClick={() => queueUpgrade(node, ancestors)}>{missing.length === 0 ? t('ui.city.panel.alreadyInQueue') : queue.length + missing.length > 50 ? queueFull() : t('ui.city.detail.queueAfter', { name: parentName })}</button>
      </div>
      {node.upgrades.length > 0 && <div className="upgrade-children">{node.upgrades.map((child) => renderUpgradeBranch(child, path))}</div>}
    </div>;
  }
  function renderBuildingNode(node: BuildingLineNode, ancestors: ProductionItem[] = []): ReactNode {
    const item = node.entry.row?.item ?? node.entry.unavailable!.item;
    const path = [...ancestors, item];
    return <div className="building-line" key={itemKey(item)}>
      {node.entry.row ? renderOption(node.entry.row) : renderUnavailable(node.entry.unavailable!)}
      {node.upgrades.length > 0 && <div className="upgrade-nest" aria-label={t('ui.city.panel.upgradesAfter', { name: itemName(item, faction) })}>
        {node.upgrades.map((upgrade) => renderUpgradeBranch(upgrade, path))}
      </div>}
    </div>;
  }
  const renderBuildingPicker = (options: ProductionOption[], locked: UnavailableOption[]) =>
    nestBuildingUpgrades(withUnavailable(options, (o) => o.item, locked.filter((u) => !isPermanentlyUnavailable(u, faction)))).map((node) => renderBuildingNode(node));

  /** Improvements: resources and pillaged repairs per tile, plus one auto-picked card per non-resource terrain improvement. */
  const improvementOptions = listOptions.filter((o) => o.item.kind === 'Improvement');
  const directImprovementOptions = improvementOptions.filter((o) => !!o.improvement?.resource || !!o.improvement?.repair);
  const terrainImprovementOptions = improvementOptions.filter((o) => o.improvement && !o.improvement.resource && !o.improvement.repair);
  const claimedImprovementTiles = new Set<string>();
  for (const item of queue) {
    if (item.kind === 'Improvement') claimedImprovementTiles.add(`${item.tile.q},${item.tile.r}`);
  }
  for (const ord of orders) {
    if (ord.type === 'BuyItem' && ord.city === city.id && ord.item.kind === 'Improvement') {
      claimedImprovementTiles.add(`${ord.item.tile.q},${ord.item.tile.r}`);
    }
  }
  const terrainOrder: ImprovementKind[] = ['Farm', 'Mine', 'LumberMill', 'Aquaculture'];
  const terrainCounts = new Map<ImprovementKind, number>();
  const terrainRemaining = new Map<ImprovementKind, ProductionItem[]>();
  const terrainPlaceCards = terrainOrder.flatMap((kind) => {
    const remaining = terrainImprovementOptions
      .filter((o) => o.item.kind === 'Improvement' && o.item.improvement === kind && !claimedImprovementTiles.has(`${o.item.tile.q},${o.item.tile.r}`))
      .sort((a, b) => distance(city.pos, (a.item as Extract<ProductionItem, { kind: 'Improvement' }>).tile) - distance(city.pos, (b.item as Extract<ProductionItem, { kind: 'Improvement' }>).tile));
    const firstRemaining = remaining[0];
    if (!firstRemaining) {
      // Just queued every tile with Queue all: the card stays while it confirms ("Queued N"), then goes.
      const last = flash?.city === city.id && flash.key === `all:terrain:${kind}` && queuedFlash(flash.label)
        ? terrainImprovementOptions.find((o) => o.item.kind === 'Improvement' && o.item.improvement === kind) : undefined;
      return last ? [last] : [];
    }
    terrainCounts.set(kind, remaining.length);
    terrainRemaining.set(kind, remaining.map((o) => o.item));
    return [firstRemaining];
  });
  // The same check as the map's faded medallions and the tile card: owned, known and unimproved.
  const dormant = d.territory.filter((h) => { const t = view.tiles[tileIndex(h, view.width, view.height)]; return !!t && isDormant(t, view.me, owner?.faction, view.research?.known); }).length;
  const terrainRemainingCount = terrainImprovementOptions.filter((o) =>
    o.item.kind === 'Improvement' && !claimedImprovementTiles.has(`${o.item.tile.q},${o.item.tile.r}`),
  ).length;
  // One count: the rows below already say which tiles hold a resource and which are bare terrain.
  const toImprove = dormant + terrainRemainingCount;
  const improvementsSubNote = t('ui.city.panel.toImprove', { tiles: tileWord(toImprove) });
  const improvements = (city.owner === view.me && (directImprovementOptions.length > 0 || terrainPlaceCards.length > 0)) ? <section aria-label={t('ui.city.cards.kind.improvement')} data-testid="improvements-group">
    <Tip as="div" className="cp-sub" content={<>
      <p>{t('ui.city.panel.improvementsTip1', { n: supplyPerMine(faction) })}</p>
      {terrainPlaceCards.length > 0 && <p>{t('ui.city.panel.improvementsTip2')}</p>}
      <p>{t('ui.city.panel.improvementsTip3')}</p>
    </>}>
      {t('ui.city.cards.kind.improvement')} <span className="cp-sub-note">· {improvementsSubNote}</span>
    </Tip>
    <div className={`prod-list ${producing ? '' : 'choosing'}`}>
      {directImprovementOptions.map((o) => renderOption(o))}
      {terrainPlaceCards.map((o) => renderOption(o))}
    </div>
  </section> : null;

  /** Idle with nothing queued: the control sits on the "Choose what ... builds" line, so it never scrolls out of view above the cards and costs no extra row. */
  const idleChoice = city.owner === view.me && !producing && queue.length === 0;
  // An automated idle city is not asking for a choice: the heading names its next pick, and the reason is one hover away,
  // so the production choices keep their room at 1000x600.
  const automating = !!buildFocus && idleChoice && productionWarning !== AUTOMATION_NO_CHOICE && productionWarning !== t('ui.city.panel.automationNoChoice');
  const autoHeading = !automating ? null : autoPick ? t('ui.city.panel.autoHeading', { name: itemName(autoPick, owner?.faction) }) : t('ui.city.panel.autoPicksReady');
  const autoPickReason = !automating || !autoPick ? null : autoPick.kind === 'Project' && autoPick.project === 'Gold'
    ? t('ui.city.panel.autoReasonGold')
    : autoPick.kind === 'Project' ? t('ui.city.panel.autoReasonGrow')
      : t('ui.city.panel.autoReasonInvest');
  const autoSelect = <button type="button" className="btn" id={`city-automation-${city.id}`} data-advisor="automate"
    aria-label={t('ui.city.panel.automateCity', { city: city.name })} aria-pressed={!!buildFocus} title={t('ui.city.panel.automateTitle')}
    disabled={view.finished} onClick={() => editOrders((list) => setCityAutomation(list, city.id, buildFocus ? null : 'Economy'))}>
    {t('ui.city.page.automate')} <kbd className="kbd">I</kbd>
  </button>;
  const autoReason = buildFocus && !idleChoice ? <p className="cp-automation-reason">{t('ui.city.panel.autoReason')}</p> : null;
  const automationRow = !observerActive && city.owner === view.me ? <section className="cp-automation" aria-label={t('ui.city.panel.automationAria')}>
    {autoSelect}
    {autoReason}
  </section> : null;

  const ownCompletedWonder = view.great_works?.find((w) => w.player === view.me && w.completed);
  const otherWonder = otherWonderSite(view, city);
  const availableWonderCards: ReactNode[] = [];
  for (const building of GREAT_WORKS) {
    if (ownCompletedWonder || view.great_works?.some((w) => w.completed === building)) continue;
    if (!listOptions.some((o) => o.item.kind === 'Wonder' && o.item.building === building)) continue;
    const card = siteCard(building);
    if (card) availableWonderCards.push(renderOption(card));
  }
  const unavailableWonderCards: ReactNode[] = lockedWonders(view, city, listOptions).map(({ building, name, cost, blocker }) =>
    <div className="production-choice unavailable wonder-locked" key={building} data-unavailable="true" data-wonder={building}>
      <button className="prod" aria-label={t('ui.city.panel.wonderUnavailable', { name })} disabled><ItemArt item={{ kind: 'Building', building }} faction={faction} size={20} /><span className="prod-name">{name}</span><span className="prod-cost">{costInFactionYield(faction ?? 'India', cost)} <YieldIcon k={costYield(faction ?? 'India') === 'Food' ? 'food' : 'production'} size={11} /></span><span className="prod-go">{t('ui.city.tray.notYet')}</span></button>
      {industryFood({ kind: 'Building', building }) && <div className="prod-effect"><Amounts text={t('ui.city.panel.industryFood', { n: BUILDING_STATS[building].yields.production ?? 0 })} /></div>}
      <div className="production-blocker prod-unavailable">{blocker}</div>
    </div>);
  const unavailableWondersReason = otherWonder
      ? t(otherWonder.now ? 'ui.city.page.otherWonderBuilding' : 'ui.city.page.otherWonderQueued', { city: otherWonder.city.name, building: baseItemName({ kind: 'Building', building: otherWonder.building }, faction) })
      : null;
  const unavailableWondersLabel = `${t(unavailableWonderCards.length === 1 ? 'ui.city.panel.unavailableWondersOne' : unavailableWonderCards.length % 10 >= 2 && unavailableWonderCards.length % 10 <= 4 && (unavailableWonderCards.length % 100 < 12 || unavailableWonderCards.length % 100 > 14) ? 'ui.city.panel.unavailableWondersFew' : 'ui.city.panel.unavailableWondersMany', { n: unavailableWonderCards.length })}${unavailableWondersReason ? ` · ${unavailableWondersReason}` : ''}`;

  if (place?.city === city.id) {
    if (place.intent === 'tile') return <section className="panel city-panel city-placement" aria-label={t('ui.city.panel.chooseTileToBuy')} data-testid="city-placement">
      <p className="city-placement-kicker">{t('ui.city.panel.placementBuyKicker', { city: city.name })}</p>
      <p className="city-placement-instruction">{t(tap ? 'ui.city.panel.tileBuyInstructionTap' : 'ui.city.panel.tileBuyInstructionClick', { city: city.name })}</p>
      <p className="city-placement-note"><Amounts text={t('ui.city.panel.tileBuyNote', { funds: tilePurchasePreview(city, view, orders, errors).funds })} /></p>
      <button type="button" className="btn city-placement-cancel" onClick={() => useGame.getState().set({ place: null })}>{t('ui.city.common.cancel')} <kbd>Esc</kbd></button>
    </section>;
    const name = baseItemName({ kind: 'Building', building: place.building! }, faction);
    const named = theName(name);
    return <section className="panel city-panel city-placement" aria-label={t('ui.city.panel.chooseBuildTile')} data-testid="city-placement">
      <p className="city-placement-kicker">{t('ui.city.panel.placementBuildKicker', { city: city.name, action: t(place.intent === 'buy' ? 'ui.city.common.buy' : place.intent === 'queue' ? 'ui.city.panel.queueWord' : 'ui.city.common.build'), name: named })}</p>
      <p className="city-placement-instruction">{t(tap ? 'ui.city.panel.chooseTileForTap' : 'ui.city.panel.chooseTileForClick', { name: named, city: city.name })}</p>
      {!tap && <p className="city-placement-note">{t('ui.city.panel.hoverTileGivesUp')}</p>}
      <button type="button" className="btn city-placement-cancel" onClick={() => useGame.getState().set({ place: null })}>{t('ui.city.common.cancel')} <kbd>Esc</kbd></button>
    </section>;
  }

  const wallsBlocked = !!d.walls_blocked && isWallsWork(producing);
  const stopBuild = !observerActive && city.owner === view.me && queue.length > 0 && (producing || (waitingQueue && !raceLost)) && (() => {
    // One click to stop the active build (user, 2026-11-01): the next queued item that can start takes over, or the city goes idle.
    const headItem = producing ?? queue[0];
    if (!headItem) return null;
    const name = itemName(headItem, owner?.faction);
    const rest = queue.slice(1);
    const blockedWhy = (item: ProductionItem): string | null => {
      const o = d.options.find((x) => sameItem(x.item, item));
      if (!o) return t('ui.city.panel.notAvailableNow');
      if (item.kind === 'Unit' && item.unit === 'Settler' && city.population < 2) return t('ui.city.panel.settlerNeedsPop');
      return o.resource_blocker ?? null;
    };
    const first = rest.findIndex((item) => blockedWhy(item) === null);
    const firstItem = first >= 0 ? rest[first] : undefined;
    const after = first > 0 && firstItem ? [firstItem, ...rest.filter((_, k) => k !== first)] : rest;
    const next = firstItem ?? null;
    const rest0 = rest[0];
    const carry = carryTo(next ? d.options.find((o) => sameItem(o.item, next)) : null);
    const nextName = next ? itemName(next, owner?.faction) : null;
    const progressRule = carry > 0 && nextName
      ? t('ui.city.panel.startsWithProgress', { name: nextName, n: carry })
      : t(nextName ? 'ui.city.panel.progressBankedStarts' : 'ui.city.panel.progressStaysBanked', { name: nextName ?? '' });
    const blockedNote = first > 0 && rest0 ? t('ui.city.panel.cannotStartNote', { name: itemName(rest0, owner?.faction), why: blockedWhy(rest0) ?? '' }) : '';
    const waitingNote = !next && rest0 ? t('ui.city.panel.nothingCanStart', { name: itemName(rest0, owner?.faction), why: blockedWhy(rest0) ?? '' }) : '';
    const stopName = buildChanged ? t('ui.city.panel.cancelPendingBuild', { name }) : t('ui.city.page.stopBuilding', { name });
    const tip = buildChanged ? stopName : `${stopName}: ${progressRule}${blockedNote}${waitingNote}`;
    return <Tip content={tip} placement="top" className="cp-now-stop-tip"><button className="queue-remove cp-now-stop" data-testid="production-stop" aria-label={stopName}
      disabled={view.finished} onClick={() => changeQueue(after)}><Icon name="ui-cross" size={12} /></button></Tip>;
  })();

  const buyline = <div className="cp-buyline">
    {!noGold && <div className="purchase-status" id={`purchase-status-${city.id}`} role="status">
      <Tip content={t('ui.city.panel.goldAvailableTip', { rate: signed(view.economy.gold_per_turn.total) })}><span><Amount n={purchases.gold} unit="Gold" /> {t('ui.city.panel.toSpendWord')}</span></Tip>
    </div>}
    {idleChoice && <div className="cp-automation-inline" role="group" aria-label={t('ui.city.panel.automationAria')}>
      {autoSelect}
    </div>}
  </div>;
  const tombFinishes = tombStopped && !!producing && buildTurns === 1;
  const nowBlock = <>
      <div className="cp-block">
        {/* The active item shares this row, keeping at least five choices visible at 1280x800. */}
        <ProgressBar className="cp-production" testId="city-production" name={egyptBuilding ? t('ui.city.panel.builtFromFood') : t('ui.city.yields.production')} color={YIELD_COLORS.production} tone={wallsBlocked && !tombStopped ? 'paused' : undefined}
          label={<span className="cp-now-line"><span className="lbl">{tombStopped && !tombFinishes ? t('ui.city.panel.waitingTomb') : t('ui.city.panel.nowProducing')}</span>{producing ? <>
            <span className="cp-now-item"><ItemArt item={producing} faction={owner?.faction} size={16} /><span className="cp-now-name">{meterName(producing)}</span></span>
          </> : raceLost ? <>
            <span className="cp-now-item"><ItemArt item={{ kind: 'Building', building: raceLost.building }} faction={owner?.faction} size={16} /><span className="cp-now-name">{BUILDING_NAME[raceLost.building]}</span></span>
            <span className="cp-now-tag" data-testid="wonder-lost-tag">{t('ui.city.panel.lostToTag', { winner: empireOfPlayer(view, raceLost.winner) })}</span>
          </> : waitingQueue && queue[0] ? <>
            <span className="cp-now-item"><ItemArt item={queue[0]} faction={owner?.faction} size={16} /><span className="cp-now-name">{meterName(queue[0])}</span></span>
            <span className={`cp-now-tag${headStarts ? ' starts' : ''}`}>{waitingTag(d) ?? t('ui.city.common.waiting')}</span>
          </> : null}{stopBuild}</span>}
          turns={<span className={`cp-now-turns${tombStopped ? ' wrap' : ''}`}>
            {tombStopped ? (producing ? <>{t('ui.city.panel.nowTombStored', { stored: storedProduction, cost: buildChanged ? option?.cost ?? '—' : d.production_cost ?? option?.cost ?? '—', tail: tombFinishes ? t('ui.city.time.turnOne') : t('ui.city.panel.waitsTombShort') })}</> : t('ui.city.overview.nothingQueued')) : <>
            {producing && pendingQueue && <><span className="pending-dot" aria-hidden="true" /><span className="pending-label" title={t('ui.city.panel.pendingReady')}>{t('ui.city.common.pending')}</span>{' '}</>}
            {buildChanged
              ? !producing ? '—' : producing.kind === 'Project' ? projectRate(producing, yields) : option
                ? <>{t('ui.city.panel.nowStored', { stored: option.production_stored, cost: option.cost })} · {egyptBuilding ? t('ui.city.panel.nowFromFood', { n: egyptProgress }) : <Amount sign="+" n={yields.total.production} unit="Production" />}{t('ui.city.panel.perTurnTail')} · {wallsBlocked ? t('ui.city.panel.blocked') : buildTurns ? turnWord(buildTurns) : '—'}</>
                : '—'
              : d.producing?.kind === 'Project' ? projectRate(d.producing, yields)
              : d.producing
                ? <>{t('ui.city.panel.nowStored', { stored: d.production_stored, cost: d.production_cost ?? option?.cost ?? '—' })} · {egyptBuilding ? t('ui.city.panel.nowFromFood', { n: egyptProgress }) : <Amount sign="+" n={yields.total.production} unit="Production" />}{t('ui.city.panel.perTurnTail')} · {wallsBlocked ? t('ui.city.panel.blocked') : d.production_stall ? t('ui.city.panel.stalled') : buildTurns ? turnWord(buildTurns) : '—'}</>
                : raceLost ? (d.production_stored > 0 ? t('ui.city.panel.stoppedHeld', { n: d.production_stored }) : t('ui.city.panel.stoppedChoose'))
                : waitingCap !== null ? t('ui.city.panel.heldOf', { stored: d.production_stored, cap: waitingCap }) : t('ui.city.panel.storedOf', { stored: d.production_stored, cap: d.idle_production_cap })}
            </>}
          </span>}
          value={storedProduction} max={waitingCap !== null ? Math.max(1, waitingCap) : pendingQueue ? producing ? option?.cost ?? d.production_cost ?? 1 : d.idle_production_cap : d.production_cost ?? d.idle_production_cap} />

        {wallsBlocked && !tombStopped && <div className="cp-now-blocked" data-testid="now-walls-under-attack" role="status"><Icon name="ui-alert" size={11} className="ui-mark" />{t('ui.city.walls.underAttackNote')}</div>}

        {productionErrs.map((m, i) => <div key={i} className="order-error production-refused" role="alert" data-testid="production-refused"><Amounts text={t('ui.city.page.refusalTail', { line: refusalLine(m) })} /></div>)}
        {switchNote && <div className="production-switch" data-testid="production-switch" role="status"><Amounts text={`${switchNote}.`} /></div>}
        {pendingBuy && <div className="production-switch" data-testid="pending-purchase" role="status"><Amounts text={pendingBuyText!} />{' '}<button className="btn quiet" disabled={view.finished} onClick={() => editOrders((ord) => toggleBuy(ord, city.id, pendingBuy.item))}>{t('ui.city.common.cancel')}</button></div>}
        {egyptBuilding && !tombStopped && <div className="production-switch" data-testid="egypt-construction" role="status">{nileSurplus > 0 ? t(growth?.state === 'growing' ? 'ui.city.panel.egyptSurplusInto' : 'ui.city.panel.egyptSurplusIntoNoGrow', { city: city.name, n: nileSurplus, item: producing ? itemName(producing, owner?.faction) : t('ui.city.page.buildWord') }) : t('ui.city.panel.egyptNoSurplus', { city: city.name })}{growOption && nileSurplus > 0 && <>{' '}<button className="btn quiet" data-testid="egypt-grow-instead" disabled={view.finished} onClick={() => buildNow(growOption.item)}>{t('ui.city.panel.growInsteadArrow')}</button></>}</div>}
        {isGrow(producing) && queue[1] && !tombStopped && <div className="production-switch" data-testid="egypt-grow-queue" role="status">{t('ui.city.panel.growOnceThen', { name: itemName(queue[1], owner?.faction) })}</div>}
        {parkedText && <div className="production-choose" data-testid="production-choose"><b>{t('ui.city.panel.chooseNewBuildSentence')}</b> <Amounts text={parkedText} /></div>}
        {productionWarning && <Tip as="div" className={headStarts && (productionWarning.endsWith('starts by itself when the turn ends.') || productionWarning.endsWith(t('ui.city.panel.startsByItselfSuffix'))) ? 'production-switch' : 'production-warning'} content={t('ui.game.gold.forecastAssumptions')}><Amounts text={productionWarning} /></Tip>}
        {shownBanks.length > 0 && <Tip as="div" className="cp-banked" content={t('ui.city.panel.banksTip')}>
          <span data-testid="city-banked"><span className="lbl">{t('ui.city.panel.bankedLabel')}</span> {shownBanks.map((b) => `${itemName(b.item, faction)} ${b.progress}/${costOf(b.item) ?? '?'}`).join(' · ')}</span>
        </Tip>}
      </div>
  </>;
  return (
    <div ref={panel} className="panel city-panel" style={{ ['--pc' as string]: col }}>
      {headWith(<>
      <div className="cp-yields" aria-label={t('ui.city.panel.cityYieldsAria')} data-testid="city-yields">
        {YIELD_KEYS.filter((k) => !(owner?.faction === 'Inca' && k === 'gold')).map((k) => owner?.faction === 'Egypt' && k === 'production' ? (
          // The Nile: Egypt has no Production, so this cell says what its surplus Food builds instead.
          <Tip key={k} content={t('ui.city.panel.egyptYieldsTip', { city: city.name })} className="cp-yield" placement="top">
            <span><YieldIcon k="food" size={15} /> <b data-testid="city-nile-builds">{egyptBuilding ? egyptProgress : 0}</b></span>
            <span className="cp-yield-l">{t('ui.city.panel.buildsLabel')}</span>
          </Tip>
        ) : (
          <Tip key={k} content={<YieldSourceTable yields={yields} k={k} />} summary={<CityYieldHover yields={yields} k={k} eaten={k === 'food' ? 2 * city.population : undefined} />} className="cp-yield" placement="top">
            {/* Food is what is left after the population eats, so a starving city reads negative (8.9.23 review: a gross "+2 Food" beside "losing population"). */}
            <span><YieldIcon k={k} size={15} /> <b className={k === 'food' && surplus < 0 ? 'neg' : undefined} data-testid={k === 'food' ? 'city-food-net' : undefined}>{k === 'food' ? signed(surplus) : yields.total[k]}</b></span>
            <span className="cp-yield-l">{t(`ui.city.yields.${k}`)}</span>
          </Tip>
        ))}
      </div>
      </>)}
      {status}
      {!idleChoice && automationRow}
      {city.owner === view.me && based.length > 0 && <div className="city-hangar" aria-label={t('ui.city.panel.hangarAria', { used: based.length, cap: hangarCap })} data-testid="city-hangar">
        {/* A capacity of 2 or 3 is a slot count: one slot per place, filled with the aircraft's icon and a health tick, empty slots outlined. */}
        <Tip content={t('ui.city.panel.hangarTip', { city: city.name, used: based.length, cap: hangarCap })}><b>{t('ui.city.panel.hangar')}</b></Tip>
        {Array.from({ length: Math.max(hangarCap, based.length) }, (_, i) => {
          const a = based[i];
          if (!a) return <span key={`empty-${i}`} className="hangar-slot empty" role="img" aria-label={t('ui.city.panel.emptySlot')} data-testid="hangar-slot-empty" />;
          const name = baseItemName({ kind: 'Unit', unit: a.kind }, owner?.faction);
          // What it does this turn, as its card says it ("Striking this turn, so it will not intercept"): the card moves on after an order.
          const doing = a.owner === view.me ? airHeadline(a, city, airState(view, city, a, acceptedOrders, airHeld), view, acceptedOrders) : null;
          const active = selection?.kind === 'air' && selection.id === a.id;
          return <Tip key={a.id} content={t('ui.city.panel.hangarUnitTip', { name, hp: a.hp, doing: doing ? ` · ${doing}` : '' })}>
            <button className={`hangar-slot filled${active ? ' active' : ''}`} aria-pressed={active} aria-label={t('ui.city.panel.hangarUnitAria', { name, hp: a.hp, doing: doing ? `, ${doing}` : '' })} data-testid="hangar-slot" data-plane-slot={a.id} onClick={() => useGame.getState().select({ kind: 'air', id: a.id }, true)}>
              <Icon name={unitIconName(a.kind, owner?.faction)} size={18} />
              <span className="hangar-hp" aria-hidden="true"><span style={{ width: `${a.hp}%`, background: healthColor(a.hp / 100) }} /></span>
            </button>
          </Tip>;
        })}
      </div>}
      {city.owner !== view.me && city.visible && (view.air_sightings ?? []).some((a) => a.city === city.id) && <div className="city-hangar" aria-label={t('ui.city.panel.rivalHangarAria')}>
        <b>{t('ui.city.panel.hangarInSight')}</b>
        {(view.air_sightings ?? []).filter((a) => a.city === city.id).map((a, i) => <span key={i}>{baseItemName({ kind: 'Unit', unit: a.kind }, shownFaction)}</span>)}
      </div>}
      {d.resistance > 0 && (
        <Tip as="div" className="cp-block cp-resist" content={t('ui.city.panel.resistanceTip')}>
          <ProgressBar testId="city-resistance" label={t('ui.city.panel.resistanceLabel')} tone="paused" color={YIELD_COLORS.production}
            value={Math.max(0, CAPTURE_RESISTANCE_TURNS - d.resistance)} max={CAPTURE_RESISTANCE_TURNS}
            turns={t('ui.city.panel.turnsLeft', { turns: turnWord(d.resistance) })} />
        </Tip>
      )}
      <div className="cp-progress" data-testid="city-progress">
        <div className="cp-progress-cell cp-territory-bar" onPointerEnter={() => setClaimHover(true)} onPointerLeave={() => setClaimHover(false)}
          onFocus={() => setClaimHover(true)} onBlur={() => setClaimHover(false)}>
          <Tip as="div" content={growthTip} summary={growthHeld ?? t('ui.city.growth.growsAtShort', { threshold: d.growth_threshold })}>
            <ProgressBar testId="city-growth" label={growthLabel} name={growthLabelText} color={YIELD_COLORS.food}
              value={d.food_stored} max={d.growth_threshold} amount={`${d.food_stored}/${d.growth_threshold}`} foot={claimFoot ?? <span />}
              turns={growthTurns} tone={growth?.state === 'starving' ? 'bad' : growth?.state === 'growing' ? 'neutral' : 'paused'} />
          </Tip>
        </div>
      </div>
      {ownedWonders.length > 0 && <div className="cp-wonders" data-testid="city-wonders">
        {ownedWonders.map((w) => (
          <Tip key={`${w.hex.q},${w.hex.r}`} as="div" className="cp-wonder" content={`${t('ui.city.panel.wonderBonus', { percent: WONDER_PERCENT, yield: t(`ui.city.yields.${WONDER_INFO[w.wonder].yield}`) })} ${t('ui.city.panel.wonderFollowsTile')}`}>
            <img src={wonderArt(w.wonder, 'b', 128)} width={26} height={26} alt="" />
            <span><b>{WONDER_INFO[w.wonder].name}</b> +{WONDER_PERCENT}% {t(`ui.city.yields.${WONDER_INFO[w.wonder].yield}`)}{w.amount ? <> (<b>+{w.amount}</b> <YieldIcon k={WONDER_INFO[w.wonder].yield} size={13} />)</> : null}</span>
          </Tip>
        ))}
      </div>}
      <div className="cp-economy-row">
        <details className="cp-economy" open={territory.open} onToggle={(e) => setTerritoryOpen(e.currentTarget.open)}><summary>
          <span data-testid="city-tiles">{t('ui.city.panel.tiles')}</span>{' '}
          <span className="cp-economy-borders" data-testid="city-territory">{t('ui.city.panel.workedOwned', { worked: counts.worked, owned: counts.owned })}</span>
        </summary>
          <div className="cp-territory">
            <Tip as="div" className="hint" summary={t('ui.city.growth.claimsOneMore')} content={<div className="bd"><div className="bd-note">{t('ui.city.growth.claimRuleLong', { radius: WORK_RADIUS, rule: t('ui.city.growth.tileReleaseRule') })}</div></div>}>
              {t('ui.city.growth.workedEvery', { radius: WORK_RADIUS })}{counts.owned > counts.worked ? t('ui.city.growth.claimedNotWorked', { n: counts.owned - counts.worked }) : ''}
            </Tip>
          </div>
        </details>
        {city.owner === view.me && <button className="link cp-compare" onClick={() => useGame.getState().set({ citiesOpen: true })}>{t('ui.city.panel.compareCities')} <kbd>C</kbd></button>}
      </div>
      {/* A building city has its picker far below the fold, so the tile purchase sits right under the tile count (an idle city keeps it in the picker's head). */}
      {!idleChoice && !occupiedLine && buyTile('territory')}

      {nowBlock}

      {!observerActive && <>
      {/* The production queue: its own section under "Now producing", never hidden, with visible reorder and remove controls. */}
      {city.owner === view.me && <section className="cp-block production-queue" data-testid="production-queue" aria-label={t('ui.city.panel.productionQueueAria')}>
        {/* The first item is the one in "Now producing" above, so it is not listed twice; the rows start at #2 and the up arrow on #2 swaps it in. */}
        {raceLost && queue[0]
          // The stopped city lists its whole waiting queue: nothing above is "now producing" it.
          ? <div data-testid="wonder-lost-queue"><p className="queue-empty"><span className="lbl">{t('ui.city.common.queue')}</span> {queue.map((item) => itemName(item, owner?.faction)).join(' → ')}{t('ui.city.panel.waitsChoice')}</p>
            <div className="cp-resume"><button className="btn" disabled={view.finished} onClick={() => changeQueue(queue)}>{t('ui.city.page.resume', { name: itemName(queue[0], owner?.faction) })}</button></div></div>
          : queue.length === 0
          ? <p className="queue-empty"><span className="lbl">{t('ui.city.common.queue')}</span> {t('ui.city.panel.queueEmpty')}{!occupiedLine && t('ui.city.panel.addFromBelow')}</p>
          : queue.length === 1
            ? <p className="queue-empty"><span className="lbl">{t('ui.city.common.queue')}</span> {t('ui.city.panel.nothingAfterThis')}{!occupiedLine && t('ui.city.panel.addFromBelow')}</p>
          : <>
            <div className="queue-head"><span className="lbl">{t('ui.city.panel.nextInQueue')}</span><span className="queue-count-note">{t('ui.city.panel.queueCountNote', { items: counted(queue.length - 1, t('ui.city.counted.item.one'), t('ui.city.counted.item.many'), t('ui.city.counted.item.few')) })}</span></div>
            <ol aria-label={t('ui.city.panel.productionQueueAria')} start={2}>
              {queue.map((item, i) => {
                if (i === 0) return null;
                const nthWalls = isUpgradeWalls(item) ? queue.slice(0, i + 1).filter(isUpgradeWalls).length : 0;
                const name = nthWalls ? nthWallsUpgradeName(nthWalls) : itemName(item, owner?.faction);
                const queued = d.options.find((o) => sameItem(o.item, item));
                // This row waits for earlier builds to finish: it cannot also spend their
                // active progress, even when Build now would carry that progress into it.
                const remaining = queued ? queued.cost - queued.production_banked : 0;
                // Each queued Upgrade Walls costs 80 more than the one before, and an unwalled city
                // has no option to price it: time the row from its own stack's cost.
                const wallsRate = d.building_rate ?? 0;
                const wallsLeft = nthWalls ? upgradeWallsCost((city.walls_upgrades ?? 0) + nthWalls - 1) - (nthWalls === 1 ? bankOf(item) : 0) : 0;
                const turns = nthWalls
                  ? wallsLeft <= 0 ? 1 : wallsRate > 0 ? Math.ceil(wallsLeft / wallsRate) : -1
                  : queued && carryTo(queued) > 0 && queued.turns > 0
                  ? remaining <= 0 ? 1 : queued.yields.total.production > 0 ? Math.ceil(remaining / queued.yields.total.production) : -1
                  : queued?.turns;
                const blocker = queued?.resource_blocker;
                // "Its Forge is idle (no Iron)" is about the lower building, so the item's own resource isn't what it waits for.
                const idle = !!blocker && shortReason(blocker, queued.supply_need).startsWith(t('ui.city.where.idlePrefix'));
                const waitsFor = blocker && !idle ? queued.supply_need : null;
                const note = bankOf(item) > 0 ? t('ui.city.choices.progressBanked', { stored: bankOf(item), cost: costOf(item) ?? '?' }) : null;
                const underAttack = !!d.walls_blocked && isWallsWork(item);
                const growTail = isGrow(item) ? (i < queue.length - 1 ? t('ui.city.panel.growOncePop') : t('ui.city.cards.statusKeepsGrowing')) : null;
                return <li key={`${i}-${itemKey(item)}`}>
                  <span className="queue-badge">{i + 1}</span>
                  <ItemArt item={item} faction={owner?.faction} size={18} />
                  <span className="queue-text">
                    <span className="queue-name">{name}</span>
                    <span className="queue-sub">{note && <><span className="queue-note">{note}</span><span aria-hidden="true"> · </span></>}<span className={`queue-turns${growTail || idle ? ' queue-turns-wrap' : ''}`} title={underAttack ? t('ui.city.walls.underAttackNote') : blocker ? blocker : growTail && i < queue.length - 1 ? t('ui.city.panel.growOnceThenNext') : undefined}>{underAttack ? t('ui.city.cards.waitAttacking') : waitsFor ? <>{t('ui.city.panel.needs')} <ResourceReason text={waitsFor} resource={waitsFor} /></> : idle ? lowerFirst(shortReason(blocker, queued.supply_need)) : growTail ?? (turns && turns > 0 ? turnWord(turns) : '—')}</span></span>
                  </span>
                  <button className="queue-move" aria-label={t('ui.city.page.moveUp', { name })} title={t('ui.city.panel.moveUpQueue', { name })} disabled={view.finished} onClick={() => { const next = [...queue]; const prev = next[i - 1]; const cur = next[i]; if (prev && cur) { next[i - 1] = cur; next[i] = prev; changeQueue(next); } }}><Icon name="ui-chevron-up" size={14} /></button>
                  <button className="queue-move" aria-label={t('ui.city.panel.moveDown', { name })} title={t('ui.city.panel.moveDownQueue', { name })} disabled={view.finished || i === queue.length - 1} onClick={() => { const next = [...queue]; const cur = next[i]; const after = next[i + 1]; if (cur && after) { next[i] = after; next[i + 1] = cur; changeQueue(next); } }}><Icon name="ui-chevron-down" size={14} /></button>
                  <button className="queue-remove" aria-label={t('ui.city.page.removeFromQueue', { name })} title={t('ui.city.panel.removeFromQueueTitle', { name })} disabled={view.finished} onClick={() => changeQueue(queue.filter((_, j) => i !== j))}><Icon name="ui-cross" size={12} /></button>
                </li>;
              })}
            </ol>
          </>}
      </section>}

      {razeControl}
      {occupiedLine ? <><p className="hint warn" data-testid="city-occupied">{occupiedLine}. {t('ui.city.panel.occupiedContinue')}</p></> : <>
      <div className="cp-block production-choose-block">
        {/* How Build and Queue differ is one hover away, so the choices start right under the title. */}
        <Tip as="div" className="cp-choose-title" content={autoPickReason ?? buildRule()}>{autoHeading ?? (tombStopped ? t('ui.city.panel.queueForTomb') : t('ui.city.tray.chooseBuilds', { city: city.name }))}</Tip>
        {!touch && !autoHeading && !tombStopped && <span className="cp-queue-hint" data-testid="queue-hint">{t('ui.city.panel.shiftClickQueue')}</span>}
      </div>
      {tombStopped && <p className="hint" data-testid="city-tomb-picker">{t('ui.city.panel.tombStillBuy')}</p>}
      {buyline}
      {idleChoice && buyTile('row')}
      {growOption && <><div className="cp-sub">{t('ui.city.growth.tipTitle')}</div><div className="prod-list">{renderOption(growOption)}</div></>}
      <div className="cp-sub"><span>{t('ui.city.cards.kind.unit')}</span>{idleChoice && buyTile('inline')}</div>
      <div className={`prod-list ${producing ? '' : 'choosing'}`}>
        {withUnavailable(unitLines(listOptions, owner?.faction ?? 'India'), (line) => line.main.item, listUnavailable.filter((u) => u.item.kind === 'Unit' && !isPermanentlyUnavailable(u, faction))).map((r) => r.row ? <div key={itemKey(r.row.main.item)}>
          {renderOption(r.row.main, r.row.keeps)}
          {r.row.better && renderBetter(r.row.better)}
          {r.row.older.length > 0 && <details className="unit-line"><summary>{t('ui.city.panel.alsoOlder', { names: r.row.older.map((o) => itemName(o.item, owner?.faction)).join(', ') })}</summary>{r.row.older.map((o) => renderOption(o))}</details>}
        </div> : renderUnavailable(r.unavailable))}{permanentLine(listUnavailable.filter((u) => u.item.kind === 'Unit'), listOptions.filter((o) => o.item.kind === 'Unit')) && <p className="prod-faction-rule" role="note">{permanentLine(listUnavailable.filter((u) => u.item.kind === 'Unit'), listOptions.filter((o) => o.item.kind === 'Unit'))}</p>}
      </div>
      <div className="cp-sub">{t('ui.city.cards.kind.building')}</div>
      {idleNote}
      <div className={`prod-list ${producing ? '' : 'choosing'}`}>{renderBuildingPicker(listOptions.filter((o) => o.item.kind === 'Building'), listUnavailable.filter((u) => u.item.kind === 'Building'))}</div>
      {permanentLine(listUnavailable.filter((u) => u.item.kind === 'Building'), listOptions.filter((o) => o.item.kind === 'Building')) && <p className="prod-faction-rule" role="note">{permanentLine(listUnavailable.filter((u) => u.item.kind === 'Building'), listOptions.filter((o) => o.item.kind === 'Building'))}</p>}
      {improvements}

      {owner?.faction === 'Mongols' && <section aria-label={t('ui.city.page.yamStation')}><div className="cp-sub">{t('ui.city.panel.yamHeading')}</div>{yamCard && <div className="prod-list">{renderOption(yamCard)}</div>}{!yamCard && <p className="hint">{yamRelayHint(view, city)}</p>}</section>}
      <section className="cp-great-works" aria-label={t('ui.city.cards.kind.wonder')}>
        <h3 className="cp-great-works-head">{t('ui.city.panel.worldWondersHead', { vp: GREAT_WORK_VP })}</h3>
        {ownCompletedWonder?.completed
          ? <p className="hint" data-testid="wonder-limit-used">{t('ui.city.panel.wonderLimitUsed', { building: baseItemName({ kind: 'Building', building: ownCompletedWonder.completed }, faction) })}</p>
          : availableWonderCards.length + unavailableWonderCards.length === 0
            ? <p className="hint" data-testid="wonders-all-built">{t('ui.city.panel.wondersAllBuilt')}</p>
            : <Tip as="div" className="hint" content={greatWorkRules(owner?.faction)}>{t('ui.city.panel.wondersBuiltRule', { yield: owner ? t(costYield(owner.faction) === 'Food' ? 'ui.city.yields.food' : 'ui.city.yields.production') : t('ui.city.yields.production') })}</Tip>}
        {availableWonderCards.length > 0 && <div className="prod-list">{availableWonderCards}</div>}
        {unavailableWonderCards.length > 0 && <>
          <button type="button" className="prod-unavailable-toggle" aria-expanded={unavailableWondersOpen} aria-controls={`unavailable-wonders-${city.id}`}
            onClick={() => setUnavailableWondersCity((open) => open === city.id ? null : city.id)}>
            <span>{unavailableWondersLabel}</span>
          </button>
          {unavailableWondersOpen && <div className="prod-list prod-unavailable-list" id={`unavailable-wonders-${city.id}`}>{unavailableWonderCards}</div>}
        </>}
      </section>
      {/* Projects come last, as in Civ 6: the fallback when nothing else is worth building (Sam, 2026-11-22). */}
      {d.options.some((o) => o.item.kind === 'Project' && !isGrow(o.item)) && <><div className="cp-sub">{t('ui.city.cards.kind.project')}</div><div className="prod-list">{d.options.filter((o) => o.item.kind === 'Project' && !isGrow(o.item)).map((o) => renderOption(o))}</div></>}

      </>}
      </>}

      <div className="cp-foot">
        <Tip content={t('ui.city.panel.buildingsInCity')}>
          <span className="lbl">{t('ui.city.cards.kind.building')}</span>{' '}
          {d.buildings.length ? d.buildings.map((b, i) => {
            const idle = idleBuildings.find((x) => x.building === b);
            const name = itemName({ kind: 'Building', building: b }, owner?.faction);
            return <span key={b}>{i > 0 && ', '}{name}{idle && <span className="idle-building">{t(noSupply(idle.resource) ? 'ui.city.panel.idleNo' : 'ui.city.panel.idleShortOf', { resource: idle.resource })}</span>}</span>;
          }) : <span className="muted">{t('ui.city.common.none')}</span>}
        </Tip>
      </div>
      {errs.map((m, i) => (
        <div key={i} className="order-error">
          {m}
        </div>
      ))}
    </div>
  );
}

/** A build card's yield and its More toggle share one line; the toggle stays put when the text opens below it. */
function EffectMore({ effect, children }: { effect: string; children: ReactNode }) {
  return <details className="production-more">
    {/* More floats first, so the yield wraps around it and More never sits alone on a line. */}
    <summary><span className="more-toggle"><span className="more-closed">{t('ui.city.panel.more')}</span><span className="more-open">{t('ui.city.panel.less')}</span></span><span className="prod-effect" title={effect}><Amounts text={effect} /></span></summary>
    <div className="production-more-text">{children}</div>
  </details>;
}
