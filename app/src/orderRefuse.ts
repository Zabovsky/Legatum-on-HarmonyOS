// Order refusals: the engine still speaks English; this file paints the already-parsed
// phrase for the player. Regexes and English prefixes stay on the engine source.
import {
  BUILDING_KINDS,
  ENGINE_BUILDING_NAME,
  ENGINE_FACTION_NAMES,
  ENGINE_TECH_NAME,
  ENGINE_UNIT_NAME,
  FACTIONS,
  IMPROVEMENT_INFO,
  IMPROVEMENT_KINDS,
  TECH_NAME,
  TECHS,
  TERRAIN_NAME,
  UNIT_KINDS,
  UNIT_NAME,
  BUILDING_NAME,
  factionItemName,
} from './data';
import { getLanguage, t } from './l10n';
import { peopleCase, peopleName, peopleWith } from './l10n/people';
import type { BuildingKind, ImprovementKind, Terrain, UnitKind } from './types';

const EXACT: Record<string, string> = {
  'Only one world wonder can be queued per empire': 'ui.refuse.oneWonderQueued',
  'A wonder tile can only be queued once': 'ui.refuse.wonderTileOnce',
  'A production queue can contain at most 50 items': 'ui.refuse.queueMax',
  'Build Walls first.': 'ui.refuse.buildWallsFirst',
  'Build Walls first': 'ui.refuse.buildWallsFirstBare',
  'Choose a tile for this wonder': 'ui.refuse.chooseWonderTile',
  "Only in Byzantium's first capital": 'ui.refuse.constantinopleOnly',
  'The Walls of Constantinople keep these Walls': 'ui.refuse.constantinopleKeeps',
  'This empire has already completed its world wonder': 'ui.refuse.wonderDone',
  'This empire has already completed its world wonder.': 'ui.refuse.wonderDoneStop',
  'The Mongols never build Walls': 'ui.refuse.mongolsNoWalls',
  'The Inca use no Gold.': 'ui.refuse.incaNoGold',
  'The Inca use no Gold': 'ui.refuse.incaNoGoldBare',
  'Only Egyptian cities can choose Grow': 'ui.refuse.egyptGrow',
  'Egyptian cities use Grow instead': 'ui.refuse.egyptNoFood',
  'Workshops, Forges and Factories do nothing for Egypt, which has no Production': 'ui.refuse.egyptNoWorkshop',
  'No people can build the Rice Storehouse yet': 'ui.refuse.noRice',
  'Only India can build the Imperial Diwan': 'ui.refuse.onlyIndiaDiwan',
  'Only Mongols can build the Yam Relay Station': 'ui.refuse.onlyMongolsYam',
  'Only Byzantium can build the Walls of Constantinople': 'ui.refuse.onlyByzantiumWalls',
  'No people trains the Heir to the Throne': 'ui.refuse.noHeir',
  'Rome cannot train or buy Settlers; full-health melee veterans can found cities': 'ui.refuse.romeNoSettler',
  'The Aztecs cannot train horse-mounted units; Early Tanks, Tanks and later armour are allowed': 'ui.refuse.aztecNoHorses',
  'Only Sparta can build an Agoge': 'ui.refuse.onlySpartaAgoge',
  'That tile is off the map': 'ui.refuse.tileOffMap',
  'that tile is off the map': 'ui.refuse.tileOffMapLower',
  'That tile already holds a wonder': 'ui.refuse.tileHasWonder',
  'A wonder occupies that tile': 'ui.refuse.wonderOccupies',
  'That terrain cannot be improved': 'ui.refuse.terrainNoImprove',
  'That tile is already improved': 'ui.refuse.tileImproved',
  'This building does not use a wonder tile': 'ui.refuse.notWonderTile',
  'No room for the new unit: move a unit away from the city': 'ui.refuse.noRoom',
  'Units upgrade only in your own cities.': 'ui.refuse.upgradeOwnCities',
  'units upgrade only in own territory': 'ui.refuse.upgradeTerritory',
  'already at full health: there is nothing to heal': 'ui.refuse.alreadyFull',
  'it does not heal here: closed foreign territory': 'ui.refuse.noHealClosed',
  'automatic fire needs a ranged unit in one of your cities': 'ui.refuse.autoFireNeed',
  'route must end at the destination': 'ui.refuse.routeEnd',
  'route must step between neighbouring tiles without loops': 'ui.refuse.routeSteps',
  'route must use explored, passable terrain': 'ui.refuse.routePassable',
  'route must not pass through a known enemy': 'ui.refuse.routeEnemy',
  'destination is impassable': 'ui.refuse.destImpassable',
  'only Scouts and military units can auto-explore': 'ui.refuse.onlyExplore',
  'stopping automation must clear its flag': 'ui.refuse.stopAutoClear',
  'auto-explore route must use known passable terrain': 'ui.refuse.explorePassable',
  'auto-explore route crosses closed borders': 'ui.refuse.exploreBorders',
  'destination is off the map': 'ui.refuse.destOffMap',
  'destination cannot be reached': 'ui.refuse.destUnreachable',
  'Cannot attack from closed foreign territory': 'ui.refuse.attackClosed',
  'Embarked units cannot make ranged attacks': 'ui.refuse.embarkedRanged',
  'Siege is equipped only in your own territory': 'ui.refuse.siegeTerritory',
  'Not your unit': 'ui.refuse.notYourUnit',
  'No veteran promotion ready': 'ui.refuse.noPromotion',
  'Unit name cannot contain control or invisible formatting characters': 'ui.refuse.nameControls',
  'Unit name cannot be empty': 'ui.refuse.nameEmpty',
  'Roman founder needs at least one promotion': 'ui.refuse.romanPromotion',
  'The settler is off the map': 'ui.refuse.settlerOffMap',
  'Finish the technology tree before choosing a Science yield': 'ui.refuse.scienceAfterTree',
  'Only one Age card can be paid in a turn': 'ui.refuse.oneAgeCard',
  'Only Russia can enact Scorched Earth': 'ui.refuse.onlyRussiaScorched',
  'Only an empire whose goal is the New Fire can kindle it': 'ui.refuse.onlyNewFire',
  'Only an empire with Sakoku can close the country': 'ui.refuse.onlySakoku',
  'Only Egypt can build the Royal Tomb': 'ui.refuse.onlyEgyptTomb',
  'Only Athens can share the learning': 'ui.refuse.onlyAthensShare',
  'Only Sparta can honour its veterans': 'ui.refuse.onlySpartaHonour',
  'Only the Celts can raise the warbands': 'ui.refuse.onlyCeltsWarbands',
  'Only Byzantium can buy cities': 'ui.refuse.onlyByzantiumBuy',
  'No such unit of yours': 'ui.refuse.noSuchUnit',
  'No such aircraft of yours': 'ui.refuse.noSuchAircraft',
  'No such city of yours': 'ui.refuse.noSuchCity',
  'No such city': 'ui.refuse.noSuchCityBare',
  'no such unit': 'ui.refuse.noSuchUnitLower',
  'no such city': 'ui.refuse.noSuchCityLower',
  'no such empire': 'ui.refuse.noSuchEmpire',
  'That unit is not yours': 'ui.refuse.unitNotYours',
  'your empire has been eliminated': 'ui.refuse.youEliminated',
  'Your empire has been eliminated': 'ui.refuse.youEliminatedCap',
  'Cannot found a city here': 'ui.refuse.cannotFoundHere',
  'Only Settlers found cities': 'ui.refuse.onlySettlersFound',
  'Only Settlers or Roman melee veterans found cities': 'ui.refuse.settlersOrRome',
  'Too close to another city to found one here': 'ui.refuse.foundTooCloseUnknown',
  'destination cannot be reached with the current borders': 'ui.refuse.destBorders',
  'route crosses closed borders': 'ui.refuse.routeClosed',
  'auto-explore route must move one tile at a time without revisiting and fit this turn\'s moves': 'ui.refuse.exploreSteps',
  'tile is off the map': 'ui.refuse.tileOffMapBare',
  'target is off the map': 'ui.refuse.targetOffMap',
  'target is not visible': 'ui.refuse.targetHidden',
  'you are not at War with its owner; declare War first to attack there': 'ui.refuse.needWar',
  'no enemy unit or city to attack there': 'ui.refuse.noTarget',
  'the unit cannot act this turn': 'ui.refuse.cannotAct',
  'only land military units (not Scouts) can pillage': 'ui.refuse.pillageWho',
  'cannot pillage a city centre': 'ui.refuse.pillageCentre',
  "tile is not owned by an empire at War with you": 'ui.refuse.pillageOwner',
  "you must be at War with the tile's owner to pillage": 'ui.refuse.pillageWar',
  "barbarians don't attack the Celts": 'ui.refuse.celtsSafe',
  'there is no improvement on this tile': 'ui.refuse.noImprovement',
  'aquaculture cannot be pillaged': 'ui.refuse.aquaPillage',
  'fishing boats cannot be pillaged': 'ui.refuse.boatsPillage',
  'this improvement is already pillaged': 'ui.refuse.alreadyPillaged',
  'Ranged units can\'t capture cities; move a melee unit in': 'ui.refuse.rangedNoCapture',
  'aircraft rebase only to your own cities': 'ui.refuse.rebaseOwn',
  'it is already based there': 'ui.refuse.alreadyBased',
  'No route to that tile.': 'ui.refuse.noRoute',
  'This route already ends in an attack. Right-click without Shift to start a new route.': 'ui.refuse.routeEndsAttack',
  'This route ends on an enemy. Right-click without Shift to start a new route.': 'ui.refuse.routeEndsEnemy',
  'Nothing to fire on there: pick an enemy military unit, city or camp in range.': 'ui.refuse.nothingToFire',
  'Already at full health: nothing to heal.': 'ui.refuse.healFull',
  'Closed foreign territory: nothing heals here. Leave it first.': 'ui.refuse.healClosed',
  'Embarked units cannot make ranged attacks. Disembark onto land first.': 'ui.refuse.embarkedRangedLand',
  'Not while the city is under attack.': 'ui.refuse.wallsUnderAttack',
  'Walls must be built with Production; they can\'t be bought.': 'ui.refuse.wallsNotBought',
  'Egypt builds ordinary buildings with surplus Food; Gold cannot buy them': 'ui.refuse.egyptBuyFood',
  'Explore a tile before buying it: only an explored tile can be bought': 'ui.refuse.buyExplore',
  'That tile already belongs to a city': 'ui.refuse.tileOwned',
  'This faction goal is switched off': 'ui.refuse.goalOff',
  'Scorched Earth has already been enacted': 'ui.refuse.scorchedDone',
  'The New Fire has already been kindled': 'ui.refuse.fireDone',
  'The country is already closed': 'ui.refuse.alreadyClosed',
  'The country is already open': 'ui.refuse.alreadyOpen',
  'You hold a Courier Hall: its open road contradicts closing the country': 'ui.refuse.courierHall',
  'Honour the Veterans is already complete': 'ui.refuse.honourDone',
  'Only soldiers retire with honour': 'ui.refuse.onlySoldiersRetire',
  'A veteran retires in one of your cities with an Agoge': 'ui.refuse.retireAgoge',
  'Raising warbands needs a city to raise its camps in': 'ui.refuse.warbandsCity',
  'Every city already has a wild camp': 'ui.refuse.everyCamp',
  'No city has a free tile for a new wild camp': 'ui.refuse.noCampTile',
  'Your cities without a wild camp have no free tile for one': 'ui.refuse.noWildTile',
  'The learning has already been shared': 'ui.refuse.learningDone',
  'No rival empire is left to receive it': 'ui.refuse.noRivalShare',
  'The Royal Tomb is not being built': 'ui.refuse.tombNotBuilding',
  'The Royal Tomb is already being built': 'ui.refuse.tombBuilding',
  'The Royal Tomb needs a city': 'ui.refuse.tombNeedsCity',
  'You have no free technologies to choose': 'ui.refuse.noFreeTechs',
  'Choose at least one technology': 'ui.refuse.chooseTech',
  'That action is already ordered this turn': 'ui.refuse.actionOrdered',
  'Buying cities is not in this game': 'ui.refuse.buyCityOff',
  'a gift must be at least 1 Gold': 'ui.refuse.giftMin',
  'you cannot give Gold to yourself': 'ui.refuse.giftSelf',
  'already at full health': 'ui.refuse.alreadyFullBare',
  'cannot attack from closed foreign territory': 'ui.refuse.attackClosedLower',
  'scouts cannot upgrade': 'ui.refuse.scoutsNoUpgrade',
  'cannot shoot a friendly tile': 'ui.refuse.friendlyShot',
};

/** Engine English name → the name the player reads. Unknown names stay as the engine wrote them. */
export function displayEngineName(english: string): string {
  const name = english.trim();
  if (!name || getLanguage() === 'en') return name;
  for (const kind of UNIT_KINDS) {
    if (ENGINE_UNIT_NAME[kind] === name) return UNIT_NAME[kind];
  }
  for (const kind of BUILDING_KINDS) {
    if (ENGINE_BUILDING_NAME[kind] === name) return BUILDING_NAME[kind];
  }
  for (const tech of TECHS) {
    if (ENGINE_TECH_NAME[tech] === name) return TECH_NAME[tech];
  }
  for (const kind of IMPROVEMENT_KINDS) {
    const info = IMPROVEMENT_INFO[kind as ImprovementKind];
    if (info?.name === name) return t(`names.improvement.${kind}`);
    if (info?.upgradedName === name) return t(`names.improvementUpgraded.${kind}`);
  }
  for (const faction of FACTIONS) {
    const replacements = ENGINE_FACTION_NAMES[faction];
    if (!replacements) continue;
    for (const [kind, engine] of Object.entries(replacements)) {
      if (engine === name) return factionItemName(faction, kind as BuildingKind | UnitKind) ?? name;
    }
  }
  if (name === 'Grow') return t('ui.city.projects.grow');
  if (name === 'Gold project') return t('ui.city.projects.gold');
  if (name === 'Science project') return t('ui.city.projects.science');
  if (name === 'Food project') return t('ui.city.projects.food');
  for (const terrain of Object.keys(TERRAIN_NAME) as Terrain[]) {
    if (terrain === name) return TERRAIN_NAME[terrain];
  }
  const upgrade = /^Upgrade (.+)$/.exec(name);
  if (upgrade) return t('ui.refuse.upgradeNamed', { walls: displayEngineName(upgrade[1]!) });
  return name;
}

function peopleDisplay(english: string): string {
  if (english === 'an unknown empire' || english === 'A rival') return t('ui.refuse.unknownEmpire');
  return peopleName(english);
}

function exact(text: string): string | null {
  const key = EXACT[text];
  return key ? t(key) : null;
}

/** Translate a production blocker the engine already wrote in English. */
export function localizeWhy(reason: string): string {
  const raw = reason.trim();
  if (getLanguage() === 'en') return raw;
  const hit = exact(raw) ?? exact(raw.replace(/\.+$/, ''));
  if (hit) return hit.replace(/\.+$/, '');

  let m = /^(?:\w[\w ]*? needs|Requires) population (\d+) \(currently (\d+)\)$/.exec(raw);
  if (m) return t('ui.refuse.whyPop', { need: m[1], have: m[2] });
  m = /^(.+?) needs population (\d+) \(Mass Conscription; currently (\d+)\)$/.exec(raw);
  if (m) return t('ui.refuse.whyConscription', { item: displayEngineName(m[1]!), need: m[2], have: m[3] });
  m = /^(.+?) needs population (\d+) \(currently (\d+)\)$/.exec(raw);
  if (m) return t('ui.refuse.whyItemPop', { item: displayEngineName(m[1]!), need: m[2], have: m[3] });
  m = /^Requires (\d+) owned (.+) buildings \(currently (\d+)\)$/.exec(raw);
  if (m) return t('ui.refuse.whyOwned', { n: m[1], kind: displayEngineName(m[2]!), have: m[3] });
  m = /^Requires (.+) to build (.+)$/.exec(raw);
  if (m) return t('ui.refuse.whyRequiresToBuild', { tech: displayEngineName(m[1]!), item: displayEngineName(m[2]!) });
  m = /^Requires (.+)$/.exec(raw);
  if (m) return t('ui.refuse.whyRequires', { what: displayEngineName(m[1]!) });
  m = /^Build Upgrade (.+) instead\.?$/.exec(raw);
  if (m) return t('ui.refuse.whyUpgradeWalls', { walls: displayEngineName(m[1]!) });
  m = /^Build in a city with (.+)$/.exec(raw);
  if (m) return t('ui.refuse.whyBuildWith', { building: displayEngineName(m[1]!) });
  m = /^The (.+) already stands in this city$/.exec(raw);
  if (m) return t('ui.refuse.whyAlreadyStands', { building: displayEngineName(m[1]!) });
  m = /^World wonder (under construction|queued) in (.+); only one per empire$/.exec(raw);
  if (m) return t(m[1] === 'queued' ? 'ui.refuse.whyWonderQueued' : 'ui.refuse.whyWonderBuilding', { city: m[2] });
  m = /^(.+) was completed by (.+); only one can stand in the world$/.exec(raw);
  if (m) return t('ui.refuse.whyWonderTaken', { wonder: displayEngineName(m[1]!), who: peopleDisplay(m[2]!) });
  m = /^Walls are at maximum fortification \(\+(\d+)%\)\.?$/.exec(raw);
  if (m) return t('ui.refuse.whyWallsMax', { n: m[1] });
  m = /^The Yam Relay Station already stands in (.+)$/.exec(raw);
  if (m) return t('ui.refuse.whyYamHere', { city: m[1] });
  m = /^The Yam Relay Station stands in (.+); retake the city instead$/.exec(raw);
  if (m) return t('ui.refuse.whyYamRetake', { city: m[1] });
  m = /^The Yam Relay Station is already being built in (.+)$/.exec(raw);
  if (m) return t('ui.refuse.whyYamBuilding', { city: m[1] });
  m = /^The Yam Relay Station stands on unclaimed land (.+): reclaim that tile$/.exec(raw);
  if (m) return t('ui.refuse.whyYamUnclaimed', { place: m[1] });
  m = /^The Imperial Diwan stands in (.+); retake that city instead$/.exec(raw);
  if (m) return t('ui.refuse.whyDiwanRetake', { city: m[1] });
  m = /^Build a Revenue Office in (.+) first$/.exec(raw);
  if (m) return t('ui.refuse.whyDiwanOffice', { city: m[1] });
  m = /^The Imperial Diwan is already being built in (.+)$/.exec(raw);
  if (m) return t('ui.refuse.whyDiwanBuilding', { city: m[1] });
  m = /^Does nothing for (.+)$/.exec(raw);
  if (m) return t('ui.refuse.whyDoesNothing', { who: peopleCase(m[1]!, 'dat') });
  m = /^The hangar is full: a city bases (\d+) aircraft$/.exec(raw);
  if (m) return t('ui.refuse.whyHangar', { n: m[1] });
  m = /^No (\w+) to spare: all (\d+) of your \1 are in use\.(.*)$/s.exec(raw);
  if (m) return t('ui.refuse.whyNoSpare', { resource: m[1], n: m[2], rest: localizeWhyRest(m[3] ?? '') });
  m = /^no (\w+) to spare: all (\d+) of your \1 are in use\.(.*)$/s.exec(raw);
  if (m) return t('ui.refuse.whyNoSpare', { resource: m[1], n: m[2], rest: localizeWhyRest(m[3] ?? '') });
  m = /^Needs 1 (\w+): you have none yet\.(.*)$/s.exec(raw);
  if (m) return t('ui.refuse.whyNeedNone', { resource: m[1], rest: localizeWhyRest(m[2] ?? '') });
  m = /^Needs 1 (\w+): the Levy takes all your \1 until turn (\d+)\.?$/.exec(raw);
  if (m) return t('ui.refuse.whyLevy', { resource: m[1], turn: m[2] });
  m = /^Needs (\w+): (.+) reveals \1 on the map$/.exec(raw);
  if (m) return t('ui.refuse.whyNeedReveal', { resource: m[1], tech: displayEngineName(m[2]!) });
  m = /^No (\w+) to spare$/.exec(raw);
  if (m) return t('ui.refuse.whyNoSpareShort', { resource: m[1] });
  m = /^That tile isn't owned by (.+)$/.exec(raw);
  if (m) return t('ui.refuse.whyTileOwner', { city: m[1] });
  m = /^Only worked tiles can be improved: within (\d+) tiles of (.+)$/.exec(raw);
  if (m) return t('ui.refuse.whyWorkedTiles', { n: m[1], city: m[2] });
  m = /^(.+) is already improved$/.exec(raw);
  if (m) return t('ui.refuse.whyResourceImproved', { resource: m[1] });
  m = /^(.+) needs a (.+), not a (.+)$/.exec(raw);
  if (m) return t('ui.refuse.whyNeedImprove', { resource: m[1], need: displayEngineName(m[2]!), got: displayEngineName(m[3]!) });
  m = /^That tile needs a (.+), not a (.+)$/.exec(raw);
  if (m) return t('ui.refuse.whyTileImprove', { need: displayEngineName(m[1]!), got: displayEngineName(m[2]!) });
  m = /^Choose land owned by (.+) within three tiles, outside its centre$/.exec(raw);
  if (m) return t('ui.refuse.whyWonderLand', { city: m[1] });
  m = /^(.+) already bought something this turn$/.exec(raw);
  if (m) return t('ui.refuse.alreadyBought', { city: m[1] });
  m = /^(.+) is already researched$/.exec(raw);
  if (m) return t('ui.refuse.alreadyResearched', { tech: displayEngineName(m[1]!) });
  m = /^(.+) is not available to research$/.exec(raw);
  if (m) return t('ui.refuse.notAvailableResearch', { tech: displayEngineName(m[1]!) });
  m = /^(.+) appears more than once in the research queue$/.exec(raw);
  if (m) return t('ui.refuse.researchDup', { tech: displayEngineName(m[1]!) });
  m = /^(.+) has no upgrade$/.exec(raw);
  if (m) return t('ui.refuse.noUpgrade', { unit: displayEngineName(m[1]!) });
  m = /^(.+) has no ranged attack$/.exec(raw);
  if (m) return t('ui.refuse.noRanged', { unit: displayEngineName(m[1]!) });
  m = /^(.+) cannot have Siege$/.exec(raw);
  if (m) return t('ui.refuse.noSiege', { unit: displayEngineName(m[1]!) });
  m = /^(.+) already has Siege$/.exec(raw);
  if (m) return t('ui.refuse.hasSiege', { unit: displayEngineName(m[1]!) });
  m = /^upgrade costs (\d+) Gold, you have (-?\d+)$/.exec(raw);
  if (m) return t('ui.refuse.upgradeGold', { cost: m[1], gold: m[2] });
  m = /^Siege costs (\d+) Gold, you have (-?\d+)$/.exec(raw);
  if (m) return t('ui.refuse.siegeGold', { cost: m[1], gold: m[2] });
  m = /^Needs (\d+) Gold: you have (-?\d+)$/.exec(raw);
  if (m) return t('ui.refuse.needGold', { cost: m[1], gold: m[2] });
  m = /^Roman founder needs full health \((\d+) of (\d+)\)$/.exec(raw);
  if (m) return t('ui.refuse.romanHealth', { hp: m[1], max: m[2] });
  m = /^Cannot found a city on (.+)$/.exec(raw);
  if (m) return t('ui.refuse.cannotFoundOn', { what: displayEngineName(m[1]!) });
  m = /^This tile belongs to (.+)$/.exec(raw);
  if (m) return t('ui.refuse.tileBelongs', { who: peopleDisplay(m[1]!) });
  m = /^(.+) was founded by you$/.exec(raw);
  if (m) return t('ui.refuse.foundedByYou', { city: m[1] });
  m = /^(.+) is an original capital and cannot be razed$/.exec(raw);
  if (m) return t('ui.refuse.originalCapital', { city: m[1] });
  m = /^(.+) can be razed from the turn after its capture$/.exec(raw);
  if (m) return t('ui.refuse.razeAfterCapture', { city: m[1] });
  m = /^(.+) has been eliminated$/.exec(raw);
  if (m) return t('ui.refuse.eliminated', { who: m[1] });
  m = /^building (.+); needs population 2 \(currently (\d+)\)$/.exec(raw);
  if (m) return t('ui.refuse.whyBuildingPop', { item: displayEngineName(m[1]!), have: m[2] });
  m = /^upgrading to (.+) needs (.+)$/.exec(raw);
  if (m) return t('ui.refuse.upgradeNeeds', { unit: displayEngineName(m[1]!), tech: displayEngineName(m[2]!) });
  m = /^upgrading to (.+): (.+)$/.exec(raw);
  if (m) return t('ui.refuse.upgradeWhy', { unit: displayEngineName(m[1]!), why: localizeWhy(m[2]!) });
  m = /^(.+) cannot upgrade to (.+)$/.exec(raw);
  if (m) return t('ui.refuse.cannotUpgradeTo', { unit: displayEngineName(m[1]!), to: displayEngineName(m[2]!) });
  m = /^(.+) needs no Siege: it already does full damage to Walls up to level (.+)\.?$/.exec(raw);
  if (m) return t('ui.refuse.siegeUnneeded', { unit: displayEngineName(m[1]!), level: m[2] });
  m = /^Siege needs (.+)$/.exec(raw);
  if (m) return t('ui.refuse.siegeNeeds', { tech: displayEngineName(m[1]!) });
  m = /^Siege: (.+)$/.exec(raw);
  if (m) return t('ui.refuse.siegeWhy', { why: localizeWhy(m[1]!) });
  m = /^Not enough Gold to upgrade to (.+): costs (\d+)$/.exec(raw);
  if (m) return t('ui.refuse.airUpgradeGold', { unit: displayEngineName(m[1]!), cost: m[2] });
  m = /^Not enough Gold: costs (\d+) Gold; you have (-?\d+) \(need (\d+) more\)$/.exec(raw);
  if (m) return t('ui.refuse.notEnoughGold', { cost: m[1], gold: m[2], need: m[3] });
  m = /^Not enough Gold: the tile costs (\d+) Gold; you have (-?\d+) \(need (\d+) more\)$/.exec(raw);
  if (m) return t('ui.refuse.tileGold', { cost: m[1], gold: m[2], need: m[3] });
  m = /^This city's (.+) is idle \(no (.+)\)\. (?:An? )?(.+) needs a working (.+)$/.exec(raw);
  if (m) return t('ui.refuse.idleWorks', { lower: displayEngineName(m[1]!), resource: m[2], item: displayEngineName(m[3]!), again: displayEngineName(m[4]!) });
  m = /^(.+) can buy only unowned tiles next to its borders, within (\d+) tiles$/.exec(raw);
  if (m) return t('ui.refuse.buyTileRange', { city: m[1], n: m[2] });
  m = /^(.+) can't buy military units while an enemy unit is within (\d+) tiles$/.exec(raw);
  if (m) return t('ui.refuse.buyUnderThreat', { city: m[1], n: m[2] });
  m = /^(.+) cannot be bought$/.exec(raw);
  if (m) return t('ui.refuse.cannotBuy', { item: displayEngineName(m[1]!) });
  m = /^(.+) is resisting occupation$/.exec(raw);
  if (m) return t('ui.refuse.resisting', { city: m[1] });
  m = /^Occupied: (.+) builds and buys nothing until Peace with (.+)$/.exec(raw);
  if (m) return t('ui.refuse.occupiedCity', { city: m[1], who: peopleDisplay(m[2]!) });
  m = /^Occupied: builds nothing until Peace with (.+)$/.exec(raw);
  if (m) return t('ui.refuse.occupiedBuild', { who: peopleDisplay(m[1]!) });
  m = /^(.+) requires (.+) queued before it$/.exec(raw);
  if (m) return t('ui.refuse.researchQueuedNeed', { tech: displayEngineName(m[1]!), need: localizeTechList(m[2]!) });
  m = /^(.+) requires (.+)$/.exec(raw);
  if (m) return t('ui.refuse.researchNeed', { tech: displayEngineName(m[1]!), need: localizeTechList(m[2]!) });
  m = /^(.+) is in the (.+) era: finish the (.+) era first$/.exec(raw);
  if (m) return t('ui.refuse.researchEra', { tech: displayEngineName(m[1]!), era: m[2], need: m[3] });
  m = /^(.+) is in the (.+) era: queue the rest of the (.+) era before it$/.exec(raw);
  if (m) return t('ui.refuse.researchEraQueue', { tech: displayEngineName(m[1]!), era: m[2], need: m[3] });
  m = /^(.+) is chosen more than once$/.exec(raw);
  if (m) return t('ui.refuse.freeTechDup', { tech: displayEngineName(m[1]!) });
  m = /^(.+) is not among the free technologies offered$/.exec(raw);
  if (m) return t('ui.refuse.freeTechMissing', { tech: displayEngineName(m[1]!) });
  m = /^You can choose at most (\d+) free technologies$/.exec(raw);
  if (m) return t('ui.refuse.freeTechMax', { n: m[1] });
  m = /^Too close to another city: cities must be at least (\d+) tiles apart$/.exec(raw);
  if (m) return t('ui.refuse.foundGapEngine', { n: m[1] });
  m = /^Too close to (.+) \((\d+) tiles? away\): cities must be at least (\d+) tiles apart$/.exec(raw);
  if (m) return t('ui.refuse.foundNearEngine', { city: m[1], d: m[2], n: m[3] });
  m = /^(Only Settlers(?: or Roman melee veterans)?) found cities, not (.+)$/.exec(raw);
  if (m) return t('ui.refuse.foundWrongUnit', { who: t(m[1]!.includes('Roman') ? 'ui.refuse.settlersOrRome' : 'ui.refuse.onlySettlersFound'), unit: displayEngineName(m[2]!) });
  m = /^Your (.+) already has an order this turn \(one per (unit|aircraft)\)$/.exec(raw);
  if (m) return t(m[2] === 'aircraft' ? 'ui.refuse.orderOnceAir' : 'ui.refuse.orderOnce', { unit: displayEngineName(m[1]!) });
  m = /^(.+) is in allied city (.+); it must move out this turn$/.exec(raw);
  if (m) return t('ui.refuse.alliedCity', { unit: displayEngineName(m[1]!), city: m[2] });
  m = /^Allied units can pass through (.+) but can't stop there\.$/.exec(raw);
  if (m) return t('ui.refuse.alliedPass', { city: m[1] });
  m = /^target is out of range: (\d+) tiles away, range (\d+)$/.exec(raw);
  if (m) return t('ui.refuse.outOfRange', { dist: m[1], range: m[2] });
  m = /^target is out of range: (\d+) tiles from (.+), range (\d+)$/.exec(raw);
  if (m) return t('ui.refuse.outOfRangeFrom', { dist: m[1], city: m[2], range: m[3] });
  m = /^(.+) cannot strike$/.exec(raw);
  if (m) return t('ui.refuse.cannotStrike', { unit: displayEngineName(m[1]!) });
  m = /^(.+) is not an aircraft: only aircraft can scout from the air$/.exec(raw);
  if (m) return t('ui.refuse.notAircraft', { unit: displayEngineName(m[1]!) });
  m = /^pick a tile away from (.+)$/.exec(raw);
  if (m) return t('ui.refuse.pickAway', { city: m[1] });
  m = /^(.+) is being razed this turn$/.exec(raw);
  if (m) return t('ui.refuse.razingNow', { city: m[1] });
  m = /^(.+)'s hangar is full \((\d+) aircraft\)$/.exec(raw);
  if (m) return t('ui.refuse.hangarFullCity', { city: m[1], n: m[2] });
  m = /^(.+) cannot take veteran promotions$/.exec(raw);
  if (m) return t('ui.refuse.noVeteran', { unit: displayEngineName(m[1]!) });
  m = /^(.+) cannot receive a veteran name$/.exec(raw);
  if (m) return t('ui.refuse.noVetName', { unit: displayEngineName(m[1]!) });
  m = /^(.+) is not an available promotion \(choose (.+) or (.+)\)$/.exec(raw);
  if (m) return t('ui.refuse.badPromotion', { perk: m[1], a: m[2], b: m[3] });
  m = /^Unit name must be at most (\d+) characters$/.exec(raw);
  if (m) return t('ui.refuse.nameMax', { n: m[1] });
  m = /^Unit must reach promotion level (\d+) to be named$/.exec(raw);
  if (m) return t('ui.refuse.nameLevel', { n: m[1] });
  m = /^Unknown unit (\d+)$/.exec(raw);
  if (m) return t('ui.refuse.unknownUnit', { id: m[1] });
  m = /^Unknown player #(\d+)$/.exec(raw);
  if (m) return t('ui.refuse.unknownPlayer', { id: m[1] });
  m = /^The Royal Tomb already stands in (.+)$/.exec(raw);
  if (m) return t('ui.refuse.tombHere', { city: m[1] });
  m = /^Only veterans of promotion level (\d+) or higher retire; this one is level (\d+)$/.exec(raw);
  if (m) return t('ui.refuse.retireLevel', { need: m[1], have: m[2] });
  m = /^You can raise the warbands again in (\d+) turns?$/.exec(raw);
  if (m) return t('ui.refuse.warbandsWait', { n: m[1] });
  m = /^Scorched Earth needs (\d+) tile improvements\. You have (\d+)\.$/.exec(raw);
  if (m) return t('ui.refuse.scorchedNeed', { need: m[1], have: m[2] });
  m = /^The New Fire needs (\d+) population; you can spare (\d+) \(each city keeps 1\)$/.exec(raw);
  if (m) return t('ui.refuse.fireNeed', { need: m[1], spare: m[2] });
  m = /^(.+) is already yours$/.exec(raw);
  if (m) return t('ui.refuse.cityYours', { city: m[1] });
  m = /^(.+) is not for sale$/.exec(raw);
  if (m) return t('ui.refuse.cityNotSale', { city: m[1] });
  m = /^(.+) is on your team$/.exec(raw);
  if (m) return t('ui.refuse.onYourTeam', { who: m[1] });
  m = /^(.+) is not on your team$/.exec(raw);
  if (m) return t('ui.refuse.notOnTeam', { who: m[1] });
  m = /^You have not met (.+)$/.exec(raw);
  if (m) return t('ui.refuse.notMet', { who: peopleDisplay(m[1]!) });
  m = /^You are at War with (.+)$/.exec(raw);
  if (m) return t('ui.refuse.atWarWith', { who: peopleDisplay(m[1]!) });
  m = /^you are at War with (.+)$/.exec(raw);
  if (m) return t('ui.refuse.atWarWithLower', { who: peopleDisplay(m[1]!) });
  m = /^(.+) is a capital$/.exec(raw);
  if (m) return t('ui.refuse.isCapital', { city: m[1] });
  m = /^(.+) was a capital: it is never for sale$/.exec(raw);
  if (m) return t('ui.refuse.wasCapital', { city: m[1] });
  m = /^(.+) does not touch your land$/.exec(raw);
  if (m) return t('ui.refuse.noTouch', { city: m[1] });
  m = /^(.+) is still resisting its capture$/.exec(raw);
  if (m) return t('ui.refuse.stillResist', { city: m[1] });
  m = /^you have (-?\d+) Gold to give$/.exec(raw);
  if (m) return t('ui.refuse.goldToGive', { gold: m[1] });
  m = /^War with (.+) starts next turn\. You can attack then\.$/.exec(raw);
  if (m) return t('ui.refuse.warNextTurn', { who: peopleWith(m[1]!) });
  m = /^Target is out of range: this unit reaches (\d+) tiles?\.(.*)$/.exec(raw);
  if (m) return t('ui.refuse.clientOutOfRange', { n: m[1], rest: localizeClientRest(m[2] ?? '') });
  m = /^(.+) destroys this unit before anyone moves\. (Only an upgrade saves it\.|No order can save it\.)$/.exec(raw);
  if (m) return t(m[2]!.startsWith('Only') ? 'ui.refuse.doomedUpgrade' : 'ui.refuse.doomedNone', { city: m[1] === 'City fire' ? t('ui.refuse.cityFire') : m[1] });
  m = /^This unit can't shoot past the (.+?) (.+)\. (.+)$/.exec(raw);
  if (m) return t('ui.refuse.shotBlocked', { terrain: displayEngineName(m[1]!), place: m[2], remedy: localizeShotRemedy(m[3]!) });
  m = /^(destination cannot be reached with the current borders|route crosses closed borders|auto-explore route crosses closed borders): (.+) has closed the country to foreign units at Peace$/.exec(raw);
  if (m) return t('ui.refuse.closedCountry', { what: localizeWhy(m[1]!), who: peopleDisplay(m[2]!) });
  m = /^Unit (\d+) cannot heal: (.+)$/.exec(raw);
  if (m) return t('ui.refuse.unitCannotHeal', { id: m[1], why: localizeWhy(m[2]!) });
  m = /^Unit (\d+) cannot found a city$/.exec(raw);
  if (m) return t('ui.refuse.unitCannotFound', { id: m[1] });
  m = /^Unit (\d+) could not found a city: (.+)$/.exec(raw);
  if (m) return t('ui.refuse.unitFoundFailed', { id: m[1], why: localizeWhy(m[2]!) });
  m = /^Unit (\d+) could not pillage: (.+)$/.exec(raw);
  if (m) return t('ui.refuse.unitPillageFailed', { id: m[1], why: localizeWhy(m[2]!) });

  return raw;
}

function localizeTechList(list: string): string {
  return list.split(', ').map((name) => displayEngineName(name)).join(', ');
}

function localizeClientRest(rest: string): string {
  const text = rest.trim();
  if (!text) return '';
  if (text === 'Cancel the shot and tap it to charge instead.') return ` ${t('ui.refuse.chargeTap')}`;
  if (text === 'Right-click it to charge instead.') return ` ${t('ui.refuse.chargeClick')}`;
  return ` ${text}`;
}

function localizeShotRemedy(remedy: string): string {
  return remedy
    .replace(/Move next to the target/g, t('ui.refuse.shotMoveNext'))
    .replace(/move next to the target/g, t('ui.refuse.shotMoveNextLower'))
    .replace(/go around the Mountains/g, t('ui.refuse.shotAroundMountains'))
    .replace(/Fire from a hill/g, t('ui.refuse.shotFromHill'))
    .replace(/Scout the route/g, t('ui.refuse.shotScout'))
    .replace(/build Walls in (.+)$/g, (_, city: string) => t('ui.refuse.shotBuildWalls', { city: city.replace(/\.$/, '') }) + (city.endsWith('.') ? '.' : ''));
}

function localizeWhyRest(rest: string): string {
  const text = rest.trim();
  if (!text) return '';
  const held = /^(\d+) (is|are) held for (.+)\.$/.exec(text);
  if (held) return ` ${t('ui.refuse.whyHeld', { n: held[1], what: held[3] })}`;
  const bring = /^Bring another (\w+) deposit inside your borders, or build (.+) on one for \+(\d+) \1\.$/.exec(text);
  if (bring) return ` ${t('ui.refuse.whyBringMine', { resource: bring[1], works: bring[2], n: bring[3] })}`;
  const bringOne = /^Bring an? (\w+) deposit inside your borders\.$/.exec(text);
  if (bringOne) return ` ${t('ui.refuse.whyBring', { resource: bringOne[1] })}`;
  return ` ${text}`;
}

/** A core refusal in the player's language. Queue prefixes stay an English parse. */
export function localizeCoreRefusal(message: string): string {
  const line = message.replace(/^Queue item \d+: /, '').trim();
  if (getLanguage() === 'en') return line;
  const hit = exact(line) ?? exact(line.replace(/\.+$/, ''));
  if (hit) return hit;

  let m = /^(.+?) cannot produce (.+?): (.+)$/s.exec(line);
  if (m) return t('ui.refuse.cannotProduce', { city: m[1], item: displayEngineName(m[2]!), why: localizeWhy(m[3]!) });
  m = /^(.+?) cannot start (.+?): (.+)$/s.exec(line);
  if (m) return t('ui.refuse.cannotStart', { city: m[1], item: displayEngineName(m[2]!), why: localizeWhy(m[3]!) });

  const closed = /^(.+): (.+) has closed the country to foreign units at Peace$/.exec(line);
  if (closed) return t('ui.refuse.closedCountry', { what: localizeWhy(closed[1]!), who: peopleDisplay(closed[2]!) });

  const why = localizeWhy(line);
  return why === line ? line : why;
}

/** Paint a stored English refusal for the player. English stays the parse source. */
export function paintRefusal(message: string): string {
  return getLanguage() === 'en' ? message : localizeCoreRefusal(message);
}

/** The fewest words for a parsed production refusal, already in the player's language. */
export function plainProduceRefusal(city: string, item: string, why: string, pop: RegExpExecArray | null): string {
  const named = displayEngineName(item);
  if (pop) return t('ui.refuse.popGate', { city, need: pop[1], item: named, have: pop[2] });
  const blocker = getLanguage() === 'en' ? why : localizeWhy(why);
  return t('ui.refuse.cantBuild', { city, item: named, why: blocker });
}

export function shortStartRefusal(item: string, why: string): string {
  return t('ui.refuse.cantStart', {
    item: displayEngineName(item),
    why: getLanguage() === 'en' ? why : localizeWhy(why),
  });
}
