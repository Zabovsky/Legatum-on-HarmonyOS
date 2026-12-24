import { getLanguage } from './l10n';
import { peopleCase, peopleIsPlural } from './l10n/people';

const RU_PLURALS = new Intl.PluralRules('ru');

/** A count with its noun, agreeing in number: `counted(1, 'order')` is "1 order", `counted(0, 'order')` is "0 orders". */
/** Peoples named in the plural take a plural verb: "the Aztecs are", "Barbarians have", against "Rome is". */
export const pluralPeople = (name: string) => peopleIsPlural(name);
/** Whether an empire's or team's name takes a plural verb: a plural people, or several empires ("Rome & Sparta win"). */
export const pluralName = (name: string) => pluralPeople(name) || /\s(?:&|and|и)\s/i.test(name);
/** The present-tense verb after an empire's or team's name: "Rome offers", "Mongols offer", "Rome & Sparta offer". */
export const verbFor = (name: string, verb: string) => (pluralName(name) ? verb : `${verb}s`);
/** "Athens’", "Sparta’s": the possessive of an empire's name. Russian uses the genitive: "цель Рима". */
export const possessiveName = (name: string) => {
  if (getLanguage() === 'ru') return peopleCase(name, 'gen');
  return `${name}’${name.endsWith('s') ? '' : 's'}`;
};
/** "a University", "a European", "a One-Day Market": a vowel letter that sounds like "you" or "wuh" takes "a". */
export const vowelSound = (name: string) => /^[AEIOU]/i.test(name) && !/^(uni|use|usu|eu|one\b)/i.test(name);

/**
 * English: `counted(1, 'order')` → "1 order". Russian: pass one / many / few
 * (`counted(2, 'ход', 'ходов', 'хода')` → "2 хода"). `few` defaults to `many`.
 */
export const counted = (n: number, noun: string, plural = `${noun}s`, few = plural) => {
  if (getLanguage() === 'ru') {
    const rule = RU_PLURALS.select(n);
    const word = rule === 'one' ? noun : rule === 'few' ? few : plural;
    return `${n} ${word}`;
  }
  return `${n} ${n === 1 ? noun : plural}`;
};

/** Just the agreeing noun for a count, without the number: `pluralWord(2, 'player', 'players')`. */
export const pluralWord = (n: number, one: string, many: string, few = many) => {
  if (getLanguage() === 'ru') {
    const rule = RU_PLURALS.select(n);
    return rule === 'one' ? one : rule === 'few' ? few : many;
  }
  return n === 1 ? one : many;
};
