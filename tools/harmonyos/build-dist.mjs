#!/usr/bin/env node
// Builds the offline web bundle for the HarmonyOS HAP and copies it into the module's rawfile.
// This is the Ч-04 piece of the port (plan.md, stage 2); the full build-hap with hvigor comes later (stage 7).
//
// The build steps are the ones of tools/release/windows/build.mjs and scripts/build-web.sh, with no
// relay, no game upload and no accounts (Multiplayer hides itself), and VITE_LEGATUM_PACKAGED=1, so
// the game takes its films from its own files instead of the cinematics host. Every cinematic is
// packed in (tools/release/bundle-films.mjs); when the host cannot be reached the build continues
// without films and the game goes straight to its cards.
//
// The bundle lands at harmony/entry/src/main/resources/rawfile/web/, so the shell serves it at
// https://legatum.local/web/index.html through onInterceptRequest (harmony/entry/src/main/ets/pages/Index.ets).
// Vite's relative base (app/vite.config.ts: base './') makes the whole build work under that prefix.
//
// Usage: node tools/harmonyos/build-dist.mjs   (env: LEGATUM_WASM_NO_OPT=1, LEGATUM_NO_FILMS=1)
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, copyFileSync, cpSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const DIST = join(ROOT, 'app', 'dist');
const RAWFILE_WEB = join(ROOT, 'harmony', 'entry', 'src', 'main', 'resources', 'rawfile', 'web');
const APP = join(ROOT, 'app');

const say = (line = '') => process.stdout.write(`${line}\n`);
const step = (title) => say(`\n=== ${title} ===`);
const started = Date.now();
const fail = (message) => {
  say(`\nОШИБКА: ${message}`);
  process.exit(1);
};

/** Runs a program to the end, its output shown line by line. True when it exited 0. */
function run(title, command, args, { cwd = ROOT, env = {} } = {}) {
  if (title) say(`> ${title}`);
  return new Promise((done) => {
    const child = spawn(command, args, { cwd, env: { ...process.env, ...env }, shell: true });
    child.stdout.on('data', (chunk) => process.stdout.write(chunk));
    child.stderr.on('data', (chunk) => process.stderr.write(chunk));
    child.on('error', (error) => { say(`Не удалось запустить ${command}: ${error.message}`); done(false); });
    child.on('close', (code) => done(code === 0));
  });
}
const read = (command, args) => {
  const child = spawnSync(command, args, { cwd: ROOT, shell: true, encoding: 'utf8' });
  return child.status === 0 ? child.stdout.trim() : '';
};

const treeSize = (dir) => {
  let total = 0;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const at = join(dir, entry.name);
    total += entry.isDirectory() ? treeSize(at) : statSync(at).size;
  }
  return total;
};
const fileCount = (dir) => {
  let count = 0;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const at = join(dir, entry.name);
    count += entry.isDirectory() ? fileCount(at) : 1;
  }
  return count;
};

async function main() {
  say(`Сборка офлайн-бандла для HarmonyOS — ${new Date().toLocaleString('ru-RU')}`);
  say(`Репозиторий: ${ROOT}`);

  step('1. Инструменты');
  const node = process.version;
  const cargo = read('cargo', ['--version']);
  const wasmPack = read('wasm-pack', ['--version']);
  say(`  Node.js: ${node}`);
  say(`  ${cargo || 'cargo: НЕ НАЙДЕН'}`);
  say(`  ${wasmPack || 'wasm-pack: НЕ НАЙДЕН'}`);
  if (!cargo || !wasmPack) fail('нужны cargo и wasm-pack (см. RELEASE-WINDOWS.md: build-release.bat ставит их сам)');
  const targetLib = read('rustc', ['--print', 'target-libdir', '--target', 'wasm32-unknown-unknown']);
  if (!targetLib || !existsSync(targetLib)) fail('нет target wasm32-unknown-unknown: rustup target add wasm32-unknown-unknown');

  step('2. Очистка прошлой сборки');
  for (const dir of [join(APP, 'src', 'wasm-pkg'), DIST, RAWFILE_WEB]) {
    say(`  удаляю ${dir}`);
    rmSync(dir, { recursive: true, force: true });
  }

  step('3. Движок (WebAssembly)');
  const wasm = await run('wasm-pack build', 'wasm-pack', [
    'build', 'crates/wasm', '--target', 'web', '--profile', 'wasm-release',
    ...(process.env.LEGATUM_WASM_NO_OPT === '1' ? ['--no-opt'] : []),
    '--out-dir', '../../app/src/wasm-pkg', '--out-name', 'legatum',
  ]);
  if (!wasm) fail('wasm-pack не собрал движок (см. сообщения выше)');
  if (!existsSync(join(APP, 'src', 'wasm-pkg', 'legatum_bg.wasm'))) fail('после сборки нет app/src/wasm-pkg/legatum_bg.wasm');
  say(`  готово: ${(statSync(join(APP, 'src', 'wasm-pkg', 'legatum_bg.wasm')).size / 1048576).toFixed(1)} МБ`);

  step('4. Зависимости веб-интерфейса');
  if (existsSync(join(APP, 'node_modules'))) say('  app/node_modules уже есть — npm ci пропущен');
  else if (!await run('npm ci', 'npm', ['ci'], { cwd: APP })) fail('npm ci не удалось (нужна сеть до реестра npm)');

  step('5. Лицензии сторонних компонентов');
  if (!await run('third-party-licenses', 'node', ['../tools/release/third-party-licenses.mjs'], { cwd: APP })) fail('не получились лицензионные уведомления');

  step('6. Веб-сборка (офлайн, без relay)');
  const appVersion = JSON.parse(readFileSync(join(APP, 'package.json'), 'utf8')).version;
  const commit = read('git', ['rev-parse', '--short=7', 'HEAD']) || 'local';
  // Same build id rule as scripts/build-web.sh: commit plus a hash of the uncommitted changes when there are any.
  let buildId = commit;
  if (commit !== 'local' && read('git', ['status', '--porcelain', '--untracked-files=no'])) {
    const diff = spawnSync('git', ['diff', 'HEAD'], { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 28 });
    const obj = diff.status === 0 && diff.stdout
      ? spawnSync('git', ['hash-object', '--stdin'], { cwd: ROOT, input: diff.stdout, encoding: 'utf8' }) : null;
    if (obj?.status === 0 && obj.stdout.trim()) buildId = `${commit}-${obj.stdout.trim().slice(0, 6)}`;
  }
  const label = `Version ${appVersion} · harmonyos ${buildId}`;
  say(`  ${label}`);
  const web = await run('vite build', 'npm', ['run', 'build'], {
    cwd: APP,
    env: {
      LEGATUM_WEBP: '1',
      VITE_LEGATUM_BUILD_ID: buildId,
      VITE_LEGATUM_PACKAGED: '1',
      // No relay, no game upload, no accounts: left unset, so the game hides multiplayer, uploads and sign-in.
    },
  });
  if (!web) fail('веб-сборка не удалась (см. сообщения выше)');
  for (const name of ['media', '_headers', '404.html']) rmSync(join(DIST, name), { recursive: true, force: true });
  if (!await run('check-dist-refs', 'node', ['../tools/release/check-dist-refs.mjs', 'dist'], { cwd: APP })) fail('в сборке есть ссылка на отсутствующий файл');

  step('7. Список сборки');
  // What the installed apps read: empty URLs, so nothing points at the relay, uploads or accounts.
  writeFileSync(join(DIST, 'app-config.json'), `${JSON.stringify({ gamesUrl: '', accountsUrl: '', relayUrl: '', buildLabel: label })}\n`);
  const rules = /pub const RULES_VERSION: u32 = (\d+);/.exec(readFileSync(join(ROOT, 'crates', 'core', 'src', 'lib.rs'), 'utf8'))?.[1];
  const protocol = /^export const ONLINE_PROTOCOL = (\d+);/m.exec(readFileSync(join(APP, 'src', 'platform', 'online.ts'), 'utf8'))?.[1];
  if (!rules || !protocol) fail('не найдены RULES_VERSION (crates/core/src/lib.rs) или ONLINE_PROTOCOL (app/src/platform/online.ts)');
  writeFileSync(join(DIST, 'versions.json'), `${JSON.stringify({ builds: [{ id: buildId, label, rules: Number(rules), protocol: Number(protocol), deployedAt: new Date().toISOString(), retiredAt: null }] }, null, 2)}\n`);

  step('8. Фильмы');
  const manifest = JSON.parse(readFileSync(join(ROOT, 'app', 'src', 'assets', 'cinematics', 'manifest.json'), 'utf8'));
  let films = 'не упакованы';
  if (process.env.LEGATUM_NO_FILMS === '1') {
    say('  фильмы пропущены (LEGATUM_NO_FILMS=1); игра покажет карточки эпох без роликов');
  } else {
    // Films downloaded by hand live in release/films/cinematics/<id>/<sha256>.mp4 (list: release/films/urls.txt):
    // the build wipes app/dist, so they are copied back before bundle-films checks each one against the manifest.
    const local = join(ROOT, 'release', 'films', 'cinematics');
    if (existsSync(local)) cpSync(local, join(DIST, 'cinematics'), { recursive: true });
    const filmPath = (film) => join(DIST, 'cinematics', new URL(film.url).pathname);
    const haveAll = Object.values(manifest.films).every((film) => existsSync(filmPath(film)));
    // The same brief first-film probe tools/release/windows/build.mjs makes: bundle-films retries for minutes,
    // and a host may answer and still not send its files. Skipped when every film is already here.
    const first = Object.values(manifest.films)[0];
    let probe = null;
    if (!haveAll) {
      try { probe = await fetch(first.url, { signal: AbortSignal.timeout(30000) }); } catch { probe = null; }
    }
    if (!haveAll && !probe?.ok) {
      say(`  ПРЕДУПРЕЖДЕНИЕ: фильмы не скачиваются с ${manifest.baseUrl} — шаг пропущен, игра покажет карточки эпох без роликов`);
      rmSync(join(DIST, 'cinematics'), { recursive: true, force: true });
    } else if (await run('bundle-films', 'node', ['../tools/release/bundle-films.mjs', 'dist'], { cwd: APP })) {
      films = 'упакованы';
    } else {
      say('  ПРЕДУПРЕЖДЕНИЕ: bundle-films не скачал фильмы — игра покажет карточки эпох без роликов');
      rmSync(join(DIST, 'cinematics'), { recursive: true, force: true });
    }
  }

  step('9. Лицензионные notices в пакете');
  // THIRD_PARTY_LICENSES.txt, audio/CREDITS.md and audio/licenses/* already ride along from app/public.
  // The fork's own licences are copied next to them, so a "версии/лицензии" screen (Ч-09) can show them.
  copyFileSync(join(ROOT, 'LICENSE'), join(DIST, 'LICENSE'));
  copyFileSync(join(ROOT, 'LICENSE-ART'), join(DIST, 'LICENSE-ART'));
  copyFileSync(join(ROOT, 'THIRD_PARTY_NOTICES.md'), join(DIST, 'THIRD_PARTY_NOTICES.md'));
  for (const name of ['LICENSE', 'LICENSE-ART', 'THIRD_PARTY_NOTICES.md', 'THIRD_PARTY_LICENSES.txt', 'audio/CREDITS.md']) {
    if (!existsSync(join(DIST, name))) fail(`в пакете нет ${name}`);
  }
  const notices = readFileSync(join(DIST, 'THIRD_PARTY_LICENSES.txt'), 'utf8');
  if (!notices.includes('SIL OPEN FONT LICENSE')) fail('в THIRD_PARTY_LICENSES.txt нет текста OFL для шрифтов');
  if (!existsSync(join(DIST, 'audio', 'licenses'))) fail('в пакете нет текстов лицензий аудио (audio/licenses)');
  say('  LICENSE, LICENSE-ART, THIRD_PARTY_NOTICES.md, THIRD_PARTY_LICENSES.txt (с OFL), audio/CREDITS.md и audio/licenses — на месте');

  step('10. Копирование в rawfile');
  cpSync(DIST, RAWFILE_WEB, { recursive: true });
  const files = fileCount(RAWFILE_WEB);
  const size = treeSize(RAWFILE_WEB);
  say(`  rawfile/web: ${files} файлов, ${(size / 1048576).toFixed(0)} МБ`);

  step('11. Проверка офлайн-флагов');
  // The offline test that stage 7's test-offline wraps: no live relay, no games/accounts URL anywhere in the
  // build's text files; films, when packed, must all be local files of the manifest.
  const forbidden = [
    'https://relay.playlegatum.com',
    'wss://relay.playlegatum.com',
    'games.playlegatum.com',
    'accounts.playlegatum.com',
  ];
  let hits = [];
  const scan = (dir) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const at = join(dir, entry.name);
      if (entry.isDirectory()) { scan(at); continue; }
      if (!['.js', '.mjs', '.html', '.css', '.json', '.txt', '.md'].includes(extName(entry.name))) continue;
      const text = readFileSync(at, 'utf8');
      for (const needle of forbidden) if (text.includes(needle)) hits.push(`${relativeName(at)}: ${needle}`);
    }
  };
  const extName = (name) => name.slice(name.lastIndexOf('.'));
  const relativeName = (at) => at.slice(RAWFILE_WEB.length + 1);
  scan(RAWFILE_WEB);
  if (hits.length) fail(`в бандле есть адреса live-сервисов:\n  ${hits.join('\n  ')}`);
  say('  relay.playlegatum.com, games.playlegatum.com, accounts.playlegatum.com в текстовых файлах бандла не найдены');
  if (process.env.LEGATUM_NO_FILMS !== '1' && films === 'упакованы') {
    let missingFilms = [];
    for (const [id, film] of Object.entries(manifest.films)) {
      const path = join(RAWFILE_WEB, 'cinematics', new URL(film.url).pathname);
      if (!existsSync(path)) missingFilms.push(id);
    }
    if (missingFilms.length) fail(`в бандле нет упакованных фильмов: ${missingFilms.join(', ')}`);
    say(`  все ${Object.keys(manifest.films).length} фильмов лежат в бандле локально (cinematics/…), CDN не единственный источник`);
  } else {
    say('  фильмы не упакованы — записано как факт, игра идёт на карточках');
  }

  step('Готово');
  say(`  rawfile/web: ${RAWFILE_WEB}`);
  say(`  Старт в оболочке: https://legatum.local/web/index.html`);
  say(`  Фильмы: ${films}`);
  say(`  Затрачено: ${Math.round((Date.now() - started) / 1000)} с`);
}

main().catch((error) => fail(error?.stack ?? String(error)));
