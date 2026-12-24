import type { PlayerView } from '../types';
import { getLanguage, t } from '../l10n';

function ordinal(n: number): string {
  if (getLanguage() === 'ru') return `${n}-й`;
  const suffix = n % 100 >= 11 && n % 100 <= 13 ? 'th'
    : n % 10 === 1 ? 'st' : n % 10 === 2 ? 'nd' : n % 10 === 3 ? 'rd' : 'th';
  return `${n}${suffix}`;
}

function upkeepForecast(view: PlayerView, capture: boolean): string | null {
  const added = view.added_city_upkeep ?? 0;
  if (added <= 0) return null;
  const number = view.cities.filter((city) => city.owner === view.me).length + 1;
  return t(capture ? 'ui.city.panel.upkeepForecastCapture' : 'ui.city.panel.upkeepForecast', { n: added, ordinal: ordinal(number) });
}

/** The core quotes the cost; the view supplies the owned-city count for the ordinal. A cost, so it carries the minus sign. */
export const cityUpkeepForecast = (view: PlayerView): string | null => upkeepForecast(view, false);

/** The capture forecast's line: the upkeep applies only if the attack takes the city. */
export const captureUpkeepForecast = (view: PlayerView): string | null => upkeepForecast(view, true);
