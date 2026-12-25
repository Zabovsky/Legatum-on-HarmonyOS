import { usePlacedCard, type CardAnchor } from './usePlacedCard';
import { t } from '../l10n';
import { useLanguage } from '../l10n/useLanguage';
import { getLanguage } from '../l10n';
import { peopleWith } from '../l10n/people';

const withTeam = (team: string) => (getLanguage() === 'ru' ? peopleWith(team) : team);

/** Hover hint over a unit or city of a team at Peace (or allied) with a military unit selected (G2). `later`: War on them is
 * already declared but starts next turn (a War on an ally), so there is no attack and no battle preview this turn (#2099). */
export function PeaceHint({ anchor, team, mouse, allied = false, later = false }: { anchor: CardAnchor; team: string; mouse: boolean; allied?: boolean; later?: boolean }) {
  useLanguage();
  const placed = usePlacedCard<HTMLDivElement>(anchor);
  return <div className="forecast peace-hint" role="status" ref={placed.ref} style={placed.style}>
    {peaceHintText(team, allied, later)}
    {!later && <div className="forecast-foot">{mouse ? t('ui.map.peace.rightClick') : t('ui.map.peace.tapAgain')}</div>}
  </div>;
}

/** The hint's words, shared with the touch card. */
export function peaceHintText(team: string, allied: boolean, later: boolean) {
  const named = getLanguage() === 'ru' ? { with: withTeam(team), team } : { team, with: team };
  if (later) return <><b>{t('ui.map.peace.warStarts', named)}</b> {t('ui.map.peace.attackThen')}</>;
  return allied ? <><b>{t('ui.map.peace.allied', named)}</b> {t('ui.map.peace.betrayal')}</> : <><b>{t('ui.map.peace.atPeace', named)}</b> {t('ui.map.peace.declareToAttack')}</>;
}
