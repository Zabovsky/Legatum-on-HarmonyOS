import { useCombatFx } from '../feel';
import { useReducedMotion } from './useReducedMotion';
import { t } from '../l10n';
import './CombatFxSettings.css';

/**
 * Map animations (combat playback and the other map moments): On or Off. Off is the map without them: every change
 * is instant and units stand where they ended; the damage numbers still show. The system's reduced motion forces Off.
 */
export function CombatFxSettings() {
  const { enabled, update } = useCombatFx();
  const reduced = useReducedMotion();
  const on = enabled && !reduced;
  return <div className="hint-settings combat-fx-settings" onKeyDown={(e) => e.stopPropagation()}>
    <div className="combat-fx-row">
      <span id="map-animations-label" className="combat-fx-label">{t('ui.settings.mapAnimations')}</span>
      <div className="seg small fx-speed" role="group" aria-labelledby="map-animations-label">
        <button type="button" className={on ? 'on' : ''} aria-pressed={on} disabled={reduced} onClick={() => update({ enabled: true })}>{t('ui.common.on')}</button>
        <button type="button" className={on ? '' : 'on'} aria-pressed={!on} onClick={() => update({ enabled: false })}>{t('ui.common.off')}</button>
      </div>
    </div>
    <p className="combat-fx-note">{t('ui.settings.animationsNote')}</p>
    {reduced && <p className="combat-fx-note">{t('ui.settings.reducedSystem')}</p>}
  </div>;
}
