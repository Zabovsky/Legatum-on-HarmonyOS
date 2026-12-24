import { healthColor } from '../theme';
import { t } from '../l10n';
import { useLanguage } from '../l10n/useLanguage';
import './cityMeter.css';

/**
 * A city's Walls or health as a slim meter (the map banner's bar, in the panel and the Cities list):
 * stone for Walls, the health colour for health. The exact value and maximum are the progressbar's.
 */
export function CityMeter({ kind, value, max, className }: { kind: 'walls' | 'health'; value: number; max: number; className?: string }) {
  useLanguage();
  const f = max > 0 ? Math.max(0, Math.min(1, value / max)) : 0;
  return <span className={`city-meter ${kind}${className ? ` ${className}` : ''}`} role="progressbar" aria-label={kind === 'walls' ? t('names.building.Walls') : t('ui.city.panel.cityHealthAria')}
    aria-valuemin={0} aria-valuemax={max} aria-valuenow={Math.max(0, Math.min(value, max))}>
    <i style={{ width: `${f * 100}%`, ...(kind === 'health' ? { background: healthColor(f) } : {}) }} />
  </span>;
}
