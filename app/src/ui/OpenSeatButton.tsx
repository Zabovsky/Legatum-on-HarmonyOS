import { t } from '../l10n';
import { useLanguage } from '../l10n/useLanguage';

/** The host must deliberately invalidate a disconnected player's reservation. */
export function OpenSeatButton({ name, onOpen, disabled = false }: { name: string; onOpen: () => void; disabled?: boolean }) {
  useLanguage();
  return (
    <button
      className="btn quiet open-seat"
      disabled={disabled}
      onClick={() => {
        if (window.confirm(t('ui.lobby.openSeatConfirm', { name }))) onOpen();
      }}
    >
      {t('ui.lobby.openSeat')}
    </button>
  );
}
