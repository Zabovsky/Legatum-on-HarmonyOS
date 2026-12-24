#!/usr/bin/env node
// Every English catalog key must exist in Russian, and Russian must not invent extra keys.
// Usage: node tools/l10n/check-missing.mjs
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const AREAS = ['ui', 'report', 'guide', 'advisor', 'factions', 'names'];
const LANGS = ['en', 'ru'];

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const l10nDir = join(root, 'l10n');

function flatten(value, prefix, out, file) {
  if (typeof value === 'string') {
    out.set(prefix, value);
    return;
  }
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error(`${file}: ${prefix || '(root)'} must be a string or a nested object`);
  }
  const entries = Object.entries(value);
  if (prefix && entries.length === 0) {
    throw new Error(`${file}: ${prefix} is an empty object`);
  }
  for (const [key, child] of entries) {
    if (!key) throw new Error(`${file}: empty key under ${prefix || '(root)'}`);
    flatten(child, prefix ? `${prefix}.${key}` : key, out, file);
  }
}

function jsonFiles(lang) {
  const dir = join(l10nDir, lang);
  return readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith('.json'))
    .map((entry) => entry.name.slice(0, -'.json'.length))
    .sort();
}

function loadLang(lang) {
  const files = jsonFiles(lang);
  const extra = files.filter((name) => !AREAS.includes(name));
  const missing = AREAS.filter((name) => !files.includes(name));
  if (extra.length || missing.length) {
    const parts = [];
    if (missing.length) parts.push(`missing files: ${missing.map((n) => `${lang}/${n}.json`).join(', ')}`);
    if (extra.length) parts.push(`unexpected files: ${extra.map((n) => `${lang}/${n}.json`).join(', ')}`);
    throw new Error(parts.join('; '));
  }
  const keys = new Map();
  for (const area of AREAS) {
    const file = `${lang}/${area}.json`;
    const parsed = JSON.parse(readFileSync(join(l10nDir, file), 'utf8'));
    const flat = new Map();
    flatten(parsed, '', flat, file);
    for (const [key, value] of flat) keys.set(`${area}.${key}`, value);
  }
  return keys;
}

const errors = [];
let catalogs;
try {
  catalogs = Object.fromEntries(LANGS.map((lang) => [lang, loadLang(lang)]));
} catch (error) {
  console.error(`check-missing: ${error instanceof Error ? error.message : error}`);
  process.exit(1);
}

const en = catalogs.en;
const ru = catalogs.ru;
for (const key of [...en.keys()].sort()) {
  if (!ru.has(key)) errors.push(`missing in ru: ${key}`);
}
for (const key of [...ru.keys()].sort()) {
  if (!en.has(key)) errors.push(`extra in ru: ${key}`);
}

if (errors.length) {
  console.error(`check-missing: ${errors.length} problem(s)`);
  for (const line of errors) console.error(`  ${line}`);
  process.exit(1);
}

console.log(`check-missing: ${en.size} keys match in en and ru`);
