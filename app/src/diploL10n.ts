// Player-facing diplomacy words. Engine ids (Peace, OpenBorders, treaty kinds) stay English.
import { getLanguage, t } from './l10n';
import { countedTurnForms, peopleIsPlural, peopleName, peopleWith } from './l10n/people';
import { withThe } from './resources';
import { counted, verbFor } from './plural';
import type { TreatyKind } from './types';

const KIND_KEY: Record<string, string> = {
  Peace: 'peace', Alliance: 'alliance', War: 'war', OpenBorders: 'openBorders', Trade: 'trade',
};

/** Treaty kind as the player reads it: "Open Borders" / "Открытые границы". */
export function treatyWord(kind?: TreatyKind | string | null): string {
  const key = KIND_KEY[kind ?? 'Peace'] ?? 'peace';
  return t(`ui.diplo.kind.${key}`);
}

/** Treaty as a noun in a sentence: "an Alliance", "a Trade deal". */
export function treatyNounWord(kind?: TreatyKind | null): string {
  if (kind === 'Alliance') return t('ui.diplo.kind.anAlliance');
  if (kind === 'OpenBorders') return t('ui.diplo.kind.openBorders');
  if (kind === 'Trade') return t('ui.diplo.kind.tradeDeal');
  return t('ui.diplo.kind.peace');
}

/** English `Rome offers`; Russian uses the catalog verb that agrees with the people. */
export function diploVerb(name: string, en: string, ruOne: string, ruMany: string): string {
  if (getLanguage() === 'ru') return peopleIsPlural(name) ? ruMany : ruOne;
  return verbFor(name, en);
}

/** English keeps the bare name; Russian uses the stored preposition (`со Спартой`). */
export function withPeople(name: string): string {
  return getLanguage() === 'ru' ? peopleWith(name) : name;
}

/** "the Aztecs" in English; the Russian nominative ("ацтеки"). */
export function peopleInSentence(name: string): string {
  return getLanguage() === 'ru' ? peopleName(name) : withThe(name);
}

export const turnsWord = (n: number): string => {
  const forms = countedTurnForms();
  return counted(n, forms.one, forms.many, forms.few);
};

export const goldWord = (): string => (getLanguage() === 'ru' ? 'Золото' : 'Gold');
