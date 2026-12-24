import { feel } from '../feel';
import { fullscreenSupported, installApp, runningInstalled, setFullscreen, useDisplay } from '../platform/display';
import { t } from '../l10n';

/**
 * Full screen, and installing the game as an app with its own window. Each row shows only where the browser
 * can do it (platform/display.ts), so the dialog never offers a control that does nothing.
 */
export function DisplaySettings() {
  const fullscreen = useDisplay((s) => s.fullscreen);
  const canInstall = useDisplay((s) => s.installPrompt !== null);
  const canFullscreen = fullscreenSupported();
  if (!canFullscreen && !(canInstall && !runningInstalled())) return null;
  const set = (on: boolean) => { feel.select(); void setFullscreen(on); };
  return <>
    {canFullscreen && <div className="settings-row">
      <span id="full-screen-label" className="lbl">{t('ui.settings.fullScreen')}</span>
      <div className="seg small" role="group" aria-labelledby="full-screen-label">
        <button type="button" className={fullscreen ? 'on' : ''} aria-pressed={fullscreen} onClick={() => set(true)}>{t('ui.common.on')}</button>
        <button type="button" className={fullscreen ? '' : 'on'} aria-pressed={!fullscreen} onClick={() => set(false)}>{t('ui.common.off')}</button>
      </div>
    </div>}
    {canInstall && !runningInstalled() && <div className="settings-row">
      <span className="lbl">{t('ui.settings.ownWindow')}</span>
      <button type="button" className="btn" onClick={() => { feel.select(); void installApp(); }}>{t('ui.settings.install')}</button>
    </div>}
  </>;
}
