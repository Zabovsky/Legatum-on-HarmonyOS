#!/usr/bin/env node
// Ч-Р1 smoke check (plan.md, «Замечания игрока 2026-12-26»): the built `app/dist` played in Edge with the
// HarmonyOS shell's bridge stubbed in (`window.legatumHarmony`, as `javaScriptProxy` provides in the HAP).
// Verifies what the player asked for, without the tablet (device busy with Ч-16):
//   - the in-game menu has no «Сохранить в файл» / «Загрузить из файла» (a file save there is a system
//     download, which opened the Downloads sheet over the game), and offers «Сохранить партию» instead;
//   - «На титульный экран» keeps the game and returns to the title, where «Продолжить» reopens it;
//   - «Выход из игры» asks and then calls `legatumHarmony.exit()`;
//   - no browser download event fires the whole run.
// Usage: node tools/harmonyos/check-ch-r1.mjs        (after `npm run build` in app/; needs app/node_modules)
//        node tools/harmonyos/check-ch-r1.mjs --headed
import { createRequire } from 'node:module';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { createServer } from 'node:net';
import { createServer as httpServer } from 'node:http';
import { extname, join, resolve, dirname } from 'node:path';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const DIST = join(ROOT, 'app', 'dist');
const headed = process.argv.includes('--headed');
const { chromium } = createRequire(join(ROOT, 'app', 'package.json'))('@playwright/test');

const started = Date.now();
const stage = (what) => console.log(`[${((Date.now() - started) / 1000).toFixed(1)}s] ${what}`);
const record = (name, ok, detail = '') => console.log(`${ok ? '  OK  ' : ' FAIL '} ${name}${detail ? ` — ${detail}` : ''}`);
let failed = false;
const check = (name, ok, detail = '') => { if (!ok) failed = true; record(name, ok, detail); };

const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.wasm': 'application/wasm', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2', '.ogg': 'audio/ogg', '.mp3': 'audio/mpeg', '.mp4': 'video/mp4' };

const freePort = () => new Promise((done, reject) => {
  const probe = createServer();
  probe.once('error', reject);
  probe.listen(0, '127.0.0.1', () => { const { port } = probe.address(); probe.close(() => done(port)); });
});

/** A plain static server for app/dist (the HAP serves rawfile the same way, under https://legatum.local). */
async function serveDist(port) {
  const server = httpServer(async (req, res) => {
    try {
      let path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
      if (path === '/' || path.endsWith('/')) path += 'index.html';
      const body = await readFile(join(DIST, path));
      res.writeHead(200, { 'content-type': MIME[extname(path).toLowerCase()] ?? 'application/octet-stream' });
      res.end(body);
    } catch {
      res.writeHead(404); res.end('missing');
    }
  });
  await new Promise((done) => server.listen(port, '127.0.0.1', done));
  return server;
}

const turn = (page) => page.evaluate(() => window.legatum.getState().views?.[0]?.turn ?? 0);

async function main() {
  const scratch = mkdtempSync(join(tmpdir(), 'legatum-chr1-'));
  const port = await freePort();
  const server = await serveDist(port);
  const url = `http://127.0.0.1:${port}/`;
  stage(`dist served on port ${port}`);

  const launch = await chromium.launchPersistentContext(join(scratch, 'profile'), {
    channel: 'msedge', headless: !headed, viewport: { width: 1440, height: 900 }, hasTouch: true,
  }).catch(async () => chromium.launchPersistentContext(join(scratch, 'profile'), { headless: !headed, viewport: { width: 1440, height: 900 }, hasTouch: true }));
  const page = launch.pages()[0] ?? await launch.newPage();
  const downloads = [];
  page.on('download', (d) => downloads.push(d.suggestedFilename()));
  const errors = [];
  page.on('pageerror', (e) => errors.push(`uncaught: ${e.message}`));
  const dialogs = [];
  page.on('dialog', (d) => { dialogs.push(d.message()); void d.accept(); });

  // The shell's bridge, as ArkWeb's javaScriptProxy registers it; exit() is observed, not really terminating.
  await page.addInitScript(() => {
    window.__legatumCalls = [];
    window.__legatumExited = false;
    window.legatumHarmony = {
      openExternal: (u) => window.__legatumCalls.push(['openExternal', u]),
      exit: () => { window.__legatumExited = true; window.__legatumCalls.push(['exit']); },
    };
    localStorage.setItem('legatum.first-game-hints.v2', JSON.stringify({ enabled: false, seen: [] }));
  });

  await page.goto(url);
  await page.getByRole('heading', { name: 'Legatum', exact: true }).waitFor({ timeout: 120_000 });
  stage('title screen (Russian)');

  await page.getByRole('button', { name: 'Одиночная игра' }).tap();
  await page.getByRole('heading', { name: 'Одиночная игра', exact: true }).waitFor({ timeout: 60_000 });
  await page.getByRole('radiogroup', { name: 'Размер карты', exact: true }).getByRole('radio', { name: /^Малая/ }).tap();
  await page.getByRole('radiogroup', { name: 'Уровень ИИ', exact: true }).getByRole('radio', { name: /^Лёгкий/ }).tap();
  await page.getByRole('button', { name: /^Начать партию/ }).tap();
  await page.waitForFunction(() => document.querySelector('[data-testid="turn-number"]')?.textContent === '1', null, { timeout: 120_000 });
  stage('game started');
  const intro = page.getByTestId('people-intro');
  await intro.waitFor({ timeout: 30_000 }).catch(() => {});
  if (await intro.count()) {
    await intro.getByRole('button', { name: /^Начать|^Begin/ }).tap();
    await intro.waitFor({ state: 'detached', timeout: 30_000 });
  }

  // The in-game menu, as the player opens it from the top bar.
  const openMenu = async () => {
    await page.locator('button[aria-label="Меню"]').first().tap();
    await page.getByRole('button', { name: 'Настройки' }).waitFor({ timeout: 30_000 });
  };
  await openMenu();
  check('меню без «Сохранить в файл…»', (await page.getByRole('button', { name: 'Сохранить в файл…' }).count()) === 0);
  check('меню без «Загрузить из файла…»', (await page.getByRole('button', { name: 'Загрузить из файла…' }).count()) === 0);
  check('есть «Сохранить партию»', (await page.getByRole('button', { name: 'Сохранить партию' }).count()) === 1);
  check('есть «На титульный экран»', (await page.getByRole('button', { name: 'На титульный экран' }).count()) === 1);
  check('есть «Выход из игры»', (await page.getByRole('button', { name: 'Выход из игры' }).count()) === 1);

  // A quiet save: the autosave store holds this game, no download starts.
  await page.getByRole('button', { name: 'Сохранить партию' }).tap();
  await page.waitForTimeout(1500);
  const savedTurns = await page.evaluate(() => new Promise((done) => {
    const open = indexedDB.open('legatum-autosave-v1');
    open.onerror = () => done([]);
    open.onsuccess = () => {
      const db = open.result;
      const all = db.transaction('saves').objectStore('saves').getAll();
      all.onsuccess = () => { db.close(); done(all.result.map((r) => r.turn)); };
      all.onerror = () => { db.close(); done([]); };
    };
  }));
  check('«Сохранить партию» пишет автосохранение (IndexedDB)', savedTurns.includes(1), `turns in store: ${savedTurns.join(', ') || 'none'}`);

  // Back to the title; the game must be continuable.
  await openMenu();
  await page.getByRole('button', { name: 'На титульный экран' }).tap();
  await page.getByRole('heading', { name: 'Legatum', exact: true }).waitFor({ timeout: 60_000 });
  check('возврат на титульный экран', true);
  stage('back at the title');
  // Same session: the title offers «Вернуться» (resume); after a restart it is «Продолжить» (continue).
  await page.getByRole('button', { name: /^Продолжить|^Вернуться/ }).tap();
  await page.waitForFunction(() => document.querySelector('[data-testid="turn-number"]')?.textContent === '1', null, { timeout: 120_000 });
  check('«Продолжить» откроет сохранённую партию', (await turn(page)) === 1);

  // Quit: confirm dialog, then the shell's exit().
  await openMenu();
  await page.getByRole('button', { name: 'Выход из игры' }).tap();
  await page.waitForFunction(() => window.__legatumExited === true, null, { timeout: 30_000 });
  check('«Выход из игры» спросил подтверждение', dialogs.length === 1, `dialogs: ${dialogs.length}`);
  check('мост legatumHarmony.exit() вызван', true);

  check('ни одного события download за прогон', downloads.length === 0, downloads.join(', ') || 'none');
  check('openExternal не вызывался', (await page.evaluate(() => window.__legatumCalls.filter(([m]) => m === 'openExternal').length)) === 0);
  check('ошибок страницы нет', errors.length === 0, errors.slice(0, 3).join(' | '));

  await launch.close();
  server.close();
  rmSync(scratch, { recursive: true, force: true });
  stage(failed ? 'DONE with failures' : 'DONE, all checks passed');
  process.exit(failed ? 1 : 0);
}

main().catch((e) => { console.error(e); process.exit(1); });
