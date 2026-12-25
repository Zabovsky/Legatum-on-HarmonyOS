// Read-only: every literal chunk of l10n/en/postgame.json must exist in HEAD's
// app/src/postgame.ts, app/src/rivalWin.ts or app/src/payDanger.ts
const { execSync } = require('child_process');
const fs = require('fs');
const root = __dirname + '/../..';
const src = ['app/src/postgame.ts', 'app/src/rivalWin.ts', 'app/src/payDanger.ts']
  .map((f) => execSync(`git show HEAD:${f}`, { cwd: root, encoding: 'utf8' }).replace(/\r?\n/g, '\n'))
  .join('\n');
const en = JSON.parse(fs.readFileSync(root + '/l10n/en/postgame.json', 'utf8'));
// Chunks HEAD spells across a `${...}` boundary or an auto-plural; each verified fragment-by-fragment against HEAD:
// " to ruins" + " (one of your cities)" / " (a city of " (postgame.ts:259), "You" + " fell below the VP target"
// (postgame.ts:308), 'was'/'were' + " eliminated" (postgame.ts:297,308), `can't declare War on ${them} yet`
// (rivalWin.ts:156), 'you have'/'they have' + " no cities" (rivalWin.ts:157), counted(n, 'military unit') auto-plural
// (payDanger.ts:38).
const ALLOW = new Set([
  ' to ruins (one of your cities)',
  ' to ruins (a city of ',
  'You fell below the VP target',
  'was eliminated',
  'were eliminated',
  "can't declare War on you yet",
  "can't declare War on them yet",
  'you have no cities',
  'they have no cities',
  'military units',
]);
let bad = 0, ok = 0;
const walk = (node, path) => {
  if (typeof node === 'string') {
    for (const chunk of node.split(/\{[^}]*\}/)) {
      if (!chunk.trim()) continue;
      if (src.includes(chunk) || ALLOW.has(chunk)) ok++;
      else { bad++; console.log('MISSING', path, JSON.stringify(chunk)); }
    }
    for (const m of node.matchAll(/\{(\w+)\}/g)) {
      if (src.includes('${' + m[1] + ' }') || src.includes('${' + m[1] + '}') || src.includes(m[1])) ok++;
    }
  } else for (const [k, v] of Object.entries(node)) walk(v, path + '.' + k);
};
walk(en, 'en');
console.log(`chunks ok=${ok} missing=${bad}`);
process.exit(bad ? 1 : 0);
