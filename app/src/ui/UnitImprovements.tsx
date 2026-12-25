import { useId } from 'react';
import { catalogIn, getLanguage, t } from '../l10n';
import { useLanguage } from '../l10n/useLanguage';
import type { ReactNode } from 'react';
import type { Breakdown, Faction, PlayerView, Resource, UnitKind, UnitView } from '../types';
import { builtInSiege, isNoGoldPlayer, itemName, siegeExplained, SIEGE_USES_IRON, TECH_NAME, UNIT_STATS, unitClass, unitStatsFor } from '../data';
import { siegeTier } from '../combat';
import { aWorks, engineFixClause, resourceName, supplyPerMine, withArticle } from '../resources';
import { strengthBonus } from '../promotion';
import { siegeSelected, upgradeSelected } from '../commands';
import { paintRefusal } from '../orderRefuse';
import { tileIndex } from '../hex';
import { Amounts } from './Amounts';
import { goldOnHand } from './productionPurchases';
import { BreakdownTable, Icon, Kbd, Tip } from './index';
import { NotMetMark } from './bits';
import { ResourceReason } from './ResourceReason';
import { RingMedallion } from './ringMedallion';
import { Star } from '../brand/ornaments';

/** Short display copy from supply fields, only when the engine's refusal is a supply refusal.
 * Unknown refusals stay verbatim; reservation and deficit states never masquerade as "in use". */
export function improvementReason(reason: string | null, resource: Resource | null | undefined, view: PlayerView): string | null {
  if (!reason || !resource) return knownReason(reason);
  const s = view.supply?.find((s) => s.resource === resource);
  if (!s || !s.revealed || s.spare > 0) return knownReason(reason);
  const faction = view.players.find((p) => p.id === view.me)?.faction;
  // The refusal is the engine's English: the comparison reads the English catalog, whatever the UI language.
  const en = (key: string, vars: Record<string, string | number> = {}) => catalogIn('en', key, vars)!;
  const noSupply = en('ui.unit.improve.needShort', { resource, fix: engineFixClause(resource, false, faction) });
  const occupied = en('ui.unit.improve.occupied', { resource, total: s.supplied.total });
  const siegePrefix = (text: string) => en('ui.unit.improve.siegePrefix', { text: text.charAt(0).toLowerCase() + text.slice(1) });
  if (reason !== noSupply && reason !== siegePrefix(noSupply) && !reason.startsWith(occupied) && !reason.startsWith(siegePrefix(occupied))) return knownReason(reason);
  const subject = t(reason.startsWith('Siege: ') ? 'ui.unit.improve.siege' : 'ui.unit.improve.upgrade');
  const shown = resourceName(resource);
  // A Mine adds supply only on a deposit: with no supply, the deposit is the only step.
  const fix = s.supplied.total
    ? t('ui.unit.improve.fixBuild', { resource: shown, works: aWorks(resource), per: supplyPerMine(faction) })
    : t('ui.unit.improve.fixBring', { deposit: getLanguage() === 'ru' ? shown : withArticle(shown) });
  const state = !s.supplied.total ? t('ui.unit.improve.stateNone', { resource: shown })
    : (s.idle?.length ?? 0) ? t('ui.unit.improve.stateShort', { n: Math.max(s.used.total - s.supplied.total, s.idle?.length ?? 0), resource: shown })
    : (s.held?.length ?? 0) ? t('ui.unit.improve.stateHeld', { total: s.supplied.total, resource: shown, held: s.held?.length ?? 0 })
    : t('ui.unit.improve.stateInUse', { total: s.supplied.total, resource: shown });
  return t('ui.unit.improve.needSentence', { subject, resource: shown, state, fix });
}

/** The UI's own English refusals in the player's language; leftover engine lines are painted after the English parse. */
function knownReason(reason: string | null): string | null {
  if (!reason) return reason;
  const key = KNOWN.find(([text]) => text === reason)?.[1];
  return key ? t(key)
    : /^No \w+ to spare after your queued orders\.$/.test(reason) ? t('ui.unit.improve.noSpareQueued')
    : paintRefusal(reason);
}


/** Why an upgrade is blocked outside the owner's territory: the rule, in the checklist's own noun. */
export const UPGRADE_TERRITORY = 'Units upgrade only in your territory';
/** The core's words for Siege outside the owner's territory. */
export const SIEGE_TERRITORY = 'Siege is equipped only in your own territory';
/** Why an Inca Mit'a upgrade is blocked outside the owner's cities (core `rules::units::check_upgrade`). */
export const UPGRADE_INCA_CITY = 'Units upgrade only in your own cities';

/** The view's own English refusals and the keys that say them. */
const KNOWN: ReadonlyArray<readonly [string, string]> = [
  [UPGRADE_TERRITORY, 'ui.unit.improve.onlyTerritory'],
  [SIEGE_TERRITORY, 'ui.unit.improve.siegeTerritory'],
  [UPGRADE_INCA_CITY, 'ui.unit.improve.onlyOwnCities'],
];

export function upgradeGain(unit: UnitView, faction: Faction, to: UpgradeCheck['to']): string {
  const next = unitStatsFor(faction, to), level = unit.level ?? 0;
  const total = (n: number) => n + strengthBonus(n, level);
  const change = (after: number, before: number) => { const d = total(after) - total(before); return d >= 0 ? `+${d}` : String(d); };
  const changes = [t('ui.unit.improve.strengthDelta', { delta: change(next.strength, unit.strength) })];
  if (next.ranged || unit.ranged) {
    changes.push(next.ranged ? t('ui.unit.improve.rangedDelta', { delta: change(next.ranged, unit.ranged) }) : t('ui.unit.improve.losesBow'));
  }
  return changes.join(' · ');
}

export function UnitImprovements({ unit, view, check, primary, pending, gold, siegeGold, siegeBlocker, noSiege = false }: {
  unit: UnitView; view: PlayerView; check: UpgradeCheck | null;
  primary: 'upgrade' | 'siege' | null; pending?: string; gold: number; siegeGold: number; siegeBlocker?: string | null;
  /** Leave Siege out (a unit city fire destroys this turn: Siege can't save it). */
  noSiege?: boolean;
}) {
  const id = useId();
  useLanguage();
  const faction = view.players.find((p) => p.id === unit.owner)?.faction;
  if (!faction) return null;
  const castrumHeal = faction === 'Rome' && unit.hp < 100
    && view.cities.some((c) => c.owner === unit.owner && c.pos.q === unit.pos.q && c.pos.r === unit.pos.r && c.detail?.buildings.includes('Walls'))
    && unitClass(unit.kind) === 'Melee' ? Math.min(50, 100 - unit.hp) : 0;
  const offer = noSiege ? undefined : unit.siege_offer;
  // The newer unit its supply holds back: one quiet line under the upgrade, as in the build list.
  const held = unit.upgrade_held_back;
  let upgradeWhy = improvementReason(check?.blocker ?? null, check?.need, view);
  let siegeWhy = improvementReason(siegeBlocker ?? null, SIEGE_USES_IRON ? 'Iron' : null, view);
  // With more than one need unmet the upgrade shows its own checklist, so Siege keeps its own line.
  const upgradeChecklist = !!check && check.needs.filter((n) => !n.met).length > 1;
  // The same shortage blocks both: one line for both, not two.
  const upgradeRest = shortageRest(upgradeWhy);
  const siegeRest = shortageRest(siegeWhy);
  if (!upgradeChecklist && upgradeRest !== null && upgradeRest === siegeRest) {
    upgradeWhy = siegeWhy = t('ui.unit.improve.bothNeed', { rest: upgradeRest });
  }
  // The same territory rule blocks both: one line for both.
  if (!upgradeChecklist && upgradeWhy === t('ui.unit.improve.onlyTerritory') && siegeWhy === t('ui.unit.improve.siegeTerritory')) upgradeWhy = siegeWhy = t('ui.unit.improve.onlyTerritoryBoth');
  const reasons = [...new Set([upgradeChecklist ? null : upgradeWhy, siegeWhy].filter((r): r is string => !!r))];
  const upgradeReasonId = upgradeChecklist ? `${id}-upgrade-needs` : upgradeWhy ? `${id}-${reasons.indexOf(upgradeWhy)}` : undefined;
  const siegeReasonId = siegeWhy ? `${id}-${reasons.indexOf(siegeWhy)}` : undefined;
  if (!check && !offer) return null;
  return <section className="unit-improve" aria-label={t('ui.unit.common.improveUnit')}>
    <h3><Star size={10} /> {t('ui.unit.common.improve')} <span /></h3>
    {check && <ImproveRow label={t('ui.unit.improve.upgradeTo', { unit: itemName({ kind: 'Unit', unit: check.to }, faction) })}
      effect={`${upgradeGain(unit, faction, check.to)}${castrumHeal ? t('ui.unit.improve.castrumGain', { hp: castrumHeal }) : ''}`} icon="ui-trend-up" hotkey="U" cost={check.cost} resource={check.need}
      primary={primary === 'upgrade'} active={pending === 'UpgradeUnit'} blocked={!!check.blocker} reasonId={upgradeReasonId} onClick={upgradeSelected}
      tip={<>
        <p>{t('ui.unit.improve.nextStats', { moves: unitStatsFor(faction, check.to).moves, strength: unitStatsFor(faction, check.to).strength, ranged: unitStatsFor(faction, check.to).ranged > 0 ? t('ui.unit.improve.nextRanged', { ranged: unitStatsFor(faction, check.to).ranged, range: unitStatsFor(faction, check.to).range }) : '' })}</p>
        <p>{castrumHeal ? t('ui.unit.improve.castrumTip', { hp: castrumHeal, after: unit.hp + castrumHeal }) : t('ui.unit.improve.keepsTip')} {t('ui.unit.improve.actNextTurn')}</p>
        {unit.siege && builtInSiege(check.to) && <p>{t('ui.unit.improve.siegeFreed')}</p>}
        {!isNoGoldPlayer(view, unit.owner) && <p>{t('ui.unit.improve.treasury')} <Amounts text={t('ui.unit.improve.goldArrow', { before: gold, after: gold - (check.cost ?? 0) })} />.</p>}
        {unit.upgrade_breakdown && <BreakdownTable b={upgradeStepBreakdown(unit.upgrade_breakdown, unit.kind as UnitKind, unit.upgrade_steps?.length ? unit.upgrade_steps : [check.to], faction)} title={t('ui.unit.improve.upgradeCost')} unit="Gold" plain />}
      </>} />}
    {check && held && <div className="upgrade-line unit-better upgrade-held-back" data-better={held.to}>
      <Tip as="span" className="upgrade-detail" placement="right" summary={held.reason} content={<p><Amounts text={held.reason} /></p>}>
        <ResourceReason text={t('ui.unit.improve.unitNeeds', { unit: itemName({ kind: 'Unit', unit: held.to }, faction), need: resourceName(held.need) })} resource={held.need} />
      </Tip>
    </div>}
    {offer && <ImproveRow label={t('ui.unit.warn.siege')} effect={t('ui.unit.improve.siegeEffect', { level: ['', 'I', 'II', 'III'][siegeTier(view.research.known)] })}
      icon="ui-siege" cost={offer.price.total > 0 ? offer.price.total : null} resource={SIEGE_USES_IRON ? 'Iron' : null}
      primary={primary === 'siege'} active={pending === 'UpgradeSiege'} blocked={!!siegeBlocker} reasonId={siegeReasonId} onClick={siegeSelected}
      tip={<><p>{siegeExplained(siegeTier(view.research.known))}</p><p>{t('ui.unit.improve.siegeTip')}</p>{SIEGE_USES_IRON && <p>{t('ui.unit.improve.siegeIronTip')}</p>}
        {offer.price.total > 0 && <><p>{t('ui.unit.improve.treasury')} <Amounts text={t('ui.unit.improve.goldArrow', { before: siegeGold, after: siegeGold - offer.price.total })} />.</p>
          <BreakdownTable b={offer.price} title={t('ui.unit.improve.siegeCost')} unit="Gold" /></>}</>} />}
    {upgradeChecklist && check && <p className="act-reason improve-reason" id={upgradeReasonId}>
      <span className="act-needs"><b>{t('ui.unit.improve.upgradeNeeds')}</b>{check.needs.map((n) =>
        <span key={n.label} className={n.met ? 'met' : 'unmet'}>
          {check.need && n.label.includes(check.need)
            ? <ResourceReason text={n.label} resource={check.need} />
            : <Amounts text={n.label} />}{' '}
          {n.met ? <Icon name="ui-check" size={11} className="ui-mark" label={t('ui.unit.improve.met')} /> : <NotMetMark />}
        </span>)}</span>
    </p>}
    {reasons.map((reason, i) => <p className="act-reason improve-reason" id={`${id}-${i}`} key={reason}>
      <ImproveReason text={namedReason(reason, reason !== upgradeWhy || upgradeChecklist ? t('ui.unit.improve.siege') : reason === siegeWhy ? t('ui.unit.improve.both') : t('ui.unit.improve.upgrade'), reason === siegeWhy && reason === upgradeWhy)}
        resource={reason === upgradeWhy && check?.need ? check.need : reason === siegeWhy && SIEGE_USES_IRON ? 'Iron' : null} />
    </p>)}
  </section>;
}

/** The reason with what it is about in it ("Upgrade needs 60 Gold"), so it still reads when its row is folded away
 * (unitPanel.css, a promotion waiting). */
function namedReason(reason: string, subject: string, both = false): string {
  // The view's own shortage line already names its subject: left as it is.
  if (shortageRest(reason) !== null) return reason;
  const needs = /^(?:Siege: )?needs /i.exec(reason);
  if (needs) return `${subject} ${both ? t('ui.unit.improve.need') : t('ui.unit.improve.needs')} ${reason.slice(needs[0].length)}`;
  return /\b(upgrade|siege)\b/i.test(reason) ? reason : `${subject}: ${reason}`;
}

/** What follows the verb in a shortage line ("Upgrade needs 1 Iron…", "Улучшение: нужно 1 Iron…"), or null when it is not one. */
function shortageRest(why: string | null): string | null {
  if (!why) return null;
  const colon = t('ui.unit.improve.colon'), need = t('ui.unit.improve.needs');
  const subjects = [t('ui.unit.improve.both'), t('ui.unit.improve.upgrade'), t('ui.unit.improve.siege')];
  for (const w of subjects) {
    // English keeps the engine's "Siege: needs…" for the rewrite below; a colon form is the Russian own line.
    for (const head of getLanguage() === 'en' ? [`${w} ${need} `] : [`${w} ${need} `, `${w}${colon} ${need} `]) {
      if (why.startsWith(head)) return why.slice(head.length);
    }
  }
  return null;
}

/** The subject a line opens with, as a word ("Upgrade needs…") or before a colon ("Улучшение: нужно…"). */
function subjectOf(text: string): string | undefined {
  const colon = t('ui.unit.improve.colon');
  return [t('ui.unit.improve.both'), t('ui.unit.improve.upgrade'), t('ui.unit.improve.siege')].find((w) => text.startsWith(`${w} `) || text.startsWith(`${w}${colon} `));
}

/** A named reason: its subject in bold, then the rest, with the resource it names as a link to its supply. */
function ImproveReason({ text, resource }: { text: string; resource: Resource | null }) {
  const subject = subjectOf(text) ?? '';
  const rest = text.slice(subject.length);
  return <>{subject && <b>{subject}</b>}{resource && (rest.includes(resource) || rest.includes(resourceName(resource))) ? <ResourceReason text={rest} resource={resource} /> : <Amounts text={rest} />}</>;
}

export function ImproveRow({ label, effect, icon, cost, resource, closed, primary, active, blocked, reasonId, onClick, tip, hotkey }: {
  label: string; effect: string; icon: string; cost: number | null; resource?: Resource | null; closed?: string | null;
  primary: boolean; active: boolean; blocked: boolean; reasonId?: string; onClick(): void; tip: ReactNode; hotkey?: string;
}) {
  const costAria = cost !== null && cost > 0
    ? t('ui.unit.improve.costsGold', { cost, resource: resource ? t('ui.unit.improve.usesOneClause', { resource: resourceName(resource) }) : '' })
    : resource ? t('ui.unit.improve.usesOne', { resource: resourceName(resource) }) : t('ui.unit.improve.priceUnavailable');
  return <div className={`improve-row${blocked ? ' blocked' : ''}${primary ? ' chosen-primary' : ''}`}>
    <Tip rich content={tip} summary={effect} placement="top">
      <button className={`act${primary ? ' primary' : ''}${active ? ' active' : ''}`} disabled={blocked}
        aria-describedby={reasonId} aria-pressed={active} onClick={onClick}>
        <RingMedallion icon={icon} tone="neutral" size={26} />
        <span className="improve-copy"><span>{label}</span><small>{effect}</small></span>
        {hotkey && <Kbd>{hotkey}</Kbd>}
      </button>
    </Tip>
    {closed ? <div className="improve-cost improve-closed" id={reasonId}>{closed}</div>
      : <div className="improve-cost" aria-label={costAria}>
        {cost !== null && cost > 0 && <span><Amounts text={t('ui.unit.improve.minusGold', { cost })} /></span>}
        {resource && <span className="improve-supply"><Amounts text={t('ui.unit.improve.usesOne', { resource: resourceName(resource) })} /></span>}
      </div>}
  </div>;
}

export type UpgradeCheck = {
  to: UnitKind;
  /** Gold the upgrade costs now (after faction and technology modifiers). */
  cost: number | null;
  /** Every requirement, met or not, in the order the engine checks them. */
  needs: { label: string; met: boolean }[];
  /** Strategic supply the upgraded unit uses (1 of this resource), when the old kind lacks it. */
  need?: Resource | null;
  /** What to do first, when something is unmet. */
  blocker: string | null;
};

/**
 * Why an upgrade can or can't happen, checked like the engine does (the technology, the unit
 * standing on its owner's own tile, then the Gold), so the panel can name each requirement.
 * The engine reports upgrade_cost: null for every failure, so the view's own data decides.
 */
export function upgradeCheck(unit: UnitView, view: PlayerView, gold: number, reserved = new Map<Resource, number>()): UpgradeCheck | null {
  const to = unit.upgrade_to ?? UNIT_STATS[unit.kind].upgradesTo;
  if (!to) return null;
  const tech = UNIT_STATS[to].requires;
  const hasTech = !tech || view.research.known.includes(tech);
  const noGold = isNoGoldPlayer(view, unit.owner);
  const inOwnCity = view.cities.some((c) => c.owner === unit.owner && c.pos.q === unit.pos.q && c.pos.r === unit.pos.r);
  const inTerritory = view.tiles[tileIndex(unit.pos, view.width, view.height)]?.owner === view.me;
  const inSpot = noGold ? inOwnCity : inTerritory;
  const cost = noGold
    ? (unit.upgrade_cost ?? unit.upgrade_breakdown?.total ?? null)
    : (unit.upgrade_breakdown?.total ?? unit.upgrade_cost);
  const affordable = noGold ? true : (cost !== null && gold >= cost);
  // An upgrade into a unit of another era's resource also uses 1 of it while the unit exists: the core refuses them while none is spare, in its own words.
  const need = unit.upgrade_need ?? null;
  const reservedNeed = need ? reserved.get(need) ?? 0 : 0;
  const supplyBlocker = need ? unit.upgrade_supply_blocker ?? (reservedNeed >= (view.supply?.find((s) => s.resource === need)?.spare ?? 0) ? t('ui.unit.improve.noSpareQueued', { need: resourceName(need) }) : null) : null;
  const hasSupply = !supplyBlocker;
  const spare = need ? (view.supply?.find((s) => s.resource === need)?.spare ?? 0) - reservedNeed : 0;
  const needs = [
    ...(tech ? [{ label: TECH_NAME[tech], met: hasTech }] : []),
    { label: t(noGold ? 'ui.unit.improve.inOwnCity' : 'ui.unit.improve.inTerritory'), met: inSpot },
    ...(!noGold && cost !== null ? [{ label: t('ui.unit.improve.gold', { cost }), met: affordable }] : []),
    ...(need ? [{ label: t('ui.unit.improve.supplyNeed', { need: resourceName(need), spare: spare > 0 ? spare : t('ui.unit.improve.none') }), met: hasSupply }] : []),
  ];
  const blocker = !hasTech ? t('ui.unit.improve.needsTech', { tech: TECH_NAME[tech!] })
    : !inSpot ? (noGold ? UPGRADE_INCA_CITY : UPGRADE_TERRITORY)
    : !noGold && cost !== null && !affordable ? t('ui.unit.improve.needsGold', { gold: cost, onHand: goldOnHand(gold, view) })
    : supplyBlocker
    ?? (noGold && unit.upgrade_cost === null ? UPGRADE_INCA_CITY : null);
  return { to, cost: noGold ? (unit.upgrade_cost ?? 0) : cost, needs, blocker, need };
}

/** Why Siege can't be equipped now: the core's reason, then the Gold and Iron that queued orders already use. */
export function siegeBlocker(unit: UnitView, view: PlayerView, gold: number, reserved: ReadonlyMap<Resource, number>): string | null {
  const offer = unit.siege_offer;
  if (!offer) return null;
  if (offer.blocker) return offer.blocker;
  if (offer.price.total > 0 && gold < offer.price.total) return t('ui.unit.improve.needsGold', { gold: offer.price.total, onHand: goldOnHand(gold, view) });
  const spare = view.supply?.find((s) => s.resource === 'Iron')?.spare ?? 0;
  return SIEGE_USES_IRON && (reserved.get('Iron') ?? 0) >= spare ? t('ui.unit.improve.noSpareQueued', { need: resourceName('Iron') }) : null;
}

/**
 * The engine's upgrade price as one line per step ("Spearman → Phalangite 80"), each step's faction
 * and Military Engineering parts folded into it. Every step opens with its base part (core
 * `rules::units::step_price`); a step whose base is 0 has none, so then the whole path is one line.
 */
export function upgradeStepBreakdown(b: Breakdown, from: UnitKind, steps: UnitKind[], faction?: Faction): Breakdown {
  const name = (kind: UnitKind) => itemName({ kind: 'Unit', unit: kind }, faction);
  const groups: number[] = [];
  b.parts.forEach(([label, value], i) => {
    if (label === 'Base upgrade Gold' || i === 0) groups.push(value);
    else if (groups.length > 0) groups[groups.length - 1] = (groups[groups.length - 1] ?? 0) + value;
  });
  if (!steps.length || groups.length !== steps.length || b.parts[0]?.[0] !== 'Base upgrade Gold') {
    return { total: b.total, parts: [[`${name(from)} → ${name(steps.at(-1) ?? from)}`, b.total]] };
  }
  return { total: b.total, parts: steps.map((to, i) => [`${name(i ? (steps[i - 1] ?? from) : from)} → ${name(to)}`, groups[i] ?? 0] as [string, number]) };
}
