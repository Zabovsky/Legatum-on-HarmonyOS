// Serves the Windows portable release (build-release.bat) to its window and opens that window: the web build in
// <release>/web, shown by Edge or Chrome in app mode (no address bar) from http://127.0.0.1:<port>. It does what the
// website's host does and nothing more: the file at the path, the right content type, byte ranges for films and
// music, 404 for anything else, never a file outside the build. Like desktop/serve.cjs (Electron), with one
// difference: the page may reach nothing off this machine (the Content-Security-Policy below), so the release plays
// with no connection and never asks the internet for a film.
//
// Usage: node server.cjs --root <web folder> [--port <number>] [--no-open]
//   LEGATUM_DATA_DIR   settings, saves and the browser profile (default: %LOCALAPPDATA%\Legatum Windows)
//   LEGATUM_BROWSER    the browser to open the game in (default: Edge, else Chrome)
// The port is fixed by default: saves live in the browser profile for one address, and another port is another address.
const fs = require('node:fs');
const net = require('node:net');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { Readable } = require('node:stream');
const http = require('node:http');

const DEFAULT_PORT = 48612;

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.webmanifest': 'application/manifest+json',
  '.wasm': 'application/wasm', '.txt': 'text/plain; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png',
  '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.ico': 'image/x-icon', '.woff2': 'font/woff2',
  '.ogg': 'audio/ogg', '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.m4a': 'audio/mp4',
  '.mp4': 'video/mp4', '.webm': 'video/webm',
};

// The website's Content-Security-Policy (app/hosted/_headers) for a page with no website and no network around it:
// scripts, art, sound and films come only from the release's own files, and the page may reach nothing else.
const CSP = [
  "default-src 'self'", "script-src 'self' 'wasm-unsafe-eval'", "style-src 'self' 'unsafe-inline'", "img-src 'self' data: blob:",
  "font-src 'self' data:", "media-src 'self' blob:", "connect-src 'self'", "worker-src 'self' blob:", "object-src 'none'",
  "base-uri 'self'", "form-action 'none'", "frame-ancestors 'none'",
].join('; ');

/** The options on the command line. */
function parseArgs(argv) {
  const out = { root: '', port: DEFAULT_PORT, open: true };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--root' && argv[i + 1]) out.root = path.resolve(argv[++i]);
    else if (argv[i] === '--port' && argv[i + 1]) out.port = Number(argv[++i]);
    else if (argv[i] === '--no-open') out.open = false;
  }
  if (!out.root) throw new Error('server.cjs: --root <web folder> is required');
  if (!fs.existsSync(path.join(out.root, 'index.html'))) throw new Error(`server.cjs: no game at ${out.root}`);
  if (!Number.isInteger(out.port) || out.port < 1 || out.port > 65535) throw new Error('server.cjs: --port must be a number from 1 to 65535');
  return out;
}

/** The file a request path names inside root, or null when it would leave root. */
function resolveFile(root, pathname) {
  let rel;
  try { rel = decodeURIComponent(pathname); } catch { return null; }
  if (rel.includes('\0')) return null;
  if (rel.endsWith('/')) rel += 'index.html';
  const base = path.resolve(root);
  const file = path.resolve(base, `.${path.posix.normalize(`/${rel}`)}`);
  return file === base || file.startsWith(base + path.sep) ? file : null;
}

/** The byte range a Range header asks for in a file of `size` bytes: [start, end] inclusive, null for the whole file,
 * or 'unsatisfiable'. One range only, as media elements ask. */
function parseRange(header, size) {
  if (!header) return null;
  const m = /^bytes=(\d*)-(\d*)$/.exec(header.trim());
  if (!m || (m[1] === '' && m[2] === '')) return null;
  let start;
  let end;
  if (m[1] === '') { start = Math.max(0, size - Number(m[2])); end = size - 1; }
  else { start = Number(m[1]); end = m[2] === '' ? size - 1 : Math.min(Number(m[2]), size - 1); }
  if (start > end || start >= size) return 'unsatisfiable';
  return [start, end];
}

function notFound() {
  return { status: 404, headers: { 'Content-Type': 'text/plain; charset=utf-8' }, body: 'There is nothing at this address.' };
}

/** The answer to a GET or HEAD for `pathname`, from the build at `root`: { status, headers, body }. */
async function serve(root, pathname, { method = 'GET', range } = {}) {
  const file = resolveFile(root, pathname);
  if (!file) return notFound();
  let stat;
  try { stat = await fs.promises.stat(file); } catch { return notFound(); }
  if (!stat.isFile()) return notFound();
  const headers = {
    'Content-Type': TYPES[path.extname(file).toLowerCase()] ?? 'application/octet-stream',
    'Accept-Ranges': 'bytes',
    'X-Content-Type-Options': 'nosniff',
    'Cache-Control': 'no-cache',
  };
  if (headers['Content-Type'].startsWith('text/html')) headers['Content-Security-Policy'] = CSP;
  const wanted = parseRange(range, stat.size);
  if (wanted === 'unsatisfiable') return { status: 416, headers: { ...headers, 'Content-Range': `bytes */${stat.size}` }, body: null };
  const [start, end] = wanted ?? [0, stat.size - 1];
  const length = stat.size === 0 ? 0 : end - start + 1;
  return {
    status: wanted ? 206 : 200,
    headers: { ...headers, 'Content-Length': String(length), ...(wanted ? { 'Content-Range': `bytes ${start}-${end}/${stat.size}` } : {}) },
    body: method === 'HEAD' || length === 0 ? null : fs.createReadStream(file, { start, end }),
  };
}

/** Edge, else Chrome, in the usual places of this machine; null when there is neither. */
function findBrowser() {
  const wanted = process.env.LEGATUM_BROWSER;
  if (wanted) return fs.existsSync(wanted) ? wanted : null;
  const candidates = [];
  for (const base of [process.env['ProgramFiles(x86)'], process.env.ProgramFiles, process.env.LOCALAPPDATA]) {
    if (base) {
      candidates.push(path.join(base, 'Microsoft', 'Edge', 'Application', 'msedge.exe'));
      candidates.push(path.join(base, 'Google', 'Chrome', 'Application', 'chrome.exe'));
    }
  }
  return candidates.find((file) => fs.existsSync(file)) ?? null;
}

/** True when something answers on the port: taken, by this release's earlier start or by another program. */
function portTaken(port) {
  return new Promise((done) => {
    const probe = net.connect({ host: '127.0.0.1', port });
    probe.setTimeout(1500);
    probe.once('connect', () => { probe.destroy(); done(true); });
    probe.once('timeout', () => { probe.destroy(); done(false); });
    probe.once('error', () => done(false));
  });
}

/** True when the game of this release is already open: another start then only brings its window up. */
async function gameAlreadyOpen(port) {
  try {
    const res = await fetch(`http://127.0.0.1:${port}/legatum-release.json`, { signal: AbortSignal.timeout(1500) });
    return res.ok && res.headers.get('x-legatum-release') === '1';
  } catch { return false; }
}

function main() {
  const { root, port, open } = parseArgs(process.argv.slice(2));
  const dataDir = path.resolve(process.env.LEGATUM_DATA_DIR ?? path.join(process.env.LOCALAPPDATA ?? os.homedir(), 'Legatum Windows'));
  fs.mkdirSync(path.join(dataDir, 'profile'), { recursive: true });
  const log = (line) => fs.appendFileSync(path.join(dataDir, 'server.log'), `${new Date().toISOString()} ${line}\n`);

  const server = http.createServer(async (req, res) => {
    try {
      // Only this machine's own address opens the game: another name for 127.0.0.1 is another site's page.
      if (req.headers.host !== `127.0.0.1:${server.address().port}` || !['GET', 'HEAD'].includes(req.method)) {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end(notFound().body);
        return;
      }
      const { pathname } = new URL(req.url, 'http://127.0.0.1');
      const answer = pathname === '/legatum-release.json'
        ? { status: 200, headers: { 'Content-Type': 'application/json', 'X-Legatum-Release': '1', 'Cache-Control': 'no-store' }, body: '{"release":1}' }
        : await serve(root, pathname, { method: req.method, range: req.headers.range });
      res.writeHead(answer.status, answer.headers);
      if (answer.body && typeof answer.body.pipe === 'function') answer.body.pipe(res);
      else res.end(answer.body ?? '');
      req.on('close', () => answer.body?.destroy?.());
    } catch (error) {
      log(`error: ${error?.message ?? error}`);
      if (!res.headersSent) res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('The file could not be read.');
    }
  });

  const show = (message) => {
    console.error(message);
    log(message);
    // The launcher shows no console, so the message is also written where the player will look.
    if (!open) return;
    try {
      spawn('mshta.exe', ['javascript:alert("' + message.replace(/"/g, '') + '");close();'], { stdio: 'ignore', detached: true }).unref();
    } catch { /* no dialog: the message is in server.log */ }
  };

  server.on('error', async (error) => {
    if (error.code !== 'EADDRINUSE') { show(`Не удалось запустить Legatum: ${error.message}`); process.exit(1); }
    if (await gameAlreadyOpen(port)) {
      // The game is open in this browser profile already: the new window joins the running browser, which needs no server of ours.
      await openWindow(port, dataDir);
      process.exit(0);
    }
    show(`Порт ${port} занят другой программой, поэтому Legatum не запущен. Закройте её и запустите игру ещё раз (подробности: server.log).`);
    process.exit(1);
  });

  let browser = null;
  const openWindow = async (atPort, profileRoot) => {
    const exe = findBrowser();
    if (!exe) {
      show('Не найден Microsoft Edge или Google Chrome. Установите один из них и запустите игру ещё раз.');
      server.close();
      process.exit(1);
    }
    const url = `http://127.0.0.1:${atPort}/`;
    browser = spawn(exe, [
      `--app=${url}`, `--user-data-dir=${path.join(profileRoot, 'profile')}`, '--window-size=1440,900',
      '--no-first-run', '--no-default-browser-check', '--disable-default-apps', '--disable-sync',
      '--disable-background-networking', '--disable-component-update', '--check-for-update-interval=8640000',
    ], { stdio: 'ignore' });
    // The browser goes when its last window closes; the server goes with it.
    browser.on('exit', () => { server.close(); setTimeout(() => process.exit(0), 500).unref(); });
    browser.on('error', (error) => { show(`Не удалось открыть браузер: ${error.message}`); server.close(); process.exit(1); });
  };

  server.listen(port, '127.0.0.1', async () => {
    const at = server.address().port;
    log(`serving ${root} at http://127.0.0.1:${at}/`);
    if (open) await openWindow(at, dataDir);
  });
}

if (require.main === module) main();
module.exports = { serve, resolveFile, parseRange, CSP, TYPES, findBrowser, DEFAULT_PORT };
