#!/usr/bin/env node
// Ч-Р4: screenshots of the city screens' buy-price buttons at the QXS-W00 viewport (1101×697 CSS px,
// dpr 1.9, touch), in Russian. Plays a new small solo game from app/dist, opens the city panel and the
// research panel, and shots every control that names a gold price: the production Buy buttons (chosen,
// plain and disabled), the Buy-tile buttons, and the long-price state. The measured overflow report
// (scrollWidth vs clientWidth per priced button) goes to stdout; screenshots go to release/ch-r4/.
//
// Usage: node tools/harmonyos/check-ch-r4.mjs [--headed] [--tag before|after]
import { mkdtempSync, mkdirSync, rmSync, existsSync, createReadStream, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'node:http';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const DIST = join(ROOT, 'app', 'dist');
const OUT = join(ROOT, 'release', 'ch-r4');
const tag = process.argv[process.argv.indexOf('--tag') + 1] || 'run';
const headed = process.argv.includes('--headed');
if (!existsSync(DIST)) { console.error(`no ${DIST}; build the app first`); process.exit(2); }
const { chromium } = createRequire(join(ROOT, 'app', 'package.json'))('@playwright/test');

const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.wasm': 'application/wasm', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.woff': 'font/woff', '.mp4': 'video/mp4', '.ico': 'image/x-icon', '.txt': 'text/plain', '.md': 'text/markdown' };

/** A tiny static server over app/dist, enough for the offline bundle. */
async function serve(port) {
  const server = createServer((req, res) => {
    const url = new URL(req.url, 'http://x');
    let path = join(DIST, decodeURIComponent(url.pathname));
    if (!path.startsWith(DIST)) { res.writeHead(403).end(); return; }
    if (!existsSync(path) || !statSync(path).isFile() || path.endsWith('/')) path = join(DIST, 'index.html');
    const ext = path.slice(path.lastIndexOf('.'));
    res.writeHead(200, { 'content-type': MIME[ext] ?? 'application/octet-stream' });
    createReadStream(path).pipe(res);
  });
  await new Promise((done) => server.listen(port, '127.0.0.1', done));
  return server;
}

const started = Date.now();
const stage = (what) => console.log(`[${((Date.now() - started) / 1000).toFixed(1)}s] ${what}`);

/** The tablet's media environment: coarse pointer (the CSS touch rules) at 1101×697 dpr 1.9. */
async function emulateTablet(page) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setEmulatedMedia', { features: [{ name: 'pointer', value: 'coarse' }, { name: 'any-pointer', value: 'coarse' }, { name: 'hover', value: 'none' }, { name: 'any-hover', value: 'none' }] });
}

/** Every priced control on screen: does its text fit its box? */
async function overflowReport(page) {
  return page.evaluate(() => [...document.querySelectorAll('button, .cost-chip')].map((el) => {
    const text = (el.getAttribute('aria-label') ?? el.textContent ?? '').trim().replace(/\s+/g, ' ').slice(0, 60);
    const overX = el.scrollWidth - el.clientWidth;
    const box = el.getBoundingClientRect();
    const cls = el.className && typeof el.className === 'string' ? el.className : '';
    return { cls: cls.slice(0, 60), text, overX, w: Math.round(box.width), h: Math.round(box.height) };
  }).filter((r) => r.overX > 0));
}

async function main() {
  mkdirSync(OUT, { recursive: true });
  const scratch = mkdtempSync(join(tmpdir(), 'legatum-ch-r4-'));
  const server = await serve(48991);
  const url = 'http://127.0.0.1:48991/';
  const shot = (name) => join(OUT, `${tag}-${name}.png`);
  const launch = await chromium.launchPersistentContext(join(scratch, 'profile'), {
    channel: 'msedge', headless: !headed,
    viewport: { width: 1101, height: 697 }, deviceScaleFactor: 1.9, hasTouch: true, locale: 'ru-RU',
  });
  const page = launch.pages()[0] ?? await launch.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(`uncaught: ${e.message}`));
  await page.addInitScript(() => {
    localStorage.setItem('legatum.first-game-hints.v2', JSON.stringify({ enabled: false, seen: [] }));
    localStorage.setItem('legatum.intro.v1', 'off');
  });
  await emulateTablet(page);
  await page.goto(url);
  await page.getByRole('heading', { name: 'Legatum', exact: true }).waitFor({ timeout: 120_000 });
  stage('title');

  await page.getByRole('button', { name: 'Одиночная игра' }).tap();
  await page.getByRole('heading', { name: 'Одиночная игра', exact: true }).waitFor({ timeout: 60_000 });
  await page.getByRole('radiogroup', { name: 'Размер карты', exact: true }).getByRole('radio', { name: /^Малая/ }).tap();
  await page.getByRole('radiogroup', { name: 'Уровень ИИ', exact: true }).getByRole('radio', { name: /^Лёгкий/ }).tap();
  await page.getByRole('button', { name: /^Начать партию/ }).tap();
  await page.getByTestId('turn-number').waitFor({ timeout: 120_000 });
  await page.waitForFunction(() => window.legatum.getState().views?.[0]?.turn === 1, null, { timeout: 120_000 });
  stage('game started, turn 1');

  // Open the first own city's panel.
  const cityInfo = await page.evaluate(() => {
    const s = window.legatum.getState();
    const city = s.views?.[s.seat]?.cities?.[0];
    if (!city) return null;
    s.select({ kind: 'city', id: city.id }, true);
    return { id: city.id, name: city.name, gold: s.views[s.seat].gold };
  });
  stage(`city ${cityInfo?.name ?? '?'}`);
  await page.waitForSelector('.city-panel .production-choice', { timeout: 30_000 });
  await page.waitForTimeout(1200);

  // The whole panel, then a close-up of the Build list's secondary buttons.
  const panel = page.locator('.city-panel');
  await panel.screenshot({ path: shot('city-panel') });
  const list = page.locator('.city-panel .production-choose-block');
  if (await list.count()) await list.first().screenshot({ path: shot('production-list') });

  // Overflow report over every priced control.
  const over = await overflowReport(page);
  console.log('overflowing controls:', over.length);
  for (const r of over) console.log(`  over ${r.overX}px in ${r.w}×${r.h} [${r.cls}] "${r.text}"`);

  // The Buy button states close up: plain, chosen (active), and the disabled-with-price one.
  const buys = page.locator('.city-panel .production-secondary .btn-buy');
  const n = await buys.count();
  console.log(`buy buttons in the panel: ${n}`);
  for (let i = 0; i < Math.min(n, 4); i++) {
    const b = buys.nth(i);
    await b.screenshot({ path: shot(`buy-${i}`) });
  }
  // Turns pass until the treasury can afford something, so the chosen state and a three/four-digit
  // price get shot too.
  let gold = await page.evaluate(() => window.legatum.getState().views[window.legatum.getState().seat].economy.gold);
  for (let i = 0; i < 24 && gold < 130; i++) {
    await page.evaluate(() => window.legatum.getState().toggleReady());
    await page.waitForFunction((g) => window.legatum.getState().views?.[0]?.turn > g, i, { timeout: 120_000 });
    await page.evaluate(() => window.legatum.getState().select({ kind: 'city', id: window.legatum.getState().views[window.legatum.getState().seat].cities[0].id }, true));
    gold = await page.evaluate(() => window.legatum.getState().views[window.legatum.getState().seat].economy.gold);
  }
  stage(`turn ${await page.evaluate(() => window.legatum.getState().views[0].turn)}, gold ${gold}`);
  await page.waitForSelector('.city-panel .production-choice', { timeout: 30_000 });
  await page.waitForTimeout(600);
  for (let i = 0; i < Math.min(n, 4); i++) await buys.nth(i).screenshot({ path: shot(`late-buy-${i}`) });

  // Choose the first affordable item (tap its Buy), then shot the chosen state.
  const count = await buys.count();
  for (let i = 0; i < count; i++) {
    const b = buys.nth(i);
    if (await b.isEnabled()) {
      await b.tap();
      await page.waitForTimeout(400);
      await b.screenshot({ path: shot('buy-chosen') });
      await list.first().screenshot({ path: shot('production-chosen') });
      const over2 = await overflowReport(page);
      console.log('overflow after choosing a buy:', over2.length);
      for (const r of over2) console.log(`  over ${r.overX}px [${r.cls}] "${r.text}"`);
      await b.tap(); // cancel the purchase again
      await page.waitForTimeout(300);
      break;
    }
  }
  await panel.screenshot({ path: shot('city-panel-full') });

  // The Buy-tile control (a wide disabled one has min-width 42% and a long label).
  const tile = page.locator('.city-borders-button');
  if (await tile.count()) await tile.first().screenshot({ path: shot('buy-tile') });

  // The research panel (its detail names gold prices in text).
  await page.evaluate(() => window.legatum.getState().set({ techOpen: true }));
  await page.waitForTimeout(800);
  const tech = page.locator('.research-panel, .tech-panel, [data-testid="tech-panel"]').first();
  if (await tech.count()) await tech.screenshot({ path: shot('tech-panel') });
  else await page.screenshot({ path: shot('tech-screen') });
  await page.evaluate(() => window.legatum.getState().set({ techOpen: false }));

  // English keeps its one-line layout: same shots at ?lang=en.
  await page.goto(`${url}?lang=en`);
  await page.getByRole('heading', { name: 'Legatum', exact: true }).waitFor({ timeout: 120_000 });
  await page.getByRole('button', { name: 'Single Player', exact: false }).first().tap();
  await page.getByRole('heading', { name: 'Single Player', exact: true }).waitFor({ timeout: 60_000 });
  await page.getByRole('radiogroup', { name: 'Map size', exact: true }).getByRole('radio', { name: /^Small|Tiny/ }).first().tap();
  await page.getByRole('radiogroup', { name: 'AI level', exact: true }).getByRole('radio', { name: /^Easy/ }).tap();
  await page.getByRole('button', { name: /^Start game/ }).tap();
  // The ru run left an autosave behind: confirm the replace prompt if it appears.
  const replace = page.getByRole('button', { name: /Start new game/i });
  if (await replace.waitFor({ timeout: 3000 }).then(() => true).catch(() => false)) { await replace.tap(); await page.waitForTimeout(500); }
  try { await page.getByTestId('turn-number').waitFor({ timeout: 120_000 }); }
  catch { await page.screenshot({ path: shot('en-debug') }); throw new Error('english run did not reach turn 1 (see en-debug.png)'); }
  await page.evaluate(() => window.legatum.getState().select({ kind: 'city', id: window.legatum.getState().views[window.legatum.getState().seat].cities[0].id }, true));
  await page.waitForSelector('.city-panel .production-choice', { timeout: 30_000 });
  await page.waitForTimeout(800);
  await page.locator('.city-panel .production-secondary .btn-buy').first().screenshot({ path: shot('en-buy') });
  const overEn = (await overflowReport(page)).filter((r) => /btn-buy|cost/.test(r.cls));
  console.log('english buy-button overflow:', overEn.length, overEn.map((r) => r.cls).join(', '));

  console.log('page errors:', errors.length ? errors.join(' | ') : 'none');
  await launch.close();
  server.close();
  rmSync(scratch, { recursive: true, force: true });
  console.log('done, screenshots in', OUT);
}

main().catch((e) => { console.error(e); process.exit(2); });
