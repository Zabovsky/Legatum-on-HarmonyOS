import { Fragment, useMemo } from 'react';
import type { PlayerView, TechUnlock } from '../types';
import { costInFactionYield, costYield, effectiveTurnLimit, factionItemName, INDIA_CAPITAL_RADIUS, INDIA_NETWORK_RADIUS, INDIA_NETWORK_PERCENT_PER_CITY, INDIA_YIELD_PERCENT_PER_HEX, greatWorkRules, itemDescription, isGreatWork, isNoGoldPlayer, isProductionBuilding, itemName } from '../data';
import { hasUnlimitedAirRange, isAircraft } from '../airText';
import { firstBuildForecast } from '../research';
import { useGame } from '../store';
import { unlockAfterTombOrder } from '../tombForecast';
import { tombOnAfterOrders } from '../goalCities';
import { plainReason, showsWhereToBuild, turnsWord, whereSummary, whereToBuild } from '../whereToBuild';
import { arrivalText, turnsText } from './eraResearch';
import { t } from '../l10n';
import { counted } from '../plural';
import { lockedText, type TechCardUnlock } from './techCardUnlocks';
import { BreakdownTable, Tip, YieldSourceTable } from './index';
import { YIELD_KEYS, YIELD_LABEL } from './bits';
import { Amount, Amounts } from './Amounts';
import type { AmountUnit } from './amountParts';
import { WhereToBuild } from './WhereToBuild';

/** India's city rules, said once above every unlock that adds yields. */
export function IndiaForecastNote({ unlocks }: { unlocks: TechUnlock[] }) {
  if (!unlocks.some((unlock) => YIELD_KEYS.some((k) => unlock.yields[k]))) return null;
  return <p className="research-faction-note">{t('ui.tech.detail.india', { net: INDIA_NETWORK_RADIUS, pct: INDIA_NETWORK_PERCENT_PER_CITY, corrupt: INDIA_YIELD_PERCENT_PER_HEX, radius: INDIA_CAPITAL_RADIUS })}</p>;
}

/** "Population 8 in 9 turns", or what stops it. */
const growth = (population: number, turns: number | null) => (turns === null ? t('ui.tech.detail.popNeedsFood', { n: population }) : t('ui.tech.detail.popIn', { n: population, turns: turnsWord(turns) }));

/** Why there is no first-build forecast. Null when a city could build it: it is known already, or has no research date. */
function noBuildYet(unlock: TechUnlock, tomb: boolean, output: string): string | null {
  const able = unlock.cities?.filter((c) => c.blocker === null) ?? [];
  if (able.some((c) => c.build_turns !== null)) return null;
  if (able.length > 0) return tomb ? t('ui.tech.detail.tombIdle') : t('ui.tech.detail.noOutput', { output });
  return t('ui.tech.detail.noCityYet');
}

export function UnlockDetail({ view, unlock: standing, turns }: { view: PlayerView; unlock: TechUnlock; turns: number | null }) {
  // A Royal Tomb order given this turn changes what every city can put into a build.
  const orders = useGame((s) => s.orders[s.seat]);
  const unlock = useMemo(() => unlockAfterTombOrder(view, orders ?? [], standing), [view, orders, standing]);
  const tomb = tombOnAfterOrders(view, orders ?? []);
  const build = firstBuildForecast(view, unlock, turns);
  const faction = view.players.find((p) => p.id === view.me)?.faction;
  // Egypt builds from surplus Food, not Production: the cost, the forecasts and each city's yields say Food.
  const pay = faction ? costYield(faction) : 'Production';
  const output = pay === 'Food' ? t('ui.tech.detail.surplusFood') : t('ui.tech.detail.production');
  const name = itemName(unlock.item, faction);
  const cost = faction ? costInFactionYield(faction, unlock.cost) : unlock.cost;
  const yieldKeys = YIELD_KEYS.filter((k) => !(pay === 'Food' && k === 'production'));
  // A city short of the resource this uses ("Needs Oil") can't start it, whatever its output: the list above says the same.
  const where = useMemo(() => whereToBuild(view, unlock.item, orders ?? []), [view, orders, unlock]);
  const short = new Map(where.sites.filter((s) => s.short).map((s) => [s.cityId, s.reason]));
  const free = unlock.cities?.filter((c) => !c.blocker && !short.has(c.city)) ?? [];
  const building = unlock.item.kind === 'Building';
  const population = (id: number) => view.cities.find((city) => city.id === id)?.population ?? 0;
  // What is left after feeding the city matters for a building that changes its Food. Germany's production buildings each cost some, which `yields` leaves out.
  const changesFood = unlock.item.kind === 'Building' && (!!unlock.yields.food || (faction === 'Germany' && isProductionBuilding(unlock.item.building)));
  // The Where to build line above already says that no city can, unless the reason is that none has any output.
  const said = showsWhereToBuild(where) && whereSummary(where).kind === 'none' && (tomb || free.length === 0);
  const noBuild = build || said ? null : noBuildYet(unlock, tomb, output);
  const ready = build ? view.turn + build.totalTurns - 1 : 0;
  const late = ready > effectiveTurnLimit(view.turn_limit);
  const first = late ? t('ui.tech.detail.firstLate', { name, when: arrivalText(ready, effectiveTurnLimit(view.turn_limit)) }) : t('ui.tech.detail.firstTurn', { name, turn: ready });
  const benefits = YIELD_KEYS.filter((k) => unlock.yields[k]).map((k) => `${unlock.yields[k] > 0 ? "+" : ""}${unlock.yields[k]} ${YIELD_LABEL[k]}`);
  if (unlock.city_strength) benefits.push(t('ui.tech.detail.cityStrength', { n: unlock.city_strength }));
  if (unlock.unit_strength) benefits.push(t('ui.tech.detail.strength', { n: unlock.unit_strength }));
  if (unlock.unit_ranged) benefits.push(`${unlock.item.kind === 'Unit' && hasUnlimitedAirRange(unlock.item.unit) ? t('ui.tech.detail.rangedAnywhere', { n: unlock.unit_ranged }) : t('ui.tech.detail.rangedRange', { n: unlock.unit_ranged, range: unlock.unit_range })}${unlock.item.kind === 'Unit' && isAircraft(unlock.item.unit) ? '' : t('ui.tech.detail.moves', { n: unlock.unit_moves, moves: counted(unlock.unit_moves ?? 0, t('ui.tech.counted.move.one'), t('ui.tech.counted.move.many'), t('ui.tech.counted.move.few')) })}`);
  if (unlock.siege_bonus) benefits.push(t('ui.tech.detail.siege', { n: unlock.siege_bonus }));
  if (unlock.item.kind === 'Building' && isGreatWork(unlock.item.building)) benefits.push(t('ui.tech.detail.wonderVp'));
  const noGold = isNoGoldPlayer(view);
  if (unlock.item.kind === 'Building' && unlock.item.building === 'Agoge') benefits.push(itemDescription(unlock.item, faction));
  if (unlock.item.kind === 'Building' && unlock.item.building === 'Roadworks') benefits.push(t('ui.tech.detail.roads'));
  // Faction rules that change an ordinary item (Mongol commerce, Byzantine Science, Germany's Markets);
  // replacements already show their own name and numbers.
  const factionNote = faction && unlock.item.kind === 'Building' && unlock.item.building !== 'Agoge' && !factionItemName(faction, unlock.item.building)
    && itemDescription(unlock.item, faction) !== itemDescription(unlock.item, undefined) ? itemDescription(unlock.item, faction) : null;
  return <div className="research-unlock">
    <p><strong>{name}</strong>{benefits.length > 0 && <> · <Amounts text={benefits.join(', ')} /></>}</p>
    {unlock.locked_note ? <p className="research-locked" data-testid="research-locked">{lockedText({ locked: unlock.locked_note, label: unlock.name, kind: unlock.item.kind, unlock } as TechCardUnlock)}</p> : <p>{unlock.cost_breakdown ? <Tip content={<BreakdownTable b={unlock.cost_breakdown} title={t('ui.tech.detail.payCost', { pay })} />}><span><Amount n={cost} unit={pay} /></span></Tip> : <Amount n={cost} unit={pay} />} · {unlock.buy_cost === null ? t('ui.tech.detail.cannotBuy') : <><Amount n={unlock.buy_cost} unit="Gold" />{t('ui.tech.detail.toBuy')}</>}
      {unlock.upgrade_cost !== null && <> · {unlock.upgrade_from ? itemName({ kind: 'Unit', unit: unlock.upgrade_from }, faction) : t('ui.tech.detail.unitWord')}{noGold ? t('ui.tech.detail.upgradeFree') : <>{t('ui.tech.detail.upgradeGold')}<Amount n={unlock.upgrade_cost} unit="Gold" />{t('ui.tech.detail.inTerritory')}</>}</>}</p>}
    {!unlock.locked_note && <WhereToBuild item={unlock.item} preview />}
    {factionNote && <p className="research-faction-note"><Amounts text={factionNote} /></p>}
    {unlock.predecessor && <p>{t('ui.tech.detail.requires', { name: itemName({ kind: 'Building', building: unlock.predecessor }, faction) })}</p>}
    {unlock.item.kind === 'Building' && isGreatWork(unlock.item.building) && <p><Amounts text={greatWorkRules(faction)} /></p>}
    {!!unlock.min_population && <p>{t('ui.tech.detail.needsPop', { n: unlock.min_population, keep: building ? t('ui.tech.detail.notToKeep') : '' })}</p>}
    {/* The headline forecast; its research + build split and assumptions are the breakdown (pillar 5). */}
    {!unlock.locked_note && (build || noBuild) && <p className="research-first-build">{build && turns !== null
      ? <Tip summary={t('ui.tech.detail.tipSplit', { research: turnsText(turns), build: turnsText(build.buildTurns) })} content={<div className="bd">
          <div className="bd-title">{first}</div>
          <div className="bd-row"><span>{t('ui.tech.detail.researchWord')}</span><span>{turnsText(turns)}</span></div>
          <div className="bd-row"><span>{t('ui.tech.detail.buildIn', { city: build.city })}</span><span>{turnsText(build.buildTurns)}</span></div>
          <div className="bd-note">{t('ui.tech.detail.startsAfter')}</div>
        </div>}><span><strong>{first}</strong>{!late && t('ui.tech.detail.firstIn', { city: build.city })}</span></Tip>
      : <span className="muted">{noBuild}</span>}</p>}
    {!unlock.locked_note && unlock.cities && unlock.cities.length > 0 && <details><summary>{t('ui.tech.detail.cityForecasts')}</summary>
      {building && free.length > 0 && <p className="muted">{t('ui.tech.detail.afterBuilt')}</p>}
      <ul className="city-forecasts">{unlock.cities.map((c) => <li key={c.city}>
      <b>{view.cities.find((city) => city.id === c.city)?.name}</b>: {c.blocker ? plainReason(c.blocker) : short.get(c.city) ?? (c.build_turns !== null ? t('ui.tech.detail.buildFromScratch', { turns: turnsWord(c.build_turns) }) : tomb ? t('ui.tech.detail.waitsTomb') : t('ui.tech.detail.noOutputNow', { output }))}
      {!!unlock.min_population && population(c.city) < unlock.min_population && c.turns_to_eight_at_gate != null && <><br /><Tip content={<div className="bd-note">{t('ui.tech.detail.growthNote')}</div>}><span>{t('ui.tech.detail.afterPop', { need: unlock.min_population, n: c.turns_to_eight_at_gate, turns: c.turns_to_eight_at_gate === 1 ? t('ui.tech.detail.turnOne') : t('ui.tech.detail.turnMany') })}</span></Tip></>}
      {building && free.includes(c) && <><br />{yieldKeys.map((k, i) => <Fragment key={k}>{i > 0 && ' · '}<Tip content={<YieldSourceTable yields={c.yields_after} k={k} />}><span><Amount n={c.yields_after.total[k]} unit={YIELD_LABEL[k] as AmountUnit} /></span></Tip></Fragment>)}{changesFood && <><br /><Tip content={<div className="bd-note">{t('ui.tech.detail.surplusLeft')}</div>}><span>{t('ui.tech.detail.surplusLine', { n: c.food_surplus_after })}</span></Tip></>}
        {unlock.yields.food > 0 && c.turns_to_eight_after !== undefined && population(c.city) < 8 && <><br /><Tip content={<div className="bd-note">{t('ui.tech.detail.asIfBuilt', { name })}</div>}><span>{population(c.city) < 6 && c.turns_to_six_after !== undefined && <>{growth(6, c.turns_to_six_after)}<br /></>}{growth(8, c.turns_to_eight_after)}</span></Tip></>}</>}
    </li>)}</ul></details>}
  </div>;
}
