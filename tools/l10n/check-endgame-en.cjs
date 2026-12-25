// Read-only check: every en value in l10n/en/endgame.json must appear verbatim in the HEAD
// versions of GameOver.tsx / PostGameReport.tsx (or be an exact reconstruction of an English
// sentence split out of a longer template).
const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '..', '..');
const execSync = require('child_process').execSync;
const head = (f) => execSync(`git show HEAD:app/src/ui/${f}`, { cwd: root, encoding: 'utf8', maxBuffer: 1 << 24 }).replace(/\\'/g, "'");
const gameover = head('GameOver.tsx');
const report = head('PostGameReport.tsx');

// Values assembled from a literal plus JSX text between expressions (verified by eye against HEAD).
const derived = new Set([
  'stats.noteProdSci', // 'Production and Science: totals' + ' for the whole game.'
  'stats.noteSci', // 'Science: total' + ' for the whole game.'
]);

const cat = JSON.parse(fs.readFileSync(path.join(root, 'l10n', 'en', 'endgame.json'), 'utf8'));
let bad = 0, checked = 0;
const walk = (node, prefix) => {
  for (const [k, v] of Object.entries(node)) {
    const key = `${prefix}${k}`;
    if (typeof v === 'object') { walk(v, `${key}.`); continue; }
    checked++;
    if (derived.has(key)) continue;
    if (/\{[A-Za-z_]+\}/.test(v)) {
      // Templated: every literal chunk between placeholders must exist in the HEAD sources.
      const chunks = v.split(/\{[A-Za-z_]+\}/).filter(Boolean);
      const missing = chunks.filter((p) => !gameover.includes(p) && !report.includes(p));
      if (missing.length) { bad++; console.log(`MISMATCH ${key}: missing ${JSON.stringify(missing)}`); }
      continue;
    }
    const inGo = gameover.includes(v);
    const inRep = report.includes(v);
    if (!inGo && !inRep) { bad++; console.log(`NOT FOUND ${key}: ${JSON.stringify(v)}`); }
  }
};
walk(cat, '');
console.log(`${checked} keys checked, ${bad} problems`);
process.exit(bad ? 1 : 0);
