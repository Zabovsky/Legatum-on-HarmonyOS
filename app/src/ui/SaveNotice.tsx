import { useGame } from '../store';
import { t } from '../l10n';
import { useLanguage } from '../l10n/useLanguage';
import { inHarmonyApp } from '../platform/app';
import { saveGameToFile } from './GameMenu';
import './SaveNotice.css';

/** The browser would not keep the latest autosave: one calm notice per game, with Save to file as its one action.
 * The HarmonyOS app refuses a file save (it is a system download over the game); there, only the dismissal shows. */
export function SaveNotice() {
  useLanguage();
  const shown = useGame((s) => s.autosaveNotice);
  const set = useGame((s) => s.set);
  if (!shown) return null;
  const harmony = inHarmonyApp();
  return <div className="toast save-notice" role="status" data-testid="save-notice">
    <span className="toast-message">{t('ui.save.browserFailed')}</span>
    {!harmony && <button className="btn" onClick={() => { saveGameToFile(); set({ autosaveNotice: false }); }}>{t('ui.save.saveToFile')}</button>}
    <button type="button" className="toast-close" aria-label={t('ui.save.dismiss')} onClick={() => set({ autosaveNotice: false })}>×</button>
  </div>;
}
