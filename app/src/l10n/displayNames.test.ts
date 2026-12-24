import { afterEach, expect, it } from 'vitest';
import {
  BUILDING_NAME, ENGINE_BUILDING_NAME, ENGINE_TECH_NAME, ENGINE_UNIT_NAME, ERA_NAMES, FACTIONS,
  TECH_NAME, TERRAIN_NAME, UNIT_NAME, eraName, factionName, factionObjectiveText, itemName, pluralUnit, theName,
} from '../data';
import { eraName as researchEraName } from '../ui/eraResearch';
import { plainOrderError } from '../format';
import { splitAmounts } from '../ui/amountParts';
import { parseUpgradeEffect } from '../ui/unlockCardModel';
import { setLanguage } from './index';
import type { BuildingKind, TechId, UnitKind } from '../types';

afterEach(() => {
  setLanguage('en', { persist: false });
});

it('reads English display names from the catalog by id, matching the engine source', () => {
  setLanguage('en', { persist: false });
  for (const kind of Object.keys(ENGINE_BUILDING_NAME) as BuildingKind[]) {
    expect(BUILDING_NAME[kind], kind).toBe(ENGINE_BUILDING_NAME[kind]);
  }
  for (const kind of Object.keys(ENGINE_UNIT_NAME) as UnitKind[]) {
    expect(UNIT_NAME[kind], kind).toBe(ENGINE_UNIT_NAME[kind]);
  }
  for (const tech of Object.keys(ENGINE_TECH_NAME) as TechId[]) {
    expect(TECH_NAME[tech], tech).toBe(ENGINE_TECH_NAME[tech]);
  }
  expect(TERRAIN_NAME.Hills).toBe('Hills');
  expect(factionName('Rome')).toBe('Rome');
  expect(itemName({ kind: 'Unit', unit: 'Spearman' })).toBe('Spearman');
  expect(itemName({ kind: 'Building', building: 'Walls' }, 'Switzerland')).toBe('Alpine Redoubt');
});

it('reads Russian display names from the catalog by id and follows a language switch at once', () => {
  setLanguage('ru', { persist: false });
  expect(factionName('Rome')).toBe('Рим');
  expect(BUILDING_NAME.Granary).toBe('Амбар');
  expect(UNIT_NAME.Spearman).toBe('Копейщик');
  expect(TECH_NAME.Writing).toBe('Письменность');
  expect(TERRAIN_NAME.Hills).toBe('Холмы');
  expect(ERA_NAMES[0]).toBe('Древний мир');
  expect(ERA_NAMES[9]).toBeUndefined();
  expect(researchEraName(9)).toBe('Era 10');
  expect(eraName(9)).toBe('Будущее');
  expect(itemName({ kind: 'Building', building: 'Walls' }, 'Switzerland')).toBe('Альпийский редут');
  expect(pluralUnit('Копейщик')).toBe('Копейщики');
  expect(pluralUnit('Spearman')).toBe('Копейщики');
  expect(theName('Амбар')).toBe('Амбар');
  setLanguage('en', { persist: false });
  expect(BUILDING_NAME.Granary).toBe('Granary');
  expect(factionName('Rome')).toBe('Rome');
});

it('keeps English engine parsers on the English source while the UI language is Russian', () => {
  setLanguage('ru', { persist: false });
  expect(factionObjectiveText('Add a Forge to 3 more cities', 'Germany')).toBe('Add a Рурская литейная to 3 more cities');
  expect(parseUpgradeEffect('Spearmen can upgrade to Phalangites')).toEqual({ from: 'Spearman', to: 'Phalangite' });
  expect(plainOrderError('Bern cannot produce Field Cannon: Field Cannon needs population 4 (currently 2)'))
    .toBe('Bern needs 4 population for Field Cannon (has 2).');
  expect(splitAmounts('+3 Science')).toEqual([{ amount: { sign: '+', n: '3', unit: 'Science' } }]);
  expect(FACTIONS).toContain('Rome');
});
