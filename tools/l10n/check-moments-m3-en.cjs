// Read-only: every literal chunk of l10n/en/moments.json (M3 groups) must exist in HEAD's
// app/src/celebrate/moments.ts or app/src/celebrate/ageCardText.ts.
const { execSync } = require('child_process');
const fs = require('fs');
const src = ['app/src/celebrate/moments.ts', 'app/src/celebrate/ageCardText.ts', 'app/src/celebrate/vpCards.ts']
  .map((f) => execSync('git show HEAD:' + f, { cwd: __dirname + '/../..', encoding: 'utf8' }).replace(/\r?\n/g, '\n'))
  .join('\n');
const en = JSON.parse(fs.readFileSync(__dirname + '/../../l10n/en/moments.json', 'utf8'));
let bad = 0, ok = 0;
const walk = (node, path) => {
  if (typeof node === 'string') {
    for (const chunk of node.split(/\{[^}]*\}/)) {
      if (!chunk.trim()) continue;
      if (src.includes(chunk)) ok++;
      else { bad++; console.log('MISSING', path, JSON.stringify(chunk)); }
    }
    for (const m of node.matchAll(/\{(\w+)\}/g)) {
      if (src.includes('${' + m[1] + ' }') || src.includes('${' + m[1] + '}') || src.includes(m[1])) ok++;
    }
  } else for (const [k, v] of Object.entries(node)) walk(v, path + '.' + k);
};
// Groups owned by part M3 only; earlier groups (treaty/contest/camp/…) were checked by their own parts.
walk(Object.fromEntries(Object.entries(en).filter(([k]) => !['treaty', 'contest', 'camp', 'nw', 'ruin', 'founded', 'flower', 'grow', 'tile', 'claim', 'tech', 'res', 'era', 'turn', 'words', 'wonder', 'walls', 'tomb'].includes(k))), 'en');
console.log(`chunks ok=${ok} missing=${bad}`);
process.exit(bad ? 1 : 0);
