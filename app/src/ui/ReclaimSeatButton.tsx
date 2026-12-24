import { useGame } from '../store';
import { t } from '../l10n';
import { useLanguage } from '../l10n/useLanguage';

/** A rejected credential never grants automatic permission to reassign a reservation. */
export function ReclaimSeatButton() {
  useLanguage();
  const allowed = useGame((s) => s.net?.status.is_local && s.net.credentialRejected);
  const busy = useGame((s) => s.busy);
  const reclaim = useGame((s) => s.reclaimOnlineSeat);
  if (!allowed) return null;
  return <button className="btn" disabled={!!busy} onClick={reclaim}>{t('ui.game.shell.reclaimSeat')}</button>;
}
