import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// Catalogs written by the parallel waves: each file is its own key namespace (app/src/l10n/index.ts).
const PARALLEL_CATALOGS = ['factions', 'reportShell', 'advisorWar', 'reportCombat', 'alarms'];

type Tree = { readonly [key: string]: string | Tree };

/** Leaf paths of a catalog, in file order. */
function paths(tree: Tree, prefix = '', out: string[] = []): string[] {
  for (const [key, child] of Object.entries(tree)) {
    if (typeof child === 'string') out.push(prefix ? `${prefix}.${key}` : key);
    else paths(child, prefix ? `${prefix}.${key}` : key, out);
  }
  return out;
}

function at(tree: Tree, path: string): string {
  return path.split('.').reduce<Tree | string>((node, part) => (node as Tree)[part], tree) as string;
}

/** A gender-forms block (`en`, `m`, `f`, `n`): its `en` line is the English source, the same on purpose. */
function isFormsSource(tree: Tree, path: string): boolean {
  if (!path.endsWith('.en')) return false;
  const parent = path.split('.').slice(0, -1).reduce<Tree | string>((node, part) => (node as Tree)[part], tree) as Tree;
  const keys = Object.keys(parent);
  return keys.includes('m') && keys.includes('f');
}

describe('parallel-wave catalogs', () => {
  for (const area of PARALLEL_CATALOGS) {
    it(`${area}: same keys in both languages, and no English line left as the Russian one`, () => {
      const en = JSON.parse(readFileSync(new URL(`../../l10n/en/${area}.json`, import.meta.url), 'utf8')) as Tree;
      const ru = JSON.parse(readFileSync(new URL(`../../l10n/ru/${area}.json`, import.meta.url), 'utf8')) as Tree;
      const enPaths = paths(en);
      expect([...paths(ru)].sort()).toEqual([...enPaths].sort());
      expect(enPaths.length).toBeGreaterThan(0);
      const untranslated: string[] = [];
      for (const path of enPaths) {
        const english = at(en, path);
        // Only a line with a word of its own has anything to translate; `{owner}{name}`, `: {list}` or `… VP` does not.
        const ownWords = english.replace(/\{[^}]+\}/g, '');
        if (!/[A-Za-z]{3,}/.test(ownWords)) continue;
        if (!isFormsSource(en, path) && at(ru, path) === english) untranslated.push(`${path} = ${english}`);
      }
      expect(untranslated, 'lines identical in English and Russian').toEqual([]);
    });
  }
});
