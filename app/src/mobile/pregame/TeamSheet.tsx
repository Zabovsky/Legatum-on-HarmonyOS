// A seat's team, as a sheet over the setup (docs/design/phone-native/02-spec.md, section 14): one row per team with
// the empires already on it, and a new team last. Teammates share vision and win together.
import { useEffect } from 'react';
import { leaderPortraitUrl } from '../../brand/ornaments';
import type { Lobby } from '../../lobby';
import { sheetTeams } from '../../lobbySeats';
import { Icon } from '../../ui/index';
import { Portrait } from '../kit/Page';
import { t } from '../../l10n';
import { useLanguage } from '../../l10n/useLanguage';

export function TeamSheet({ lobby, seat, who, label, onPick, onClose }: { lobby: Lobby; seat: number; who: string; label: (team: number) => number; onPick: (team: number) => void; onClose: () => void }) {
  useLanguage();
  useEffect(() => {
    const close = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, [onClose]);
  const mine = lobby.slots[seat]!.team;
  return <>
    <div className="m-dim" aria-hidden="true" onClick={onClose} />
    <section className="m-fl m-sheet m-team-sheet" role="dialog" aria-label={t('ui.setup.teamFor', { who })} data-testid="team-sheet">
      <header className="m-sh"><h2>{t('ui.setup.teamFor', { who })}</h2><span className="m-grow" />
        <button type="button" className="m-x" aria-label={t('ui.common.close')} onClick={onClose}><Icon name="ui-cross" size={16} /></button></header>
      <p className="m-hint">{t('ui.setup.shareVision')}</p>
      <div className="m-sheet-body">
        <ul className="m-rows" role="radiogroup" aria-label={t('ui.setup.teamFor', { who })}>
          {sheetTeams(lobby, seat).map(({ team, isNew }) => {
            const members = lobby.slots.map((s, i) => ({ s, i })).filter(({ s, i }) => s.team === team && i !== seat);
            return <li key={team}>
              <button type="button" role="radio" aria-checked={mine === team} className="m-row" onClick={() => onPick(team)}>
                <span className="m-row-text"><span className="m-row-line"><b>{isNew ? t('ui.setup.newTeam') : t('ui.setup.teamChip', { n: label(team) })}</b></span>
                  {members.length === 0 && <small>{mine === team ? t('ui.setup.justThisEmpire') : t('ui.setup.noOneYet')}</small>}</span>
                <span className="m-team-members">{members.map(({ s, i }) => <Portrait key={i} url={s.faction === 'Random' ? null : leaderPortraitUrl(s.faction, true)} size={28} />)}</span>
                {mine === team && <Icon name="ui-check" size={16} />}
              </button>
            </li>;
          })}
        </ul>
      </div>
    </section>
  </>;
}
