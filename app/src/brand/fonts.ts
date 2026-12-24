// Bundled faces (OFL), served with the game under its CSP (no font CDN).
// Atlas: Cormorant (display, italics) + Libre Franklin (labels, numerals).
// latin-ext draws city-name diacritics (Zürich, Neuchâtel); cyrillic draws the Russian UI.
import './fonts.css';
import { subscribeLanguage } from '../l10n';

const MAP_FACES = [
  '700 15px "Cormorant"',
  '600 15px "Cormorant"',
  'italic 500 20px "Cormorant"',
  '600 13px "Libre Franklin"',
  '700 11px "Libre Franklin"',
] as const;

// Space lives in the latin subset, so a bare fonts.load() never fetches cyrillic or latin-ext.
const MAP_SAMPLE = 'Aa Zürich Neuchâtel Рим Монголы ёЁ';

/** Canvas text does not trigger @font-face loads; ask for the faces the map draws with. */
export function loadMapFonts(): void {
  if (typeof document === 'undefined' || !document.fonts?.load) return;
  for (const face of MAP_FACES) void document.fonts.load(face, MAP_SAMPLE).catch(() => undefined);
}

loadMapFonts();
subscribeLanguage(() => loadMapFonts());
