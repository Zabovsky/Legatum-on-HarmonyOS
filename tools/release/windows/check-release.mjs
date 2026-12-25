#!/usr/bin/env node
// Plays the Windows portable release (release/windows/Legatum) the way a player would, and reports what it found:
// the game opens from the release's own server, a new game starts and plays its opening film from the packed files,
// turns resolve, the game is saved and continues on the next launch, the language switches in Settings, the fonts
// carry Cyrillic, and the page asks this machine for everything and the internet for nothing.
//
// Usage: node tools/release/windows/check-release.mjs            (after build-release.bat; needs app/node_modules)
//        node tools/release/windows/check-release.mjs --headed  (show the window)
// It opens Edge through Playwright (a Chromium of its own if Edge is missing), with touch switched on, and taps
// every button as a finger would. A real touchscreen is still another matter: this only shows the page takes taps.
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, mkdirSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'node:net';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');
const RELEASE = join(ROOT, 'release', 'windows', 'Legatum');
const PORT = 48612;
const headed = process.argv.includes('--headed');
const hasFilms = existsSync(join(RELEASE, 'web', 'cinematics'));
// Playwright and its browsers come with the web app's own dependencies.
const { chromium } = createRequire(join(ROOT, 'app', 'package.json'))('@playwright/test');

const started = Date.now();
const results = [];
const stage = (what) => console.log(`[${((Date.now() - started) / 1000).toFixed(1)}s] ${what}`);
const record = (name, ok, detail = '') => { results.push({ name, ok, detail }); console.log(`${ok ? '  OK  ' : ' FAIL '} ${name}${detail ? ` — ${detail}` : ''}`); };

/** A free port on this machine. */
const freePort = () => new Promise((done, reject) => {
  const probe = createServer();
  probe.once('error', reject);
  probe.listen(0, '127.0.0.1', () => { const { port } = probe.address(); probe.close(() => done(port)); });
});

/** The release's server, as Legatum.vbs starts it, without opening a window. */
async function startServer(port, dataDir) {
  const child = spawn(process.execPath, [join(RELEASE, 'server', 'server.cjs'), '--root', join(RELEASE, 'web'), '--port', String(port), '--no-open'], {
    env: { ...process.env, LEGATUM_DATA_DIR: dataDir }, stdio: 'ignore',
  });
  for (let i = 0; i < 100; i++) {
    try { if ((await fetch(`http://127.0.0.1:${port}/legatum-release.json`)).ok) return child; } catch { /* not up yet */ }
    await new Promise((done) => setTimeout(done, 100));
  }
  child.kill();
  throw new Error('the release server did not answer');
}

/** What the page asked for while it ran. */
function watch(page) {
  const outside = [];
  const failed = [];
  const errors = [];
  page.on('request', (request) => { if (!/^https?:\/\/127\.0\.0\.1:/.test(request.url()) && !/^(data|blob):/.test(request.url())) outside.push(request.url()); });
  page.on('requestfailed', (request) => { if (/^https?:\/\/127\.0\.0\.1:/.test(request.url())) failed.push(`${request.url()} (${request.failure()?.errorText})`); });
  page.on('response', (response) => { if (response.status() >= 400) errors.push(`HTTP ${response.status()}: ${response.url()}`); });
  page.on('pageerror', (error) => errors.push(`uncaught: ${error.message}`));
  page.on('console', (message) => { if (message.type() === 'error') errors.push(`console: ${message.text()}`); });
  return { outside, failed, errors };
}

const turn = (page) => page.evaluate(() => window.legatum.getState().views?.[0]?.turn ?? 0);
const tap = (locator) => locator.tap({ timeout: 60_000 });

/** Every request the server got, to see the page load the release's own files only. */
async function main() {
  const scratch = mkdtempSync(join(tmpdir(), 'legatum-release-check-'));
  const profile = join(scratch, 'profile');
  mkdirSync(profile, { recursive: true });
  const port = await freePort();
  const server = await startServer(port, scratch);
  stage(`server up on port ${port}`);
  const url = `http://127.0.0.1:${port}/`;
  let launch;
  let browser = 'msedge';
  try { launch = await chromium.launchPersistentContext(profile, { channel: 'msedge', headless: !headed, viewport: { width: 1440, height: 900 }, hasTouch: true }); }
  catch { browser = 'bundled Chromium (Edge not found)'; launch = await chromium.launchPersistentContext(profile, { headless: !headed, viewport: { width: 1440, height: 900 }, hasTouch: true }); }
  let page = launch.pages()[0] ?? await launch.newPage();
  let seen = watch(page);
  stage(`launched ${browser}`);

  await page.addInitScript(() => localStorage.setItem('legatum.first-game-hints.v2', JSON.stringify({ enabled: false, seen: [] })));
  await page.goto(url);
  await page.getByRole('heading', { name: 'Legatum', exact: true }).waitFor({ timeout: 120_000 });
  stage('main menu');
  record('game opens from the release server', page.url() === url, page.url());
  const fonts = await page.evaluate(() => [...document.fonts].filter((f) => f.status === 'loaded' && /U\+0?4\d\d|U\+0400-/.test(f.unicodeRange)).map((f) => `${f.family} ${f.weight}`));
  const titleFont = await page.evaluate(() => {
    const h = document.querySelector('h1');
    return h ? getComputedStyle(h).fontFamily : '';
  });
  record('Cyrillic font faces loaded', fonts.length > 0, `${fonts.length} faces (${[...new Set(fonts)].slice(0, 3).join(', ')}); headings use ${titleFont}`);
  const ru = await page.getByRole('button', { name: 'Одиночная игра' }).count();
  record('Russian is the default language', ru === 1);

  // Settings: the language switches to English and back, and the menu follows.
  await tap(page.getByRole('button', { name: 'Настройки' }));
  await page.getByTestId('settings-language').waitFor({ timeout: 30_000 });
  await tap(page.getByTestId('settings-language').getByRole('button', { name: 'English' }));
  await page.getByRole('button', { name: 'Single Player', exact: false }).first().waitFor({ timeout: 30_000 });
  await page.getByRole('button', { name: /^Close settings|^Close$|^Done$/ }).first().click({ timeout: 10_000 }).catch(() => page.keyboard.press('Escape'));
  record('language switches to English in Settings', (await page.getByRole('button', { name: /^Single Player/ }).count()) >= 1);
  await page.getByRole('button', { name: /^Settings/ }).first().click({ timeout: 30_000 });
  await page.getByTestId('settings-language').waitFor({ timeout: 30_000 });
  await tap(page.getByTestId('settings-language').getByRole('button', { name: 'Русский' }));
  await page.getByRole('button', { name: 'Одиночная игра' }).waitFor({ timeout: 30_000 });
  await page.getByRole('button', { name: /^Close settings|^Close$|^Done$|^Закрыть/ }).first().click({ timeout: 10_000 }).catch(() => page.keyboard.press('Escape'));
  await page.getByRole('button', { name: 'Одиночная игра' }).waitFor({ timeout: 30_000 });
  record('language switches back to Russian', true);

  await tap(page.getByRole('button', { name: 'Одиночная игра' }));
  await page.getByRole('heading', { name: 'Одиночная игра', exact: true }).waitFor({ timeout: 60_000 });
  await tap(page.getByRole('radiogroup', { name: 'Размер карты', exact: true }).getByRole('radio', { name: /^Малая/ }));
  await tap(page.getByRole('radiogroup', { name: 'Уровень ИИ', exact: true }).getByRole('radio', { name: /^Лёгкий/ }));
  await tap(page.getByRole('button', { name: /^Начать партию/ }));
  await page.getByTestId('turn-number').waitFor({ timeout: 120_000 });
  await page.waitForFunction(() => document.querySelector('[data-testid="turn-number"]')?.textContent === '1', null, { timeout: 120_000 });
  stage('game started');
  record('new game starts (tapped through)', (await turn(page)) === 1);

  // The opening film plays from the copy packed inside the release (a build whose films could not be fetched has none).
  if (hasFilms) {
    const opening = page.getByTestId('opening-cinematic');
    await opening.waitFor({ timeout: 30_000 });
    const video = opening.locator('video');
    const src = await video.getAttribute('src');
    const playable = await video.evaluate((v) => v.readyState >= 2 && !v.error);
    record('opening film comes from the packed files and plays', !!src && src.startsWith('./cinematics/') && playable, `${src}`);
    await tap(opening.getByRole('button', { name: /^Пропустить|^Skip/ }));
  } else record('opening film: this build has no films (the CDN was not reached)', true);
  const intro = page.getByTestId('people-intro');
  await intro.waitFor({ timeout: 30_000 });
  await tap(intro.getByRole('button', { name: /^Начать|^Begin/ }));
  await intro.waitFor({ state: 'detached', timeout: 30_000 });

  // Three turns, the AI empires playing theirs.
  for (let i = 1; i <= 3; i++) {
    await page.evaluate(() => window.legatum.getState().toggleReady());
    await page.waitForFunction((n) => window.legatum.getState().views?.[0]?.turn === n, 1 + i, { timeout: 120_000 });
    stage(`turn ${1 + i}`);
  }
  record('three turns resolve (turn 4 reached)', (await turn(page)) === 4);
  // The autosave is written to the app's database a moment after the turn resolves: wait until it holds turn 4.
  const newestAutosave = () => page.evaluate(() => new Promise((done) => {
    const open = indexedDB.open('legatum-autosave-v1');
    open.onerror = () => done(0);
    open.onsuccess = () => {
      const db = open.result;
      const all = db.transaction('saves').objectStore('saves').getAll();
      all.onsuccess = () => { db.close(); done(Math.max(0, ...all.result.map((r) => r.turn))); };
      all.onerror = () => { db.close(); done(0); };
    };
  }));
  let savedTurn = 0;
  for (let i = 0; i < 60 && savedTurn < 4; i++) { savedTurn = await newestAutosave(); if (savedTurn < 4) await page.waitForTimeout(500); }
  record('game is saved', savedTurn === 4, `newest autosave is turn ${savedTurn}`);
  await page.waitForTimeout(1500);
  await launch.close();
  stage('closed; launching again with the same profile');

  // The next launch continues the same game.
  launch = await chromium.launchPersistentContext(profile, { ...(browser === 'msedge' ? { channel: 'msedge' } : {}), headless: !headed, viewport: { width: 1440, height: 900 }, hasTouch: true });
  page = launch.pages()[0] ?? await launch.newPage();
  const seenAgain = watch(page);
  await page.goto(url);
  await page.getByRole('heading', { name: 'Legatum', exact: true }).waitFor({ timeout: 120_000 });
  await tap(page.getByRole('button', { name: /^Продолжить/ }));
  await page.waitForFunction(() => window.legatum.getState().views?.[0]?.turn === 4, null, { timeout: 120_000 });
  record('the saved game continues on the next launch', true, 'turn 4');
  await launch.close();

  const all = [seen, seenAgain];
  const outside = all.flatMap((s) => s.outside);
  const failed = all.flatMap((s) => s.failed);
  const errors = all.flatMap((s) => s.errors);
  record('page asks the internet for nothing', outside.length === 0, outside.slice(0, 5).join(', ') || 'every request went to 127.0.0.1');
  record('no request to the release server failed', failed.length === 0, failed.slice(0, 5).join(', '));
  // A build without films asks for the opening film's local copy and gets a 404, then shows its cards: expected then.
  const expected = !hasFilms ? /^HTTP 404: http:\/\/127\.0\.0\.1:\d+\/cinematics\// : /^$/;
  const real = errors.filter((e) => !expected.test(e) && !(e.startsWith('console: Failed to load resource') && !hasFilms && errors.some((x) => x.startsWith('HTTP 404: http://127.0.0.1:') && x.includes('/cinematics/'))));
  record('no page errors or failed responses', real.length === 0, real.slice(0, 5).join(' | '));
  server.kill();
  rmSync(scratch, { recursive: true, force: true });
  const bad = results.filter((r) => !r.ok).length;
  console.log(`\n${results.length - bad} passed, ${bad} failed in ${((Date.now() - started) / 1000).toFixed(0)} s`);
  process.exit(bad ? 1 : 0);
}

main().catch((error) => { console.error(error); process.exit(2); });
