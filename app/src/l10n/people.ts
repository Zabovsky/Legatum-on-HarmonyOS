import enNames from '../../../l10n/en/names.json' with { type: 'json' };
import ruNames from '../../../l10n/ru/names.json' with { type: 'json' };
import { getLanguage, type Lang } from './index';

export type PeopleCase = 'nom' | 'gen' | 'dat' | 'acc' | 'ins' | 'prep';

export interface PeopleForms {
  nom: string;
  gen: string;
  dat: string;
  acc: string;
  ins: string;
  prep: string;
  adj: string;
  with: string;
  plural: string;
  aliases: string;
}

type NamesCatalog = {
  calendar: { bc: string; ad: string };
  teamJoin: string;
  counted: { turn: { one: string; few: string; many: string } };
  people: Record<string, PeopleForms>;
};

const CATALOGS: Record<Lang, NamesCatalog> = {
  en: enNames as NamesCatalog,
  ru: ruNames as NamesCatalog,
};

const TEAM_SPLIT = /\s+(?:&|and|и)\s+/i;

function catalog(lang: Lang = getLanguage()): NamesCatalog {
  return CATALOGS[lang];
}

function indexOf(lang: Lang): Map<string, string> {
  const map = new Map<string, string>();
  for (const [id, forms] of Object.entries(CATALOGS[lang].people)) {
    map.set(id, id);
    map.set(forms.nom, id);
    for (const alias of forms.aliases.split(',')) {
      const key = alias.trim();
      if (key) map.set(key, id);
    }
  }
  // Engine ids stay English even when the UI language is Russian.
  for (const id of Object.keys(CATALOGS.en.people)) map.set(id, id);
  return map;
}

const INDEX: Record<Lang, Map<string, string>> = {
  en: indexOf('en'),
  ru: indexOf('ru'),
};

function splitDecor(name: string): { core: string; suffix: string } {
  const match = name.match(/^(.*?)(\s·\s.*)$/);
  return match ? { core: match[1], suffix: match[2] } : { core: name, suffix: '' };
}

function resolveId(name: string, lang: Lang = getLanguage()): string | undefined {
  return INDEX[lang].get(name) ?? INDEX.en.get(name);
}

function formsOf(id: string, lang: Lang = getLanguage()): PeopleForms | undefined {
  return catalog(lang).people[id];
}

function mapName(name: string, paint: (forms: PeopleForms, suffix: string) => string): string | undefined {
  const lang = getLanguage();
  const parts = name.split(TEAM_SPLIT);
  if (parts.length > 1) {
    const painted = parts.map((part) => mapName(part, paint));
    if (painted.some((part) => part === undefined)) return undefined;
    return painted.join(catalog(lang).teamJoin);
  }
  const { core, suffix } = splitDecor(name);
  const id = resolveId(core, lang);
  const forms = id ? formsOf(id, lang) : undefined;
  return forms ? paint(forms, suffix) : undefined;
}

/** Nominative display name for a people id or a name already on screen. */
export function peopleName(name: string): string {
  return mapName(name, (forms, suffix) => `${forms.nom}${suffix}`) ?? name;
}

/** One case of a people's name: `peopleCase('Rome', 'ins')` is `Римом` in Russian. */
export function peopleCase(name: string, gramCase: PeopleCase): string {
  return mapName(name, (forms, suffix) => `${forms[gramCase]}${suffix}`) ?? name;
}

/** "с Римом" / "with Rome". The Russian preposition is stored with the name (`со Спартой`). */
export function peopleWith(name: string): string {
  return mapName(name, (forms, suffix) => `${forms.with}${suffix}`) ?? (getLanguage() === 'ru' ? `с ${name}` : `with ${name}`);
}

/** Adjective: `римский`, `Roman`. */
export function peopleAdjective(name: string): string {
  return mapName(name, (forms) => forms.adj) ?? name;
}

/** Whether this people takes plural agreement: Mongols, and in Russian also Athens. */
export function peopleIsPlural(name: string): boolean {
  const parts = name.split(TEAM_SPLIT);
  if (parts.length > 1) return true;
  const { core } = splitDecor(name);
  const id = resolveId(core);
  const forms = id ? formsOf(id) : undefined;
  return forms?.plural === 'yes';
}

export function teamJoin(): string {
  return catalog().teamJoin;
}

export function countedTurnForms(): { one: string; few: string; many: string } {
  return catalog().counted.turn;
}
