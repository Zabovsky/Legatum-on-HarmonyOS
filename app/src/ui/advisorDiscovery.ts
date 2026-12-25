/** One-time lessons for useful optional controls, independent of the Hard AI's chosen orders. */
import { cityAutomationFocus, isExploring } from '../automation';
import { improvementName, isGrow, isHorseMounted, isNoGoldPlayer, itemKey, itemName, siegeExplained, unitClass } from '../data';
import { siegeTier } from '../combat';
import { dealsOn } from '../deals';
import { empireTitle, headNameIfMet } from '../empires';
import { coalitionTarget, DECLARE_AND_JOIN, joinButtonLabel, pactAgainst } from '../rivalWin';
import { tombOnAfterOrders } from '../goalCities';
import { airRestingHeal, airState, airTurnsToHeal, reconBlocker } from '../airWing';
import { siegeBlocker, upgradeCheck } from './UnitImprovements';
import { pendingSpend } from './productionPurchases';
import { isThreat, unqueuedTeams } from '../diplomacy';
import { distance, hexEq, tileIndex } from '../hex';
import { reachTiles } from '../map/reach';
import { aimSteps } from './advisorAim';
import type { Order, PlayerView } from '../types';
import { advisorText } from './advisorModel';
import type { AdvisorContext, AdvisorStep, Practice, Suggestion } from './advisorModel';
import { t } from '../l10n';
import { pluralWord } from '../plural';
import { cityFireIsLethal, upgradeSaves } from '../cityFire';

export const DISCOVERY_IDS = ['cityAutomation', 'autoExplore', 'tileImprovements', 'productionQueue', 'heal', 'autoFire', 'modernize', 'airOperations', 'airHeal', 'teamPing', 'siege', 'projects', 'mapYields', 'cities', 'diplomacy', 'deals', 'quickTrade', 'egyptGrow', 'pillage', 'promotion', 'renameVeteran', 'rivers', 'breachWalls', 'harrying', 'coalition', 'waypoints'] as const;
export type DiscoveryId = typeof DISCOVERY_IDS[number];

/** Using a feature is evidence it is known, even if its lesson was never displayed. */
export function discoveriesUsed(orders: readonly Order[]): DiscoveryId[] {
  const used = new Set<DiscoveryId>();
  const automaticCities = new Set(orders.filter((o) => o.type === 'SetCityAutomation' && o.picked != null).map((o) => (o as Extract<Order, { type: 'SetCityAutomation' }>).city));
  for (const order of orders) {
    if (order.type === 'SetCityAutomation' && order.focus) used.add('cityAutomation');
    if (order.type === 'SetAutomation' && order.automation === 'Explore') used.add('autoExplore');
    if (order.type === 'UpgradeSiege') used.add('siege');
    if (order.type === 'SetProduction' && order.item.kind === 'Project' && !isGrow(order.item)) used.add('projects');
    if ((order.type === 'SetProduction' && isGrow(order.item))
      || (order.type === 'SetProductionQueue' && order.queue.some((item) => isGrow(item)))) used.add('egyptGrow');
    if (order.type === 'UpgradeUnit') used.add('modernize');
    if (order.type === 'AirStrike' || order.type === 'AirRecon' || order.type === 'Rebase') used.add('airOperations');
    if (order.type === 'SetAutoFire' && order.enabled) used.add('autoFire');
    if (order.type === 'SleepUnit' && order.until_healed) used.add('heal');
    if (order.type === 'Pillage') used.add('pillage');
    if (order.type === 'PromoteUnit') used.add('promotion');
    if (order.type === 'RenameUnit') used.add('renameVeteran');
    if (order.type === 'MoveUnitPath' && order.stop_on_block) used.add('waypoints');
    if (order.type === 'SetProductionQueue' && !automaticCities.has(order.city) && order.queue.length > 1) used.add('productionQueue');
    if ((order.type === 'SetProduction' && !automaticCities.has(order.city) && order.item.kind === 'Improvement')
      || (order.type === 'SetProductionQueue' && !automaticCities.has(order.city) && order.queue.some((item) => item.kind === 'Improvement'))) used.add('tileImprovements');
    if (order.type === 'DeclareWar' || order.type === 'ProposeTreaty' || order.type === 'RespondToProposal'
      || order.type === 'WithdrawProposal' || order.type === 'BreakTreaty' || order.type === 'GiveGold') used.add('diplomacy');
    if ((order.type === 'ProposeTreaty' && (order.kind === 'OpenBorders' || (order.gold ?? 0) !== 0 || (order.gold_per_turn ?? 0) !== 0))
      || (order.type === 'BreakTreaty' && order.agreement === 'OpenBorders')) used.add('deals');
  }
  // Joining a coalition queues a declaration with an Alliance offer (the race strip's one confirm), or a pledge to the pact.
  if (orders.some((o) => o.type === 'Coalition' && o.join)) used.add('coalition');
  if (orders.some((o) => o.type === 'DeclareWar') && orders.some((o) => o.type === 'ProposeTreaty' && o.kind === 'Alliance')) used.add('coalition');
  return [...used];
}

export function discoverySuggestion(ctx: AdvisorContext, seen: readonly string[], skipped: readonly string[], practice: Practice): Suggestion | null {
  const v = ctx.view;
  if (ctx.discoveryTurn === v.turn || v.finished || ctx.techOpen || ctx.placingTile != null || (ctx.mode && ctx.mode !== 'normal')) return null;
  const used = discoveriesUsed(ctx.orders);
  // A newly used feature ends optional teaching for this turn, before the React persistence effect runs.
  if (used.some((id) => !seen.includes(id))) return null;
  const known = new Set([...seen, ...skipped, ...used, ...(ctx.yieldsVisible ? ['mapYields'] : [])]);
  const available = (id: DiscoveryId) => !known.has(id);
  const faction = v.players.find((p) => p.id === v.me)?.faction;
  const press = ctx.touch ? t('advisor.press.tap') : t('advisor.press.click');
  const control = (name: Extract<NonNullable<AdvisorStep['target']>, { kind: 'control' }>['name'], value?: string): AdvisorStep['target'] => ({ kind: 'control', name, value });
  const lesson = (id: DiscoveryId, title: string, why: string, steps: AdvisorStep[], current: number): Suggestion =>
    ({ id, title, why, steps, current, acknowledge: true });
  const safe = (pos: { q: number; r: number }) => !v.units.some((u) => u.military && isThreat(v, u.owner) && distance(pos, u.pos) <= 6);
  const cities = v.cities.filter((c) => c.owner === v.me);
  const cityOrder = (id: number) => ctx.orders.some((o) => 'city' in o && o.city === id && (o.type === 'SetProduction' || o.type === 'SetProductionQueue'));
  if (!ctx.placingBuild && available('breachWalls')) {
    const breachActive = v.objective_progress?.some((p) =>
      p.entered
      && !p.era_scored
      && p.current < p.target
      && v.eras?.some((era) =>
        era.era === p.era
        && era.objectives.some((o) => o.slot === p.slot && o.objective?.kind === 'Breach')));
    if (breachActive) {
      const breachedCity = v.cities.find((c) =>
        c.visible
        && c.walls_breached
        && !c.walls
        && !c.is_capital
        && !c.original_capital
        && (c.great_works?.length ?? 0) === 0
        && v.players.some((p) => p.id === c.owner && p.team !== v.team));
      if (breachedCity) {
        return lesson(
          'breachWalls',
          t('advisor.disc.breach.title', { city: breachedCity.name, breach: t('advisor.disc.breach.word') }),
          t('advisor.disc.breach.why', { city: breachedCity.name, walls: itemName({ kind: 'Building', building: 'Walls' }, v.players.find((p) => p.id === breachedCity.owner)?.faction), breach: t('advisor.disc.breach.word') }),
          [
            { instruction: t('advisor.disc.breach.stepCity', { press, city: breachedCity.name }), target: { kind: 'tile', hex: breachedCity.pos } },
            { instruction: t('advisor.disc.breach.stepRace', { press, race: t('advisor.word.race'), breach: t('advisor.disc.breach.word') }), target: control('race') },
          ],
          0,
        );
      }
    }
  }
  // A runaway leader: the race panel's strip under its row offers to join the empires already fighting it.
  if (!ctx.selection && !ctx.placingBuild && available('coalition')) {
    const rival = coalitionTarget(v);
    // Only while the strip shows Declare War and join: no War on them queued yet, and some ally has no diplomacy order from
    // you. Only while that button reads so (`joinButtonLabel`): a member, one already pledged or blocked from joining sees
    // Declare War and offer an Alliance there instead, so this lesson waits.
    const joinLabel = !!rival && joinButtonLabel(v, rival.team, unqueuedTeams(v, ctx.orders, rival.offers.map((o) => o.team)), ctx.orders) === DECLARE_AND_JOIN;
    if (rival && joinLabel && rival.declare && 'action' in rival.declare && !ctx.orders.some((o) => o.type === 'DeclareWar' && o.against === rival.team)
      && unqueuedTeams(v, ctx.orders, rival.offers.map((o) => o.team)).length > 0) {
      const people = headNameIfMet(v, rival.team).replace(/^the /, 'The ');
      return lesson('coalition', t('advisor.disc.coalition.title', { name: headNameIfMet(v, rival.team) }),
        t('advisor.disc.coalition.whyDeclare', { people }),
        [{ instruction: ctx.touch
          ? advisorText('advisor.disc.coalition.stepTap', { race: t('advisor.word.race'), label: DECLARE_AND_JOIN })
          : advisorText('advisor.disc.coalition.stepClick', { race: t('advisor.word.race'), label: DECLARE_AND_JOIN }), target: control('coalition') }], 0);
    }
    // Nobody to ally with yet: Join the coalition is a pledge to the pact (rules 97), shown while you may still join.
    const pact = rival ? pactAgainst(v, rival.team) : null;
    if (rival && pact && !pact.members.includes(v.team) && !pact.join_blocked && pact.launched === undefined
      && !ctx.orders.some((o) => o.type === 'Coalition' || (o.type === 'DeclareWar' && o.against === rival.team))
      && unqueuedTeams(v, ctx.orders, rival.offers.map((o) => o.team)).length === 0) {
      const people = headNameIfMet(v, rival.team).replace(/^the /, 'The ');
      return lesson('coalition', t('advisor.disc.coalition.title', { name: headNameIfMet(v, rival.team) }),
        t('advisor.disc.coalition.whyPact', { people }),
        [{ instruction: ctx.touch
          ? advisorText('advisor.disc.coalition.stepTap', { race: t('advisor.word.race'), label: t('advisor.word.joinCoalition') })
          : advisorText('advisor.disc.coalition.stepClick', { race: t('advisor.word.race'), label: t('advisor.word.joinCoalition') }), target: control('coalition') }], 0);
    }
  }
  if (!ctx.placingBuild && available('promotion')) {
    const promotable = ctx.selection?.kind === 'unit'
      ? v.units.find((u) => u.owner === v.me && u.id === ctx.selection!.id && u.promotion_choices != null)
      : !ctx.selection
        ? v.units.find((u) => u.owner === v.me && u.promotion_choices != null && !ctx.orders.some((o) => o.type === 'PromoteUnit' && o.unit === u.id))
        : undefined;
    if (promotable?.promotion_choices && !ctx.orders.some((o) => o.type === 'PromoteUnit' && o.unit === promotable.id)) {
      const selectedPromotable = ctx.selection?.kind === 'unit' && ctx.selection.id === promotable.id;
      const unitLabel = itemName({ kind: 'Unit', unit: promotable.kind }, faction);
      return lesson(
        'promotion',
        t('advisor.disc.promotion.title', { unit: unitLabel }),
        t('advisor.disc.promotion.why', { unit: unitLabel }),
        [
          { instruction: t('advisor.model.unit.pressYour', { press, unit: unitLabel }), target: { kind: 'tile', hex: promotable.pos } },
          { instruction: advisorText('advisor.disc.promotion.step', { press, tail: t('advisor.disc.promotion.tail') }), target: control('promote') },
        ],
        selectedPromotable ? 1 : 0,
      );
    }
  }
  // The third perk earns the name (the naming ceremony shows it), so the lesson is only for a level 3+ veteran with no name
  // yet (its third perk not taken) that is not being promoted this turn.
  if (!ctx.placingBuild && available('renameVeteran') && ctx.selection?.kind === 'unit') {
    const veteran = v.units.find((u) => u.owner === v.me && u.id === ctx.selection!.id && u.military && (u.level ?? 0) >= 3 && !u.name);
    if (veteran && !ctx.orders.some((o) => (o.type === 'RenameUnit' || o.type === 'PromoteUnit') && o.unit === veteran.id)) {
      const unitLabel = itemName({ kind: 'Unit', unit: veteran.kind }, faction);
      return lesson(
        'renameVeteran',
        t('advisor.disc.rename.title', { unit: unitLabel }),
        t('advisor.disc.rename.why'),
        [{ instruction: advisorText('advisor.disc.rename.step', { press, label: t('ui.unit.common.nameUnit') }), target: control('renameVeteran') }],
        0,
      );
    }
  }
  if (!ctx.placingBuild && available('pillage')) {
    const { selection } = ctx;
    const pillager = v.units.find((u) => u.owner === v.me && u.pillage != null
      && (!selection || (selection.kind === 'unit' && selection.id === u.id))
      && !ctx.orders.some((o) => 'unit' in o && o.unit === u.id)
      && !cityFireIsLethal(v, u));
    if (pillager?.pillage) {
      const p = pillager.pillage;
      const imp = improvementName(p.improvement, false);
      const food = p.food;
      const foodCity = food ? v.cities.find((c) => c.id === food.city)?.name ?? t('advisor.model.why.pillageNearest') : '';
      const payout = p.gold
        ? t('advisor.disc.pillage.payoutGold', { gold: p.gold })
        : food
          ? t('advisor.disc.pillage.payoutFood', { food: food.food, city: foodCity })
        : p.heal
          ? t('advisor.disc.pillage.payoutHeal', { n: p.heal })
          : t('advisor.disc.pillage.payoutStop');
      const selectedPillager = ctx.selection?.kind === 'unit' && ctx.selection.id === pillager.id;
      return lesson('pillage', t('advisor.disc.pillage.title', { imp }),
        t('advisor.disc.pillage.why', { imp, payout }),
        [
          { instruction: t('advisor.model.unit.pressYour', { press, unit: itemName({ kind: 'Unit', unit: pillager.kind }, faction) }), target: { kind: 'tile', hex: pillager.pos } },
          { instruction: t('advisor.model.unit.pressButton', { press, name: t('advisor.word.pillage') }), key: ctx.touch ? undefined : 'Shift+P', target: control('pillage') },
        ],
        selectedPillager ? 1 : 0);
    }
  }
  // After the opening, offer delegation when city management becomes repetitive. A large,
  // mature empire reaches this sooner; a late-era small empire can benefit too.
  if (!ctx.placingBuild && available('cityAutomation') && ((v.turn >= 80 && cities.length >= 3) || v.research.era >= 4)) {
    const city = cities.find((c) => c.population >= 4 && c.detail && c.detail.resistance === 0 && c.occupation_lock == null
      && !cityAutomationFocus(c.id, v, ctx.orders) && !cityOrder(c.id) && safe(c.pos)
      && (!ctx.selection || ctx.selection.kind === 'city' && ctx.selection.id === c.id));
    if (city) return lesson('cityAutomation', t('advisor.disc.cityAutomation.title', { city: city.name }),
      t('advisor.disc.cityAutomation.why'),
      [{ instruction: t('advisor.model.unit.tapTarget', { press, name: city.name }), target: { kind: 'tile', hex: city.pos } },
        { instruction: ctx.touch ? t('advisor.disc.cityAutomation.stepTouch', { automate: t('ui.city.page.automate') }) : t('advisor.disc.cityAutomation.stepMouse', { automate: t('ui.city.page.automate') }), key: ctx.touch ? undefined : 'I', target: control('automate') }],
      ctx.selection?.kind === 'city' && ctx.selection.id === city.id ? 1 : 0);
  }
  if (!ctx.placingBuild && faction === 'Egypt' && available('egyptGrow') && v.turn >= 4 && !tombOnAfterOrders(v, ctx.orders)) {
    const egyptCity = cities.find((c) => {
      const d = c.detail;
      if (!d || c.population > 2 || d.resistance > 0 || c.occupation_lock != null) return false;
      if (d.attacked_last_turn || d.heal_blocked || d.walls_blocked || !safe(c.pos)) return false;
      if (cityAutomationFocus(c.id, v, ctx.orders) || cityOrder(c.id)) return false;
      if (!d.producing || isGrow(d.producing)) return false;
      if (d.turns_to_grow != null || d.yields.total.food - 2 * c.population > 0) return false;
      const growOpt = d.options.find((o) => isGrow(o.item) && !o.resource_blocker);
      if (!growOpt) return false;
      if (growOpt.yields && growOpt.yields.total.food - 2 * c.population <= 0) return false;
      return !ctx.selection || (ctx.selection.kind === 'city' && ctx.selection.id === c.id);
    });
    if (egyptCity) return lesson('egyptGrow', t('advisor.disc.egypt.title', { city: egyptCity.name }),
      t('advisor.disc.egypt.why'),
      [
        { instruction: t('advisor.model.unit.tapTarget', { press, name: egyptCity.name }), target: { kind: 'tile', hex: egyptCity.pos } },
        { instruction: t('advisor.disc.egypt.step', { press, grow: t('ui.city.projects.grow') }), target: control('egyptGrow') },
      ],
      ctx.selection?.kind === 'city' && ctx.selection.id === egyptCity.id ? 1 : 0);
  }
  const city = ctx.selection?.kind === 'city' ? cities.find((c) => c.id === ctx.selection!.id) : undefined;
  if (city?.detail && city.detail.resistance === 0 && city.occupation_lock == null && !cityAutomationFocus(city.id, v, ctx.orders) && !cityOrder(city.id) && safe(city.pos)) {
    const d = city.detail;
    const improvement = d.options.find((o) => o.item.kind === 'Improvement' && o.turns >= 0 && !o.resource_blocker);
    // On the phone a terrain improvement with several free tiles opens the tile aim: the lesson then walks the tile too.
    const aim = improvement ? aimSteps(ctx, city, improvement.item, ctx.orders) : null;
    if (available('tileImprovements') && !d.producing && improvement && improvement.item.kind === 'Improvement' && (!ctx.placingBuild || aim?.placing)) {
      const verb = improvement.improvement?.repair ? t('ui.city.common.repair') : t('ui.city.common.build');
      return lesson('tileImprovements', t('advisor.disc.tiles.title'),
        t('advisor.disc.tiles.why'),
        [{ instruction: t('advisor.disc.tiles.step', { press, verb, name: itemName(improvement.item, faction) }), target: control('build', itemKey(improvement.item)) }, ...aim!.steps],
        aim!.previewed ? 2 : aim!.placing ? 1 : 0);
    }
    if (ctx.placingBuild) return null;
    const goldProject = d.options.find((o) => o.item.kind === 'Project' && o.item.project === 'Gold');
    const economicBuild = d.options.some((o) => (o.item.kind === 'Building' || o.item.kind === 'Wonder' || o.item.kind === 'Improvement') && !o.resource_blocker && o.turns >= 0);
    if (available('projects') && !d.producing && !economicBuild && goldProject) return lesson('projects', t('advisor.disc.projects.title'),
      t('advisor.disc.projects.why'),
      [{ instruction: t('advisor.disc.projects.step', { press, name: itemName(goldProject.item, faction) }), target: control('build', itemKey(goldProject.item)) }], 0);
    // Shift+click on a Gold, Science or Food project runs it rather than queueing it, so the lesson names a build or Grow.
    const next = d.options.find((o) => o.turns >= 0 && !o.resource_blocker && !(o.item.kind === 'Project' && !isGrow(o.item)) && itemKey(o.item) !== (d.producing ? itemKey(d.producing) : ''));
    if (available('productionQueue') && d.producing && d.producing.kind !== 'Project' && (d.production_queue?.length ?? 0) <= 1 && next) return lesson('productionQueue', t('advisor.disc.queue.title'),
      t('advisor.disc.queue.why'),
      [{ instruction: ctx.touch || ctx.touchQueue
        ? t('advisor.disc.queue.stepPress', { press, queue: t('ui.city.detail.queue'), name: itemName(next.item, faction) })
        : t('advisor.disc.queue.stepShift', { build: t('ui.city.common.build'), name: itemName(next.item, faction) }), target: control('queueBuild', itemKey(next.item)) }], 0);
  }
  if (ctx.placingBuild) return null;
  if (city?.detail && city.detail.resistance === 0 && city.occupation_lock == null && !cityAutomationFocus(city.id, v, ctx.orders) && !cityOrder(city.id) && v.turn >= 12 && available('mapYields') && safe(city.pos)) return lesson('mapYields', t('advisor.disc.yields.title'),
    t('advisor.disc.yields.why', { yields: t('ui.map.overlay.yields') }),
    [{ instruction: t('advisor.disc.yields.step', { press, lens: t('ui.map.lensUi.lens'), yields: t('ui.map.overlay.yields') }), target: control('mapYields') }], 0);
  if (!ctx.selection && !ctx.touch && cities.length >= 3 && v.turn >= 20 && available('cities')) return lesson('cities', t('advisor.disc.cities.title'),
    t('advisor.disc.cities.why', { cities: t('ui.menu.cities') }),
    [{ instruction: t('advisor.disc.cities.step', { cities: t('ui.menu.cities') }), key: 'C', target: control('cities') }], 0);
  if (!ctx.selection && ctx.canPing && v.turn >= 3 && available('teamPing')) return lesson('teamPing', t('advisor.disc.ping.title'),
    t('advisor.disc.ping.why'),
    // Once Ping is armed its button reads Cancel ping: the ring leaves it, and the step names the map tap.
    [{ instruction: t('advisor.disc.ping.step', { press, ping: t('advisor.word.ping') }), key: ctx.touch ? undefined : 'P', target: control('ping') },
      { instruction: t('advisor.disc.ping.step2', { press }), target: null }], ctx.pingArmed ? 1 : 0);
  const teamHasNoGold = (team: number) => v.players.some((p) => p.team === team && p.alive && isNoGoldPlayer(v, p.id));
  const metRival = v.diplomacy?.met?.find((team) =>
    team !== v.team && v.players.some((p) => p.team === team && p.alive));
  if (!ctx.selection && metRival != null && available('diplomacy')) {
    const rivalName = empireTitle(v, metRival);
    const noGold = isNoGoldPlayer(v) || teamHasNoGold(metRival);
    const what = t('ui.city.look.diplomacy'), peace = t('ui.city.look.relationPeace');
    const why = dealsOn(v)
      ? (noGold ? t('advisor.disc.diplomacy.whyNoGold', { what, peace }) : t('advisor.disc.diplomacy.whyGold', { what, peace }))
      : t('advisor.disc.diplomacy.whyPlain', { what, peace });
    const instruction = ctx.phone
      ? advisorText('advisor.disc.diplomacy.stepPhone', { race: t('advisor.word.race'), name: rivalName })
      : ctx.touch
        ? advisorText('advisor.disc.diplomacy.stepTap', { press, name: rivalName, what })
        : advisorText('advisor.disc.diplomacy.stepClick', { press, name: rivalName, what });
    return lesson('diplomacy', t('advisor.disc.diplomacy.title', { name: rivalName }), why, [{ instruction, target: control('rivalRow', String(metRival)) }], 0);
  }
  if (!ctx.selection && dealsOn(v) && !available('diplomacy') && available('deals')) {
    const dealKindsFor = (team: number) => (v.diplomacy?.actions ?? [])
      .filter((a) => !a.blocked_reason && a.order.type === 'ProposeTreaty' && a.order.to === team
        && (a.order.kind === 'OpenBorders' || a.order.kind === 'Peace' || a.order.kind === 'Alliance'))
      .map((a) => (a.order.type === 'ProposeTreaty' ? a.order.kind : null))
      .filter((k): k is 'OpenBorders' | 'Peace' | 'Alliance' => k !== null);
    const dealRival = v.diplomacy?.met?.find((team) =>
      team !== v.team && v.players.some((p) => p.team === team && p.alive) && dealKindsFor(team).length > 0);
    if (dealRival != null) {
      const rivalName = empireTitle(v, dealRival);
      const peaceOnly = dealKindsFor(dealRival).every((k) => k === 'Peace');
      const members = v.players.filter((p) => p.team === dealRival && p.alive);
      const canQuote = !!ctx.canSuggestDeal && members.length > 0 && members.every((p) => !p.is_human);
      const noGold = isNoGoldPlayer(v) || teamHasNoGold(dealRival);
      const deal = t('ui.race.empire.makeDeal');
      const instruction = ctx.phone
        ? advisorText('advisor.disc.deals.stepPhone', { race: t('advisor.word.race'), name: rivalName, deal })
        : ctx.touch
          ? advisorText('advisor.disc.deals.stepTap', { press, name: rivalName, deal })
          : advisorText('advisor.disc.deals.stepClick', { press, name: rivalName, deal });
      const what = t('ui.city.look.diplomacy'), peace = t('ui.city.look.relationPeace');
      const why = noGold
        ? (peaceOnly ? t('advisor.disc.deals.whyPeaceOnly', { what, peace }) : t('advisor.disc.deals.whyNoGold', { what }))
        : canQuote
        ? (peaceOnly ? t('advisor.disc.deals.whyQuotePeace', { peace }) : t('advisor.disc.deals.whyQuote'))
        : t('advisor.disc.deals.whyPlain');
      return lesson('deals', t('advisor.disc.deals.title', { name: rivalName }), why, [{ instruction, target: control('rivalRow', String(dealRival)) }], 0);
    }
  }
  if (!ctx.selection && dealsOn(v) && !!ctx.canSuggestDeal && !available('diplomacy') && !available('deals') && available('quickTrade')) {
    const aiDealRivals = (v.diplomacy?.met ?? []).filter((team) => {
      if (team === v.team) return false;
      const members = v.players.filter((p) => p.team === team && p.alive);
      if (members.length === 0 || !members.every((p) => !p.is_human)) return false;
      return (v.diplomacy?.actions ?? []).some((a) => !a.blocked_reason && a.order.type === 'ProposeTreaty' && a.order.to === team
        && (a.order.kind === 'OpenBorders' || a.order.kind === 'Peace' || a.order.kind === 'Alliance'));
    });
    if (aiDealRivals.length >= 2) {
      const quick = t('ui.diplo.panel.quickDeals'), what = t('ui.city.look.diplomacy'), rivals = t('ui.race.rivals');
      const instruction = ctx.phone
        ? advisorText('advisor.disc.quick.stepPhone', { race: t('advisor.word.race'), quick })
        : ctx.touch
          ? advisorText('advisor.disc.quick.stepTouch', { rivals, what, quick })
          : advisorText('advisor.disc.quick.stepMouse', { rivals, what, quick });
      return lesson(
        'quickTrade',
        t('advisor.disc.quick.title', { quick }),
        t('advisor.disc.quick.why', { quick, peace: t('ui.city.look.relationPeace'), press }),
        [{ instruction, target: control('diplomacy') }],
        0,
      );
    }
  }
  // A damaged aircraft with nothing to strike: teach Heal before Recon, since any order (Recon too) stops that turn's healing.
  if (ctx.selection?.kind === 'air' && available('airHeal')) {
    const plane = v.aircraft?.find((p) => p.id === ctx.selection!.id && p.owner === v.me);
    const base = plane && cities.find((c) => c.id === plane.city);
    const heal = plane ? airRestingHeal(plane, ctx.orders)?.total ?? 0 : 0;
    const turns = plane ? airTurnsToHeal(plane, ctx.orders) : null;
    const state = plane && base ? airState(v, base, plane, ctx.orders, ctx.local?.airHeld?.[v.me]) : null;
    if (plane && turns && heal > 0 && state && (state.kind === 'guard' || state.kind === 'idle') && !state.healing && state.targets === 0
      && !ctx.orders.some((o) => 'plane' in o && o.plane === plane.id)) {
      return lesson('airHeal', t('advisor.disc.airHeal.title'),
        t('advisor.disc.airHeal.why', { heal, turns, turnWord: pluralWord(turns, t('names.counted.turn.one'), t('names.counted.turn.many'), t('names.counted.turn.few')) }),
        [{ instruction: t('advisor.disc.airHeal.step', { press, heal: t('ui.unit.common.heal') }), key: ctx.touch ? undefined : 'H', target: control('heal') }], 0);
    }
  }
  if (ctx.selection?.kind === 'air' && available('airOperations')) {
    const plane = v.aircraft?.find((p) => p.id === ctx.selection!.id && p.owner === v.me);
    const base = plane && cities.find((c) => c.id === plane.city);
    if (plane && base && !ctx.orders.some((o) => 'plane' in o && o.plane === plane.id) && !reconBlocker(v, base, plane, ctx.orders)) {
      return lesson('airOperations', t('advisor.disc.air.title'),
        t('advisor.disc.air.why'),
        [{ instruction: advisorText('advisor.disc.air.recon', { press, label: t('ui.unit.air.recon'), tail: t('advisor.disc.air.reconTail') }), key: ctx.touch ? undefined : 'A', target: control('airRecon') }], 0);
    }
  }
  const unit = ctx.selection?.kind === 'unit' ? v.units.find((u) => u.owner === v.me && u.id === ctx.selection!.id)
    : !ctx.selection ? v.units.find((u) => u.owner === v.me && u.kind === 'Scout' && !u.goto && !u.standing_order && !isExploring(u, ctx.orders)) : undefined;
  if (!unit) return null;
  const selected = ctx.selection?.kind === 'unit' && ctx.selection.id === unit.id;
  const openingScout = v.turn === 1 && unit.kind === 'Scout';
  const riversAvailable = selected && available('rivers');
  if (ctx.orders.some((o) => 'unit' in o && o.unit === unit.id)) {
    // The opening Scout gets its move instruction first. Only its accepted move opens the river lesson this turn.
    const moveQueued = openingScout && ctx.orders.some((o) =>
      (o.type === 'MoveUnit' || o.type === 'MoveUnitPath') && o.unit === unit.id);
    return moveQueued && riversAvailable ? riversLesson(v, unit, ctx.touch) : null;
  }
  const unitSteps = (label: string, name: 'explore' | 'heal' | 'autoFire', key: string, tplKey?: string): AdvisorStep[] => [
    { instruction: t('advisor.model.unit.pressYour', { press, unit: itemName({ kind: 'Unit', unit: unit.kind }, faction) }), target: { kind: 'tile', hex: unit.pos } },
    { instruction: tplKey ? advisorText(tplKey, { press, label }) : t('advisor.model.unit.pressButton', { press, name: label }), key: ctx.touch ? undefined : key, target: control(name) },
  ];
  // A unit walled-city fire destroys before anyone moves is offered no Upgrade or Siege (its card has none, #1632),
  // unless the upgrade itself saves it (it lands before the shot).
  if (selected && available('modernize') && (!cityFireIsLethal(v, unit) || upgradeSaves(v, unit))) {
    const balance = pendingSpend(v, ctx.orders, ctx.errors ?? []).available({ type: 'UpgradeUnit', unit: unit.id }, ctx.orders.length);
    const upgrade = upgradeCheck(unit, v, balance.gold, balance.supply);
    if (upgrade && !upgrade.blocker && upgrade.cost != null) {
      const priceText = isNoGoldPlayer(v) ? t('advisor.disc.modernize.priceFree') : t('advisor.disc.modernize.price', { gold: upgrade.cost });
      return lesson('modernize', t('advisor.disc.modernize.title'),
        t('advisor.disc.modernize.why', { unit: itemName({ kind: 'Unit', unit: upgrade.to }, faction), price: priceText }),
        [{ instruction: advisorText('advisor.disc.modernize.step', { press, label: t('ui.unit.improve.upgradeTo', { unit: itemName({ kind: 'Unit', unit: upgrade.to }, faction) }) }), key: ctx.touch ? undefined : 'U', target: control('upgrade') }], 0);
    }
  }
  if (selected && available('siege') && unit.siege_offer && !cityFireIsLethal(v, unit)) {
    const balance = pendingSpend(v, ctx.orders, ctx.errors ?? []).available({ type: 'UpgradeSiege', unit: unit.id }, ctx.orders.length);
    if (!siegeBlocker(unit, v, balance.gold, balance.supply)) return lesson('siege', t('advisor.disc.siege.title'),
      siegeExplained(Math.max(1, siegeTier(v.research.known))),
      [{ instruction: t('advisor.model.unit.pressButton', { press, name: t('ui.unit.improve.siege') }), target: control('siege') }], 0);
  }
  if (selected && available('harrying') && isHorseMounted(unit.kind) && unit.occupation_lock == null) {
    const reach = reachTiles(v, unit);
    const target = v.units.find((e) => {
      if (e.hp <= 0 || !isThreat(v, e.owner)) return false;
      // Skip melee-line targets (anti-mounted counter bonus) so Harrying never advises charging spearmen (#1542).
      if (unitClass(e.kind) === 'Melee') return false;
      const idx = tileIndex(e.pos, v.width, v.height);
      if (idx < 0 || !v.tiles[idx]?.visible || !reach.has(idx)) return false;
      if (v.cities.some((c) => hexEq(c.pos, e.pos) && c.hp > 0)) return false;
      const f = ctx.forecast?.(unit.id, e.pos, 'Melee');
      // When the forecast is available, only advise favourable or even trades (never a losing charge).
      if (f && f.expected_damage_to_defender < f.expected_damage_to_attacker) return false;
      return true;
    });
    if (target) {
      const targetName = itemName({ kind: 'Unit', unit: target.kind }, v.players.find((p) => p.id === target.owner)?.faction);
      return lesson(
        'harrying',
        t('advisor.disc.harry.title'),
        t('advisor.disc.harry.why'),
        [{
          instruction: ctx.touch
            ? t('advisor.disc.harry.stepTouch', { name: targetName })
            : t('advisor.disc.harry.stepMouse', { name: targetName }),
          target: { kind: 'tile', hex: target.pos },
        }],
        0,
      );
    }
  }
  if (selected && available('heal') && unit.hp < 100 && (unit.resting_heal?.total ?? 0) > 0 && unit.standing_order !== 'Heal' && !isExploring(unit, ctx.orders) && safe(unit.pos)
    // Walled-city fire that destroys the unit before anyone moves: resting saves nothing.
    && !cityFireIsLethal(v, unit)) {
    return lesson('heal', t('advisor.disc.heal.title'), t('advisor.disc.heal.why'), unitSteps(t('ui.unit.common.heal'), 'heal', 'H'), 1);
  }
  if (selected && available('autoFire') && unit.ranged > 0 && unit.occupation_lock == null && unit.standing_order !== 'AutoFire'
    && cities.some((c) => hexEq(c.pos, unit.pos))) return lesson('autoFire', t('advisor.disc.autoFire.title'),
    t('advisor.disc.autoFire.why'), unitSteps(t('ui.unit.panel.autoFire'), 'autoFire', 'V'), 1);
  // Waypoints: a mouse player's military unit at the front, beside a friend, with an enemy in sight.
  if (selected && !ctx.touch && available('waypoints') && unit.military && unit.max_moves > 0 && unit.occupation_lock == null
    && v.units.some((f) => f.id !== unit.id && f.owner === v.me && f.military && distance(f.pos, unit.pos) === 1)
    && v.units.some((e) => e.military && isThreat(v, e.owner) && distance(e.pos, unit.pos) <= 4)) {
    return lesson('waypoints', t('advisor.disc.waypoints.title'),
      t('advisor.disc.waypoints.why'),
      [{ instruction: t('advisor.disc.waypoints.step'), target: null }], 0);
  }
  if (available('autoExplore') && !(practice.explore && practice.explore > 0) && v.turn >= 5 && unit.kind === 'Scout'
    && unit.hp >= 80 && unit.occupation_lock == null && !unit.goto && !unit.standing_order && !isExploring(unit, ctx.orders)
    && safe(unit.pos) && v.tiles.some((t) => !t.explored)) return lesson('autoExplore', t('advisor.disc.autoExplore.title'),
    t('advisor.disc.autoExplore.why'), unitSteps(t('ui.unit.panel.autoExplore'), 'explore', 'E', 'advisor.disc.autoExplore.step'), selected ? 1 : 0);
  return riversAvailable && !openingScout ? riversLesson(v, unit, ctx.touch) : null;
}

function riversLesson(v: PlayerView, unit: PlayerView['units'][number], touch: boolean): Suggestion | null {
  const isPassableRiverLand = (t: PlayerView['tiles'][number] | undefined) =>
    !!t && t.explored && (t.river ?? 0) !== 0 && t.terrain != null
    && t.terrain !== 'Ocean' && t.terrain !== 'Coast' && t.terrain !== 'Mountains' && !t.landmark;
  let riverHex: { q: number; r: number } | null = null;
  if (unit.kind === 'Settler') {
    let bestDist = Infinity;
    for (let dr = -5; dr <= 5; dr++) {
      for (let dq = -5; dq <= 5; dq++) {
        const h = { q: unit.pos.q + dq, r: unit.pos.r + dr };
        const d = distance(unit.pos, h);
        if (d > 5 || d >= bestDist) continue;
        const idx = tileIndex(h, v.width, v.height);
        if (idx >= 0 && isPassableRiverLand(v.tiles[idx])) {
          bestDist = d;
          riverHex = h;
        }
      }
    }
  } else if (unit.military) {
    const idx = tileIndex(unit.pos, v.width, v.height);
    if (idx >= 0 && isPassableRiverLand(v.tiles[idx])) {
      riverHex = unit.pos;
    }
  }
  if (!riverHex) return null;
  const inspect = unit.kind === 'Settler'
    ? (touch ? t('advisor.disc.rivers.inspectSettleTouch') : t('advisor.disc.rivers.inspectSettleMouse'))
    : (touch ? t('advisor.disc.rivers.inspectTouch') : t('advisor.disc.rivers.inspectMouse'));
  return {
    id: 'rivers',
    title: t('advisor.disc.rivers.title'),
    why: t('advisor.disc.rivers.why'),
    steps: [{ instruction: inspect, target: { kind: 'tile', hex: riverHex } }],
    current: 0,
    acknowledge: true,
  };
}
