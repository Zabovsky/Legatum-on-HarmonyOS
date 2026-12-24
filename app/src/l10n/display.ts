// Display names by stable engine id. Parsers of English engine phrases keep reading RULES / English
// source strings; only the words the player sees go through these lookups.
import enNames from '../../../l10n/en/names.json' with { type: 'json' };
import ruNames from '../../../l10n/ru/names.json' with { type: 'json' };
import { catalogText, getLanguage, t } from './index';

type NameTables = {
  unit: Record<string, string>;
  unitPlural: Record<string, string>;
  factionItem: Record<string, Record<string, string>>;
  factionItemPlural: Record<string, Record<string, string>>;
};

const TABLES = { en: enNames as NameTables, ru: ruNames as NameTables };

/** A Record whose values follow the current UI language on every read. */
export function liveNames<K extends string>(ids: readonly K[], read: (id: K) => string): Record<K, string> {
  const rec = {} as Record<K, string>;
  for (const id of ids) {
    Object.defineProperty(rec, id, {
      enumerable: true,
      configurable: true,
      get: () => read(id),
    });
  }
  return rec;
}

export function displayName(area: string, id: string): string {
  return t(`names.${area}.${id}`);
}

export function optionalDisplayName(area: string, id: string): string | undefined {
  return catalogText(`names.${area}.${id}`);
}

function addPlural(map: Map<string, string>, singular: string, pluralEn: string, pluralNow: string): void {
  map.set(singular, pluralNow);
  map.set(pluralEn, pluralNow);
}

/** Plural of a unit display name in the current language, matching English or Russian singular/plural. */
export function pluralOfUnitName(name: string): string | undefined {
  const lang = getLanguage();
  const map = new Map<string, string>();
  for (const tables of [TABLES.en, TABLES.ru]) {
    for (const [id, singular] of Object.entries(tables.unit)) {
      addPlural(map, singular, TABLES.en.unitPlural[id] ?? singular, TABLES[lang].unitPlural[id] ?? singular);
      addPlural(map, tables.unitPlural[id] ?? singular, TABLES.en.unitPlural[id] ?? singular, TABLES[lang].unitPlural[id] ?? singular);
    }
    for (const [faction, items] of Object.entries(tables.factionItem)) {
      for (const [kind, singular] of Object.entries(items)) {
        const pluralNow = TABLES[lang].factionItemPlural[faction]?.[kind] ?? singular;
        const pluralEn = TABLES.en.factionItemPlural[faction]?.[kind] ?? singular;
        addPlural(map, singular, pluralEn, pluralNow);
        addPlural(map, tables.factionItemPlural[faction]?.[kind] ?? singular, pluralEn, pluralNow);
      }
    }
  }
  return map.get(name);
}
