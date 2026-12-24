import { afterEach, expect, it } from 'vitest';
import { setLanguage } from './l10n';
import { peopleCase, peopleWith } from './l10n/people';
import { counted, possessiveName, verbFor } from './plural';

afterEach(() => {
  setLanguage('en', { persist: false });
});

it('a plural people or a team of two takes a plural verb', () => {
  expect(['Mongols', 'Mongols · AI 2', 'Rome & Sparta', 'Barbarians', 'Rome', 'Athens'].map((n) => verbFor(n, 'get')))
    .toEqual(['get', 'get', 'get', 'get', 'gets', 'gets']);
});

it('a name ending in s takes only the apostrophe', () => {
  expect(['Mongols', 'Athens', 'Rome', 'Inca'].map(possessiveName)).toEqual(['Mongols’', 'Athens’', 'Rome’s', 'Inca’s']);
});

it('counts English nouns in the singular only for one', () => {
  expect([0, 1, 2, 5, 21].map((n) => counted(n, 'turn'))).toEqual(['0 turns', '1 turn', '2 turns', '5 turns', '21 turns']);
});

it('counts Russian nouns with one / few / many, including 21', () => {
  setLanguage('ru', { persist: false });
  expect([1, 2, 5, 21, 22, 25].map((n) => counted(n, 'ход', 'ходов', 'хода')))
    .toEqual(['1 ход', '2 хода', '5 ходов', '21 ход', '22 хода', '25 ходов']);
});

it('declines a people name in Russian, including «с Римом»', () => {
  setLanguage('ru', { persist: false });
  expect(peopleCase('Rome', 'nom')).toBe('Рим');
  expect(peopleCase('Rome', 'gen')).toBe('Рима');
  expect(peopleCase('Rome', 'ins')).toBe('Римом');
  expect(peopleWith('Rome')).toBe('с Римом');
  expect(peopleWith('Sparta')).toBe('со Спартой');
  expect(peopleCase('Mongols', 'nom')).toBe('Монголы');
  expect(peopleCase('Rome & Sparta', 'nom')).toBe('Рим и Спарта');
  expect(possessiveName('Rome')).toBe('Рима');
  expect(verbFor('Монголы', 'get')).toBe('get');
  expect(verbFor('Афины', 'get')).toBe('get');
  expect(verbFor('Рим', 'get')).toBe('gets');
});
