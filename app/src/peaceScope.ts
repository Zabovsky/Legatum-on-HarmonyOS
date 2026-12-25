import { empireTitle, isTeamAlive } from './empires';
import { withPeople } from './diploL10n';
import { t } from './l10n';
import type { DiplomaticAction, PeaceProposal, PlayerView, TeamId } from './types';

/** Historical War relations can outlive either empire. */
export function continuingWars(view: PlayerView, from: TeamId, to: TeamId) {
  return (view.diplomacy?.relations ?? []).filter((r) => r.state === 'War'
    && (r.a === from || r.a === to) !== (r.b === from || r.b === to)
    && isTeamAlive(view, r.a) && isTeamAlive(view, r.b));
}

/** A Peace binds its two named teams; other wars continue, including wars with either ally. */
export function peaceScope(view: PlayerView, p: Pick<PeaceProposal, 'from' | 'to' | 'required_teams'>) {
  const other = p.from === view.team ? p.to : p.from;
  const name = empireTitle(view, other);
  const subject = t('ui.diplo.peace.with', { name, with: withPeople(name) });
  const title = t('ui.diplo.peace.title', { subject, name, with: withPeople(name) });
  const wars = continuingWars(view, p.from, p.to);
  const reason = wars.map((r) => {
    const owner: TeamId = r.a === view.team || r.b === view.team ? view.team
      : r.a === p.from || r.a === p.to ? r.a : r.b;
    const enemy = r.a === owner ? r.b : r.a;
    return owner === view.team ? t('ui.diplo.peace.yourWar', { name: empireTitle(view, enemy), with: withPeople(empireTitle(view, enemy)) })
      : t('ui.diplo.peace.theirWar', { a: empireTitle(view, owner), b: empireTitle(view, enemy) });
  }).join(' ');
  return { subject, title, ending: t('ui.diplo.peace.ending'), reason };
}

export function peaceScopeForAction(view: PlayerView, action: DiplomaticAction) {
  const order = action.order;
  if (order.type !== 'ProposeTreaty' || order.kind !== 'Peace') return null;
  return peaceScope(view, { from: view.team, to: order.to });
}
