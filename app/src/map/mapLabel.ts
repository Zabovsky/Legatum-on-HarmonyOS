import { t } from '../l10n';

/** What a screen reader says for the map, on every map surface (`MapCanvas`'s canvas, the Rust map's wrapper). */
export const mapAriaLabel = (): string => t('ui.map.aria');
