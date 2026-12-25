// Display words for the Victory race and the phone empire page. Engine ids stay English.
import { t } from './l10n';
import { counted, pluralName, pluralWord, verbFor } from './plural';
import type { TreatyKind } from './types';

export const treatyWord = (kind?: TreatyKind | 'War' | null) =>
  t(`ui.race.treaty.${kind === 'OpenBorders' ? 'OpenBorders' : kind ?? 'Peace'}`);

export const relationWord = (state: string) => t(`ui.race.rel.${state}`);

export const empiresCounted = (n: number) => counted(
  n,
  t('ui.race.empireNounOne'),
  t('ui.race.empireNounMany'),
  t('ui.race.empireNounFew'),
);

export const cityWord = (n: number) => pluralWord(n, t('ui.race.city'), t('ui.race.cities'), t('ui.race.cityFew'));

export const empiresNotMet = (n: number) => n === 1
  ? t('ui.race.empireOneNotMet')
  : t(pluralWord(n, 'ui.race.empiresNotMet', 'ui.race.empiresNotMet', 'ui.race.empiresFewNotMet'), { n });

export const notMetExplore = (n: number) => n === 1
  ? t('ui.race.notMetExplore')
  : t(pluralWord(n, 'ui.race.notMetExploreMany', 'ui.race.notMetExploreMany', 'ui.race.notMetExploreFew'), { n });

/** English `Rome offers`; Russian uses the catalog verb that agrees with the people. */
export function raceVerb(name: string, en: string, ruOne: string, ruMany: string, lang: string): string {
  if (lang === 'ru') return pluralName(name) ? ruMany : ruOne;
  return verbFor(name, en);
}
