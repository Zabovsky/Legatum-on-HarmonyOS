import type { AssaultShare, BattleForecast, BombardForecast, CityAssaultForecast, CityDetail, CityView, Faction, Hex, Order, PlayerId, PlayerView, ProductionItem, UnitKind, UnitView } from '../types';
import { isAircraft } from '../airText';
import { damage } from '../combat';
import { attacksInMelee, isGreatWork, itemName, pluralUnit, sameItem, wallLevelLabel } from '../data';
import { wonderLostDecision, wonderRaceWarning } from '../wonderRace';
import { Game } from '../engineGame';
import { effectiveProduction } from '../orders';
import { atWar, barbariansSpareMe, isThreat } from '../diplomacy';
import { distance, hexEq, hexToPixel } from '../hex';
import { formatBreakdown } from '../format';
import { isBarbarian } from '../barbarians';
import { empireOfPlayer, unmetPlayer } from '../empires';
import { productionStallText } from '../cityProgress';
import { cityAutomationFocus, cityAutomationPreview } from '../automation';
import { tombOnAfterOrders } from '../goalCities';
import { isRazingFinalTurn } from '../razeLosses';
import { getLanguage, t } from '../l10n';
import { liveNames } from '../l10n/display';
import { peopleCase, peopleWith } from '../l10n/people';
import { counted, verbFor } from '../plural';

const W = 'ui.unit.warn.';

/** An owner's name in the player's language: "You", the people's display name, or "Barbarians". */
export function holderName(view: PlayerView, id: PlayerId): string {
  if (isBarbarian(id)) return t(`${W}barbarians`);
  return id === view.me ? t('ui.game.common.you') : peopleCase(empireOfPlayer(view, id), 'acc');
}

/** Who a lock is held against, as the words after "with": "Rome" in English, "с Римом" in Russian. */
function peaceWith(view: PlayerView, id: PlayerId): string {
  if (id === view.me) return t(`${W}withYou`);
  if (isBarbarian(id)) return t(`${W}withBarbarians`);
  // English already says "Peace with"; Russian needs the paired case ("с Римом").
  const name = empireOfPlayer(view, id);
  return getLanguage() === 'ru' ? peopleWith(name) : name;
}

/** The English owner name a verb agrees with, whatever the language. */
const englishOwner = (view: PlayerView, id: PlayerId): string => (id === view.me ? 'You' : isBarbarian(id) ? 'Barbarians' : empireOfPlayer(view, id));

export { productionStallText };

/** A visible rival can take a civilian before a more distant capture order arrives. */
export function civilianCaptureRace(view: PlayerView, mover: UnitView, target: Hex, steps: number): string | null {
  if (steps < 2 || !mover.military) return null;
  const civilian = view.units.find((u) => !u.military && hexEq(u.pos, target) && atWar(view, u.owner));
  if (!civilian) return null;
  const canCapture = (owner: number) => {
    if (owner === civilian.owner) return false;
    if (owner === 255 || civilian.owner === 255) return true;
    const a = view.players.find((p) => p.id === owner)?.team;
    const b = view.players.find((p) => p.id === civilian.owner)?.team;
    return a !== undefined && b !== undefined && a !== b && view.diplomacy.relations.some((r) =>
      ((r.a === a && r.b === b) || (r.a === b && r.b === a)) && r.state === 'War');
  };
  const rivals = view.units.filter((u) => u.military && u.id !== mover.id && canCapture(u.owner) && distance(u.pos, target) === 1);
  if (!rivals.length) return null;
  const factionOf = (id: number) => view.players.find((p) => p.id === id)?.faction;
  const labels = rivals.map((u) => u.owner === 255 ? t(`${W}barbarianUnit`, { unit: itemName({ kind: 'Unit', unit: u.kind }, factionOf(u.owner)) }) : itemName({ kind: 'Unit', unit: u.kind }, factionOf(u.owner)));
  const names = labels.join(t(`${W}and`));
  return t(`${W}${rivals.length === 1 ? 'raceOne' : 'raceMany'}`, {
    unit: itemName({ kind: 'Unit', unit: civilian.kind }, factionOf(civilian.owner)),
    steps: counted(steps, t(`${W}stepOne`), t(`${W}stepMany`), t(`${W}stepFew`)),
    labels: names,
  });
}

/**
 * Occupation lock: warns before a military unit enters a captured city (`entering`, the tile card), or captures one, that it will
 * stay as its garrison. Only the consequence for the unit you are ordering (UI review of #2114): the city's freeze has its own status
 * line, and who the Peace is with is in the Guide.
 */
export function occupationLockWarning(view: PlayerView, mover: UnitView | undefined, city: CityView | undefined, entering = false): string | null {
  if (!mover?.military || !city || city.occupation_lock == null || hexEq(mover.pos, city.pos)) return null;
  const name = itemName({ kind: 'Unit', unit: mover.kind }, view.players.find((p) => p.id === mover.owner)?.faction);
  return t(`${W}${entering ? 'lockEnter' : 'lockStay'}`, { unit: name, city: city.name });
}

/** The occupation lock in one line, for the phone's forecast strip (its full rule is behind Why?). */
export function occupationLockShort(view: PlayerView, mover: UnitView | undefined, city: CityView | undefined): string | null {
  if (!occupationLockWarning(view, mover, city)) return null;
  return t(`${W}lockShort`, { city: city!.name, who: peaceWith(view, city!.occupation_lock!) });
}

/** Rules 134: taking an empire's last city eliminates it, and its army turns barbarian rebel next to the city. Null when the owner keeps another city. */
export function lastCityWarning(view: PlayerView, city: CityView | undefined): string | null {
  if (!city || city.owner === view.me) return null;
  const owner = view.players.find((p) => p.id === city.owner);
  if (!owner || owner.cities !== 1) return null;
  const fate = t(barbariansSpareMe(view) ? `${W}lastCityFateCelts` : `${W}lastCityFate`);
  return t(`${W}lastCity`, { city: city.name, who: holderName(view, owner.id), fate });
}

/** Occupation lock: an own city frozen until Peace, in the words core refuses its purchases with (`occupation::city_refusal`). Null when the city builds and buys. */
export function cityOccupiedLine(view: PlayerView, city: CityView): string | null {
  if (city.owner !== view.me || city.occupation_lock == null) return null;
  return t('ui.city.panel.occupiedLine', { city: city.name, who: holderName(view, city.occupation_lock) });
}

/** Occupation lock: the name of the city a locked unit holds. */
export function occupiedCityName(view: PlayerView, unit: UnitView): string {
  return view.cities.find((c) => hexEq(c.pos, unit.pos))?.name ?? t(`${W}thisCity`);
}

/** Occupation lock: why a locked unit cannot leave, as core words its refusal (`occupation::refusal`); the refused click says this. Null when the unit is free. */
export function occupationRefusal(view: PlayerView, unit: UnitView): string | null {
  if (unit.occupation_lock == null) return null;
  const name = itemName({ kind: 'Unit', unit: unit.kind }, view.players.find((p) => p.id === unit.owner)?.faction);
  return t(`${W}refusal`, { unit: name, city: occupiedCityName(view, unit), who: peaceWith(view, unit.occupation_lock) });
}

/** Occupation lock: why a locked unit cannot shoot or auto-fire, matching core `occupation::ranged_refusal`. Null when the unit is free. */
export function occupationRangedRefusal(view: PlayerView, unit: UnitView): string | null {
  if (unit.occupation_lock == null) return null;
  const name = itemName({ kind: 'Unit', unit: unit.kind }, view.players.find((p) => p.id === unit.owner)?.faction);
  return t(`${W}refusalRanged`, { unit: name, city: occupiedCityName(view, unit), who: peaceWith(view, unit.occupation_lock) });
}

/** Occupation lock: toast notice shown when clicking a non-selectable occupation-locked unit on the map or in the Army overview. */
export function occupationSelectionNotice(view: PlayerView, unit: UnitView): string | null {
  if (unit.occupation_lock == null) return null;
  const name = itemName({ kind: 'Unit', unit: unit.kind }, view.players.find((p) => p.id === unit.owner)?.faction);
  return t(`${W}refusalOrders`, { unit: name, city: occupiedCityName(view, unit), who: peaceWith(view, unit.occupation_lock) });
}

/** Occupation lock: the unit card's lead line, the map's lock mark and the tile card say the same thing: the unit is the city's garrison. Null when the unit is free. */
export function occupationLead(view: PlayerView, unit: UnitView): string | null {
  if (unit.occupation_lock == null) return null;
  return t(`${W}lead`, { city: occupiedCityName(view, unit), who: peaceWith(view, unit.occupation_lock) });
}

/** The muted line under the lead: the reason, and what the lock costs. */
export function occupationNote(view: PlayerView, unit: UnitView): string | null {
  if (unit.occupation_lock == null) return null;
  const by = englishOwner(view, unit.occupation_lock);
  // English names the holder and its verb; Russian needs the "with" form instead.
  return t(`${W}note`, { city: occupiedCityName(view, unit), holder: by, verb: verbFor(by, 'fight'), who: peaceWith(view, unit.occupation_lock) });
}

/** The tile card's line for a held unit, yours or a rival's (the lock follows from public facts, #2104). */
export function occupationTileLine(view: PlayerView, unit: UnitView): string | null {
  if (unit.occupation_lock == null) return null;
  // The city may be taken from an empire you haven't met.
  const who = peaceWith(view, unit.occupation_lock);
  return t(`${W}tileLine`, { city: occupiedCityName(view, unit), people: who === 'You' ? 'you' : unmetPlayer(view, unit.occupation_lock) ? t(`${W}withUnknown`) : who });
}

/**
 * The forecast card's warning when the attacker could be destroyed (G18): any chance of losing
 * it, including a nonzero chance that rounds down to 0%.
 */
export function attackerRisk(f: BattleForecast, unitName: string): string | null {
  if (f.ranged) return null;
  if (f.loss_chance <= 0) return null;
  return t(`${W}attackerRisk`, { unit: unitName });
}

/**
 * Walled cities fire back: the attacked city's shot at the attacker this turn, at a 100% roll, with
 * both strengths broken down. Null when the city can't fire at it (no Walls, out of range, 0 HP,
 * rule off).
 */
export function cityStrikeWarning(f: BattleForecast, cityName: string, unitName: string, fire?: number): { text: string; details: string; deadly: boolean } | null {
  const cs = f.city_strike;
  if (!cs) return null;
  const deadly = damage(cs.city_strength.total, cs.attacker_defense.total, 100) >= f.attacker_hp;
  return {
    text: t(`${W}strikeText`, { city: cityName, n: fire ?? Math.min(cs.damage, f.attacker_hp), unit: unitName, deadly: deadly ? t(`${W}strikeDeadly`) : '' }),
    details: t(`${W}strikeDetails`, { attack: formatBreakdown(cs.city_strength), defence: formatBreakdown(cs.attacker_defense) }),
    deadly,
  };
}

/** What the attack really costs once a walled city's shot is counted (playtest-6 H1, pillar 5). */
export interface FireOutcome {
  /** Health the city's shot takes (combat has no roll since rules 103). */
  fire: number;
  /** Health lost in the attack itself, after the shot (0 for a ranged strike). */
  attack: number;
  /** Health the attacker ends the turn with. */
  hpAfter: number;
  win: number;
  loss: number;
  /** Damage to the defender's health (a city's, after its Walls bar took its share). */
  dealt: number;
  /** Damage to the city's Walls bar (0 without Walls). */
  walls: number;
  /** The attacker is destroyed. */
  canDie: boolean;
}

/** Sparta line infantry ignore wounds (core `combat::unit_attack_strength_for`). */

/**
 * The forecast with the attacked city's shot folded in. The city fires in the ranged phase, before
 * movement: a melee attacker then fights at its reduced HP (and wounded strength), so the odds are
 * recomputed over every city roll x attack roll x defence roll (41^3 outcomes, the core's integer
 * math). A ranged strike is planned from the same snapshot as the shot, so only its HP changes.
 * Null when the city does not fire.
 */
export function cityFireOutcome(f: BattleForecast, faction: Faction | undefined, kind: UnitKind): FireOutcome | null {
  if (!f.city_strike) return null;
  return JSON.parse(Game.combat_projection(JSON.stringify({ op: 'cityFireOutcome', forecast: f, faction, kind }))) as FireOutcome;
}

/**
 * Whom the city's shot goes to: the visible hostile military unit within two tiles with the lowest
 * (HP, id), as resolution picks it (core `forecast::city_strike_target`). Only your team's units are
 * counted: other empires' wars are not public, so a weaker third-party unit may still draw the shot.
 */
export function cityShotTarget(view: PlayerView, city: CityView): UnitView | null {
  if (!atWar(view, city.owner)) return null;
  const team = new Set(view.players.filter((p) => p.team === view.team).map((p) => p.id));
  return view.units
    .filter((u) => u.military && u.hp > 0 && team.has(u.owner) && distance(u.pos, city.pos) >= 1 && distance(u.pos, city.pos) <= 2)
    .sort((a, b) => a.hp - b.hp || a.id - b.id)[0] ?? null;
}

/** A capture by this empire burns the city (core `battle.rs::capture_city`): the Celts sack every city they take, except one
 * they founded (it comes home) and an original capital (it cannot burn). The words then say "sack", never "capture". */
export function celticSack(view: PlayerView, city: Pick<CityView, 'founder' | 'original_capital'>, captor: PlayerId): boolean {
  return view.players.find((p) => p.id === captor)?.faction === 'Celts' && city.founder !== captor && !city.original_capital;
}

/**
 * The forecast headline for attacking a garrisoned city (core `combat::city_tile_defender`): who
 * takes the damage, and what a win does. Null when the target city has no visible garrison.
 */
export function garrisonHeadline(f: BattleForecast, view: PlayerView, cityName: string, ranged: boolean, air = false): string | null {
  const g = f.garrison;
  if (!g) return null;
  const name = itemName({ kind: 'Unit', unit: g.kind }, view.players.find((p) => p.id === g.owner)?.faction);
  if (g.shielded) {
    // The short rule only: how a hit carries over is in the Guide, and the longer form pushed the card's foot off a 1000x600 window (#2539).
    // A ranged attacker's card says it can't capture once, in its foot (`cityEntryWarning`); twice also cut the card at 1000x600 (#2539).
    return t(`${W}garrisonShielded`, { city: cityName, unit: name }) + (ranged ? '' : t(`${W}garrisonShieldedMelee`));
  }
  if (ranged) {
    const noun = t(air || f.spill?.destroys ? `${W}nounStrike` : `${W}nounShot`);
    return t(`${W}garrisonFallenRanged`, { city: cityName, noun, unit: name, hp: g.hp });
  }
  return t(`${W}garrisonFallenMelee`, { city: cityName, unit: name, hp: g.hp });
}

/** One line of the combined card: a thing that takes damage, its HP before and after (all numbers come from core's `CityAssaultForecast`). */
export interface AssaultRow { key: 'city' | 'garrison'; label: string; hp: number; after: number; note?: string }

/**
 * The whole fight at an enemy city, in words (user, 2026-10-19, T187 Lugano): the city, the garrison under it and whether the
 * city is captured this turn, all from core's pooled forecast. Your unit's own HP result (city fire and counterattack included)
 * is the left side of the same card. `cityShown`: the right side already has the city's health with these figures, so it gets no
 * row here (#2539: one card said it twice).
 */
export function assaultSummary(a: CityAssaultForecast, cityName: string, garrisonName: string | null, homecoming = false, sacked = false, cityShown = false): { title: string; rows: AssaultRow[]; capture: string; captureTone: 'good' | 'bad' | 'plain' } {
  const g = a.garrison;
  // A city already at 0 health has no row: "Health 0 → 0" says nothing, and the fight is with its garrison (#2180).
  const rows: AssaultRow[] = a.city_hp > 0 && !cityShown ? [{ key: 'city', label: cityName, hp: a.city_hp, after: a.city_hp_after }] : [];
  // One name for the garrison on the card: the row, this sentence and the note above all say "Spearman garrison" (#2180).
  const garrison = garrisonName ? t(`${W}garrisonOf`, { unit: garrisonName }) : t(`${W}garrison`);
    // The row's label is capitalised, the sentences are not.
    const named = garrisonName ? garrison : t(`${W}garrisonLower`);
  if (g) {
    // The part of the hit that emptied the city and reached the garrison (core `AssaultGarrison::carried`); later hits are not in it.
    // A number beside "before → after" reads as the whole loss, so a part of it says it is one.
    const lost = g.hp - g.hp_after;
    const notes = [
      g.carried && g.carried > 0 ? t(g.carried < lost ? `${W}notePartCarried` : `${W}noteCarried`, { lost, carried: g.carried }) : null,
      g.destroyed_chance >= 100 ? t(`${W}destroyed`) : g.destroyed_chance > 0 ? t(`${W}destroyedChance`, { n: g.destroyed_chance }) : null,
    ].filter((n) => n !== null);
    rows.push({ key: 'garrison', label: garrison, hp: g.hp, after: g.hp_after, ...(notes.length ? { note: notes.join('; ') } : {}) });
  }
  // A Celtic capture burns the city: the block says "sacked", as the headline above it does (#2180).
  const taken = t(sacked ? `${W}takenSacked` : `${W}takenCaptured`);
  // "Survives with 100 health" read as if something had hit it (#2696).
  const untouched = !!g && g.hp_after > 0 && g.hp_after === g.hp ? t(`${W}takesNoDamage`, { garrison: named }) : null;
  const left = untouched ? t(`${W}itsTakesNoDamage`, { garrison: named }) : g && g.hp_after > 0
    ? t(`${W}itsSurvives`, { garrison: named, hp: g.hp_after })
    : a.city_hp_after > 0 ? t(`${W}keepsHealth`, { city: cityName, hp: a.city_hp_after }) : '';
  let capture: string;
  let captureTone: 'good' | 'bad' | 'plain';
  if (!a.can_capture) {
    capture = untouched ? t(`${W}shotCannotCaptureUntouched`, { city: cityName, untouched })
      : left ? t(`${W}shotCannotCaptureAfter`, { left }) : t(`${W}shotCannotCapture`);
    captureTone = 'plain';
  } else if (a.capture_chance >= 100) {
    capture = homecoming ? t(`${W}capturedHome`, { city: cityName }) : t(`${W}capturedNow`, { city: cityName, taken });
    captureTone = 'good';
  } else {
    capture = t(`${W}notTaken`, { city: cityName, taken, left: left ? `: ${left}` : '' });
    captureTone = 'bad';
  }
  const title = t(a.attacks > 1 ? `${W}fightTitleMany` : `${W}fightTitle`, { city: cityName, n: a.attacks });
  return { title, rows, capture, captureTone };
}

/**
 * Each attack's share of a pooled assault (#2106), from core `CityAssaultForecast::shares`: what it takes off the Walls,
 * the city's health and the garrison, in resolution order (air and ranged before melee), so the attack that does the work
 * comes before the one that walks in. `label` names each attack ("This Spearman", "Bomber from Kyoto"); `name` is a unit's
 * plain name. When the capture happens this turn one melee line "takes the city" (a UI label: see `combat.md`). Attacks
 * that do nothing merge into one "Not needed" line, so the list stays two or three lines (#2114 review). Empty for a lone attack.
 * `mayPass`: a teammate's strike could meet the Air Defence before this one.
 */
export function assaultShareLines(a: CityAssaultForecast, cityName: string, label: (share: AssaultShare) => string, name: (kind: UnitKind) => string, selected?: number, walls = 'Walls', mayPass: (share: AssaultShare) => boolean = () => false): string[] {
  const shares = a.shares ?? [];
  if (shares.length < 2) return [];
  const behind = t(a.garrison ? `${W}behindGarrison` : `${W}behindDefenders`);
  const captured = a.can_capture && a.capture_chance >= 100;
  const melee = (x: AssaultShare) => !x.ranged && !x.air;
  const dealt = (x: AssaultShare) => x.walls + x.city_hp + (x.defenders ?? 0) > 0;
  // The unit that walks in: the first melee attack left with nothing to hit, else the first melee attack.
  const taker = !captured ? undefined : shares.find((x) => melee(x) && !dealt(x)) ?? shares.find(melee);
  const ordered = [...shares.filter((x) => !melee(x)), ...shares.filter(melee)];
  const lines: string[] = [];
  const idle: AssaultShare[] = [];
  for (const x of ordered) {
    if (x.intercepted) { lines.push(t(mayPass(x) ? `${W}shareMayStop` : `${W}shareStopped`, { label: label(x) })); continue; }
    if (!dealt(x) && x !== taker) { idle.push(x); continue; }
    const parts = [
      x.walls > 0 ? t(`${W}shareWalls`, { n: x.walls, walls }) : null,
      x.city_hp > 0 ? t(`${W}shareCityHealth`, { n: x.city_hp }) : null,
      (x.defenders ?? 0) > 0 ? t(`${W}shareBehind`, { n: x.defenders ?? 0, behind }) : null,
      x === taker ? t(`${W}takesCity`) : null,
    ].filter((p): p is string => p !== null);
    lines.push(`${label(x)}: ${parts.join(', ')}`);
  }
  if (idle.length) {
    const mine = idle.find((x) => x.unit === selected);
    const counts = new Map<UnitKind, number>();
    for (const x of idle) if (x !== mine) counts.set(x.kind, (counts.get(x.kind) ?? 0) + 1);
    const names = [...(mine ? [t(`${W}thisUnit`, { unit: name(mine.kind) })] : []), ...[...counts].map(([k, n]) => (n > 1 ? counted(n, name(k), pluralUnit(name(k))) : name(k)))];
    lines.push(t(captured ? `${W}notNeededFalls` : `${W}notNeeded`, { city: cityName, names: names.join(', ') }));
  }
  return lines;
}

/** Eight-way compass word for where `from` lies seen from `to` ("north-west"), for naming an attack by where it comes from. */
export function compassFrom(to: Hex, from: Hex): string {
  const a = hexToPixel(to, 1);
  const b = hexToPixel(from, 1);
  const deg = (Math.atan2(-(b.y - a.y), b.x - a.x) * 180) / Math.PI;
  const words = [`${W}compassEast`, `${W}compassNE`, `${W}compassNorth`, `${W}compassNW`, `${W}compassWest`, `${W}compassSW`, `${W}compassSouth`, `${W}compassSE`];
  return t(words[((Math.round(deg / 45) % 8) + 8) % 8] ?? `${W}compassEast`);
}

/**
 * What the city's Walls do to this attack (core `WallsForecast`): the Walls bar takes the hit first, at half damage unless the attacking unit
 * has Siege. An Industrial or later land unit has Siege built in at its own era tier. `siegeTier` is the viewer's own siege tier (core `data::siege_tier`), so the hint to buy Siege is shown only to a
 * player who knows Mathematics. Null when the target has no Walls.
 */
/** The tech whose Siege reaches the next Walls level, keyed by the level bought Siege covers now. */
const NEXT_SIEGE_TECH: Record<number, string> = { 1: 'Machinery', 2: 'Metallurgy' };

export function wallsLine(f: BattleForecast, cityName: string, _unitLabel: string, siegeTier: number, dealt = 0, walls = 'Walls'): { text: string; tone: 'good' | 'plain' } | null {
  const w = f.walls;
  if (!w) return null;
  // `walls` is the owner's name for them ("Alpine Redoubt"); Walls are plural, a faction's single fort is not.
  const plural = walls === 'Walls';
  const them = plural ? 'them' : 'it';
  const level = wallLevelLabel(w.tier);
  const damage = w.percent >= 100 ? t(`${W}fullDamage`) : t(`${W}percentDamage`, { n: w.percent });
  // Bought Siege still short of these Walls: name the tech that covers the next level.
  const nextTech = !w.built_in && w.covered < w.tier ? NEXT_SIEGE_TECH[w.covered] : undefined;
  // The Walls bar (breakable Walls): what this hit takes off it, and the chance it breaks them.
  // The before → after sits in the defender's Walls row; this line says only whether the hit breaks them.
  // Combat is exact (rules 103), so the hit either breaks them or not.
  const bar = (w.max_hp ?? 0) > 0 && (w.break_chance ?? 0) >= 100 ? t(plural ? `${W}breaksThem` : `${W}breaksIt`) : '';
  // No tech hint once this hit breaks them: it would be a third sentence about Walls that are gone.
  const next = nextTech && !bar ? t(`${W}nextTech`, { tech: nextTech, level: wallLevelLabel(w.covered + 1) }) : '';
  const siege = w.built_in ? t(`${W}builtInSiege`) : t(`${W}siege`);
  if (w.covered > 0) return w.percent >= 100
    ? { text: t(`${W}wallsCoveredFull`, { level, walls, siege, them, bar }), tone: 'good' }
    : { text: t(`${W}wallsCoveredPart`, { level, walls, siege, covered: wallLevelLabel(w.covered), damage, them, bar, next }), tone: 'plain' };
  // Aircraft carry no Siege, yet Walls never halve a strike (core `combat::wall_damage_percent`). A Biplane's own half damage is separate.
  if (w.percent >= 100) return { text: t(plural ? `${W}wallsAirPlural` : `${W}wallsAirSingular`, { city: cityName, walls, bar }), tone: 'plain' };
  const withSiege = w.percent > 0 && w.percent < 100 && dealt > 0 ? Math.round((dealt * 100) / w.percent) : 0;
  return {
    text: t(plural ? `${W}wallsHalve` : `${W}wallsHalves`, { level, walls, siege: siegeTier > 0 && withSiege > 0 ? t(`${W}wallsWithSiege`, { dealt, withSiege }) : '', bar }),
    tone: 'plain',
  };
}

/** What the forecast's win chance means for this target. */
export function forecastWinLabel(f: BattleForecast, city: boolean, ranged: boolean, attackerRanged: boolean): string {
  const captures = !ranged && !attackerRanged;
  if (f.garrison && !f.garrison.shielded) return t(captures ? `${W}winKillCapture` : `${W}winDestroyGarrison`);
  if (city) return t(captures && !f.garrison ? `${W}winCapture` : `${W}winDrop`);
  return t(`${W}winDestroy`);
}

/** Below this HP a unit next to enemies is flagged in This Turn (G18). */
const WOUNDED_HP = 50;

/**
 * Own military units below half HP that stand next to a visible military threat (barbarians are none to the Celts): flagged in
 * the This Turn dock so the player notices before an attack finishes them (G18).
 */
export function woundedNearEnemies(view: PlayerView): { unit: UnitView; text: string }[] {
  const faction = view.players.find((p) => p.id === view.me)?.faction;
  return view.units
    .filter((u) => u.owner === view.me && u.military && u.hp < WOUNDED_HP
      && view.units.some((e) => e.military && distance(e.pos, u.pos) === 1 && isThreat(view, e.owner)))
    .sort((a, b) => a.hp - b.hp || a.id - b.id)
    .map((unit) => ({ unit, text: t(`${W}wounded`, { unit: itemName({ kind: 'Unit', unit: unit.kind }, faction), hp: unit.hp }) }));
}

export const FORECAST_ASSUMPTIONS = liveNames(['value'] as const, () => t(`${W}assumptions`)).value;

export function disbandUnitLabel(view: PlayerView): string | null {
  const unit = view.economy.bankruptcy?.disband;
  if (!unit) return null;
  const faction = view.players.find((p) => p.id === view.me)?.faction;
  const name = itemName({ kind: 'Unit', unit: unit.kind }, faction);
  if (unit.city !== null) {
    const city = view.cities.find((c) => c.id === unit.city)?.name;
    return city ? t(`${W}completingIn`, { unit: name, city }) : t(`${W}completingSomewhere`, { unit: name });
  }
  const pos = (unit.unit !== null ? view.units.find((u) => u.id === unit.unit)?.pos : undefined) ?? unit.pos;
  const near = pos
    ? view.cities.filter((c) => c.owner === view.me)
        .map((c) => ({ c, at: distance(c.pos, pos) }))
        .sort((a, b) => a.at - b.at || a.c.id - b.c.id)[0]
    : undefined;
  if (!near) return name;
  if (near.at === 0) return t('ui.game.words.unitInCity', { name, city: near.c.name });
  if (near.at <= 3) return t('ui.game.words.unitNearCity', { name, city: near.c.name });
  return t(`${W}tilesFrom`, { unit: name, n: near.at, city: near.c.name });
}

export function bankruptcyWarning(view: PlayerView): string | null {
  const forecast = view.economy.bankruptcy;
  if (!forecast || forecast.gold.total >= 0) return null;
  const unit = disbandUnitLabel(view);
  return t(`${W}bankruptNext`, { n: Math.abs(forecast.gold.total), rest: unit ? t(`${W}bankruptUnit`, { unit }) : t(`${W}bankruptTreasury`) });
}

export function idleProductionWarning(detail: CityDetail | null): string | null {
  if (!detail || detail.producing || detail.resistance > 0 || !(detail.idle_production_waste > 0)) return null;
  return t('ui.city.panel.idleWarning', { n: detail.idle_production_waste, stored: detail.production_stored, cap: detail.idle_production_cap });
}

/**
 * What keeps a waiting queue's first item from starting, read from the view: the city can no longer
 * build it (core drops it when the turn ends), it is short of a strategic resource, or it is a unit
 * with no free tile (an aircraft: no hangar slot). Null when nothing does: core starts it by itself when the turn ends (#2045, #2051).
 */
export function queueHeadBlock(detail: CityDetail, head: ProductionItem): { kind: 'gone' | 'room' } | { kind: 'resource'; why: string } | null {
  const option = detail.options.find((o) => sameItem(o.item, head));
  if (!option) return { kind: 'gone' };
  if (option.resource_blocker) return { kind: 'resource', why: option.resource_blocker };
  return option.no_room ? { kind: 'room' } : null;
}

/**
 * Whether a waiting queue's first item starts, waits or is dropped, and what happens next.
 * Production meanwhile is held, up to a waiting item's cost, and joins whatever starts next.
 */
function waitingQueueText(detail: CityDetail, cityName: string, faction?: Faction): string | null {
  const head = detail.producing ? null : detail.production_queue?.[0];
  if (!head) return null;
  const name = itemName(head, faction);
  const block = queueHeadBlock(detail, head);
  if (!block) return t('ui.city.panel.waitingStarts', { name });
  const wasted = detail.idle_production_waste > 0 ? t('ui.city.panel.productionWasted', { n: detail.idle_production_waste }) : '';
  if (block.kind === 'gone') return `${t('ui.city.panel.waitingGone', { city: cityName, name })}${wasted && t('ui.city.panel.otherwiseWasted', { wasted })}`;
  const held = `${t('ui.city.panel.waitingHeld', { n: detail.production_stored })}${wasted && t('ui.city.panel.otherwiseWasted', { wasted })}`;
  if (block.kind === 'resource') return t('ui.city.panel.waitingResource', { name, why: block.why.replace(/\.$/, ''), held });
  if (head.kind === 'Unit' && isAircraft(head.unit)) return t('ui.city.panel.waitingHangar', { name, city: cityName, held });
  return t('ui.city.panel.waitingRoom', { name, city: cityName, held });
}

/** A short tag for the queue's first item ("starts when the turn ends", "waiting for Iron", "waiting for room to appear"). */
export function waitingTag(detail: CityDetail): string | null {
  const head = detail.producing ? null : detail.production_queue?.[0];
  if (!head) return null;
  const block = queueHeadBlock(detail, head);
  if (!block) return t('ui.city.panel.waitingTagStarts');
  if (block.kind !== 'resource') return block.kind === 'gone' ? t('ui.city.panel.waitingTagGone')
    : head.kind === 'Unit' && isAircraft(head.unit) ? t('ui.city.panel.waitingTagHangar') : t('ui.city.panel.waitingTagRoom');
  const match = /^(?:Needs \d+ (\w+)|No (\w+) to spare)/.exec(block.why);
  const resource = match?.[1] ?? match?.[2];
  return resource ? t('ui.city.panel.waitingTagResource', { resource }) : t('ui.city.common.waiting');
}

/** A queued replacement should not inherit the old item's stall or an idle warning. */
export function cityProductionWarning(city: CityView, orders: Order[] = [], faction?: Faction, view?: PlayerView): string | null {
  const detail = city.detail;
  if (!detail) return null;
  // A frozen city has nothing to choose: its panel and card say it is occupied, never "no production chosen".
  if (city.occupation_lock != null) return null;
  const producing = effectiveProduction(orders, city.id, detail.producing);
  if (!sameItem(producing, detail.producing) && (producing || detail.producing)) return null;
  if (view && cityAutomationPreview(view, orders)?.unchosen_cities.includes(city.id)) return t('ui.city.panel.automationNoChoice');
  // A lost wonder race names itself, never the next queue item (user, 2026-11-07, Thun T92).
  if (!producing && view && detail.wonder_lost && !orders.some((o) => (o.type === 'SetProductionQueue' || o.type === 'SetProduction') && o.city === city.id)) {
    return wonderLostDecision(view, city, detail, faction);
  }
  if (!producing && detail.production_queue?.length && !orders.some((o) => o.type === 'SetProductionQueue' && o.city === city.id)) {
    return waitingQueueText(detail, city.name, faction);
  }
  // A delegated city with a real choice picks at Ready, so its empty slot is not waste.
  const focus = view ? cityAutomationFocus(city.id, view, orders) : detail.build_automation;
  const stall = productionStallText(detail.production_stall, producing, faction);
  if (stall) return stall;
  // A met rival's wonder build and pace are public (`projects::great_work_views`): warn before the race is lost.
  if (view && producing?.kind === 'Wonder' && isGreatWork(producing.building)) {
    const own = detail.options.find((o) => sameItem(o.item, producing))?.turns ?? null;
    const race = wonderRaceWarning(view, city.name, producing.building, own);
    if (race) return race;
  }
  return focus ? null : idleProductionWarning(detail);
}

/** Bring a city that lost a wonder race, then the one wasting the most production, to the front of the Choose production CTA. */
export function idleCitiesNeedingProduction(view: PlayerView, orders: Order[]): CityView[] {
  // While Egypt works on the Royal Tomb no city builds, so none asks for a build.
  if (tombOnAfterOrders(view, orders)) return [];
  const unchosen = new Set(cityAutomationPreview(view, orders)?.unchosen_cities ?? []);
  // A city on its final raze turn burns at the turn boundary: it has nothing to build (8.9.29, turn 102 loop).
  // Multi-turn razes and cities with a queued Stop still produce, so only skip final-turn razes.
  return view.cities.filter((c) => c.owner === view.me && c.detail && c.occupation_lock == null && !isRazingFinalTurn(c, orders, tombOnAfterOrders(view, orders), view) && (unchosen.has(c.id)
    || (!cityAutomationFocus(c.id, view, orders) && !effectiveProduction(orders, c.id, c.detail.producing))))
    .sort((a, b) => Number(!!b.detail?.wonder_lost) - Number(!!a.detail?.wonder_lost)
      || (b.detail?.idle_production_waste ?? 0) - (a.detail?.idle_production_waste ?? 0) || a.id - b.id);
}

/** How close a visible enemy soldier must be for the reinforcement note: one step to reach, one to strike. */
const REINFORCE_THREAT_RANGE = 3;

/**
 * Core "reinforcing your own city goes first" (user, 2026-10-04), as a forecast note on a move into
 * your own ungarrisoned city that a visible enemy could attack this turn: your unit arrives before
 * that attack and becomes the garrison it meets. Into your own garrisoned city, it supports it instead.
 * Null when the rule doesn't apply: ranged units (they can't hold a city), an ally's city, or no enemy near.
 * `reachTurns`: the turn the drawn route arrives (1 = this turn). A later arrival promises nothing this turn:
 * the note gives the arrival instead, and support (which needs the unit beside the city now) shows no note.
 * `turnsShown`: the card already says the route's turn count, so a later arrival doesn't repeat it (#1651).
 */
export function reinforcementNote(view: PlayerView, unit: Pick<UnitView, 'owner' | 'military' | 'ranged' | 'kind' | 'pos'>, target: Hex, reachTurns?: number, turnsShown = false): string | null {
  if (!unit.military || !attacksInMelee(unit.kind) || unit.owner !== view.me) return null;
  const city = view.cities.find((c) => hexEq(c.pos, target) && c.owner === unit.owner);
  if (!city || hexEq(unit.pos, target)) return null;
  const threats = view.units.filter((u) => u.military && isThreat(view, u.owner) && distance(u.pos, target) <= REINFORCE_THREAT_RANGE);
  if (!threats.length) return null;
  const faction = view.players.find((p) => p.id === unit.owner)?.faction;
  const name = itemName({ kind: 'Unit', unit: unit.kind }, faction);
  const held = view.units.filter((u) => u.military && hexEq(u.pos, target));
  if (held.length) {
    // Supported defence: a move into your own held city supports it instead (rules, combat "Supported defence").
    // Only from the tile beside it: a longer move ends beside the city and supports from the next turn.
    if (!held.some((u) => u.owner === unit.owner) || distance(unit.pos, target) > 1 || (reachTurns ?? 1) > 1) return null;
    return t(`${W}support`, { city: city.name, unit: name });
  }
  // The garrison promise holds only for an arrival this turn (#1647).
  if ((reachTurns ?? 1) > 1) {
    return turnsShown ? t(`${W}notReach`, { unit: name, city: city.name })
      : t(`${W}reachLater`, { unit: name, city: city.name, turns: counted(reachTurns!, t('names.counted.turn.one'), t('names.counted.turn.many'), t('names.counted.turn.few')) });
  }
  // A line in the good style carries no caveat: a longer move folds the risk into one "unless" (#1651).
  return distance(unit.pos, target) > 1
    ? t(`${W}reachThisTurn`, { unit: name, city: city.name })
    : t(`${W}enemyFirst`, { city: city.name, unit: name });
}

/**
 * A city you founded comes home with all its population when you retake it (core `battle.rs::capture_city`): say so,
 * or the player assumes the usual halving (#2105). False for any other city or attack.
 */
export function homecoming(city: { owner: number; founder?: number | null }, unit: Pick<UnitView, 'kind' | 'owner'>, shot = false): boolean {
  return !shot && attacksInMelee(unit.kind) && city.owner !== unit.owner && city.founder === unit.owner;
}

/**
 * The homecoming as its own line, for when this attack does not take the city this turn. A capture this turn says it
 * inside the capture line instead (`assaultSummary`'s `homecoming`). Null for any other city or attack.
 */
export function homecomingLine(city: { name: string; owner: number; founder?: number | null }, unit: Pick<UnitView, 'kind' | 'owner'>, shot = false, capturedNow = false): string | null {
  if (capturedNow || !homecoming(city, unit, shot)) return null;
  return t(`${W}homecoming`, { city: city.name });
}

/** `shot`: the forecast is for a shot, which never takes a city even from a unit that can charge (the Keshig). */
export function cityEntryWarning(unit: Pick<UnitView, 'kind'>, shot = false): string {
  if (shot && attacksInMelee(unit.kind)) return t(`${W}shotNoCity`);
  return t(attacksInMelee(unit.kind) ? `${W}clearToCapture` : `${W}rangedNoCity`);
}

/**
 * Rules 147 (core `forecast::BattleForecast::spill`): the strike kills the fallen city's garrison with damage
 * to spare, and the rest reaches the people. Board-game short.
 */
export function spillLine(b: BombardForecast, cityName: string): string {
  if (b.destroys) return t(`${W}spillDestroys`, { city: cityName });
  return t(`${W}spill`, { city: cityName, lost: b.population_lost, left: b.population - b.population_lost });
}

/**
 * The card for a bombarding hit (rules 141, core `forecast::BombardForecast`): what has no defence left is
 * blown up, one population a hit, then the city; an empty camp at once. Board-game short: the Guide holds the rest.
 * `air`: an air strike lands at once; a ground shot still hits a unit that moves in first (core `HeldShot`).
 */
export function bombardText(f: BattleForecast, cityName: string | null, air: boolean): { title: string; detail: string; note: string | null } | null {
  const b = f.bombard;
  if (!b) return null;
  if (b.camp) return { title: t(`${W}destroysCamp`), detail: t(`${W}campDetail`), note: null };
  const name = cityName ?? t(`${W}theCity`);
  // A ground shot waits for movement, so a defender stepping in takes it; a strike lands before anyone moves,
  // so it also beats your own walk-in to a capture.
  const note = air
    ? (b.destroys ? t(`${W}airNote`, { name }) : null)
    : t(`${W}groundNote`);
  if (b.destroys) return { title: t(`${W}destroysName`, { name }), detail: t(`${W}killsLastPop`), note };
  const killed = b.population_lost === 1 ? t(`${W}killsOne`) : t(`${W}killsMany`, { n: b.population_lost });
  const left = b.population - b.population_lost;
  return { title: killed, detail: t(`${W}popBeforeAfter`, { name, n: b.population, left }), note };
}
