import { WonderHistory } from './WonderHistory';
import { CAMPAIGN_GATHER_RADIUS, CAMPAIGN_OFFER_AT, CAMPAIGN_OFFER_TURN, CAMPAIGN_STALL_TURNS, PREPARED_PERCENT, PREPARED_TURNS } from '../campaigns';
import { STRONG_ARMY_RATIO } from './RivalsTable';
import { COALITION_LEAD } from '../rivalWin';
import { uniquePieceBare, SIEGE_USES_IRON, siegeBonusOf, unitStatsFor, KESHIG_KIND, TANK_MOVES, EARLY_TANK_MOVES, AUTONOMOUS_ARMOUR_MOVES, BUILDING_STATS, BUILDING_NAME, COAST_MOVES, UNIT_STATS, UNIT_NAME, itemKey, CLASS_BONUS_PERCENT, MOUNTED_CITY_PENALTY_PERCENT, FIRST_GROWTH, MOUNTED_MOVES, START_GOLD, CITY_UPKEEP_FREE, CITY_UPKEEP_RATE_CAP, IMPROVEMENT_INFO, FACTIONS, FACTION_INFO, factionGoalVp, factionName, RULES, TECH_NAME, buildingStatsFor, CAPTURE_RESISTANCE_TURNS, SETTLER_COST_STEP, WORK_RADIUS, TILE_GOLD_BASE, TILE_GOLD_PER_TILE, tileRingPercent, TECH_DIFFUSION_MAX, TECH_DIFFUSION_PER_EMPIRE, decadencePercent, decadenceRules, GREAT_WORKS, buildingIconName, HOPLITE_PHALANX_STRENGTH, SPECIAL_UNIT, specialUnitName, MAX_WALL_UPGRADES, ERA_NAMES, improvementName, TERRAIN_NAME, itemName } from '../data';
import { FACTION_SHEETS } from '../factionSheets';
import { OUTCOME_TURNS } from '../offerStatus';
import { comparedItems, comparisonSentence, pieceComparison } from '../pieceCompare';
import type { Faction, ProductionItem, Resource } from '../types';
import { RESOURCE_INFO, RESOURCES, STRATEGIC_SITE_VALUE, SUPPLY_PER_DEPOSIT, SUPPLY_PER_MINE, UNSUPPLIED_STRENGTH_PERCENT, isStrategic, resourceName } from '../resources';
import { FactionSeal } from '../brand/ornaments';
import { useGame } from '../store';
import { SOUND_MANIFEST } from '../feel';
import type { GuideSection } from './guideState';
import { TREATY_TERMS, allianceTerms, treatyDefinition } from '../treaties';
import { giftArrivesText } from '../deals';
import { treatyLabel } from '../diplomacy';
import { t } from '../l10n';
import { peopleCase, peopleName } from '../l10n/people';
import { useLanguage } from '../l10n/useLanguage';
import { BUY_CITY } from '../buyCity';
import { Amount, Amounts } from './Amounts';
import { HOLD_TURNS } from '../victoryHold';
import { blitzRuleLines } from '../score';
import { PROMOTION_XP } from '../promotion';
import { Icon, YieldIcon } from './bits';
import { WONDERS, WONDER_INFO, WONDER_PERCENT, wonderArt, wonderRewardText, wonderYieldWord } from '../wonders';
import { slugUrl, improvementArtSlug, buildingArtSlug } from '../unlockArt';
import type { ImprovementKind } from '../types';
import { EARLY_WAR_ENEMY_RANGE, EARLY_WAR_OWN_RANGE, EARLY_WAR_TURNS } from './advisorTips';
import { Fragment, useState } from 'react';
import { useCoarsePointer } from './useCoarsePointer';
import { CONSTANTINOPLE_WALLS_HP, CONSTANTINOPLE_WALLS_QUIET_TURNS, CONSTANTINOPLE_WALLS_RECOVERY_PERCENT, WALLS_BASE_HP, WALLS_HP_PER_LEVEL, WALLS_QUIET_TURNS, WALLS_REPAIR_PER_TURN } from '../combat';

/**
 * The World Age card numbers the rulebook states. They mirror core `objectives` (`TRIBUTE_GOLD`, `TRIBUTE_GOLD_TWO`,
 * `TRIUMPH_LEVEL`, `LEVY_TURNS`, `EMIGRATION_MIN_POPULATION`); the live price of every card comes from
 * the engine and is shown on the card itself.
 */
const AGE_CARD = {
  tribute: [320, 450, 600, 760, 920, 1080, 1240, 1400],
  tributeTwo: [1900, 2100],
  triumphLevel: 3, levyTurns: 30, emigrationPeople: 4,
} as const;

/** A row of painted unlock miniatures with their names (only the ones painted so far). */
function GuideArtRow({ label, pieces }: { label: string; pieces: { slug: string; name: string; icon?: string }[] }) {
  const shown = pieces.map((p) => ({ ...p, url: slugUrl(p.slug, 128) }));
  if (!shown.length) return null;
  return <div className="guide-unlock-art" aria-label={label}>{shown.map((p) => <figure key={p.slug}>{p.url ? <img src={p.url} alt="" width={64} height={64} /> : p.icon ? <Icon name={p.icon} size={64} /> : null}<figcaption>{p.name}</figcaption></figure>)}</div>;
}
const improvementPieces = () => (['Farm', 'Pasture', 'Quarry', 'Mine', 'FishingBoats'] as ImprovementKind[]).flatMap((k) => [
  { slug: improvementArtSlug(k), name: improvementName(k) },
  { slug: improvementArtSlug(k, true), name: improvementName(k, true) },
]);
const GREAT_WORK_PIECES = GREAT_WORKS.map((b) => ({ slug: buildingArtSlug(b), name: RULES.buildingNames[b], icon: buildingIconName(b) }));


export const GUIDE_SECTIONS: { id: GuideSection; label: string }[] = [
  { id: 'start', get label() { return t('guide.start.label'); } },
  { id: 'turns', get label() { return t('guide.turns.label'); } },
  { id: 'cities', get label() { return t('guide.cities.label'); } },
  { id: 'combat', get label() { return t('guide.combat.label'); } },
  { id: 'victory', get label() { return t('guide.victory.label'); } },
  { id: 'factions', get label() { return t('guide.factions.label'); } },
  { id: 'controls', label: 'Controls & saves' },
  { id: 'credits', label: 'Credits' },
];

/** The era table: each era, its resource and what uses it (the era's new units and its key building). */
const ERA_USERS: [number, Resource | null, string][] = [
  [0, null, 'usersAncient'],
  [1, 'Iron', 'usersClassical'],
  [2, 'Iron', 'usersMedieval'],
  [3, 'Niter', 'usersRenaissance'],
  [4, 'Coal', 'usersIndustrial'],
  [5, 'Oil', 'usersMachine'],
  [6, 'Oil', 'usersWorldWar'],
  [7, 'Oil', 'usersModern'],
  [8, 'Silicon', 'usersFuture'],
];
const unitList = (ids: readonly (keyof typeof UNIT_NAME)[]) => ids.map((id) => UNIT_NAME[id]).join(', ');

/** `phone`: read on a phone, where the game is the phone-native shell (its How to Play page passes it).
 * `native`: the iPhone app's native screens (with `phone`), read from app/public/guide/phone.json
 * (guideExport.test.tsx): their own lines where their controls differ from the web phone layout. */
export function GuideContent({ section, phone = false, native = false }: { section: GuideSection; phone?: boolean; native?: boolean }) {
  useLanguage();
  const ruleSwitches = useGame((s) => s.views?.[s.seat]?.rule_experiments);
  const decadence = decadenceRules(ruleSwitches);
  const cut = (lead: number) => decadencePercent(lead, decadence);
  const alliance = allianceTerms();
  // A touch screen reads Tap, and a key in brackets after an action is left out (it has no keyboard).
  const touch = useCoarsePointer();
  // A phone's turn bar and Research differ from a tablet's (one walking primary; a Research page by era): its own lines where they do.
  const shell = phone;
  const key = (k: string) => touch ? null : <> (<kbd>{k}</kbd>)</>;
  const tapLower = touch ? 'tap' : 'click';
  const tapLowerG = t(touch ? 'guide.tapLower' : 'guide.clickLower');
  switch (section) {
    case 'start': return <>
      <p>{t('guide.start.lead')}</p>
      <h3>{t('guide.start.chooseTitle')}</h3>
      <div className="guide-modes">
        <section><h4>{t('guide.start.soloTitle')}</h4><p>{t('guide.start.soloBody')}</p></section>
        {!native && <section><h4>{t('guide.start.hostTitle')}</h4><p>{t('guide.start.hostBody')}</p></section>}
        {!native && <section><h4>{t('guide.start.joinTitle')}</h4><p>{t('guide.start.joinBody')}</p></section>}
        {native && <section><h4>{t('guide.start.nativeMpTitle')}</h4><p>{t('guide.start.nativeMpList')}</p><p>{t('guide.start.nativeMpReady')}</p><p>{t('guide.start.nativeMpSave')}</p><p>{t('guide.start.nativeMpWatch')}</p></section>}

      </div>
      <h3>{t('guide.start.lobbyTitle')}</h3>
      <p>{t('guide.start.lobbyBody')}{native ? t('guide.start.lobbyNative') : t('guide.start.lobbyWeb')}</p>
      <p>{native ? t('guide.start.mapNative') : t('guide.start.mapWeb')}{t('guide.start.mapRest')}</p>
      <p>{t('guide.start.limit', { limit: RULES.defaultTurnLimit })}{!native && t('guide.start.oneMore')}{t('guide.start.barbarians')}{!native && t('guide.start.lobbyTarget')}{t('guide.start.hardAi')}</p>
      {!native && <div className="guide-note">{t('guide.start.waitingRoom')}</div>}
      {!native && <p>{t('guide.start.lockdown')}</p>}
    </>;
    case 'turns': return <>
      {!native && <p className="touch-only">{t('guide.turns.touchOnly')}</p>}
      <ol className="guide-steps">
        <li><h3>{t('guide.turns.capitalTitle')}</h3><p>{t('guide.turns.capitalBody')}</p></li>
        <li><h3>{t('guide.turns.destTitle')}</h3>
          {native
            ? <p>{t('guide.turns.destNative')}</p>
            : touch
            ? <p>{t('guide.turns.destTouch')}</p>
            : <p>{t('guide.turns.destMouse')}</p>}
          {native ? <p>{t('guide.turns.ordersNative')}</p> : <p>{t('guide.turns.fortify')}{key('F')}{t('guide.turns.fortifyRest')}{key('F')}{t('guide.turns.sleepRest')}{key('H')}{t('guide.turns.healRest')} {touch ? t('guide.turns.skipTouch') : t('guide.turns.skipKey')}{t('guide.turns.skipRest')} {t('guide.turns.autoFire')}{touch ? null : <> (<kbd>V</kbd>{t('guide.turns.autoFireVolley')})</>}{t('guide.turns.autoFireRest')}{key('E')}{t('guide.turns.autoExploreRest')}</p>}
          {native
            ? <p>{t('guide.turns.nextNative')}</p>
            : touch
            ? <p>{t('guide.turns.nextTouch')}</p>
            : <p>{t('guide.turns.nextMouse')}</p>}</li>
        <li><h3>{t('guide.turns.buildTitle')}</h3><p>{native ? t('guide.turns.buildNative') : <>{t('guide.turns.buildWeb')}{key('T')}{t('guide.turns.buildWebRest')}</>} {t('guide.turns.buildRest')}</p></li>
        <li><h3>{t('guide.turns.readyTitle')}</h3>{native
          ? <p>{t('guide.turns.readyNative')}</p>
          : <p>{t('guide.turns.readyWeb')} {phone ? t('guide.turns.readyPhone', { tap: tapLowerG }) : touch ? t('guide.turns.readyTouch') : t('guide.turns.readyMouse')}</p>}<p>{native ? t('guide.turns.timerNative') : t('guide.turns.timerWeb')} {t('guide.turns.timerRest')}</p></li>
        <li><h3>{t('guide.turns.readTitle')}</h3><p>{t('guide.turns.readLead')} {native ? t('guide.turns.readNative') : t('guide.turns.readWeb')}</p>{!native && <><p>{t('guide.turns.fightsLead')} {touch ? t('guide.turns.fightsTouch') : t('guide.turns.fightsMouse')} {touch ? t('guide.turns.fightsRestTouch') : t('guide.turns.fightsRestMouse')}</p><p>{t('guide.turns.losses')}</p></>}</li>
      </ol>
      <div className="guide-note">{t('guide.turns.visionNote')}</div>
      <h3>{t('guide.turns.diploTitle')}</h3>
      <ol className="guide-ladder" aria-label={t('guide.turns.ladderAria')}>
        {(['Peace', 'Alliance', 'War'] as const).map((kind) => <li key={kind}><b>{treatyLabel(kind)}</b> {treatyDefinition(kind)}</li>)}
      </ol>
      <p>{t('guide.turns.peaceBorders')}</p>
      <p><b>{t('guide.turns.dealsTitle')}</b> {t('guide.turns.dealsLead')} <b>{t('guide.turns.dealsTrade')}</b> {t('guide.turns.dealsMid')} <b>{t('guide.turns.dealsGpt')}</b>{t('guide.turns.dealsAnd')}<b>{t('guide.turns.dealsLease')}</b>{t('guide.turns.dealsRest')}</p>
      {native ? <p>{t('guide.turns.dealNativeLead')} <b>{t('guide.turns.makeDeal')}</b>{t('guide.turns.dealNativeMid')} <b>{t('guide.turns.whatTake')}</b> {t('guide.turns.dealNativePrice')} <b>{t('guide.turns.offerDeal')}</b> {t('guide.turns.dealNativeRest')}</p> : <p><b>{t('guide.turns.makeDeal')}</b> {t('guide.turns.dealWebLead')} <b>{t('guide.turns.whatTake')}</b> {t('guide.turns.dealWebPrice')} <b>{t('guide.turns.quickDeals')}</b> {touch ? t('guide.turns.dealWebQuickTouch') : t('guide.turns.dealWebQuickMouse')} <b>{t('guide.turns.sell')}</b> {t('guide.turns.and')} <b>{t('guide.turns.buy')}</b> {touch ? t('guide.turns.dealWebTabsTouch') : t('guide.turns.dealWebTabsMouse')}</p>}
      <p>{t('guide.turns.giftLead')} {native ? t('guide.turns.giftNative') : t('guide.turns.giftWeb')} {t('guide.turns.giftRest')} {giftArrivesText()}</p>
      <p><b>{t('guide.turns.callsTitle')}</b> {t('guide.turns.callsBody')}</p>
      <p>{t('guide.turns.queueDiplo')}{!native && t('guide.turns.queueDiploWeb', { n: OUTCOME_TURNS })}</p>
      <p><b>{t('guide.turns.openBordersTitle')}</b> {t('guide.turns.openBordersBody')}</p>
      <p>{t('guide.turns.surpriseLead')}{native && t('guide.turns.surpriseNative')} {t('guide.turns.truce', { n: TREATY_TERMS.guaranteeTurns })} {native ? t('guide.turns.giftTeamNative') : t('guide.turns.giftTeamWeb')} {t('guide.turns.giftTeamRest')}{native && t('guide.turns.goldAge')} {t('guide.turns.allianceScores')}</p>
      {shell && !native && <p data-testid="guide-peace-tap">{touch ? t('guide.turns.peaceTapTouch') : t('guide.turns.peaceTapMouse')}</p>}
      <p>{t('guide.turns.teamsStart')}</p>
      <p>{t('guide.turns.allianceSight', { gold: alliance.upkeep })}{!native && t('guide.turns.allianceBreakdown')}</p>
      <p>{t('guide.turns.allianceWaiver')}{native ? '' : t('guide.turns.allianceWaiverWeb')}</p>
      <p>{t('guide.turns.mustMeet')}</p>
      <p>{t('guide.turns.protected', { turns: alliance.protectedTurns, gold: alliance.breachCost })} {t('guide.turns.betray', { n: alliance.betrayalTurns })}{native ? t('guide.turns.betrayNative') : t('guide.turns.betrayWeb')}</p>
      <p><b>{t('guide.turns.alliesTitle')}</b> {t('guide.turns.alliesBody')}</p>
      <p>{t('guide.turns.signAtWar')}</p>
      {native ? <p>{t('guide.turns.peaceOfferNative')}</p> : <p>{t('guide.turns.peaceOfferWeb')}</p>}
      {native
        ? null
        : touch
        ? <p>{t('guide.turns.pingTouch')}</p>
        : <p>{t('guide.turns.pingMouse')}</p>}
      <p>{t('guide.turns.diploCost')}</p>
      {!native && <p>{t('guide.turns.relations')}</p>}
      <h3>{t('guide.turns.from4xTitle')}</h3>
      <p>{t('guide.turns.from4xBody')}</p>
      <h3>{t('guide.turns.barbTitle')}</h3>
      <p>{t('guide.turns.barbCamps', { n: RULES.firstCampTurn })}</p>
      <p>{t('guide.turns.barbGuns')}</p>
      <ul>
        <li><b>{t('guide.turns.stopTitle')}</b> {t('guide.turns.stopBody')}</li>
        <li><b>{t('guide.turns.raidersTitle')}</b> {t('guide.turns.raidersBody')}</li>
        <li><b>{t('guide.turns.wallsTitle')}</b> {t('guide.turns.wallsLead')} <Amount n={RULES.barbarians.lootGoldPerPop} unit="Gold" /> {t('guide.turns.wallsAfter', { n: RULES.barbarians.lootRespite })}</li>
        <li><b>{t('guide.turns.campsGoldTitle')}</b> {t('guide.turns.campsGoldBody', { n: RULES.barbarians.armyCap })}</li>
        <li><b>{t('guide.turns.woundedTitle')}</b> {t('guide.turns.woundedBody', { n: RULES.barbarians.retreatHp })}</li>
        <li><b>{t('guide.turns.clearTitle')}</b> {t('guide.turns.clearLead')} <Amount n={RULES.campClearGold} unit="Gold" /> {t('guide.turns.clearMid')} <Amount n={RULES.campClearGold} unit="Food" /> {t('guide.turns.clearAfter')}</li>
        <li><b>{t('guide.turns.celtsTitle')}</b> {t('guide.turns.celtsBody')}</li>
      </ul>
      <p>{t('guide.turns.barbOff')}</p>
    </>;
    case 'cities': return <>
      <h3>{t('guide.cities.razeTitle')}</h3>
      <p>{native ? t('guide.cities.razeNative') : t('guide.cities.razeWeb')}</p>
      <h3>{t('guide.cities.growthTitle')}</h3>
      <p>{t('guide.cities.growthLead', { radius: WORK_RADIUS })}{!native && t('guide.cities.growthLeadWeb')} {t('guide.cities.growthLeadEnd')}</p>
      {native
        ? <p>{t('guide.cities.growthNative')}</p>
        : <p>{t('guide.cities.growthWeb', { radius: WORK_RADIUS })}</p>}
      {native
        ? <p>{t('guide.cities.prodNative', { upgrades: MAX_WALL_UPGRADES })}</p>
        : <p>{t('guide.cities.prodWeb', { upgrades: MAX_WALL_UPGRADES })} {touch ? t('guide.cities.stripesTouch') : t('guide.cities.stripesMouse')} {t('guide.cities.prodWebRest')}</p>}
      <p>{t('guide.cities.prodFloor', { workshop: BUILDING_STATS.Workshop.yields.production, forge: BUILDING_STATS.Forge.yields.production, factory: BUILDING_STATS.Factory.yields.production, foundry: buildingStatsFor('Germany', 'Forge').yields.production })}</p>
      <h3>{t('guide.cities.mapKeyTitle')}</h3>
      <dl className="guide-definitions guide-map-key" aria-label={t('guide.cities.mapKeyAria')}>
        {!native && <div><dt><span className="guide-map-mark claimed-only" aria-hidden="true" /> {t('guide.cities.stripesDt')}</dt><dd>{t('guide.cities.stripesDd', { radius: WORK_RADIUS })}</dd></div>}
        {!native && <div><dt><span className="guide-map-mark dashed-border" aria-hidden="true" /> {t('guide.cities.dashedDt')}</dt><dd>{t('guide.cities.dashedDd')}</dd></div>}
        {native
          ? <><div><dt><span className="guide-map-mark siege-ring" aria-hidden="true" /> {t('guide.cities.redRingDt')}</dt><dd>{t('guide.cities.redRingNative')}</dd></div><div><dt><span className="guide-map-mark approach-ring" aria-hidden="true" /> {t('guide.cities.amberDashDt')}</dt><dd>{t('guide.cities.amberDashNative')}</dd></div></>
          : <><div><dt><span className="guide-map-mark siege-ring" aria-hidden="true" /> {t('guide.cities.redRingDt')}</dt><dd>{t('guide.cities.redRingWeb')}</dd></div><div><dt><span className="guide-map-mark approach-ring" aria-hidden="true" /> {t('guide.cities.amberDt')}</dt><dd>{t(phone ? 'guide.cities.amberPhone' : 'guide.cities.amberDesk')}</dd></div></>}
        <div><dt><span className="guide-map-mark landmark-tile" aria-hidden="true">◆</span> {t('guide.cities.landmarkDt')}</dt><dd>{t('guide.cities.landmarkDd')}</dd></div>
      </dl>
      <p>{t('guide.cities.projects', { gold: RULES.projectGoldPercent, science: RULES.projectSciencePercent, food: RULES.projectFoodPercent, deGold: RULES.germanyProjectGoldPercent, deScience: RULES.germanyProjectSciencePercent })}</p>
      <p>{t('guide.cities.egyptGrow')}</p>
      <p>{t('guide.cities.automate')}</p>
      <p>{t('guide.cities.automateQueue')}</p>
      <p>{t('guide.cities.banked')}{!native && t('guide.cities.bankedWeb')} {t('guide.cities.bankedRest')}</p>
      {native ? <p>{t('guide.cities.queueNative')}</p> : <p>{touch ? t('guide.cities.queueTouch') : t('guide.cities.queueMouse')}</p>}
      <p>{t('guide.cities.lockedLead')} {native ? t('guide.cities.lockedNative') : touch ? t('guide.cities.lockedTouch') : t('guide.cities.lockedMouse')}</p>
      <p>{t('guide.cities.settlers', { cost: UNIT_STATS.Settler.cost, step: SETTLER_COST_STEP, growth: FIRST_GROWTH })}</p>
      <p>{t('guide.cities.buyItems')} {native ? t('guide.cities.buyItemsNative') : t('guide.cities.buyItemsWeb')} {t('guide.cities.buyItemsRest')}</p>
      {ruleSwitches?.no_purchase_under_threat && <p><b>{t('guide.cities.noBuyThreatTitle')}</b> {t('guide.cities.noBuyThreat')}</p>}
      <p>{t('guide.cities.upkeepArmy', { gold: START_GOLD, n: RULES.swissTollPopulation, interest: RULES.swissInterestThreshold })}</p>
      <p><b>{t('guide.cities.cityUpkeepTitle')}</b> {t('guide.cities.cityUpkeep', { free: CITY_UPKEEP_FREE, cap: CITY_UPKEEP_RATE_CAP, capAt: CITY_UPKEEP_FREE + CITY_UPKEEP_RATE_CAP, n1: CITY_UPKEEP_FREE + 1, n2: CITY_UPKEEP_FREE + 2, n2all: 2 * (CITY_UPKEEP_FREE + 2), capAll: CITY_UPKEEP_RATE_CAP * (CITY_UPKEEP_FREE + CITY_UPKEEP_RATE_CAP) })}{!native && t('guide.cities.cityUpkeepWeb')}{t('guide.cities.cityUpkeepEnd')}</p>
      <h3>{t('guide.cities.bordersTitle')}</h3>
      <p>{t('guide.cities.borders', { radius: WORK_RADIUS })}</p>
      <p>{t('guide.cities.buyTileLead')} {native ? t('guide.cities.buyTileNative') : phone ? (touch ? t('guide.cities.buyTilePhoneTouch') : t('guide.cities.buyTilePhoneMouse')) : (touch ? t('guide.cities.buyTileTouch') : t('guide.cities.buyTileMouse'))} {t('guide.cities.buyTileRest', { radius: WORK_RADIUS })}</p>
      <p>{t('guide.cities.tileCost', { base: TILE_GOLD_BASE, per: TILE_GOLD_PER_TILE, ring2: tileRingPercent(2), ring3: tileRingPercent(3) })}</p>
      <p>{t('guide.cities.tileRace')}{native ? t('guide.cities.tileRaceNative') : t('guide.cities.tileRaceWeb')}</p>
      <p>{t('ui.city.growth.tileReleaseRule')} {t('guide.cities.releaseRest')}</p>
      <h3>{t('guide.cities.buyCityTitle')}</h3>
      <p>{t('guide.cities.buyCityLead')} {native ? t('guide.cities.buyCityNative') : touch ? t('guide.cities.buyCityTouch') : t('guide.cities.buyCityMouse')} {t('guide.cities.buyCityRest')}</p>
      <p>{t('guide.cities.buyCityPrice', { base: BUY_CITY.base, pop: BUY_CITY.perPopulation, buildings: BUY_CITY.buildingPercent, walls: BUY_CITY.wallsPercent, guard: BUY_CITY.guardPercent, prior: BUY_CITY.priorPurchasePercent })} {native ? t('guide.cities.buyCityPriceNative') : touch ? t('guide.cities.buyCityPriceTouch') : t('guide.cities.buyCityPriceMouse')}</p>
      <p>{t('guide.cities.buyCityDone')}</p>
      <p><b>{t('guide.cities.fallTitle')}</b> {t('guide.cities.fall')}{!native && t('guide.cities.fallWeb')}</p>
      <h3>{t('guide.cities.resourcesTitle')}</h3>
      <div className="guide-resource-art" aria-label={t('guide.cities.resourcesAria')}>{RESOURCES.map((resource) => <span key={resource}><Icon name={`resource-${resource.toLowerCase()}`} size={28} label={resourceName(resource)} />{resourceName(resource)}{isStrategic(resource) && <small>{t('guide.cities.strategic')}</small>}</span>)}</div>
      <p>{t('guide.cities.bonusRes', { wheat: RESOURCE_INFO.Wheat.bonus.food, stone: RESOURCE_INFO.Stone.bonus.production, copper: RESOURCE_INFO.Copper.bonus.gold, fish: RESOURCE_INFO.Fish.bonus.food })}</p>
      <p>{t('guide.cities.eraRes')}</p>
      <table className="guide-era-table">
        <thead><tr><th>{t('guide.cities.eraCol')}</th><th>{t('guide.cities.resCol')}</th><th>{t('guide.cities.usesCol')}</th><th>{t('guide.cities.revealCol')}</th></tr></thead>
        <tbody>{ERA_USERS.map(([era, resource, users], i) => <tr key={era}>
          <td>{ERA_NAMES[era]}</td>
          <td className="guide-resource-cell">{resource ? <span className="guide-resource-label"><Icon name={`resource-${resource.toLowerCase()}`} size={20} /> <b>{resourceName(resource)}</b></span> : t('guide.cities.none')}</td>
          <td>{t(`guide.cities.${users}`)}</td>
          <td>{resource ? TECH_NAME[RESOURCE_INFO[resource].revealedBy!] : native ? '' : '—'}{i === 2 && t('guide.cities.ironContinues')}</td>
        </tr>)}</tbody>
      </table>
      <p>{t('guide.cities.freeTurn1')}</p>
      <p>{t('guide.cities.supply', { per: SUPPLY_PER_DEPOSIT, improved: SUPPLY_PER_DEPOSIT + SUPPLY_PER_MINE, mine: improvementName('Mine'), salt: improvementName('SaltpetreWorks'), oil: improvementName('OilWell'), quartz: improvementName('QuartzMine'), de: 2 * SUPPLY_PER_DEPOSIT, deImp: 2 * (SUPPLY_PER_DEPOSIT + SUPPLY_PER_MINE) })}</p>
      <p>{t('guide.cities.supplyUse')}</p>
      <p>{t('guide.cities.supplyIdle', { weak: UNSUPPLIED_STRENGTH_PERCENT })}</p>
      {native ? <p>{t('guide.cities.supplyNative')}</p> : <><p>{t('guide.cities.supplyWeb')}</p>
      <p>{touch ? t('guide.cities.supplyChipTouch') : t('guide.cities.supplyChipMouse')}</p></>}
      <p>{t('guide.cities.starts')}</p>
      <p>{t('guide.cities.deposits')} {!native && t('guide.cities.depositsWeb')} {native ? t('guide.cities.depositsNative', { value: STRATEGIC_SITE_VALUE, radius: WORK_RADIUS }) : t('guide.cities.depositsLens', { value: STRATEGIC_SITE_VALUE, radius: WORK_RADIUS })}</p>
      <h3>{t('guide.cities.improveTitle')}</h3>
      <GuideArtRow label={t('guide.cities.improveArt')} pieces={improvementPieces()} />
      <p>{t('guide.cities.improveLead')} <b>{t('guide.cities.improvement')}</b> {t('guide.cities.improveLeadRest', { radius: WORK_RADIUS, example: native ? t('guide.cities.improveExNative') : t('guide.cities.improveExWeb'), farm: improvementName('Farm'), pasture: improvementName('Pasture'), quarry: improvementName('Quarry'), boats: improvementName('FishingBoats'), mine: improvementName('Mine'), salt: improvementName('SaltpetreWorks'), oil: improvementName('OilWell'), quartz: improvementName('QuartzMine'), min: IMPROVEMENT_INFO.Farm.cost, max: IMPROVEMENT_INFO.Mine.cost })}</p>
      <p>{t('guide.cities.terrainImp')} {native ? t('guide.cities.terrainImpNative') : phone ? t('guide.cities.terrainImpPhone') : touch ? t('guide.cities.terrainImpTouch') : t('guide.cities.terrainImpMouse')} {!native && (touch ? t('guide.cities.terrainPickTouch') : t('guide.cities.terrainPickMouse'))} {t('guide.cities.terrainImpRest')}</p>
      <p>{t('guide.cities.impUpgrade', { copper: RULES.improvements.forResource.Copper.upgradeYields.gold, iron: RULES.improvements.forResource.Iron.upgradeYields.production, coal: RULES.improvements.forResource.Coal.upgradeYields.production })}</p>
      <p><b>{t('guide.cities.pillageTitle')}</b> {t('guide.cities.pillageLead')} <b>{t('guide.cities.pillage')}</b>{key('Shift+P')}{t('guide.cities.pillageRest')}</p>
      <h3>{t('guide.cities.researchTitle')}</h3>
      <p>{t('guide.cities.researchLead')}</p>
      <h3>{t('guide.cities.erasTitle')}</h3>
      <p>{t('guide.cities.erasLead')} {native ? t('guide.cities.erasEnterNative') : t('guide.cities.erasEnterWeb')} {native ? t('guide.cities.researchNative') : shell ? (touch ? t('guide.cities.researchShellTouch') : t('guide.cities.researchShellMouse')) : (touch ? t('guide.cities.researchTreeTouch') : t('guide.cities.researchTreeMouse'))} {!native && (touch ? t('guide.cities.researchWaitTouch') : t('guide.cities.researchWaitMouse'))}</p>
      {native || shell
        ? <p>{t('guide.cities.queueSpan')}{native && t('guide.cities.queueRemoveNative')} {native ? t('guide.cities.queueDoneNative') : touch ? t('guide.cities.queueDoneTouch') : t('guide.cities.queueDoneMouse')} {t('guide.cities.queueFollows')}</p>
        : touch
        ? <p>{t('guide.cities.queueTouchTech')}</p>
        : <p>{t('guide.cities.queueMouseTech')}</p>}
      <p>{t('guide.cities.researchGoal')}</p>
      <p>{t('guide.cities.diffusion', { per: TECH_DIFFUSION_PER_EMPIRE, max: TECH_DIFFUSION_MAX })}{native ? t('guide.cities.diffusionNative') : t('guide.cities.diffusionWeb')}{t('guide.cities.diffusionRest')}{!native && t('guide.cities.diffusionQueue')}</p>
      <dl className="guide-definitions">
        <div><dt>{ERA_NAMES[0]}</dt><dd><Amounts text={t('guide.cities.eraAncient', { library: BUILDING_NAME.Library })} /></dd></div>
        <div><dt>{ERA_NAMES[1]}</dt><dd>{t('guide.cities.eraClassical')}</dd></div>
        <div><dt>{ERA_NAMES[2]}</dt><dd>{t('guide.cities.eraMedieval', { agoge: BUILDING_NAME.Agoge })}</dd></div>
        <div><dt>{ERA_NAMES[3]}</dt><dd>{t('guide.cities.eraRenaissance')}</dd></div>
        <div><dt>{t('guide.cities.eraLateTitle')}</dt><dd>{t('guide.cities.eraLate', { rail: RULES.railwayMoves, mech: RULES.mechanisedInfantryMoves, rocket: RULES.rocketArtilleryRange })}</dd></div>
      </dl>
      <p>{t('guide.cities.storedScience', { per: RULES.techDiffusionPerEmpire, max: RULES.techDiffusionMax })}</p>
      <p>{native ? t('guide.cities.convertNative') : t('guide.cities.convertWeb')}</p>
      <h3>{t('guide.cities.wondersTitle')}</h3>
      <p>{t('guide.cities.wondersLead', { n: WONDER_PERCENT })}</p>
      <p>{t('guide.cities.wondersFind')}{!native && <> {touch ? t('guide.cities.wondersTap') : t('guide.cities.wondersHover')}</>} {t('guide.cities.wondersLens')}</p>
      <dl className="guide-definitions" aria-label={t('guide.cities.wondersAria')}>
        {WONDERS.map((w) => {
          const terrain = WONDER_INFO[w].terrain[0];
          return (
          <div key={w}>
            <dt><img src={wonderArt(w, 'b', 128)} width={26} height={26} alt="" /> {WONDER_INFO[w].name}</dt>
            <dd><div>{t('guide.cities.wonderBonus', { n: WONDER_PERCENT, yield: wonderYieldWord(w) })}<YieldIcon k={WONDER_INFO[w].yield} size={13} /> {t('guide.cities.wonderToCity')}</div><div>{t('guide.cities.wonderReward')} <Amounts text={wonderRewardText(w)} /></div><div className="muted">{t('guide.cities.foundOn', { where: terrain === 'Coast' ? t('guide.cities.theCoast') : terrain ? TERRAIN_NAME[terrain] : '' })}</div></dd>
          </div>
          );
        })}
      </dl>
    </>;
    case 'combat': return <>
      <h3>{t('guide.combat.fightTitle')}</h3>
      <p>{t('guide.combat.melee')}</p>
      {native ? <p>{t('guide.combat.rangedNative')}</p> : <p>{t('guide.combat.rangedLead')} {touch ? t('guide.combat.rangedTouch') : <>{t('guide.combat.rangedMouseLead')} (<kbd>R</kbd>){t('guide.combat.rangedMouseRest')}</>} {t('guide.combat.rangedRest')} {touch ? t('guide.combat.rangedQueueTouch') : t('guide.combat.rangedQueueMouse')}</p>}
      {native && <p>{t('guide.combat.forecastNative')}</p>}
      {native && <p>{t('guide.combat.tagsNative')}</p>}
      {native && <p>{t('guide.combat.onlineNative')}</p>}
      {shell && !native && <p data-testid="guide-target-tags">{t('guide.combat.tagsLead')} {touch ? t('guide.combat.tagsTouch') : t('guide.combat.tagsMouse')}</p>}
      <p>{t('guide.combat.keshigLead')} {touch ? t('guide.combat.keshigChargeTouch') : t('guide.combat.keshigChargeMouse')} {native ? t('guide.combat.keshigShootNative') : touch ? t('guide.combat.keshigShootTouch') : <>{t('guide.combat.keshigShootMouseLead')} <kbd>R</kbd> {t('guide.combat.keshigShootMouseRest')}</>} {RULES.keshig.range === 1 ? t('guide.combat.keshigNext') : t('guide.combat.keshigRange', { range: RULES.keshig.range })}{t('guide.combat.keshigShot', { ranged: unitStatsFor('Mongols', KESHIG_KIND).ranged })}{!native && t('guide.combat.keshigForecast')} {t('guide.combat.keshigRest', { upgrade: UNIT_NAME[UNIT_STATS.Cataphract.upgradesTo!] })}</p>
      <h3>{t('guide.combat.specialTitle')}</h3>
      <p>{t('guide.combat.specialLead')}{native ? t('guide.combat.specialNative') : t('guide.combat.specialWeb')}</p>
      <ul data-testid="guide-special-units">
        {FACTIONS.map((f) => <li key={f}><b>{specialUnitName(f)}</b> ({factionName(f)}) {t('guide.combat.replaces', { unit: UNIT_NAME[SPECIAL_UNIT[f]] })} {t(`guide.combat.edge${f}`)}.{f === 'Egypt' ? ` ${t('guide.combat.noteEgypt')}` : ''}</li>)}
      </ul>
      <h3>{t('guide.combat.classesTitle')}</h3>
      <p>{t('guide.combat.classesLead')}</p>
      <ul>
        <li><b>{t('guide.combat.meleeLine')}</b> {t('guide.combat.meleeList', { list: unitList(['Spearman', 'Phalangite', 'Pikeman', 'Musketman', 'Rifleman', 'TrenchInfantry', 'Infantry', 'MechanisedInfantry', 'HunterKiller']) })}</li>
        <li><b>{t('guide.combat.mounted')}</b> {t('guide.combat.mountedList', { list: unitList(['Horseman', 'Cataphract', 'Knight', 'Cuirassier', 'Cavalry', 'EarlyTank', 'Tank', 'MainBattleTank', 'AutonomousArmour']), moves: MOUNTED_MOVES, early: UNIT_NAME.EarlyTank, earlyMoves: EARLY_TANK_MOVES, tank: UNIT_NAME.Tank, mbt: UNIT_NAME.MainBattleTank, tankMoves: TANK_MOVES, armour: UNIT_NAME.AutonomousArmour, armourMoves: AUTONOMOUS_ARMOUR_MOVES })}</li>
        <li><b>{t('guide.combat.ranged')}</b> {t('guide.combat.rangedList', { list: unitList(['Archer', 'CompositeArcher', 'Crossbowman', 'Arquebusier', 'FieldCannon', 'Howitzer', 'Artillery', 'RocketArtillery', 'CombatDrone']) })}</li>
      </ul>
      <p>{t('guide.combat.eraCurve', { n: RULES.eraCurve.stepPercent[0] })}</p>
      <p>{t('guide.combat.matchup', { era: ERA_NAMES[RULES.triangleEndsAtEraTier], bonus: CLASS_BONUS_PERCENT, horse: MOUNTED_CITY_PENALTY_PERCENT })}{!native && t('guide.combat.matchupWeb')} {t('guide.combat.matchupRest', { horse: MOUNTED_CITY_PENALTY_PERCENT })}{native ? '' : t('guide.combat.matchupLine')}{t('guide.combat.matchupEnd')}</p>
      <p>{t('guide.combat.noBonus', { era: ERA_NAMES[RULES.triangleEndsAtEraTier] })}</p>
      <p><b>{t('guide.combat.outriderTitle')}</b> {t('guide.combat.outrider')}</p>
      <p><b>{t('guide.combat.harryTitle')}</b> {t('guide.combat.harry')}</p>
      <p><b>{t('guide.combat.escortsTitle')}</b> {t('guide.combat.escorts')}</p>
      <p>{t('guide.combat.miniatures')}</p>
      {native ? null : <p>{t('guide.combat.chips')}</p>}
      <p>{t('guide.combat.mix')}</p>
      <p>{t('guide.combat.upgradeLead')} {native ? t('guide.combat.upgradeNative') : t('guide.combat.upgradeWeb')}</p>
      <h3>{t('guide.combat.airTitle')}</h3>
      <p>{t('guide.combat.airLead', { weak: UNSUPPLIED_STRENGTH_PERCENT, cap: RULES.airBaseCap })} {native ? t('guide.combat.airNative') : t('guide.combat.airWeb')} {t('guide.combat.airRest')} {native ? t('guide.combat.airMoveNative') : t('guide.combat.airMoveWeb')} {t('guide.combat.airLost')} {!native && t('guide.combat.airWeb2')}{!native && t('guide.combat.airCard')}</p>
      {native ? <p><b>{t('guide.combat.healTitle')}</b> {t('guide.combat.healNative')}</p> : <p><b>{t('guide.combat.healTitle')}</b> {t('guide.combat.healWeb')}{key('H')}{t('guide.combat.healWebRest')}</p>}
      <p><b>{t('guide.combat.disbandTitle')}</b> {native ? t('guide.combat.disbandNative') : t('guide.combat.disbandWeb')} {t('guide.combat.disbandRest')} {native ? t('guide.combat.disbandMove') : t('guide.combat.disbandRebase')} {t('guide.combat.disbandSupply')}</p>
      <p><b>{t('guide.combat.biplaneTitle')}</b> {t('guide.combat.biplane', { sight: RULES.aircraftSight, range: RULES.biplaneStrikeRange, dmg: RULES.biplaneCityDamagePercent })}</p>
      {native ? <p><b>{t('guide.combat.bomberTitle')}</b> {t('guide.combat.bomberNative', { range: RULES.bomberRange, siege: siegeBonusOf('Bomber') })}</p> : <p><b>{t('guide.combat.bomberTitle')}</b> {t('guide.combat.bomberLead', { range: RULES.bomberRange, siege: siegeBonusOf('Bomber') })} {touch ? t('guide.combat.bomberQueueTouch') : t('guide.combat.bomberQueueMouse')} {t('guide.combat.bomberRest')}</p>}
      {native ? <p><b>{t('guide.combat.fighterTitle')}</b> {t('guide.combat.fighterLead', { rule: t('guide.combat.intercept', { range: RULES.unitStats.Fighter.range }) })} {t('guide.combat.fighterNative', { range: RULES.fighterStrikeRange })}</p> : <p><b>{t('guide.combat.fighterTitle')}</b> {t('guide.combat.fighterLead', { rule: t('guide.combat.intercept', { range: RULES.unitStats.Fighter.range }) })} {t('guide.combat.stayGuard')}{key('F')}{t('guide.combat.fighterWeb', { range: RULES.fighterStrikeRange })}</p>}
      <p><b>{t('guide.combat.jetsTitle')}</b> {t('guide.combat.jets', { fighter: RULES.jetFighterStrikeRange, bomber: RULES.jetBomberRange, siege: siegeBonusOf('JetBomber') })}</p>
      <p><b>{t('guide.combat.adTitle')}</b> {t('guide.combat.airDefence')}</p>
      <p>{t('guide.combat.stealth', { range: RULES.unitStats.StealthFighter.range, siege: siegeBonusOf('StealthBomber') })}{!native && t('guide.combat.stealthWeb')}</p>
      {native && <p><b>{t('guide.combat.scoutTitle')}</b> {t('guide.combat.scoutNative', { sight: RULES.aircraftSight, recon: RULES.reconRadius })}</p>}
      {!native && <p><b>{t('guide.combat.reconTitle')}</b> {t('guide.combat.reconLead', { sight: RULES.aircraftSight, recon: RULES.reconRadius })} {touch ? t('guide.combat.reconTouch') : t('guide.combat.reconMouse')} {t('guide.combat.reconRest', { recon: RULES.reconRadius })}</p>}
      <h3>{t('guide.combat.sightTitle')}</h3>
      <p>{t('guide.combat.sight', { air: RULES.aircraftSight })} {t('guide.combat.artillery')} {t('guide.combat.sightRest')} {native ? t('guide.combat.sightNative') : t('guide.combat.sightWeb')}</p>
      <h3>{t('guide.combat.roadsTitle')}</h3>
      <p>{t('guide.combat.roads', { rail: RULES.railwayMoves })}</p>
      <p>{t('guide.combat.roadsBuild', { cost: BUILDING_STATS.Roadworks.cost, tambos: RULES.tambosCost, range: RULES.tambosRange, rail: RULES.railwaysTambosRange, heal: RULES.tambosHealBonus })}</p>
      <h3>{t('guide.combat.riversTitle')}</h3>
      <p>{t('guide.combat.rivers')}</p>
      <h3>{t('guide.combat.coastTitle')}</h3>
      <p>{t('guide.combat.coast', { moves: COAST_MOVES })}</p>
      <h3>{t('guide.combat.celtsTitle')}</h3>
      <p><b>{t('guide.combat.celtsBarbTitle')}</b> {t('guide.combat.celtsBarb')}{native ? t('guide.combat.celtsWakeNative') : t('guide.combat.celtsWakeWeb')} {native ? t('guide.combat.celtsShotNative') : t('guide.combat.celtsShotWeb')} {t('guide.combat.celtsBarbRest')}</p>
      <p><b>{t('guide.combat.feedTitle')}</b> {t('guide.combat.feed', { gold: RULES.celtsWarbandFeedGold, radius: RULES.celtsWarbandFeedRadius })}{!native && t('guide.combat.feedWeb')}</p>
      <p>{t('guide.combat.sack', { gold: RULES.celtsSackGoldPerPopulation })}</p>
      <p>{t('guide.combat.warbandLead')} <b>{t('guide.combat.warbandGoal')}</b> {t('guide.combat.warbandRest')}</p>
      {native ? <><p>{t('guide.combat.forecastStripNative')}</p>
      <p>{t('guide.combat.forecastMatchNative')}</p></> : <>
      <p>{t('guide.combat.forecastWeb')}</p>
      <p>{t('guide.combat.forecastMatchWeb')}</p>
      <p>{t('guide.combat.forecastWinner')}</p></>}
      <h3>{t('guide.combat.vetsTitle')}</h3>
      <p>{t('guide.combat.vets', { first: PROMOTION_XP[0], xp: PROMOTION_XP.join(', '), max: RULES.promotion.maxLevel, heal: RULES.promotion.healHp, str: RULES.promotion.strengthPercent })}{native ? t('guide.combat.vetsNative') : t('guide.combat.vetsWeb')} {native ? t('guide.combat.vetsRecordNative', { sparta: RULES.promotion.spartaXpPercent - 100, spartaMax: RULES.promotion.spartaMaxLevel }) : t('guide.combat.vetsRecordWeb', { sparta: RULES.promotion.spartaXpPercent - 100, spartaMax: RULES.promotion.spartaMaxLevel })}</p>
      <p>{t('guide.combat.xp', { melee: RULES.promotion.meleeXp, ranged: RULES.promotion.rangedXp, init: RULES.promotion.initiatorXp, cap: RULES.promotion.unitFightCap, city: RULES.promotion.cityAttackXp, fallen: RULES.promotion.cityDefeatedXp })} {native ? t('guide.combat.xpNative') : t('guide.combat.xpWeb')}</p>
      <p data-testid="guide-air-promotions"><b>{t('guide.combat.airPromoTitle')}</b> {t('guide.combat.airPromo')} {native ? t('guide.combat.airPromoNative') : t('guide.combat.airPromoWeb')} {t('guide.combat.airPromoRest')}</p>
      <p>{t('guide.combat.sparta', { phalanx: HOPLITE_PHALANX_STRENGTH })}</p>
      <h3>{t('guide.combat.takeTitle')}</h3>
      <p>{t('guide.combat.cityFire')}</p>
      <h3>{t('guide.combat.wallsTitle')}</h3>
      <p>{t('guide.combat.wallsLead', { i: WALLS_BASE_HP, v: WALLS_BASE_HP + 4 * WALLS_HP_PER_LEVEL, ix: WALLS_BASE_HP + 8 * WALLS_HP_PER_LEVEL })}</p>
      <p>{t('guide.combat.upgradeWalls')}{!native && t('guide.combat.upgradeWallsWeb')}</p>
      <p>{t('guide.combat.wallsHit', { dmg: RULES.walls.damagePercent === 50 ? t('guide.combat.halfDamage') : t('guide.combat.pctDamage', { n: RULES.walls.damagePercent }) })}</p>
      <p>{t('guide.combat.wallsRepair', { hp: WALLS_REPAIR_PER_TURN, quiet: WALLS_QUIET_TURNS })}</p>
      <p>{t('guide.combat.siegeLead')}{SIEGE_USES_IRON ? t('guide.combat.siegeIron') : ''} {t('guide.combat.siegeRule')}</p>
      <p>{t('guide.combat.siegeWalls', { n: RULES.walls.siegePartialPercent })}</p>
      <p>{t('guide.combat.guns')}</p>
      <p>{!native && t('guide.combat.siegeGear')} {t('guide.combat.siegeEquip')}</p>
      <p>{t('guide.combat.noWalls')}{native ? t('guide.combat.noWallsNative') : t('guide.combat.noWallsWeb')} {t('guide.combat.noWallsRest')}</p>
      <p>{t('guide.combat.mongols')}</p>
      <p>{t('guide.combat.counter')}</p>
      <p>{t('guide.combat.cityStrength')}{!native && t('guide.combat.cityStrengthWeb')} {t('guide.combat.cityStrengthRest')}</p>
      <p>{t('guide.combat.teammates')}</p>
      <p data-testid="guide-support"><b>{t('guide.combat.supportTitle')}</b> {t('guide.combat.support')}</p>
      <p>{t('guide.combat.fallen')}</p>
      <p data-testid="guide-bombard"><b>{t('guide.combat.bombardTitle')}</b> {t('guide.combat.bombard')}{!native && t('guide.combat.bombardWeb')} {t('guide.combat.bombardRest')}</p>
      <p>{t('guide.combat.captured', { n: CAPTURE_RESISTANCE_TURNS })}</p>
      <p data-testid="guide-elimination"><b>{t('guide.combat.elimTitle')}</b> {t('guide.combat.elim')}</p>
      <p data-testid="guide-occupation-lock"><b>{t('guide.combat.lockTitle')}</b> {t('guide.combat.lock')}{!native && t('guide.combat.lockWeb')} {t('guide.combat.lockRest')}</p>
      <h3>{t('guide.combat.campaignsTitle')}</h3>
      {native && <p>{t('guide.combat.campNative1Lead')} <b>{t('guide.combat.startCampaign')}</b>{t('guide.combat.campNative1Or')} <b>{t('guide.combat.joinCampaign')}</b> {t('guide.combat.campNative1Rest', { turn: CAMPAIGN_OFFER_TURN, at: CAMPAIGN_OFFER_AT })}</p>}
      {native && <p>{t('guide.combat.campNative2Lead', { radius: CAMPAIGN_GATHER_RADIUS })} <b>{t('guide.combat.preparedAssault')}</b>{t('guide.combat.campNative2Rest', { pct: PREPARED_PERCENT, turns: PREPARED_TURNS })}</p>}
      {!native && <p data-testid="guide-campaigns">{t('guide.combat.campWeb1', { turn: CAMPAIGN_OFFER_TURN, at: CAMPAIGN_OFFER_AT })}</p>}
      {!native && <p>{t('guide.combat.campWeb2Lead', { radius: CAMPAIGN_GATHER_RADIUS })} <b>{t('guide.combat.preparedAssault')}</b>{t('guide.combat.campWeb2Pct', { pct: PREPARED_PERCENT, turns: PREPARED_TURNS })} {shell ? t('guide.combat.campShell') : t('guide.combat.campCard')} {t('guide.combat.campWeb2Mid')} {shell ? t('guide.combat.campShell') : t('guide.combat.campCard')} {t('guide.combat.campWeb2Rest', { stall: CAMPAIGN_STALL_TURNS })}</p>}
      <h3>{t('guide.combat.restTitle')}</h3>
      <p>{t('guide.combat.healRest')}</p>
      <p>{native ? t('guide.combat.ordersNative') : t('guide.combat.ordersWeb')}</p>
      <p>{t('guide.combat.space')}</p>
      <p>{t('guide.combat.blocked')}</p>
      <p>{t('guide.combat.collide')}</p>
    </>;
    case 'victory': {
      const lead = COALITION_LEAD;
      const goalVp = (faction: Faction) => factionGoalVp(faction);
      return <>
      <div className="guide-targets"><div><b>10</b><span>{t('guide.victory.targetSolo')}</span></div><div><b>20</b><span>{t('guide.victory.targetDuo')}</span></div><div><b>+10</b><span>{t('guide.victory.targetExtra')}</span></div></div>
      <p>{native ? t('guide.victory.raceNative') : t('guide.victory.raceWeb', { ref: RULES.armyStrengthReference, ratio: STRONG_ARMY_RATIO })}</p>
      <p>{native ? <>{t('guide.victory.coalitionNativeLead', { lead })}<b>{t('guide.victory.coalitionJoin')}</b>{t('guide.victory.coalitionOr')}<b>{t('guide.victory.coalitionDeclareJoin')}</b>{t('guide.victory.coalitionNativeRest')}</> : <>{t('guide.victory.coalitionWebLead', { lead })}<b>{t('guide.victory.coalitionDeclareJoin')}</b>{t('guide.victory.coalitionWebRest')}</>}</p>
      <h3>{t('guide.victory.blitzTitle')}</h3>
      {blitzRuleLines().map((line) => <p key={line}>{line}</p>)}
      <h3>{t('guide.victory.coalitionTitle')}</h3>
      <p>{t('guide.victory.coalitionWho')}{native ? t('guide.victory.coalitionListNative') : touch ? t('guide.victory.coalitionListTouch') : t('guide.victory.coalitionListMouse')}{t('guide.victory.coalitionNear')}</p>
      <p>{t('guide.victory.coalitionWhen')}{native ? t('guide.victory.coalitionWarnNative') : t('guide.victory.coalitionWarnWeb')} {t('guide.victory.coalitionLate')}{!native && t('guide.victory.coalitionLateWeb')}{t('guide.victory.coalitionRest', { lead })}</p>
      <p>{native ? t('guide.victory.scoresNative') : t('guide.victory.scoresWeb')}</p>
      <h3>{t('guide.victory.holdTitle')}</h3>
      <p>{t('guide.victory.holdLead')}<b>{t('guide.victory.holdWord')}</b>{t('guide.victory.holdRest', { turns: HOLD_TURNS })}</p>
      <p>{t('guide.victory.holdAlarm' + (native ? 'Native' : 'Web'))}{!native && t('guide.victory.holdLedger')}{t('guide.victory.holdRest' + (native ? 'Native' : 'Web'), { turns: RULES.defaultTurnLimit })}</p>
      <h3>{t('guide.victory.capitalTitle')}</h3>
      <p>{t('guide.victory.capitals')}<b>{t('guide.victory.capitalHolds')}</b>{t('guide.victory.capitalsRest', { celts: peopleCase('Celts', 'gen') })}{!native && t('guide.victory.capitalsWeb')}</p>
      {decadence.decadenceSlope > 0 && <p><b>{t('guide.victory.decadenceTitle')}</b> {t('guide.victory.decadence', { window: RULES.decadence.powerWindowTurns, c30: cut(30), c60: cut(60), c100: cut(100), c200: cut(200), swiss: peopleCase('Switzerland', 'gen'), word: t('guide.victory.decadenceWord') })}</p>}
      <h3>{t('guide.victory.ageTitle')} · <Amount n={1} unit="VP" /> {t('guide.victory.ageOr')} <Amount n={2} unit="VP" /> {t('guide.victory.agePer')}</h3>
      <p data-testid="guide-age-cards"><b>{t('guide.victory.ageCard')}</b> {t('guide.victory.ageLead')}</p>
      <p><b>{t('guide.victory.agePriceTitle')}</b> {t('guide.victory.agePrice')}</p>
      <p><b>{t('guide.victory.payTitle')}</b> {native ? <>{t('guide.victory.payNativeA')}<b>{t('guide.victory.payCardBtn')}</b>{t('guide.victory.payNativeB')}</> : t(touch ? 'guide.victory.payTouch' : 'guide.victory.payWeb', { pay: t('guide.victory.payBtn') })}</p>
      <p><b>{t('guide.victory.ageValueTitle')}</b> {t('guide.victory.ageValueLead')} <Amount n={1} unit="VP" />{t('guide.victory.ageValueMid')} <Amount n={2} unit="VP" />{t('guide.victory.ageValueEnd')}</p>
      <p><b>{t('guide.victory.ageRiseTitle')}</b> {t('guide.victory.ageRise')}{!native && t('guide.victory.ageRiseWeb')}</p>
      <p><b>{t('guide.victory.ageSeenTitle')}</b> {native ? t('guide.victory.ageSeenNative') : t('guide.victory.ageSeenWeb')}</p>
      <p>{t('guide.victory.kindsLead')}</p>
      <ul data-testid="guide-age-kinds">
        <li><b>{t('guide.victory.kindTribute')}</b> {t('guide.victory.kindTributeBody', { first: AGE_CARD.tribute[0], rest: AGE_CARD.tribute.slice(1).join(', '), two: AGE_CARD.tributeTwo.join(', '), inca: peopleName('Inca') })}</li>
        <li><b>{t('guide.victory.kindTreatise')}</b> {t('guide.victory.kindTreatiseBody')}</li>
        <li><b>{t('guide.victory.kindTriumph')}</b> {t('guide.victory.kindTriumphBody', { level: AGE_CARD.triumphLevel })}</li>
        <li><b>{t('guide.victory.kindLevy')}</b> {t('guide.victory.kindLevyBody', { turns: AGE_CARD.levyTurns, weak: UNSUPPLIED_STRENGTH_PERCENT })}</li>
        <li><b>{t('guide.victory.kindEmigration')}</b> {t('guide.victory.kindEmigrationBody', { people: AGE_CARD.emigrationPeople })}</li>
      </ul>
      <p>{t('guide.victory.freeLead')}</p>
      <ul>
        <li><b>{t('guide.victory.kindBreach')}</b> {t('guide.victory.kindBreachBody')}</li>
        <li><b>{t('guide.victory.kindHumble')}</b> {t('guide.victory.kindHumbleBody')}</li>
      </ul>
      <p>{t('guide.victory.bothRule')}</p>
      <p>{t('guide.victory.breachRule')}</p>
      {!native && <p>{t('guide.victory.ageRace')}</p>}
      <h3>{t('guide.victory.origTitle')} · <Amount sign="+" n={1} unit="VP" /> {t('guide.victory.origEach')}</h3>
      <p>{t('guide.victory.orig', { celts: peopleCase('Celts', 'gen') })}{touch ? '' : t('guide.victory.origHover')}</p>
      <h3>{t('guide.victory.wonderTitle')}</h3>
      <GuideArtRow label={t('guide.victory.wonderArt')} pieces={GREAT_WORK_PIECES} />
      <p>{t('guide.victory.wonderLead', { dam: BUILDING_NAME.MaribDam, masonry: TECH_NAME.Masonry, library: BUILDING_NAME.GreatLibrary, philosophy: TECH_NAME.Philosophy, canal: BUILDING_NAME.GrandCanal, guilds: TECH_NAME.Guilds, arsenal: BUILDING_NAME.VenetianArsenal, engineering: TECH_NAME.MilitaryEngineering, suez: BUILDING_NAME.SuezCanal, steam: TECH_NAME.SteamPower, ford: BUILDING_NAME.HighlandParkFordPlant, line: TECH_NAME.AssemblyLine, bletchley: BUILDING_NAME.BletchleyPark, electronics: TECH_NAME.Electronics, kennedy: BUILDING_NAME.KennedySpaceCenter, missiles: TECH_NAME.GuidedMissiles, fab: BUILDING_NAME.Fab18, robotics: TECH_NAME.Robotics, inca: peopleName('Inca'), libraryB: BUILDING_NAME.Library, factory: BUILDING_NAME.Factory })}{t('guide.victory.wonderTile' + (native ? 'Native' : 'Web'))}{!native && shell && t('guide.victory.wonderConfirm', { tap: t('guide.tap'), tapLower: tapLowerG })}{t('guide.victory.wonderRest')}</p>
      <p>{!native && t('guide.victory.wonderSeen')}{t('guide.victory.wonderRace', { native: native ? '' : t('guide.victory.wonderRefundWeb') })}{!native && t('guide.victory.wonderPace')}{t('guide.victory.wonderCapture')}</p>
      <details className="guide-wonder-history"><summary>{t('guide.victory.wonderHistory')}</summary>
        {GREAT_WORKS.map(kind => <WonderHistory key={kind} kind={kind} />)}
      </details>
      <h3>{t('guide.victory.goalsTitle')}</h3>
      <p>{t('guide.victory.goalsLead', { vp: goalVp('Switzerland'), sparta: peopleCase('Sparta', 'gen'), athens: peopleCase('Athens', 'gen'), aztecs: peopleCase('Aztecs', 'gen'), russia: peopleCase('Russia', 'gen'), india: peopleCase('India', 'gen'), mongols: peopleCase('Mongols', 'gen'), rome: peopleCase('Rome', 'gen'), egypt: peopleCase('Egypt', 'gen'), byzantium: peopleName('Byzantium'), swissGen: peopleCase('Switzerland', 'gen') })}</p>
      <p><b>{t('guide.victory.romeTitle', { rome: factionName('Rome') })}</b> {t('guide.victory.rome', { rome: factionName('Rome'), romeGen: peopleCase('Rome', 'gen'), legion: specialUnitName('Rome'), phalangite: UNIT_NAME.Phalangite, castrum: itemName({ kind: 'Building', building: 'Walls' } as ProductionItem, 'Rome'), bonus: RULES.romeBarbarianBonusPercent })}</p>
      <p><b>{t('guide.victory.russiaTitle', { russia: factionName('Russia') })}</b> {t('guide.victory.russia', { russiaGen: peopleCase('Russia', 'gen'), conscript: t('guide.victory.massConscription'), penalty: RULES.russiaConscriptPenaltyPercent, cossack: specialUnitName('Russia'), cavalry: UNIT_NAME.Cavalry, homeland: RULES.cossackHomelandPercent, zemstvo: itemName({ kind: 'Building', building: 'Mill' } as ProductionItem, 'Russia'), mill: BUILDING_NAME.Mill, scorched: t('guide.victory.scorchedEarth'), min: RULES.russiaScorchedEarthMinImprovements, vp: goalVp('Russia') })}</p>
      <p><b>{t('guide.victory.coloniaTitle', { rome: factionName('Rome') })}</b> {t('guide.victory.coloniaLead', { level: RULES.coloniaLevel, reach: RULES.coloniaBorderReach })}</p>
      <p>{(native ? t('guide.victory.coloniaHowNative', { level: RULES.coloniaLevel, vp: goalVp('Rome') }) : t('guide.victory.coloniaHowWeb', { level: RULES.coloniaLevel }))} {t('guide.victory.coloniaNoSite', { reach: RULES.coloniaBorderReach })}</p>
      <p>{t('guide.victory.coloniaSees', { vp: goalVp('Rome'), rome: factionName('Rome') })}</p>
      <p><b>{t('guide.victory.tombTitle', { egypt: factionName('Egypt') })}</b> {t('guide.victory.tombLead')} {t(native ? 'guide.victory.tombBuildNative' : shell ? 'guide.victory.tombBuildShell' : 'guide.victory.tombBuildWeb')}{t('guide.victory.tombWork')}</p>
      <p>{t('guide.victory.tombAfter', { turns: RULES.tombTurns })} {t(native ? 'guide.victory.tombSeenNative' : 'guide.victory.tombSeenWeb')}</p>
      <p>{t('guide.victory.tombSees', { vp: goalVp('Egypt'), egypt: factionName('Egypt') })}</p>
      {!native && <p>{t('guide.victory.sealNote', { rome: peopleCase('Rome', 'gen'), egyptGen: peopleCase('Egypt', 'gen'), egypt: peopleName('Egypt') })}</p>}
      {native ? <p>{t('guide.victory.actionsNative', { athens: peopleCase('Athens', 'gen'), free: RULES.signalFreeTechs })}</p> : <p>{shell ? t('guide.victory.actionsShell', { tap: t('guide.tap') }) : t('guide.victory.actionsDesk')}{!touch && t('guide.victory.actionsG')}{t(shell ? 'guide.victory.actionsRestShell' : 'guide.victory.actionsRestDesk', { thisTurn: t('ui.game.common.thisTurn'), celts: goalVp('Celts'), athens: goalVp('Athens'), free: RULES.signalFreeTechs, athensGen: peopleCase('Athens', 'gen') })}</p>}
      <p><b>{t('guide.victory.diwanTitle', { india: factionName('India') })}</b> {t('guide.victory.diwan', { office: t('guide.victory.revenueOffice') })}</p>
      <p>{t('guide.victory.diwanBuild', { office: t('guide.victory.revenueOffice'), officeAcc: t('guide.victory.revenueOfficeAcc'), vp: goalVp('India') })}</p>
      <p><b>{t('guide.victory.newFireTitle', { aztecs: factionName('Aztecs') })}</b> {t('guide.victory.newFire', { people: RULES.swarmPopulation, vp: goalVp('Aztecs') })}{t(native ? 'guide.victory.newFireHowNative' : 'guide.victory.newFireHowWeb')}</p>
      <p><b>{t('guide.victory.spartaTitle', { sparta: factionName('Sparta') })}</b> {t('guide.victory.sparta', { level: RULES.spartaRetireLevel, agoge: BUILDING_NAME.Agoge, count: RULES.factionGoals.Sparta.target, vp: goalVp('Sparta') })}{t(native ? 'guide.victory.spartaHowNative' : 'guide.victory.spartaHowWeb', { agoge: BUILDING_NAME.Agoge, vp: goalVp('Sparta') })}{t('guide.victory.spartaTail', { vp: goalVp('Sparta') })}</p>
      <p><b>{t('guide.victory.celtsTitle', { celts: factionName('Celts') })}</b> {t('guide.victory.celts', { gold: RULES.celtsWarbandFeedGold, wait: RULES.wildCooldownTurns, vp: goalVp('Celts') })}</p>
      <p><b>{t('guide.victory.germanyTitle', { germany: factionName('Germany') })}</b> {t('guide.victory.germany', { foundry: itemName({ kind: 'Building', building: 'Forge' } as ProductionItem, 'Germany'), forge: BUILDING_NAME.Forge, iron: TECH_NAME.IronWorking, vp: goalVp('Germany'), cities: RULES.factionGoals.Germany.target })}</p>
      <p><b>{t('guide.victory.byzTitle', { byzantium: factionName('Byzantium') })}</b> {t('guide.victory.byzLead', { byzantium: peopleName('Byzantium'), vp: goalVp('Byzantium'), engineering: TECH_NAME.Engineering, cost: BUILDING_STATS.WallsOfConstantinople.cost, walls: BUILDING_NAME.Walls, classical: CONSTANTINOPLE_WALLS_HP[1], industrial: CONSTANTINOPLE_WALLS_HP[4], future: CONSTANTINOPLE_WALLS_HP[8] })}</p>
      <p>{t('guide.victory.byzRest', { quiet: CONSTANTINOPLE_WALLS_QUIET_TURNS, pct: CONSTANTINOPLE_WALLS_RECOVERY_PERCENT, byzantium: peopleName('Byzantium') })}</p>
      <p><b>{t('guide.victory.yamTitle', { mongols: factionName('Mongols') })}</b> {t('guide.victory.yamLead', { station: BUILDING_NAME.YamRelayStation })}{t('guide.victory.yamMid' + (native ? 'Native' : 'Web'), { station: BUILDING_NAME.YamRelayStation })}{t('guide.victory.yamRest', { cost: BUILDING_STATS.YamRelayStation.cost, vp: goalVp('Mongols') })}</p>
      <div className="guide-note">{t('guide.victory.teamScore')}</div>
      <h3>{t('guide.victory.raceEndTitle')}</h3>
      <p>{t('guide.victory.raceEnd')}</p>
    </>;
    }
    case 'factions': return <>
      <p>{t('guide.factions.lead', { vp: factionGoalVp('Switzerland') })}</p>
      <p>{t('guide.factions.prices')}</p>
      <div className="guide-heirs">
        {FACTIONS.map((faction) => {
          const info = FACTION_INFO[faction];
          return <section key={faction} className="guide-heir">
            <div className="guide-heir-head"><FactionSeal faction={faction} size={44} /><h3>{factionName(faction)}</h3></div>
            <blockquote>“{info.motto}”</blockquote>
            <p>{FACTION_SHEETS[faction].lore}</p>
            {FACTION_SHEETS[faction].pairs.map((pair, i) => <Fragment key={i}>{pair.strength && <p><b>{t('ui.setup.strength')}:</b> <Amounts text={pair.strengthDetail ?? pair.strength} /></p>}{pair.price && <p><b>{t('ui.setup.price')}:</b> <Amounts text={pair.priceDetail ?? pair.price} /></p>}</Fragment>)}
            {/* A sheet whose pair lines already carry the piece's numbers and its comparison (Germany's Foundry) says them once. */}
            {info.unique && <p><Amounts text={FACTION_SHEETS[faction].piecePairs ? uniquePieceBare(faction) : info.unique} /></p>}
            {!FACTION_SHEETS[faction].piecePairs && comparedItems(faction).map((item) => {
              const c = pieceComparison(faction, item);
              return c && <p key={itemKey(item)} className="guide-piece-vs"><Amounts text={comparisonSentence(c)} /></p>;
            })}
            <p className="guide-goal">{t('ui.setup.goal')}: <Amounts text={info.goal} /></p>
          </section>;
        })}
      </div>
    </>;
    case 'factions': return <>
      <p>{t('guide.factions.lead', { vp: factionGoalVp('Switzerland') })}</p>
      <p>{t('guide.factions.prices')}</p>
      <div className="guide-heirs">
        {FACTIONS.map((faction) => {
          const info = FACTION_INFO[faction];
          return <section key={faction} className="guide-heir">
            <div className="guide-heir-head"><FactionSeal faction={faction} size={44} /><h3>{factionName(faction)}</h3></div>
            <blockquote>“{info.motto}”</blockquote>
            <p>{FACTION_SHEETS[faction].lore}</p>
            {FACTION_SHEETS[faction].pairs.map((pair, i) => <Fragment key={i}>{pair.strength && <p><b>{t('ui.setup.strength')}</b> <Amounts text={pair.strengthDetail ?? pair.strength} /></p>}{pair.price && <p><b>{t('ui.setup.price')}</b> <Amounts text={pair.priceDetail ?? pair.price} /></p>}</Fragment>)}
            {/* A sheet whose pair lines already carry the piece's numbers and its comparison (Germany's Foundry) says them once. */}
            {info.unique && <p><Amounts text={FACTION_SHEETS[faction].piecePairs ? uniquePieceBare(faction) : info.unique} /></p>}
            {!FACTION_SHEETS[faction].piecePairs && comparedItems(faction).map((item) => {
              const c = pieceComparison(faction, item);
              return c && <p key={itemKey(item)} className="guide-piece-vs"><Amounts text={comparisonSentence(c)} /></p>;
            })}
            <p className="guide-goal">{t('ui.setup.goal')} <Amounts text={info.goal} /></p>
          </section>;
        })}
      </div>
    </>;
    case 'controls': return <>
      <dl className="guide-definitions guide-controls">
        {!native && <div className="touch-only"><dt>Tap, then tap again</dt><dd>Select a unit, tap a destination for the path and forecast, then tap it again or Confirm to order.</dd></div>}
        {!native && <div className="touch-only"><dt>Drag / pinch / double-tap</dt><dd>Pan with one finger. Pinch to zoom around both fingers. Double-tap a selected unit or an inspection tile to zoom in; a second destination tap confirms its order.</dd></div>}
        {!native && <div className="touch-only"><dt>Hold a tile</dt><dd>Open its context actions. Use Select here to change selection.</dd></div>}
        {!native && <div className="touch-only"><dt>Tap a number / ⓘ</dt><dd>Read a breakdown without issuing an action. Close or tap outside to dismiss.</dd></div>}
        {touch && <>
          <div><dt>Research</dt><dd>{native ? 'Tap the round research button at the top: its ring fills as Science comes in, and its number is the turns left. Tap a technology to open it. Research makes it your next research, with anything it needs queued ahead of it; + Queue adds it to the end. Done, or Back to the map, closes Research.' : shell ? 'Tap a technology to open it. Research makes it your next research, with anything it needs queued ahead of it; + Queue adds it to the end. Done closes Research.' : 'Tap a technology to switch your research path to it, with anything it needs queued ahead of it. Tap + to add it to your queue. Tap the bar at the foot for its details.'}</dd></div>
          <div><dt>Cities</dt><dd>{native ? 'Tap one of your cities on the map to open its page: its yields, growth, what it builds and the tiles it can buy. Cities and Army, in the Menu, list your cities and your units, those that need you first; tap a row to go to it.' : shell ? 'Every city and unit of yours, from Cities in the menu. Tap the sort control for the next order; tap a row to go to it.' : 'Every city of yours with its population, Food, Production, Gold, Science, defence and what it is building. Choose Sort by to order them; tap a city to go to it. Check cities to automate them together.'}</dd></div>
          <div><dt>{native ? 'The turn button' : 'Next and End turn'}</dt><dd>{native ? 'The button at the bottom right names the next decision left this turn and takes you to it. Once none are left it reads End turn. To end early, tap the turn number at the bottom left to open This turn. Tap End turn anyway, then tap it again. This turn also lists every order you gave; tap × to cancel one.' : phone ? 'Next steps through the decisions left this turn: units and aircraft, then idle cities, then research, nearest first. Once none are left it becomes End turn. To end early, open This turn, which lists what is still waiting, and tap End turn anyway.' : 'Next steps through the decisions left this turn: units and aircraft, then idle cities, then research, nearest first. End turn finishes the turn, or shows what is still waiting.'}</dd></div>
        </>}
        {native && <div><dt>Lens</dt><dd>Tap Lens on the right edge and choose Default or Settle. Settle shades where to found cities and lists the top three; tap one to go there.</dd></div>}
        {native && <div><dt>World map</dt><dd>Tap World map on the right edge to see the whole map; tap a place to go there. A red dot on it means a city of your team is under attack; an amber dot, that an army is closing on one. The World map’s key names each ring.</dd></div>}
        {(touch || shell) && <div><dt>AI vs AI observer</dt><dd>{native ? 'Open More options on New game and set First empire to Watch. With the bar at the bottom you can step back or forward, change the speed, pick whose view you see (one empire’s, or God view), and play or pause. A watched game is not saved.' : shell ? 'Open More options on New game and set First empire to Watch. The playback bar at the foot steps back, plays or pauses, steps forward and sets the speed; its portrait chooses whose view you see, or God view. The advisor stays off because spectators give no orders.' : 'In setup, switch Seat 1 from You to AI to watch an AI-only match. The playback bar steps back, plays or pauses and steps forward. Switch between God view and any empire’s view from the bar. The advisor stays off because spectators give no orders.'}</dd></div>}
        {/* Keys and the mouse: nothing here applies to a touch screen. */}
        {!touch && <>
        <div><dt>Click</dt><dd>Select a unit or city. Click the same tile again to switch between the units and the city there. City banners do not intercept clicks; select the city on its tile.</dd></div>
        <div><dt>Right-click / drag from unit</dt><dd>Give the selected unit a destination or melee target.</dd></div>
        <div><dt>Shift+right-click</dt><dd>Add a stop to the selected unit's route. The unit keeps to exactly that route and waits if it is blocked. On a trackpad, hold Shift and click with two fingers.</dd></div>
        <div><dt>Drag map / WASD / arrows</dt><dd>Pan the map. Scroll or pinch to zoom; a trackpad pinch never zooms the page.</dd></div>
        <div><dt>Ctrl+plus / Ctrl+minus</dt><dd>Zoom the whole page for larger text (Cmd on a Mac).</dd></div>
        <div><dt>Space</dt><dd>Skip the selected unit or aircraft for this turn. Aircraft return to the order cycle next turn; a Fighter still intercepts while on guard. In AI vs AI observer mode, Space plays or pauses.</dd></div>
        {!shell && <div><dt>AI vs AI observer</dt><dd><>In setup, switch Seat 1 from You to AI to watch an AI-only match. Use the playback bar to step backward or forward, and press <kbd>Space</kbd> to play or pause. Press <kbd>F</kbd> to fit the whole map, <kbd>H</kbd> to hide the panels for a clean view, choose 8× to skip turn animations, or click Rec to save a map video. Switch between God view and any empire’s fogged view from the bar or the rivals list, and press <kbd>L</kbd> for the Turn report. The advisor stays off because spectators give no orders.</></dd></div>}
        <div><dt>Tab / Shift+Tab</dt><dd>Move between controls. Use “Cities seen” in This Turn to select any known city, including foreign ones.</dd></div>
        <div><dt>Research</dt><dd>Click a technology to switch your research path to it, with anything it needs queued ahead of it. Shift+click or click + to add it to your queue. Its details open beside the tree.</dd></div>
        <div><dt>E</dt><dd>Toggle Auto-explore for a Scout or any land military unit. The A badge marks an exploring unit; manual orders take control.</dd></div>
        <div><dt>I</dt><dd>Toggle Automate for the selected city. It chooses economic buildings and tile improvements, favoring Gold, then Science and Production. Growth comes first when it helps the city develop. Your queue goes first, and automation never spends Gold. Select several cities in Cities to automate them together.</dd></div>
        <div><dt>H</dt><dd>Heal the selected damaged unit or aircraft: it rests until its health is full, then comes back to your orders. A ground unit also wakes early if closed borders stop healing or a new enemy arrives.</dd></div>
        <div><dt>B / F / R / U</dt><dd>For units: Found city / Fortify or Sleep / Ranged attack / Upgrade. F keeps the unit in place until another order or until an enemy military unit comes within its movement range. With an aircraft selected, S opens Strike, A opens Recon, R opens Rebase and H rests a damaged aircraft until full health. F keeps a Fighter on guard or a Bomber waiting until a target appears. Space skips this turn.</dd></div>
        <div><dt>G</dt><dd>Use your goal action when one is available for your empire.</dd></div>
        <div><dt>V</dt><dd>Turn Auto-fire on or off for a ranged unit in your city.</dd></div>
        <div><dt>T</dt><dd>Open Research.</dd></div>
        <div><dt>Y</dt><dd>Turn the Yields overlay on or off. It stays on over either map lens, Default or Settle, and is remembered on this computer. City tiles are not marked.</dd></div>
        <div><dt>C</dt><dd>Open the Cities overview: every city of yours with its population, Food, Production, Gold, Science, defence and what it is building. Click a heading to sort, click a city to go to it. World wonders and costly buildings say which city builds them fastest, wherever you choose them.</dd></div>
        <div><dt>L</dt><dd>Open or close the Turn report (also Turn report in This Turn). While it is open, <kbd>[</kbd> and <kbd>]</kbd> (or its ◀ ▶) step through the last 20 turns. Lines are marked ▲ good or ▼ bad for you. Click a combat line to centre the map on it, with an arrow from the attacker when you saw where it came from.</dd></div>
        <div><dt>Return</dt><dd>First closes whatever covers the map (Turn report, Diplomacy, Research, How to Play). Then cycles pending decisions: units and aircraft, then idle cities, then research. In each group it goes to the nearest one next. When none remain, end the turn or Ready. Choosing Build advances to the next decision, with mouse, touch or keyboard. To reopen the city, use the Cities overview (<kbd>C</kbd>). Shift+click (on a touch screen, + Queue) keeps the panel open. Escape from a focused control returns to the map.</dd></div>
        <div><dt>Shift+Return</dt><dd>End turn or Ready. If decisions remain, review the list and confirm once or go to the first decision. The End Turn button and Ready anyway use the same review.</dd></div>
        <div><dt>Backspace / Delete</dt><dd>Cancel the selected unit’s pending order.</dd></div>
        <div><dt>P</dt><dd>Ping: mark a tile for your teammate. Press P, then click the tile. Escape cancels. Works only when you have a human teammate.</dd></div>
        <div><dt>Shift+P</dt><dd>Pillage the enemy improvement under the selected military unit.</dd></div>
        <div><dt>Shift + X</dt><dd>Disband the selected unit.</dd></div>
        <div><dt>Escape</dt><dd>Close a panel, cancel targeting, or deselect.</dd></div>
        <div><dt>A / D</dt><dd>With Diplomacy open: accept or decline the offer awaiting your reply. Diplomacy then moves to the next offer, or closes.</dd></div>
        <div><dt>Z</dt><dd>Undo the answer you just gave, while its notice shows (Ctrl+Z or ⌘Z too). Afterwards, cancel it from its ready line on the offer card, or in This Turn, until you end the turn.</dd></div>
        <div><dt>D (Declare War?)</dt><dd>Keep the Peace on the full-screen declaration, like Escape or Return. To declare, press its button.</dd></div>
        <div><dt>?</dt><dd>Open How to Play. Escape or ? returns to play.</dd></div>
        </>}
      </dl>
      {!touch && <p>Gameplay shortcuts work from the map or page background. Enter and Space activate the control that has keyboard focus, and Escape returns focus to the map. Panning also works from plain buttons. Dialogs and menus pause gameplay shortcuts. The turn report does not, though the first Return or Escape closes it. Numbered roundels identify players 1–8 on units and cities. The separate city square or diamond shows population.</p>}
      <h3>Save and resume</h3>
      {native ? <p>Games autosave after every turn. Continue on the title carries on your last game, with the orders you gave this turn. If you are signed in and played a synced game on another device since you last played here, Continue offers that game. Menu → Save to file keeps a copy as a file; Open a saved file on the title opens one, and replaces your last game. A saved game with other players is hosted online, not opened. Tap Host online on the title, Open a saved file, or Host turn N on Account. Multiplayer opens with that game ready; then tap Host this save.</p> : <p>Local games autosave after every turn, and your browser keeps the last 10 turns. AI vs AI observer games do not autosave or overwrite your saved game. Continue on the main menu loads the newest one. If it will not open, Continue offers the turn before it. Orders you have entered this turn are kept too, and come back when you Continue. If you are signed in and played a synced game on another device since you last played here, Continue offers that game. While a game is open, Resume returns to it. Starting a new game, or opening a file with Load Game, asks first, and replaces the saved game. If the game keeps crashing on the same turn, the crash screen offers Reload on the previous turn, so Continue opens the turn before. If this browser cannot keep your saves, the game says so once. Use Menu → Save to file for a copy that lives on your computer, and Load Game to open one.</p>}
      <p>To undo a mistake, choose Menu → Load an earlier turn and pick a turn. The game opens at the start of that turn, and you lose the turns after it. Online games cannot go back.</p>
      {native && <p>In an online game, the host’s phone keeps the game, and it stops if the app closes. To carry on later, the host chooses Save to file in the menu, then Host a saved game on Multiplayer. Players join the newly hosted game from the game list and take their former seats.</p>}
      {!native && <p>In an online game, the host’s tab keeps the game: a reload carries on, and closing the tab ends it unless the host saved it. To carry on later, the host chooses Save to file in the menu, then Host a saved game on the Multiplayer screen. Players join the newly hosted game from the game list and take their former seats. How to Play keeps your screen and pending plans in place, but other players can still finish the turn while you read.</p>}
      <h3>Help when you need it</h3>
      {native ? <p>Open How to Play from the title or Menu. The advisor is on by default. It is off in online games. It shows one step at a time in a line on the map and rings what to tap. It never gives orders for you: you make each move yourself. Its steps draw on a strong AI empire’s plan. × puts it away. Once you have done a routine step on 3 different turns, the advisor stops pointing at it. Settings turns it off and has Show every step again.</p> : <p>Open How to Play from the main menu{touch ? ' or Menu in a game' : <>, Menu in a game, or <kbd>?</kbd></>}. The advisor is on by default. It explains one recommended action at a time and shows where to {tapLower}. It never gives orders for you: you make each move yourself. Its routine recommendations draw on a strong AI empire’s plan; other tips react to what is happening on your map. Not now moves to the next decision; turn it off in Settings. Once you have done a routine step on 3 different turns, the advisor stops pointing at it. Routine steps are moving a unit, Fortify, Sleep, Skip, Auto-explore, End turn and Close Research. It still recommends builds, research, new cities and attacks. It teaches the research queue once. To see routine pointers again, use Show every step again in Settings.</p>}
      {!native && <p>When you enter a new era, the advisor shows one choice to consider. The new-era advice shows once for each era. Now and then the advisor also gives advice with a reason. It may warn you about war, a wounded unit near enemies or a city losing Food. It may suggest more military units when a neighbour's army is stronger, a way to claim a resource you lack, or a use for saved Gold. It explains a conquered city's garrison and may suggest Peace when your units are stuck there. When enemies can attack a city of yours, it may ask a unit beside the city to support it, or suggest buying or building a second defender there. Support advice comes back every turn the city is in danger, because support lasts one turn. Switzerland never gets the Gold advice, because its Gold earns interest. If the problem is still there, the same advice can come back later, with a longer wait each time. Got it or Not now puts a piece of advice away.</p>}
      {!native && <p>When an empire declares War on you in the first {EARLY_WAR_TURNS} turns, the advisor shows one card that turn. It names your city closest to the enemy army. It says how long that city would hold if all of that army within {EARLY_WAR_ENEMY_RANGE} tiles attacked it, the same forecast a city under attack shows. It counts your military units within {EARLY_WAR_OWN_RANGE} tiles, suggests where to move them, and suggests a defender or Walls to build there.</p>}
      {!native && <h3>Fill the screen</h3>}
      {!native && <p>Settings has Full screen. It also has Install Legatum, which gives the game its own window without browser tabs. Each shows only if your browser supports it.</p>}
    </>;
    case 'credits': return <Credits />;
  }
}

/** Art licence and the music and sound credits (app/public/audio/manifest.json). */
function Credits() {
  const zeroAd = (e: (typeof SOUND_MANIFEST)[number]) => e.license === 'CC-BY-SA-3.0' && e.author === 'Wildfire Games';
  const title = SOUND_MANIFEST.find((e) => e.file === 'music/atlas.m4a')!;
  const peopleMusic = SOUND_MANIFEST.filter((e) => e.file.startsWith('music/') && zeroAd(e));
  const by = (author: RegExp, license: string) => SOUND_MANIFEST.filter((e) => e.file.startsWith('music/') && e.license === license && author.test(e.author));
  const freecol = by(/Grenborgen/, 'CC-BY-4.0'), horizons = by(/Escher|Unknown Horizons/, 'CC-BY-SA-3.0'), warzone = by(/LupusMechanicus/, 'CC-BY-SA-3.0');
  const orchestral = SOUND_MANIFEST.filter((e) => e.file.startsWith('music/') && e.eras?.[0] === 6 && (e.license === 'Public-Domain' || e.license === 'CC0-1.0'));
  const aztec = SOUND_MANIFEST.filter((e) => e.file.startsWith('music/') && e.author === 'Alexandr Zhelanov');
  // CC BY asks for the author's name and a link to the licence.
  const credited = SOUND_MANIFEST.filter((e) => !e.file.startsWith('music/') && /^CC-BY-\d/.test(e.license))
    .filter((e, i, all) => all.findIndex((o) => o.attribution === e.attribution) === i);
  const ccBy = (license: string) => `https://creativecommons.org/licenses/by/${license.slice(-3)}/`;
  const packs = [...new Set(SOUND_MANIFEST.filter((e) => e.author === 'Kenney').map((e) => e.title.split(':')[0]))];
  // One line per credited sound: two stings cut from the same recording share one attribution.
  const others = SOUND_MANIFEST.filter((e) => !e.file.startsWith('music/') && e.license === 'CC0-1.0' && e.author !== 'Kenney')
    .filter((e, i, all) => all.findIndex((o) => o.attribution === e.attribution) === i);
  // CC BY-SA asks for the author's name, a link to the author and a link to the licence.
  const wildfire = <>0 A.D. by <a href="https://www.wildfiregames.com/" target="_blank" rel="noreferrer">Wildfire Games</a>, <a href="https://creativecommons.org/licenses/by-sa/3.0/" target="_blank" rel="noreferrer">CC BY-SA 3.0</a></>;
  return <>
    <h3>Artwork</h3>
    <p>Legatum’s original artwork, cinematics, writing and branding are All Rights Reserved (to the extent rights exist; see LICENSE-ART). The Niter, Oil and Silicon resource medallions were generated with an OpenAI image model, selected and resized for the game. Their prompts and provenance are in the resource art README.</p>
    <h3>Music</h3>
    <p>{title.attribution}. The full piece plays on the title screen and during peaceful play; an intense excerpt plays during an empire war. <a href={title.source} target="_blank" rel="noreferrer">Source</a></p>
    <p>The peoples’ music and the war drums are from {wildfire}, edited for Legatum.</p>
    <ul className="guide-credit-tracks">{peopleMusic.map((e) => <li key={e.file}>{e.title}</li>)}</ul>
    <p>From the Renaissance on, and for the Aztecs, much of the music is by Alexander Zhelanov and Stian Grenborgen, from <a href="https://www.freecol.org/" target="_blank" rel="noreferrer">FreeCol</a>, <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">CC BY 4.0</a>, edited for Legatum.</p>
    <ul className="guide-credit-tracks">{freecol.map((e) => <li key={e.file}>{e.title}</li>)}</ul>
    <p>The Aztecs’ own music is by <a href="https://soundcloud.com/alexandr-zhelanov" target="_blank" rel="noreferrer">Alexandr Zhelanov</a>, edited for Legatum.</p>
    <ul className="guide-credit-tracks">{aztec.map((e) => <li key={e.file}>{e.title}, <a href={ccBy(e.license)} target="_blank" rel="noreferrer">CC BY {e.license.slice(-3)}</a>. <a href={e.source.split(' ')[0]} target="_blank" rel="noreferrer">Source</a></li>)}</ul>
    <p>More of the later music is by Tobias Escher and the <a href="https://unknown-horizons.org/" target="_blank" rel="noreferrer">Unknown Horizons</a> team, <a href="https://creativecommons.org/licenses/by-sa/3.0/" target="_blank" rel="noreferrer">CC BY-SA 3.0</a>, edited for Legatum.</p>
    <ul className="guide-credit-tracks">{horizons.map((e) => <li key={e.file}>{e.title}</li>)}</ul>
    <p>Machine Age and World War music uses Public Domain and CC0 orchestral recordings from <a href="https://musopen.org/" target="_blank" rel="noreferrer">Musopen</a> and the Peabody Symphony Orchestra (<a href="https://commons.wikimedia.org/" target="_blank" rel="noreferrer">Wikimedia Commons</a>), edited for Legatum.</p>
    <ul className="guide-credit-tracks">{orchestral.map((e) => <li key={e.file}>{e.title}, by {e.author}</li>)}</ul>
    <p>The music of the Modern and Future eras is by LupusMechanicus, from the <a href="https://wz2100.net/" target="_blank" rel="noreferrer">Warzone 2100</a> soundtracks, <a href="https://creativecommons.org/licenses/by-sa/3.0/" target="_blank" rel="noreferrer">CC BY-SA 3.0</a>, edited for Legatum.</p>
    <ul className="guide-credit-tracks">{warzone.map((e) => <li key={e.file}>{e.title}</li>)}</ul>
    <h3>Sound effects</h3>
    <ul>
      <li>Kenney (kenney.nl), CC0: {packs.join(', ')}.</li>
      {others.map((e) => <li key={e.file}>{e.attribution}.</li>)}
      {credited.map((e) => <li key={e.file}>“{e.title}” by {e.author} (freesound.org), <a href={ccBy(e.license)} target="_blank" rel="noreferrer">CC BY {e.license.slice(-3)}</a>, edited for Legatum. <a href={e.source.match(/https:\/\/freesound[^)]*/)?.[0]} target="_blank" rel="noreferrer">Source</a></li>)}
      <li>Battle sounds and the sounds of birds, wind and snow are from {wildfire}, edited for Legatum.</li>
    </ul>
    <p>Sounds were trimmed, loudness-matched and re-encoded. The edited 0 A.D., Unknown Horizons and Warzone 2100 music stays under CC BY-SA 3.0.</p>
    <details><summary>Full sound credits</summary><ul>{SOUND_MANIFEST.map((e) => <li key={e.file}>
      {e.title} — {e.attribution} ({e.license}). {/^https?:\/\//.test(e.source) ? <a href={e.source} target="_blank" rel="noreferrer">Source</a> : <span>{e.source}</span>}
    </li>)}</ul></details>
    <h3>Software and licence</h3>
    <p>Legatum’s code is source-available under the PolyForm Noncommercial License 1.0.0 (free for personal and non-commercial use; commercial use requires a licence). The game is built on open-source software and bundles the Cormorant and Libre Franklin typefaces under the SIL Open Font License.</p>
    <OpenSourceLicences />
  </>;
}

/** Where a distributed build carries its licence notices (tools/release/third-party-licenses.mjs). */
export const LICENCES_URL = `${import.meta.env.BASE_URL ?? './'}THIRD_PARTY_LICENSES.txt`;

/** The third-party licence notices, read when first opened: they are long, and only release builds carry them. */
function OpenSourceLicences() {
  const [text, setText] = useState<string | null>(null);
  const load = async () => {
    if (text !== null) return;
    try {
      const response = await fetch(LICENCES_URL);
      // A development server answers a missing file with the app's own page.
      const found = response.ok && (response.headers.get('content-type') ?? '').startsWith('text/plain');
      setText(found ? await response.text() : '');
    } catch {
      setText('');
    }
  };
  return <details className="guide-licences" onToggle={(e) => { if (e.currentTarget.open) void load(); }}>
    <summary>Open-source licences</summary>
    {text === null ? <p>Loading…</p>
      : text ? <pre tabIndex={0}>{text}</pre>
      : <p>This build does not carry the licence notices. They ship with the release builds and are listed in THIRD_PARTY_NOTICES.md in the source code.</p>}
  </details>;
}
