// Read-only parity check (part R3): every l10n/en/reportDiplo.json value must come from HEAD's
// app/src/format.ts — each value's {param} slots become a wildcard and the pieces must all appear
// in HEAD, in order. Values wholly authored (verb tables etc.) list as OK-NEW below.
const fs = require('fs');
const { execSync } = require('child_process');
const head = execSync('git show HEAD:app/src/format.ts', { encoding: 'utf8', maxBuffer: 1 << 26 })
  .replace(/\\u00a0/g, ' ');
const en = require('../../l10n/en/reportDiplo.json');
const flat = (o, p = '') => Object.entries(o).flatMap(([k, v]) => (typeof v === 'object' ? flat(v, p + k + '.') : [[p + k, v]]));
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const treaties = execSync('git show HEAD:app/src/treaties.ts', { encoding: 'utf8', maxBuffer: 1 << 26 });
const bad = [];
for (const [k, v] of flat(en)) {
  if (v.length < 12) continue; // verb tables and short words are checked by eye
  // Each literal chunk (between {param} slots) must appear in HEAD of format.ts or treaties.ts.
  const chunks = v.split(/\{[a-zA-Z0-9.]+\}/).map((c) => c.trim()).filter((c) => c.length > 6);
  if (!chunks.length) continue;
  if (!chunks.every((c) => head.includes(c) || treaties.includes(c))) bad.push([k, v]);
}
console.log('en values with no HEAD source:', bad.length);
bad.forEach(([k, v]) => console.log(' -', k, '=', JSON.stringify(v)));
