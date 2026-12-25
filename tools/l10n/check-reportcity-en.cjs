// Read-only: every literal chunk of l10n/en/reportCity.json must exist in HEAD's app/src/format.ts
const { execSync } = require('child_process');
const src = execSync('git show HEAD:app/src/format.ts', { cwd: __dirname + '/../..', encoding: 'utf8' })
  .replace(/\r?\n/g, '\n');
const en = JSON.parse(require('fs').readFileSync(__dirname + '/../../l10n/en/reportCity.json', 'utf8'));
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
walk(en, 'en');
console.log(`chunks ok=${ok} missing=${bad}`);
process.exit(bad ? 1 : 0);
