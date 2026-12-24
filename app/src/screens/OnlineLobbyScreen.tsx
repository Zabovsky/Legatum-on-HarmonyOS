import { useEffect, useState } from 'react';
import { useGame } from '../store';
import { HexBackdrop } from './HexBackdrop';
import { OpenGamesList } from '../ui/OpenGamesList';
import { t } from '../l10n';
import { useLanguage } from '../l10n/useLanguage';

/** Online play: the games other players are hosting. The list refreshes by itself while this is open. */
export function OnlineLobbyScreen() {
  useLanguage();
  const online = useGame((s) => s.online);
  const openMultiplayer = useGame((s) => s.openMultiplayer);
  const [count, setCount] = useState<number | null>(null);

  // Esc goes back to Multiplayer, where the player came from, like the other screens that have a Back button.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented) openMultiplayer('multi');
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [openMultiplayer]);

  if (!online?.relay) return null;
  return (
    <div className="setup-screen">
      <HexBackdrop />
      <div className="setup-inner join">
        <div className="setup-top">
          <button className="btn quiet" onClick={() => openMultiplayer('multi')}>
            {t('ui.title.backArrow')}
          </button>
          <h2>{t('ui.title.hostedGames')}</h2>
          <div />
        </div>
        <p className="setup-lede">{count ? t('ui.lobby.pickGameJoin') : ''}{count === null ? '\u00a0' : t('ui.lobby.listUpdates')}</p>
        <OpenGamesList onCount={setCount} />
      </div>
    </div>
  );
}
