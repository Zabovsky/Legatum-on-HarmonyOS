// The tray for a city that is not yours to run (docs/design/phone-native/02-spec.md, section 8, Rival cities): a rival's,
// a teammate's, or any city while you only watch. Its owner's portrait ringed in their ink, the name and whose it is
// with where you stand, its numbers as icons (population, strength, Walls, health), one line for what matters most, then
// what you can do about it: attack it with the unit you had selected, buy it (Byzantium), declare War, or Diplomacy.
// Only an attack at hand, or else a purchase, is filled. The rules are shared with the desktop's city card
// (foreignCity.ts, buyCity.ts).
import { cityExposedLine } from '../../bombard';
import { buyChoice, capitalFallLine, renameSeats, withBuy, withoutBuy } from '../../buyCity';
import { capitalLine, capitalMark, replacementKickerLine, unseated, type CapitalMark } from '../../capitalMark';
import { moveSelected, promptWar, rangedSelected } from '../../commands';
import { itemName, wallLevelLabel } from '../../data';
import { empireOfPlayer, empireTitle, unmetPlayer } from '../../empires';
import { verbFor } from '../../plural';
import { captureBounty, celticCapture, foreignCityChoice } from '../../foreignCity';
import { feel } from '../../feel';
import { GOAL_CITY_ICON, goalCitiesAt, goalCityLine } from '../../goalCities';
import { cityFireStatus } from '../../format';
import { isReadOnlyObserver, useGame } from '../../store';
import { playerInk } from '../../theme';
import type { CityView, PlayerView } from '../../types';
import { Icon, Tip, YieldIcon } from '../../ui/index';
import { LineIcon } from '../kit/lineIcons';
import { Portrait, RelationTag } from '../pages/race/parts';
import './city.css';
import { formatNumber } from '../../l10n/numbers';
import { t } from '../../l10n';
import { useLanguage } from '../../l10n/useLanguage';
import { counted } from '../../plural';

const turnWord = (n: number) => counted(n, t('names.counted.turn.one'), t('names.counted.turn.many'), t('names.counted.turn.few'));

/** An original capital's scoring rule in a few words; the full sentence (capitalLine) is a tap away. */
function capitalShort(mark: CapitalMark, watching: boolean): string {
  if (watching) return t('ui.city.capital.originalCapitalShortWatching');
  if (mark.own) return t('ui.city.capital.originalCapitalShortOwn');
  if (mark.teammate) return t('ui.city.capital.originalCapitalShortTeammate');
  if (mark.scored === 'you') return t('ui.city.capital.originalCapitalShortYou');
  if (mark.scored === 'teammate') return t('ui.city.capital.originalCapitalShortTeam');
  return t('ui.city.capital.originalCapitalShort');
}

export function CityLookTray({ city, view }: { city: CityView; view: PlayerView }) {
  useLanguage();
  const attacker = useGame((s) => s.attacker);
  const orders = useGame((s) => s.orders[s.seat]) ?? [];
  const watching = useGame(isReadOnlyObserver);
  // Someone who only watches owns nothing: every line names the empire, never "your".
  const reader = watching ? unseated(view) : view;
  const owner = view.players.find((p) => p.id === city.owner);
  const choice = watching ? null : foreignCityChoice(view, city, attacker, orders);
  const teammate = !!owner && owner.team === reader.team && city.owner !== reader.me;
  const buy = watching ? null : buyChoice(view, city, orders);
  const celts = watching ? null : celticCapture(view, city);
  const fire = city.visible ? cityFireStatus(view, city) : null;
  // A city on fogged land can belong to an empire you have not met: no name, portrait or relation (`unmetTeam`).
  const unmet = unmetPlayer(view, city.owner);
  const close = () => useGame.getState().select(null);
  const whose = city.owner === reader.me ? t(city.is_capital ? 'ui.city.common.yourCapital' : 'ui.city.common.yourCity')
    : teammate ? t('ui.city.look.whoseTeammate', { kind: t(city.is_capital ? 'ui.city.common.capital' : 'ui.city.common.city'), who: owner?.name ?? t('ui.city.look.yourTeammate') })
    : unmet ? t('ui.city.look.unknownEmpire') : owner ? empireOfPlayer(view, owner.id) : t('ui.city.look.unknown');
  const relation = choice && (!unmet || choice.declared) ? (choice.declared ? { kind: 'war' as const, text: t('ui.city.look.warDeclared') }
    : { kind: choice.state === 'War' ? 'war' as const : choice.state === 'Alliance' ? 'alliance' as const : 'peace' as const, text: t(choice.state === 'War' ? 'ui.city.look.relationWar' : choice.state === 'Alliance' ? 'ui.city.look.relationAlliance' : 'ui.city.look.relationPeace') }) : null;
  const unitName = choice?.unit ? itemName({ kind: 'Unit', unit: choice.unit.kind }, view.players.find((p) => p.id === view.me)?.faction) : '';
  const asks = choice && !choice.atWar && !choice.declared;
  const attack = () => {
    if (!choice?.unit) return;
    useGame.getState().select({ kind: 'unit', id: choice.unit.id });
    feel.select();
    // The same pipeline as ordering it on the map: at Peace it asks to declare War first.
    if (choice.ranged) rangedSelected(city.pos); else moveSelected(city.pos);
  };
  const shoot = () => {
    if (!choice?.unit) return;
    useGame.getState().select({ kind: 'unit', id: choice.unit.id });
    feel.select();
    rangedSelected(city.pos);
  };
  const diplomacy = () => { if (choice) { useGame.getState().set({ diplomacyOpen: true, diplomacyTeam: choice.team, reportOpen: false, techOpen: false }); feel.select(); } };
  const editOrders = useGame.getState().editOrders;
  const canBuy = !!buy && !buy.never && !buy.reason && !buy.queued;
  const attackFilled = !!choice?.canAttack;
  const buyFilled = canBuy && !attackFilled;
  const walls = (city.walls_max_hp ?? 0) > 0;
  /** The owner's name for the bar ("Alpine Redoubt"), as on every surface that labels it (#2183). */
  const wallsName = itemName({ kind: 'Building', building: 'Walls' }, unmet ? undefined : owner?.faction);
  const sightings = (view.air_sightings ?? []).filter((a) => a.city === city.id);
  // War on this city's owner can happen: already at War, declared this turn, or a declaration on offer. A line never
  // suggests an order the relation forbids (an ally, a treaty that blocks War).
  const warOpen = !!choice && (choice.atWar || choice.declared || 'action' in choice.war);
  const mark = capitalMark(reader, city);
  const fall = capitalFallLine(reader, city);
  const goal = goalCitiesAt(view, city.id)[0];
  const replaced = replacementKickerLine(view, city);
  const exposed = city.visible ? cityExposedLine(reader, city) : null;
  // Core's reason is a sentence: the line says it short, and the reason is a tap away.
  const noWar = asks && !('action' in choice!.war) ? <p className="m-line" data-testid="look-no-war">{t(choice!.state === 'Alliance' ? 'ui.city.look.cantWarAlly' : 'ui.city.look.cantWarYet')}
    {' '}<Tip content={choice!.war.blocked} summary={t('ui.city.look.whyNoWar')}><span className="m-look-why">{t('ui.city.look.why')}</span></Tip></p> : null;
  // One line, the most pressing: a purchase queued with Undo, being razed, out of sight; where War can't be declared
  // (an ally), that first, since every capture fact below would suggest an order the relation forbids (unless Byzantium
  // can buy it, whose lines then lead); an undefended city, then the race facts (the fall of Constantinople, a goal
  // city, an original capital), then what taking it gives or does.
  const line = buy?.queued ? <p className="m-line m-buying" data-testid="look-buying"><span>{t('ui.city.look.buyCityAtEnd', { city: city.name })}</span>
      <button type="button" className="m-link" onClick={() => editOrders((os) => withoutBuy(os))}>{t('ui.city.common.undo')}</button></p>
    : city.visible && city.razing ? <p className="m-line warn" data-testid="foreign-city-razing">{t('ui.city.look.beingRazed', { turns: turnWord(Math.max(1, city.population)) })}</p>
    : !city.visible ? <p className="m-line" data-testid="look-fog">{city.walls ? `${wallsName} ${wallLevelLabel(Math.max(1, city.walls_level ?? 1))} · ` : ''}{t('ui.city.look.fog')}</p>
    : noWar && !buy ? noWar
    : exposed ? <p className="m-line warn" data-testid="look-exposed">{exposed}</p>
    : fall ? <p className="m-line" data-testid="look-fall"><Icon name="capital" size={14} /> {fall}</p>
    : goal ? <p className="m-line" data-testid={`look-goal-${goal.kind}`}><Icon name={GOAL_CITY_ICON[goal.kind]} size={14} /> {goalCityLine(reader, goal)}</p>
    : mark ? <p className="m-line" data-testid="look-capital"><Tip content={capitalLine(reader, mark)} summary={capitalShort(mark, watching)}><span className="m-look-why">{capitalShort(mark, watching)}</span></Tip></p>
    : replaced ? <p className="m-line" data-testid="look-replaced"><Tip content={replaced} summary={t('ui.city.capital.capturingScoresNoVp')}><span className="m-look-why">{t('ui.city.capital.replacementKicker')}</span></Tip></p>
    : teammate ? <p className="m-line">{t('ui.city.common.managedBy', { name: owner?.name ?? '' })}</p>
    : city.greece_captive_tech ? <p className="m-line">{watching ? t('ui.city.look.freeTechWatch', { who: empireOfPlayer(view, view.me), verb: verbFor(empireOfPlayer(view, view.me), 'get') }) : t('ui.city.look.freeTechTake')}</p>
    : city.greece_captive_at_risk ? <p className="m-line warn">{t('ui.city.look.freeTechRisk')}</p>
    : celts ? <p className="m-line" data-testid="look-celts">{celts.line}</p>
    : buy && buy.never ? <p className="m-line">{t('ui.city.look.notForSale', { why: renameSeats(view, t('ui.city.buy.capitalWhy', { city: city.name })) })}</p>
    : buy && buy.reason ? <p className="m-line warn" data-testid="buy-city-why">{buy.reason}</p>
    : noWar ? noWar
    : warOpen && choice?.unit && !choice.inRange ? <p className="m-line" data-testid="look-too-far">{t('ui.city.look.tooFar', { unit: unitName, tiles: choice.tiles, action: t(choice.ranged ? 'ui.city.look.tooFarFire' : 'ui.city.look.tooFarAttack') })}</p>
    : sightings.length ? <p className="m-line">{t('ui.city.look.hangar', { list: sightings.map((a) => itemName({ kind: 'Unit', unit: a.kind }, unmet ? undefined : owner?.faction)).join(', ') })}</p>
    : null;
  // What taking it pays (a Swiss city's capture bounty), beside the attack that would take it: only when War can happen.
  const bounty = warOpen && !teammate && !celts?.burns ? captureBounty(view, city) : null;
  const acts = choice ? <div className="m-look-acts" data-testid="foreign-city-actions">
    {bounty !== null && <Tip className="m-look-bounty" content={t('ui.city.look.bountyTip')} summary={t('ui.city.look.bountySummary', { gold: bounty })}>
      <span data-testid="look-bounty"><YieldIcon k="gold" size={14} />{t('ui.city.look.bountyGain', { gold: formatNumber(bounty) })}</span></Tip>}
    {choice.canAttack && <button type="button" className="m-btn pri grow" data-primary-action="" data-testid="look-attack" onClick={attack}>{t(choice.bow ? 'ui.city.look.charge' : 'ui.city.look.attack')}{asks ? '…' : ''}</button>}
    {choice.canShoot && <button type="button" className="m-btn grow" data-testid="look-shoot" onClick={shoot}>{t('ui.city.look.rangedAttack')}{asks ? '…' : ''}</button>}
    {buy && !buy.never && <button type="button" className={`m-btn grow${buyFilled ? ' pri' : ''}`} data-primary-action={buyFilled || undefined} data-testid="buy-city-offer"
      aria-pressed={buy.queued} disabled={!!buy.reason && !buy.queued} aria-label={buy.queued ? t('ui.city.look.cancelBuying', { city: city.name }) : t('ui.city.look.buyCityFor', { city: city.name, price: buy.price })}
      onClick={() => { editOrders((os) => (buy.queued ? withoutBuy(os) : withBuy(os, city.id))); feel.commit(); }}>
      {buy.queued ? <><Icon name="ui-check" size={13} /> {t('ui.city.common.buying')}</> : <>{t('ui.city.common.buy')} <YieldIcon k="gold" size={14} />{formatNumber(buy.price)}</>}</button>}
    {!choice.canAttack && asks && 'action' in choice.war && <button type="button" className="m-btn grow" data-testid="look-war" onClick={() => promptWar(choice.team, null, city.pos)}>{t('ui.city.look.declareWar')}</button>}
    {!unmet && <button type="button" className="m-btn grow" data-testid="look-diplomacy" aria-label={t('ui.city.look.diplomacyWith', { who: empireTitle(view, choice.team) })} onClick={diplomacy}>{t('ui.city.look.diplomacy')}</button>}
  </div> : null;
  return (
    <section className="m-fl m-tray m-look" data-testid="city-look" aria-label={city.name} data-advisor-actions="">
      <div className="m-th m-look-head">
        <span className="m-look-crest"><Portrait faction={owner?.faction} unmet={unmet} size={40} ring={playerInk(city.owner)} /></span>
        <span className="m-look-who">
          <h2 data-testid="city-look-title">{city.name}</h2>
          <span className="m-look-owner"><span>{whose}</span>{relation && <RelationTag kind={relation.kind} text={relation.text} />}</span>
        </span>
        <span className="m-grow" />
        <button type="button" className="m-x" aria-label={t('ui.city.common.closeNamed', { name: city.name })} data-testid="city-look-close" onClick={close}><Icon name="ui-cross" size={16} /></button>
      </div>
      {city.visible && <div className="m-stats m-look-stats">
        <Tip className="m-st" content={t('ui.city.look.popup', { n: city.population })} summary={t('ui.city.common.populationCount', { n: city.population })}><LineIcon name="grow" size={15} /><b data-testid="look-pop">{city.population}</b></Tip>
        <Tip className="m-st" content={t('ui.city.look.strengthTip', { strength: city.strength, fire: fire ? ` ${fire.text}.` : '' })} summary={t('ui.city.look.strengthWord', { n: city.strength })}><Icon name="fortify" size={14} /><b>{city.strength}</b></Tip>
        {walls && <Tip className="m-st" content={t('ui.city.look.wallsTip', { walls: wallsName, hp: city.walls_hp ?? 0, max: city.walls_max_hp ?? 0, walls2: t(wallsName === t('names.building.Walls') ? 'ui.city.look.theWalls' : 'ui.city.look.theNamed', { walls: wallsName }) })} summary={`${wallsName} ${city.walls_hp ?? 0}`}>
          <Icon name="building-walls" size={15} /><span className="m-meter" role="img" aria-label={`${wallsName} ${city.walls_hp ?? 0}`}><i style={{ width: `${Math.round((100 * (city.walls_hp ?? 0)) / Math.max(1, city.walls_max_hp ?? 1))}%`, background: 'var(--ink-2)' }} /></span><b data-testid="look-walls">{city.walls_hp ?? 0}</b></Tip>}
        {!walls && city.constantinople_walls && <Tip className="m-st" content={t('ui.city.walls.breachedConstantinople')} summary={t('ui.city.walls.wallsBreached')}>
          <Icon name="building-walls" size={15} /><b data-testid="look-walls">{t('ui.city.walls.breached')}</b></Tip>}
        <Tip className="m-st" content={t('ui.city.walls.cityHealthTipNoRule', { hp: city.hp, max: city.max_hp })} summary={t('ui.city.look.healthSummary', { hp: city.hp })}>
          <Icon name="mark-heal" size={14} /><span className={`m-meter${city.hp < city.max_hp * 0.35 ? ' low' : city.hp < city.max_hp * 0.7 ? ' mid' : ''}`} role="img" aria-label={t('ui.city.look.healthSummary', { hp: city.hp })}><i style={{ width: `${Math.round((100 * city.hp) / Math.max(1, city.max_hp))}%` }} /></span><b data-testid="look-hp">{city.hp}</b></Tip>
      </div>}
      {line}
      {acts}
    </section>
  );
}
