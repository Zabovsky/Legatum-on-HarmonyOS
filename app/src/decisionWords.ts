// How the turn's primary control and its decision chips name a pending decision (the phone's Next plaque, the
// desktop console's chips and turn block).
import { AUTOMATION_NO_CHOICE } from './automation';
import { itemName } from './data';
import type { PendingDecision } from './turnFlow';
import type { PlayerView, UnitKind } from './types';
import { unitCardUrl } from './unitArt';
import { t } from './l10n';

/** A faction act by its name alone ("Scorched Earth"), for the phone's Next plaque, which has no room for the verb (#2131). */
export function goalShortName(action: Extract<PendingDecision, { kind: 'goal' }>['action']): string {
  switch (action) {
    case 'ScorchedEarth': return t('ui.game.words.actScorchedEarth');
    case 'Swarm': return t('ui.game.words.actSwarm');
    case 'Broadcast': return t('ui.game.words.actBroadcast');
    case 'CallTheWild': return t('ui.game.words.actWild');
    case 'Retire': return t('ui.game.words.actRetire');
    case 'Sakoku': return t('ui.game.words.actSakoku');
    case 'Colonia': return t('ui.game.words.actColonia');
  }
}

/** Two lines for a pending decision: a kicker and the thing itself, named as the map names it. */
export function nextWords(view: PlayerView, d: PendingDecision, alarmLine: string | undefined): { kicker: string; what: string; art?: string | null; icon?: string } {
  const faction = view.players.find((p) => p.id === view.me)?.faction;
  const next = t('ui.game.words.next');
  switch (d.kind) {
    case 'diplomacy': return { kicker: next, what: view.diplomacy?.calls?.some((c) => c.id === d.id) ? t('ui.game.seatbar.answerCall') : t('ui.game.seatbar.answerOffer'), icon: 'treaty-offer' };
    case 'siege': return { kicker: alarmLine ?? t('ui.game.seatbar.cityUnderAttack'), what: view.cities.find((c) => c.id === d.id)?.name ?? t('ui.game.words.yourCity'), icon: 'ui-alert' };
    case 'treasury': return { kicker: t('ui.game.words.outOfGold'), what: t('ui.game.words.gold'), icon: 'ui-alert' };
    case 'goal': return { kicker: next, what: d.title, icon: 'vp' };
    case 'unit': case 'air': case 'promotion': {
      const unit = view.units.find((u) => u.id === d.id) ?? view.aircraft?.find((a) => a.id === d.id);
      const name = unit ? itemName({ kind: 'Unit', unit: unit.kind }, faction) : t('ui.game.words.unit');
      return { kicker: d.kind === 'promotion' ? t('ui.game.words.promoteKicker') : d.kind === 'unit' && d.issue ? t('ui.game.seatbar.fixOrder') : next, what: name, art: unit ? unitCardUrl(unit.kind as UnitKind, faction) : null, icon: 'mark-move' };
    }
    case 'city': return { kicker: d.label.includes(AUTOMATION_NO_CHOICE) ? t('ui.game.words.needsChoice') : t('ui.game.seatbar.chooseProduction'), what: view.cities.find((c) => c.id === d.id)?.name ?? t('ui.game.words.city'), icon: 'building-foundry' };
    case 'freeTechs': return { kicker: next, what: t('ui.game.words.freeTech'), icon: 'milestone-six-techs' };
    case 'research': return { kicker: next, what: t('ui.common.research'), icon: 'milestone-six-techs' };
    default: return { kicker: next, what: t('ui.game.words.decision') };
  }
}
