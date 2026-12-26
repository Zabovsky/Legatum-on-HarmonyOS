#!/usr/bin/env node
// Full HarmonyOS pipeline behind build-harmony.bat (Ч-Б): tool checks → WASM → offline app/dist
// → rawfile/web → signed HAP (hvigorw) → hdc install -r → launch on the tablet.
//
// The heavy lifting is reused, not duplicated: the WASM/dist/rawfile part is
// tools/harmonyos/build-dist.mjs (Ч-04), the HAP build is the Ч-02 command
// `hvigorw assembleHap --mode module -p product=default -p buildMode=debug --no-daemon`
// run from harmony/ (signing lives in the local harmony/build-profile.json5, never in git).
//
// Usage: node tools/harmonyos/build-hap.mjs [--no-install]  (--no-install = build only)
import { spawn, spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const HARMONY = join(ROOT, 'harmony');
const HAP = 'entry/build/default/outputs/default/entry-default-signed.hap';
const BUNDLE = 'com.zabovsky.legatum';
const HVIGORW = 'C:/Program Files/Huawei/DevEco Studio/tools/hvigor/bin/hvigorw.bat';

const noInstall = process.argv.includes('--no-install');
const say = (line = '') => process.stdout.write(`${line}\n`);
const step = (title) => say(`\n=== ${title} ===`);
const started = Date.now();
const fail = (message) => {
  say(`\nОШИБКА: ${message}`);
  say('Сборка остановлена.');
  process.exit(1);
};

const run = (command, args, { cwd = ROOT, env = {} } = {}) => {
  // Путь hvigorw содержит пробелы: зовём одной строкой с кавычками через shell.
  const line = command.includes(' ') ? `"${command}" ${args.join(' ')}` : [command, ...args].join(' ');
  say(`> ${line}`);
  return new Promise((done) => {
    const child = spawn(line, { cwd, env: { ...process.env, ...env }, shell: true });
    let out = '';
    const grab = (chunk) => { out += chunk; process.stdout.write(chunk); };
    child.stdout.on('data', grab);
    child.stderr.on('data', grab);
    child.on('error', (error) => { say(`Не удалось запустить ${command}: ${error.message}`); done({ ok: false, out }); });
    child.on('close', (code) => done({ ok: code === 0, out }));
  });
};
const read = (command, args) => {
  const child = spawnSync(command, args, { encoding: 'utf8', shell: true });
  return child.status === 0 ? String(child.stdout ?? '').trim() : '';
};

async function main() {
  say(`Сборка и установка Legatum для HarmonyOS — ${new Date().toLocaleString('ru-RU')}`);
  say(`Репозиторий: ${ROOT}${noInstall ? ' (режим --no-install: только сборка)' : ''}`);

  step('1. Инструменты');
  const cargo = read('cargo', ['--version']);
  const wasmPack = read('wasm-pack', ['--version']);
  const hdc = read('hdc', ['version']).split('\n')[0] || '';
  say(`  Node.js: ${process.version}`);
  say(`  ${cargo || 'cargo: НЕ НАЙДЕН'}`);
  say(`  ${wasmPack || 'wasm-pack: НЕ НАЙДЕН'}`);
  say(`  ${hdc || 'hdc: НЕ НАЙДЕН'}`);
  say(`  hvigorw: ${existsSync(HVIGORW) ? HVIGORW : 'НЕ НАЙДЕН'}`);
  if (!cargo || !wasmPack) fail('нужны cargo и wasm-pack (ставятся как в RELEASE-WINDOWS.md: cargo install wasm-pack)');
  if (!hdc) fail('hdc не найден в PATH (SDK-тулчейн DevEco Studio)');
  if (!existsSync(HVIGORW)) fail(`нет hvigorw по пути ${HVIGORW} — проверьте установку DevEco Studio`);
  if (!existsSync(join(HARMONY, 'build-profile.json5'))) fail(`нет ${join(HARMONY, 'build-profile.json5')} — это не репозиторий Legatum?`);

  step('2. Планшет');
  const targets = read('hdc', ['list targets']);
  const deviceReady = targets.length > 0 && targets.split(/\r?\n/).some((t) => t.trim() && !t.includes('[Empty]'));
  if (deviceReady) say(`  подключено: ${targets.trim()}`);
  else {
    say('  планшет НЕ подключён (hdc list targets пуст).');
    if (noInstall) say('  режим --no-install: продолжаю только сборку.');
    else fail('для установки нужен планшет: подключите QXS-W00 по USB с включённой отладкой, или запустите с /no-install');
  }

  step('3. WASM движок, офлайн app/dist, копирование в rawfile/web');
  say('  (вся последовательность внутри tools/harmonyos/build-dist.mjs)');
  const dist = await run('node', ['tools/harmonyos/build-dist.mjs']);
  if (!dist.ok) fail('офлайн-бандл не собран (см. вывод выше: WASM, Vite или копирование в rawfile)');

  step('4. Сборка подписанного HAP (hvigorw assembleHap)');
  let build = await run(HVIGORW, ['assembleHap', '--mode', 'module', '-p', 'product=default', '-p', 'buildMode=debug', '--no-daemon'], { cwd: HARMONY });
  if (!build.ok || !build.out.includes('BUILD SUCCESSFUL')) {
    say('\n  сборка упала (возможно, гонка hvigor) — один повтор…');
    build = await run(HVIGORW, ['assembleHap', '--mode', 'module', '-p', 'product=default', '-p', 'buildMode=debug', '--no-daemon'], { cwd: HARMONY });
  }
  if (!build.ok || !build.out.includes('BUILD SUCCESSFUL')) {
    fail('hvigorw не завершился строкой BUILD SUCCESSFUL — причина в выводе выше (подпись смотрится в локальном harmony/build-profile.json5)');
  }
  if (!existsSync(join(HARMONY, HAP))) fail(`после сборки нет файла ${HAP}`);

  if (noInstall) {
    step('Готово (--no-install)');
    say(`  HAP собран: harmony/${HAP}`);
  } else {
    step('5. Установка на планшет (hdc install -r)');
    // hdc требует путь без смешанных разделителей — зовём из harmony/ относительным путём.
    const install = await run('hdc', ['install', '-r', HAP], { cwd: HARMONY });
    if (!install.ok || !install.out.includes('install bundle successfully')) {
      fail('установка не удалась (см. вывод выше; перед повтором обновления экспортируйте партии с планшета)');
    }

    step('6. Запуск приложения');
    const start = await run('hdc', ['shell', 'aa', 'start', '-b', BUNDLE, '-a', 'EntryAbility']);
    if (!start.ok || !start.out.includes('start ability successfully')) {
      fail('запуск не удался (см. вывод выше)');
    }
    step('Готово');
    say('  HAP собран, установлен и запущен на планшете.');
  }
  say(`  Время: ${Math.round((Date.now() - started) / 1000)} с`);
}

main().catch((error) => fail(error?.stack ?? String(error)));
