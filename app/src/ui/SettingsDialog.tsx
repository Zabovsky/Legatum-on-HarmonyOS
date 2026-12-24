import { useId, useLayoutEffect, useRef } from 'react';
import { AdvisorSettings } from './Advisor';
import { HapticsSettings } from './HapticsSettings';
import { SoundSettings } from './SoundSettings';
import { CombatFxSettings } from './CombatFxSettings';
import { DisplaySettings } from './DisplaySettings';
import { CampaignSettings } from './Campaigns';
import { LanguageSettings } from './LanguageSettings';
import { t } from '../l10n';
import { useLanguage } from '../l10n/useLanguage';

export function SettingsDialog({ onClose }: { onClose: () => void }) {
  useLanguage();
  const dialog = useRef<HTMLDialogElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  useLayoutEffect(() => {
    const el = dialog.current;
    if (!el) return;
    el.showModal();
    closeButton.current?.focus({ preventScroll: true });
    return () => el.close();
  }, []);
  return (
    <dialog
      ref={dialog}
      className="modal settings-modal"
      data-game-overlay=""
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      // A click on the backdrop lands on the dialog element itself.
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <header className="settings-head">
        <h2 id={titleId}>{t('ui.settings.title')}</h2>
        <button ref={closeButton} className="btn quiet" onClick={onClose} aria-label={t('ui.settings.close')}>
          {t('ui.common.close')} <kbd>Esc</kbd>
        </button>
      </header>
      <div className="settings-body">
        <LanguageSettings />
        <AdvisorSettings />
        <CampaignSettings />
        <HapticsSettings />
        <SoundSettings />
        <CombatFxSettings />
        <DisplaySettings />
      </div>
    </dialog>
  );
}
