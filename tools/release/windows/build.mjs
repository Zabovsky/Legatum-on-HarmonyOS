#!/usr/bin/env node
// Builds the Windows portable release (build-release.bat runs this): release/windows/Legatum, a folder to copy
// anywhere and start with Legatum.vbs. It needs no bash and no Python, so it runs on a clean Windows PC after
// git clone. The steps are those of the website build (scripts/build-wasm.sh, scripts/build-web.sh) and of the
// installed apps' build (tools/release/app-dist.sh), with what only a web host or the iPhone app needs left out
// (the kept v/<id>/ builds, the host's headers and 404 page, the README's teaser, the native renderer's art copy):
//   1. the WASM engine (crates/wasm -> app/src/wasm-pkg)
//   2. npm ci in app/ when node_modules is missing
//   3. the third-party licence notices (app/public/THIRD_PARTY_LICENSES.txt)
//   4. the web UI, made with no relay, no game upload and no accounts, and VITE_LEGATUM_PACKAGED=1, so the game
//      takes its films from its own files instead of the cinematics host (app/src/celebrate/filmManifest.ts)
//   5. every cinematic packed in (tools/release/bundle-films.mjs); skipped with a warning when the host cannot
//      be reached, and then the game goes straight to its cards
//   6. the release folder: web/ (the build), server/ (server.cjs), runtime/ (node.exe of this PC), the launchers
// Every run removes what the last one made and builds again from scratch. The log is release/windows/build.log.
//
// Environment: LEGATUM_WASM_NO_OPT=1 when the host cannot run wasm-opt; LEGATUM_NO_FILMS=1 to skip the films.
import { spawn, spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, appendFileSync, copyFileSync, cpSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const OUT = join(ROOT, 'release', 'windows');
const RELEASE = join(OUT, 'Legatum');
const LOG = join(OUT, 'build.log');
const { findBrowser } = createRequire(import.meta.url)('./server.cjs');

/** Everything printed goes to the console and to the log. */
const said = [];
const say = (line = '') => {
  process.stdout.write(`${line}\n`);
  said.push(line);
};
const step = (title) => say(`\n=== ${title} ===`);
const started = Date.now();
const warn = (line) => say(`ПРЕДУПРЕЖДЕНИЕ: ${line}`);

/** Runs a program to the end, its output shown line by line as it comes. Null when it failed. */
function run(title, command, args, { cwd = ROOT, env = {} } = {}) {
  if (title) say(`> ${title}`);
  return new Promise((done) => {
    const child = spawn(command, args, { cwd, env: { ...process.env, ...env }, shell: true });
    let tail = '';
    // A line at a time: what the program prints may end without a newline, which must not start the log's next line.
    const take = (chunk, to) => {
      tail += chunk.toString('utf8');
      const lines = tail.split(/\r?\n/);
      tail = lines.pop();
      for (const line of lines) if (line) { said.push(line); to.write(`${line}\n`); }
    };
    child.stdout.on('data', (chunk) => take(chunk, process.stdout));
    child.stderr.on('data', (chunk) => take(chunk, process.stderr));
    child.on('error', (error) => { say(`Не удалось запустить ${command}: ${error.message}`); done(null); });
    child.on('close', (code) => {
      if (tail) { said.push(tail); process.stdout.write(`${tail}\n`); }
      done(code === 0);
    });
  });
}
const read = (command, args, cwd = ROOT) => {
  const child = spawnSync(command, args, { cwd, shell: true, encoding: 'utf8' });
  return child.status === 0 ? child.stdout.trim() : '';
};
const version = (command) => read(command, ['--version']).replace(/^v?/, '');
const fail = (message) => {
  say(`\nОШИБКА: ${message}`);
  process.exit(1);
};

/** A free port on this machine, for the smoke test. */
const freePort = () => new Promise((done, reject) => {
  const probe = createServer();
  probe.once('error', reject);
  probe.listen(0, '127.0.0.1', () => { const { port } = probe.address(); probe.close(() => done(port)); });
});

async function main() {
  mkdirSync(OUT, { recursive: true });
  say(`Сборка Windows-релиза Legatum — ${new Date().toLocaleString('ru-RU')}`);
  say(`Репозиторий: ${ROOT}`);

  step('1. Инструменты');
  const missing = [];
  const have = (name, command, hint) => {
    const found = version(command);
    if (found) say(`  ${name}: ${found}`);
    else { missing.push({ name, command, hint }); say(`  ${name}: НЕ НАЙДЕН`); }
    return found;
  };
  const gitFound = !!have('git', 'git', 'установите Git с https://git-scm.com/download/win');
  const nodeFound = !!have('Node.js', 'node', 'установите Node.js 22 или новее с https://nodejs.org (файл .msi)');
  const cargo = have('cargo', 'cargo', 'установите Rust: скачайте и запустите rustup-init.exe с https://rustup.rs');
  have('wasm-pack', 'wasm-pack', 'батник сам установит его через cargo install wasm-pack');
  if (cargo) {
    const targetLib = read('rustc', ['--print', 'target-libdir', '--target', 'wasm32-unknown-unknown']);
    if (targetLib && existsSync(targetLib)) say('  target wasm32-unknown-unknown: установлен');
    else missing.push({ name: 'wasm32-unknown-unknown', command: 'rustup', hint: 'батник сам выполнит rustup target add wasm32-unknown-unknown' });
  }
  if (Number(process.versions.node.split('.')[0]) < 22) warn(`Node.js ${process.version}: рассчитано на Node.js 22 или новее, сборка может не получиться`);

  // The build PC needs nothing done by hand where a quiet installer exists: wasm-pack and the wasm target come
  // from cargo/rustup, and Git from winget (Windows 10/11), which asks for the administrator's permission itself.
  let reopenAfterInstall = false;
  if (missing.length) {
    step('2. Установка недостающих инструментов');
    for (const item of [...missing]) {
      if (item.command === 'rustup' && cargo && await run('rustup target add wasm32-unknown-unknown', 'rustup', ['target', 'add', 'wasm32-unknown-unknown'])) {
        say('  target wasm32-unknown-unknown: установлен');
        missing.splice(missing.indexOf(item), 1);
      } else if (item.command === 'wasm-pack' && cargo) {
        say('  устанавливаю wasm-pack (компилируется из исходников, это занимает несколько минут)…');
        if (await run('cargo install wasm-pack', 'cargo', ['install', 'wasm-pack', '--locked'])) {
          say('  wasm-pack: установлен');
          missing.splice(missing.indexOf(item), 1);
        }
      } else if (item.command === 'git' && version('winget')) {
        say('  устанавливаю Git через winget (Windows может спросить разрешение администратора)…');
        if (await run('winget install Git.Git', 'winget', ['install', '--id', 'Git.Git', '-e', '--silent', '--accept-package-agreements', '--accept-source-agreements'])) reopenAfterInstall = true;
      }
    }
    if (reopenAfterInstall) {
      say('\nУстановлено то, что вступает в силу только в новом окне (PATH обновляется при его открытии).');
      say('Закройте это окно, откройте новое и запустите build-release.bat ещё раз.');
      fail('установка закончена, нужен новый запуск');
    }
    if (missing.length) {
      say('\nНе удалось установить автоматически:');
      for (const item of missing) say(`  - ${item.name} — ${item.hint}`);
      say('\nУстановите недостающее, откройте новое окно командной строки и запустите build-release.bat ещё раз.');
      fail('инструменты не готовы');
    }
  }
  if (!findBrowser()) warn('не найден Microsoft Edge или Google Chrome: релиз соберётся, но на этом ПК его нечем будет запустить');

  step('3. Очистка прошлой сборки');
  for (const dir of [join(ROOT, 'app', 'src', 'wasm-pkg'), join(ROOT, 'app', 'dist'), RELEASE]) {
    say(`  удаляю ${dir}`);
    rmSync(dir, { recursive: true, force: true });
  }

  step('4. Движок (WebAssembly)');
  if (process.env.LEGATUM_WASM_NO_OPT === '1') say('  wasm-opt отключён (LEGATUM_WASM_NO_OPT=1)');
  const wasm = await run('wasm-pack build', 'wasm-pack', [
    'build', 'crates/wasm', '--target', 'web', '--profile', 'wasm-release',
    ...(process.env.LEGATUM_WASM_NO_OPT === '1' ? ['--no-opt'] : []),
    '--out-dir', '../../app/src/wasm-pkg', '--out-name', 'legatum',
  ]);
  if (!wasm) fail('wasm-pack не собрал движок (см. сообщения выше)');
  if (!existsSync(join(ROOT, 'app', 'src', 'wasm-pkg', 'legatum_bg.wasm'))) fail('после сборки нет app/src/wasm-pkg/legatum_bg.wasm');
  say(`  готово: ${(statSync(join(ROOT, 'app', 'src', 'wasm-pkg', 'legatum_bg.wasm')).size / 1048576).toFixed(1)} МБ`);

  step('5. Зависимости веб-интерфейса');
  if (existsSync(join(ROOT, 'app', 'node_modules'))) say('  app/node_modules уже есть — npm ci пропущен');
  else if (!await run('npm ci', 'npm', ['ci'], { cwd: join(ROOT, 'app') })) fail('npm ci не удалось (см. сообщения выше; нужна сеть до реестра npm)');

  step('6. Лицензии сторонних компонентов');
  if (!await run('third-party-licenses', 'node', ['../tools/release/third-party-licenses.mjs'], { cwd: join(ROOT, 'app') })) fail('не получились лицензионные уведомления (см. сообщения выше)');

  step('7. Веб-сборка (офлайн, без relay)');
  const appVersion = JSON.parse(readFileSync(join(ROOT, 'app', 'package.json'), 'utf8')).version;
  const commit = read('git', ['rev-parse', '--short=7', 'HEAD']) || 'local';
  const web = await run('vite build', 'npm', ['run', 'build'], {
    cwd: join(ROOT, 'app'),
    env: {
      LEGATUM_WEBP: '1',
      LEGATUM_BUILD_LABEL: `Version ${appVersion} · windows ${commit}`,
      VITE_LEGATUM_BUILD_ID: commit,
      VITE_LEGATUM_PACKAGED: '1',
      // No relay, no game upload, no accounts: left unset, the game hides multiplayer, uploads and sign-in.
    },
  });
  if (!web) fail('веб-сборка не удалась (см. сообщения выше)');
  const dist = join(ROOT, 'app', 'dist');
  for (const name of ['media', '_headers', '404.html']) rmSync(join(dist, name), { recursive: true, force: true });
  if (!await run('check-dist-refs', 'node', ['../tools/release/check-dist-refs.mjs', 'dist'], { cwd: join(ROOT, 'app') })) fail('в сборке есть ссылка на отсутствующий файл (см. выше)');

  step('8. Список сборки и фильмы');
  // What the iPhone app reads; empty: no relay, no uploads, no accounts.
  const label = `Version ${appVersion} · windows ${commit}`;
  writeFileSync(join(dist, 'app-config.json'), `${JSON.stringify({ gamesUrl: '', accountsUrl: '', relayUrl: '', buildLabel: label })}\n`);
  // The build list the site keeps (tools/release/keep-builds.mjs) with this build alone in it: the game asks for it
  // when it knows its own id (app/src/platform/versions.ts), and so learns it is the newest and needs no other.
  const rules = /pub const RULES_VERSION: u32 = (\d+);/.exec(readFileSync(join(ROOT, 'crates', 'core', 'src', 'lib.rs'), 'utf8'))?.[1];
  const protocol = /^export const ONLINE_PROTOCOL = (\d+);/m.exec(readFileSync(join(ROOT, 'app', 'src', 'platform', 'online.ts'), 'utf8'))?.[1];
  if (!rules || !protocol) fail('не найдены RULES_VERSION (crates/core/src/lib.rs) или ONLINE_PROTOCOL (app/src/platform/online.ts)');
  writeFileSync(join(dist, 'versions.json'), `${JSON.stringify({ builds: [{ id: commit, label, rules: Number(rules), protocol: Number(protocol), deployedAt: new Date().toISOString(), retiredAt: null }] }, null, 2)}\n`);
  let films = 'не упакованы';
  if (process.env.LEGATUM_NO_FILMS === '1') warn('фильмы пропущены (LEGATUM_NO_FILMS=1)');
  else {
    // bundle-films retries every film for minutes before it gives up, and a host may answer and still not send its
    // files: so the first film is asked for once, briefly, first.
    const manifest = JSON.parse(readFileSync(join(ROOT, 'app', 'src', 'assets', 'cinematics', 'manifest.json'), 'utf8'));
    const first = Object.values(manifest.films)[0];
    let firstFilm;
    try { firstFilm = await fetch(first.url, { signal: AbortSignal.timeout(30000) }); } catch { firstFilm = null; }
    if (!firstFilm?.ok) {
      warn(`фильмы не скачиваются с ${manifest.baseUrl} (проверка первого ролика не удалась за 30 с): шаг фильмов пропущен, игра покажет карточки эпох без роликов. Проверьте сеть и соберите ещё раз.`);
    }
    else if (await run('bundle-films', 'node', ['../tools/release/bundle-films.mjs', 'dist'], { cwd: join(ROOT, 'app') })) films = 'упакованы';
    else { warn('фильмы не скачались с cinematics.playlegatum.com: игра покажет карточки эпох без роликов. Проверьте сеть и соберите ещё раз.'); rmSync(join(dist, 'cinematics'), { recursive: true, force: true }); }
  }

  step('9. Папка релиза');
  const size = (dir) => {
    let total = 0;
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const at = join(dir, entry.name);
      total += entry.isDirectory() ? size(at) : statSync(at).size;
    }
    return total;
  };
  mkdirSync(RELEASE, { recursive: true });
  cpSync(dist, join(RELEASE, 'web'), { recursive: true });
  mkdirSync(join(RELEASE, 'server'));
  copyFileSync(join(ROOT, 'tools', 'release', 'windows', 'server.cjs'), join(RELEASE, 'server', 'server.cjs'));
  mkdirSync(join(RELEASE, 'runtime'));
  copyFileSync(process.execPath, join(RELEASE, 'runtime', 'node.exe'));
  const nodeLicence = join(dirname(process.execPath), 'LICENSE');
  if (existsSync(nodeLicence)) copyFileSync(nodeLicence, join(RELEASE, 'runtime', 'LICENSE-node.txt'));
  for (const name of ['Legatum.vbs', 'Legatum.cmd', 'README.txt']) copyFileSync(join(ROOT, 'tools', 'release', 'windows', name), join(RELEASE, name));
  // The one-click shortcut: Legatum, with the game's icon, starting Legatum.vbs. Made here, on the build PC,
  // because a .lnk is a binary file. Without PowerShell the release still works: Legatum.vbs starts it too.
  const shortcut = spawnSync('powershell.exe', ['-NoProfile', '-Command', `
    $s = (New-Object -ComObject WScript.Shell).CreateShortcut('${join(RELEASE, 'Legatum.lnk').replaceAll("'", "''")}')
    $s.TargetPath = 'C:\\Windows\\System32\\wscript.exe'
    $s.Arguments = '"${join(RELEASE, 'Legatum.vbs').replaceAll("'", "''")}"'
    $s.WorkingDirectory = '${RELEASE.replaceAll("'", "''")}'
    $s.IconLocation = '${join(RELEASE, 'web', 'favicon.ico').replaceAll("'", "''")},0'
    $s.Description = 'Legatum'
    $s.Save()
  `], { shell: false, encoding: 'utf8', timeout: 60000 });
  if (existsSync(join(RELEASE, 'Legatum.lnk'))) say('  ярлык Legatum.lnk создан (запуск игры одним щелчком; можно скопировать на рабочий стол)');
  else warn(`ярлык не создался${shortcut.stderr ? `: ${shortcut.stderr.trim().split(/\r?\n/)[0]}` : ''}; запускайте через Legatum.vbs`);
  say(`  release/windows/Legatum: ${(size(RELEASE) / 1048576).toFixed(0)} МБ, фильмы ${films}`);

  step('10. Проверка собранного сервера');
  const port = await freePort();
  const dataDir = join(OUT, 'smoke-data');
  const server = spawn(process.execPath, [join(RELEASE, 'server', 'server.cjs'), '--root', join(RELEASE, 'web'), '--port', String(port), '--no-open'], {
    env: { ...process.env, LEGATUM_DATA_DIR: dataDir }, stdio: 'ignore',
  });
  let index = { error: 'the server did not answer in time' };
  for (let i = 0; i < 50 && !index.ok; i++) {
    await new Promise((done) => setTimeout(done, 100));
    try {
      const res = await fetch(`http://127.0.0.1:${port}/`, { signal: AbortSignal.timeout(1500) });
      index = { ok: res.ok, csp: res.headers.get('content-security-policy')?.includes("connect-src 'self'") };
    } catch (error) { index = { error: error.message }; }
  }
  const exited = server.exitCode;
  server.kill();
  rmSync(dataDir, { recursive: true, force: true });
  if (exited !== null) fail(`сервер релиза закончился раньше времени (код ${exited}); подробности в его папке данных`);
  if (!index.ok || !index.csp) fail(`сервер релиза не отдал игру: ${JSON.stringify(index)}`);
  say(`  страница игры получена с http://127.0.0.1:${port}/ вместе с заголовком, закрывающим выход в сеть`);

  step('Готово');
  say(`  Релиз:     ${RELEASE}`);
  say('  Запуск:    Legatum.vbs в папке релиза (Legatum.cmd — то же самое, но с окном, где видны сообщения об ошибках)');
  say(`  Лог:       ${LOG}`);
  say(`  Затрачено: ${Math.round((Date.now() - started) / 1000)} с`);
}

main().catch((error) => fail(error?.stack ?? String(error)));
process.on('exit', () => {
  mkdirSync(OUT, { recursive: true });
  rmSync(LOG, { force: true });
  for (const line of said) appendFileSync(LOG, `${line}\n`);
});
