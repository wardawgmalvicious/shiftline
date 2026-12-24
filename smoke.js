'use strict';
// Browser smoke test. Loads the built index.html in headless Chrome, Chromium
// or Edge over the DevTools protocol, using only Node's built-in WebSocket,
// and checks that the page boots, that every recorded demo clears its track
// with all coins on the same tick as in Node, and that a run started from the
// Play button with no input dies and respawns, also with localStorage
// refused, that a run answers its keys, plays its music, pauses and resumes and
// keeps practice checkpoints, that the clear screen and the Field guide open,
// that a coin already kept is drawn as an outline,
// and that the canvas honours reduced motion. Then it serves the web
// app in dist/ on localhost, checks that the browser finds it installable, and
// starts and plays it with the network off.
// Prints one line per check and
// exits non-zero on any FAIL, on a page error, or when no browser is found.
//   node smoke.js   tests index.html and dist/ on disk: run `npm run build` first
// The browser is SHIFTLINE_BROWSER, else CHROME_BIN, else the first installed
// one from candidates().
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');
const { pathToFileURL } = require('url');
const SL = require('./core.js'), LEVELS = require('./levels.js');

const INDEX = path.join(__dirname, 'index.html');
const DIST = path.join(__dirname, 'dist');
// GitHub Pages serves a project site under the repo's name, so a URL in the
// web app that assumes the site root fails here first.
const BASE = '/shiftline/';
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.webmanifest': 'application/manifest+json', '.png': 'image/png' };
const STEP_MS = 30000;  // limit for the browser to start, the page to load, and each page script
const PLAY_MS = 30000;  // limit for the no-input run to die and respawn, and for each step of a walk(): a busy machine can draw a frame a second
const WORKER_MS = STEP_MS - 5000;  // for the web app's worker to take control, under the page-script limit so its line can say why

function candidates() {
  const env = process.env, out = [env.SHIFTLINE_BROWSER, env.CHROME_BIN];
  if (process.platform === 'win32') {
    [env.PROGRAMFILES, env['PROGRAMFILES(X86)'], env.LOCALAPPDATA].forEach((root) => {
      if (!root) return;
      out.push(path.join(root, 'Google', 'Chrome', 'Application', 'chrome.exe'));
      out.push(path.join(root, 'Microsoft', 'Edge', 'Application', 'msedge.exe'));
    });
  } else if (process.platform === 'darwin') {
    out.push('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome');
    out.push('/Applications/Chromium.app/Contents/MacOS/Chromium');
    out.push('/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge');
  } else {
    (env.PATH || '').split(path.delimiter).forEach((dir) => {
      if (!dir) return;
      ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser', 'microsoft-edge'].forEach((name) => out.push(path.join(dir, name)));
    });
  }
  return out.filter(Boolean);
}

function findBrowser() {
  const isFile = (p) => { const st = fs.statSync(p, { throwIfNoEntry: false }); return !!st && st.isFile(); };
  const named = process.env.SHIFTLINE_BROWSER;
  if (named && !isFile(named)) throw new Error('SHIFTLINE_BROWSER names no file: ' + named);
  const exe = candidates().find(isFile);
  if (!exe) throw new Error('no Chrome, Chromium or Edge found. Set SHIFTLINE_BROWSER to the browser executable');
  return exe;
}

// What Node says each demo does: the browser must agree exactly.
function expectedRuns() {
  const text = fs.readFileSync(path.join(__dirname, 'demos.js'), 'utf8');
  const gaps = JSON.parse(text.slice(text.indexOf('['), text.lastIndexOf(']') + 1));
  return LEVELS.map((def, i) => {
    const L = SL.buildLevel(def), S = SL.newState(L);
    let t = 0, di = 0, hold = false;
    const tog = gaps[i].map((g) => (t += g * 8));
    while (!S.dead && !S.done) { while (di < tog.length && tog[di] <= S.tick) { hold = !hold; di++; } SL.step(L, S, hold); }
    return { name: def.name, done: !!S.done, dead: !!S.dead, coins: S.coins, tick: S.tick };
  });
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function within(promise, ms, what) {
  let timer;
  const limit = new Promise((_, reject) => { timer = setTimeout(() => reject(new Error(what + ' did not finish in ' + ms / 1000 + 's')), ms); });
  return Promise.race([promise, limit]).finally(() => clearTimeout(timer));
}

// With --remote-debugging-port=0 the browser writes the port it chose, then
// the browser endpoint's path, to DevToolsActivePort in its profile folder.
async function devtoolsUrl(profile, child) {
  const file = path.join(profile, 'DevToolsActivePort');
  for (;;) {
    if (child.exitCode !== null) throw new Error('the browser exited with code ' + child.exitCode + ' before opening DevTools');
    let text = '';
    // Not written yet, or still open in the browser (EBUSY on Windows): poll again.
    try { text = fs.readFileSync(file, 'utf8'); } catch (e) { if (!['ENOENT', 'EBUSY', 'EPERM'].includes(e.code)) throw e; }
    const lines = text.split('\n');
    if (lines.length >= 2 && lines[1].trim()) return 'ws://127.0.0.1:' + lines[0].trim() + lines[1].trim();
    await sleep(50);
  }
}

// dist/'s files under BASE on 127.0.0.1, which the browser treats as a
// secure origin, as a service worker needs. The folder is flat.
function serveDist() {
  const server = http.createServer((req, res) => {
    const where = new URL(req.url, 'http://127.0.0.1').pathname;
    const name = where === BASE ? 'index.html' : where.startsWith(BASE) ? where.slice(BASE.length) : '';
    const file = /^[\w-]+\.\w+$/.test(name) ? path.join(DIST, name) : '';
    if (!file || !fs.existsSync(file)) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(fs.readFileSync(file));
  });
  return new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', () => resolve(server)); });
}

function stop(server) {
  if (!server.listening) return Promise.resolve();
  const closed = new Promise((resolve) => server.close(resolve));
  server.closeAllConnections();
  return closed;
}

// The web fonts the page asks for that have not loaded. document.fonts.check
// says true for a family no stylesheet declared, so read the faces instead.
const MISSING_FONTS = `(async () => {
  const faces = ['500 16px "Chakra Petch"', '700 16px "Chakra Petch"', '700 16px "Syncopate"'];
  await Promise.all(faces.map((f) => document.fonts.load(f).catch(() => [])));
  const have = new Set([...document.fonts].filter((f) => f.status === 'loaded').map((f) => f.family.replace(/["']/g, '') + ' ' + f.weight));
  return ['Chakra Petch 500', 'Chakra Petch 700', 'Syncopate 700'].filter((k) => !have.has(k));
})()`;

// A level that puts everything reduced motion stops where MOVED can see it: a
// bare stretch, a mirror gate, then a spike to die on beside a ring and a warp.
const at = (marks) => Array.from({ length: 90 }, (_, c) => marks[c] || '.').join('');
const MOTION_LEVEL = { name: 'Motion', bpm: 120, sections: [{ hue: 222, rows: [at({}), at({ 74: 'E', 76: 'e' }), at({}), at({ 72: 'y' }),
  at({}), at({}), at({}), at({}), at({}), at({ 50: 'I', 70: '^' })] }] };

// Plays MOTION_LEVEL and returns what moved that reduced motion must stop. Each
// is read where nothing else on the canvas moves: the backdrop as two pictures
// of the bare corridor, right of the player, from different places; the mirror
// gate's sweep as a view not yet turned right over; the pulses, with the
// backdrop's own turning, as two pictures of a paused game, whose clock alone
// runs on; the shake and the particles as two pictures after the death, with
// that clock held; the Spring's squash, on a new run as the Spring, as two
// pictures of one paused bounce, its tick moved on past the squash.
const MOVED = `(async () => {
  const G = window.__SL.G, cv = document.getElementById('cv'), ctx = cv.getContext('2d'), moved = [];
  const until = async (seen) => { do await new Promise(requestAnimationFrame); while (!seen()); };
  const frames = (n) => until(() => --n <= 0);
  const skipTo = (x) => { while (G.S.x < x) SL.step(G.L, G.S, false); };
  const differ = (a, b) => a.data.some((v, i) => v !== b.data[i]);
  const corridor = () => ctx.getImageData(cv.width >> 1, cv.height >> 2, cv.width >> 1, cv.height >> 1);
  const whole = () => ctx.getImageData(0, 0, cv.width, cv.height);
  window.__SL.begin(0, 'play');
  G.L = SL.buildLevel(${JSON.stringify(MOTION_LEVEL)}); G.S = SL.newState(G.L); G.S.ev = []; G.hue = 222; G.mir = 1; G.shake = 0;
  skipTo(10); await frames(2); const near = corridor();
  skipTo(25); await frames(2); if (differ(near, corridor())) moved.push('backdrop');
  skipTo(49); await until(() => G.S.mirror); if (G.mir !== -1) moved.push('mirror gate');
  await until(() => G.mir === -1);
  skipTo(68); G.paused = true; await frames(2); const held = whole();
  await frames(3); if (differ(held, whole())) moved.push('pulses');
  G.paused = false; await until(() => G.S.dead);
  const time = G.time; Object.defineProperty(G, 'time', { get: () => time, set() {}, configurable: true });
  await frames(1); const died = whole();
  await frames(3); if (differ(died, whole())) moved.push('shake or particles');
  G.L = SL.buildLevel(${JSON.stringify({ ...MOTION_LEVEL, mode0: 8 })}); G.S = SL.newState(G.L); G.S.ev = []; G.shake = 0;
  await until(() => G.S.tick > 0); G.paused = true;
  G.S.tick = 1; await frames(2); const bounced = whole();
  G.S.tick = 49; await frames(2); if (differ(bounced, whole())) moved.push('squash');
  G.paused = false;
  Object.defineProperty(G, 'time', { value: time, writable: true });
  return moved;
})()`;

// The page keeps its audio context to itself, so before it loads, tap whatever
// it connects to the speakers: window.__ear is an analyser hearing the same.
const EAR = `(() => {
  const connect = AudioNode.prototype.connect;
  AudioNode.prototype.connect = function (to, ...rest) {
    if (to instanceof AudioDestinationNode) { window.__ear = this.context.createAnalyser(); connect.call(this, window.__ear); }
    return connect.call(this, to, ...rest);
  };
})()`;

// Two levels to run with no input, with the first track's music: one with
// nothing to die on, and one with a lone spike. A run starts at x -9 and does
// 600 ticks, the gap between practice's own checkpoints, in 26 blocks: past
// one dropped at x 20, the spike comes before the next.
const SPIKE = 44;
const course = (row) => ({ ...LEVELS[0], sections: [{ rows: [row] }] });
const FLAT = course('.'.repeat(600)), SPIKED = course('.'.repeat(SPIKE) + '^');

// What the steps below read the page by. shown() is false inside a hidden parent too.
const READ = `const G = window.__SL.G, S = G.S, was = window.__was, $ = (id) => document.getElementById(id), text = (id) => $(id).textContent,
  shown = (id) => $(id).getClientRects().length > 0, ear = window.__ear, sound = ear ? ear.context.state : 'none',
  peak = () => { if (!ear) return 0; const a = new Float32Array(ear.fftSize); ear.getFloatTimeDomainData(a); return Math.max(...a.map(Math.abs)); };`;
const STATE = `'mode=' + G.mode + ' track=' + G.li + ' attempts=' + G.attempts + ' paused=' + G.paused + ' hold=' + G.hold + ' dead=' + S.dead + ' x=' + S.x.toFixed(1)
  + ' checkpoints=' + G.cps.length + ' sound=' + sound + ' screens=' + ['menu', 'tracks', 'hud', 'pracrow', 'pause', 'done', 'guide'].filter(shown).join('+') + ' hidden=' + document.hidden`;

// A narrow phone held sideways, where the player stands about as far left as on
// any, and where ui.js's resize() puts a grounded player on it: its width, left
// edge and floor line. The body pixels counted there show the figures still hold.
const PHONE = { width: 667, height: 375, deviceScaleFactor: 1, mobile: true };
const PLAYER = `(() => { const u = Math.min(innerHeight / 12.4, innerWidth / 14), floor = Math.round(innerHeight / 2 + 5 * u),
  anchor = Math.max(3.2, Math.min(innerWidth / u * 0.3, 8)); return { u, left: anchor * u - u / 2, floor }; })()`;
// ui.js's SUN, the default player's body and a coin's gold, at pixel i of image data d.
const GOLD = 'd[i] === 255 && d[i + 1] === 197 && d[i + 2] === 49';
const CUBE = `(() => { const p = ${PLAYER}, d = $('cv').getContext('2d').getImageData(Math.round(p.left), Math.round(p.floor - p.u), Math.round(p.u), Math.round(p.u)).data;
  let n = 0; for (let i = 0; i < d.length; i += 4) if (${GOLD}) n++; return n / (d.length / 4); })()`;

// Three coins in a row over the player's head.
const COINS = { ...LEVELS[0], sections: [{ rows: ['.'.repeat(20) + '$.$.$', '', '', '', ''] }] };
// Puts the run under way on COINS, short of them, holds the picture with each
// coin face on, and leaves in window.__coins how ui.js drew each: 'solid' with
// gold at its middle, 'outline' with gold around the middle alone, else 'gone'.
const COINS_SEEN = `(async () => {
  const G = window.__SL.G, cv = document.getElementById('cv'), ctx = cv.getContext('2d'), p = ${PLAYER}, dpr = cv.width / innerWidth;
  const gold = (x, y, side) => { const d = ctx.getImageData(Math.round(x * dpr), Math.round(y * dpr), side, side).data;
    for (let i = 0; i < d.length; i += 4) if (${GOLD}) return true; return false; };
  G.L = SL.buildLevel(${JSON.stringify(COINS)}); G.S = SL.newState(G.L); G.S.ev = [];
  while (G.S.x < 16) SL.step(G.L, G.S, false);
  const time = G.time; Object.defineProperty(G, 'time', { get: () => 0, set() {}, configurable: true });
  G.paused = true;
  await new Promise(requestAnimationFrame); await new Promise(requestAnimationFrame);
  window.__coins = G.L.objs.filter((o) => o.k === 'coin').map((o) => {
    const x = p.left + p.u / 2 + (o.cx - G.S.x) * p.u, y = p.floor - o.cy * p.u;
    return gold(x, y, 1) ? 'solid' : gold(x - p.u / 2, y - p.u / 2, Math.round(p.u * dpr)) ? 'outline' : 'gone';
  }).join(' ');
  Object.defineProperty(G, 'time', { value: time, writable: true });
  G.paused = false;
})()`;

function connect(url) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url), pending = new Map(), handlers = [];
    let nextId = 0;
    function send(method, params, sessionId) {
      return new Promise((res, rej) => {
        // send() on a closed socket drops the message silently: fail rather than wait forever.
        if (ws.readyState !== WebSocket.OPEN) { rej(new Error(method + ': the DevTools socket is closed')); return; }
        const id = ++nextId;
        pending.set(id, { res, rej, method });
        ws.send(JSON.stringify({ id, method, params: params || {}, sessionId }));
      });
    }
    ws.onopen = () => resolve({ send, on: (fn) => handlers.push(fn), close: () => ws.close() });
    ws.onerror = () => reject(new Error('could not open the DevTools socket at ' + url));
    ws.onclose = () => { pending.forEach((p) => p.rej(new Error(p.method + ': the DevTools socket closed'))); pending.clear(); };
    ws.onmessage = (m) => {
      const msg = JSON.parse(m.data);
      if (!msg.id) { handlers.forEach((fn) => fn(msg)); return; }
      const p = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) p.rej(new Error(p.method + ': ' + msg.error.message)); else p.res(msg.result);
    };
  });
}

// Attaches to a tab: its send and evaluate, and nextLoad(), a promise of its
// next load event. Its exceptions and console errors go to errors.
async function attach(cdp, targetId, errors) {
  const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true });
  const send = (method, params) => cdp.send(method, params, sessionId);
  const evaluate = async (expression) => {
    // A page stuck in a loop never answers, so every script gets a limit.
    const r = await within(send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }), STEP_MS, 'a page script');
    if (r.exceptionDetails) throw new Error('page script threw: ' + ((r.exceptionDetails.exception && r.exceptionDetails.exception.description) || r.exceptionDetails.text));
    return r.result.value;
  };
  let loaded = () => {};
  cdp.on((msg) => {
    if (msg.sessionId !== sessionId) return;
    if (msg.method === 'Page.loadEventFired') loaded();
    else if (msg.method === 'Runtime.exceptionThrown') {
      const d = msg.params.exceptionDetails;
      errors.push((d.exception && d.exception.description) || d.text);
    } else if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
      errors.push('console.error: ' + msg.params.args.map((a) => a.value || a.description || '').join(' '));
    }
  });
  await send('Runtime.enable');
  await send('Page.enable');
  return { sessionId, send, evaluate, nextLoad: () => new Promise((resolve) => { loaded = resolve; }) };
}

// The web app in dist/, served as GitHub Pages serves it: the browser must
// find it installable, and once its service worker controls the page, the
// page must start and play with the network off, its fonts included. It
// takes a tab of its own, since run()'s tab refuses localStorage by then; an
// edge://sync-confirmation-dialog/ target, which run() once played in,
// answered no installability question (2026-12-06). A demo replay waits on
// no frame, so a hidden tab costs nothing here.
async function webApp(cdp, errors, line) {
  const server = await serveDist();
  try {
    const url = 'http://127.0.0.1:' + server.address().port + BASE;
    const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' });
    const tab = await attach(cdp, targetId, errors);
    const opened = tab.nextLoad();
    const nav = await tab.send('Page.navigate', { url });
    if (nav.errorText) throw new Error('could not open the web app at ' + url + ': ' + nav.errorText);
    await within(opened, STEP_MS, 'loading the web app');
    // The worker claims the page once its install has cached everything.
    const worker = await tab.evaluate(`new Promise((resolve) => {
      if (navigator.serviceWorker.controller) return resolve(true);
      navigator.serviceWorker.addEventListener('controllerchange', () => resolve(true), { once: true });
      setTimeout(() => resolve(false), ${WORKER_MS});
    })`);
    const { installabilityErrors } = await tab.send('Page.getInstallabilityErrors');
    const { errors: manifestErrors } = await tab.send('Page.getAppManifest');
    const problems = installabilityErrors.map((e) => e.errorId).concat(manifestErrors.map((e) => 'manifest: ' + e.message));
    if (!worker) problems.push('no service worker took control in ' + WORKER_MS / 1000 + 's');
    line('web install', problems.length === 0, problems.length ? problems.join(', ') : 'installable, service worker in control');
    const missingOnline = await tab.evaluate(MISSING_FONTS);

    // Offline: with the server gone the page's own origin is unreachable, and
    // the page and its worker both lose the network, the font hosts with it.
    // The browser's own extensions run workers too: leave those be. The HTTP
    // cache goes first, so only the worker's cache can answer.
    await stop(server);
    await tab.send('Network.enable');
    await tab.send('Network.clearBrowserCache');
    const sessions = [tab.sessionId];
    for (const t of (await cdp.send('Target.getTargets')).targetInfos.filter((t) => t.type === 'service_worker' && t.url.startsWith(url))) {
      sessions.push((await cdp.send('Target.attachToTarget', { targetId: t.targetId, flatten: true })).sessionId);
    }
    for (const s of sessions) {
      await cdp.send('Network.enable', {}, s);
      await cdp.send('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: -1, uploadThroughput: -1 }, s);
    }
    const reopened = tab.nextLoad();
    const again = await tab.send('Page.navigate', { url });
    if (again.errorText) { line('web offline', false, 'the page did not open with the network off: ' + again.errorText); return; }
    await within(reopened, STEP_MS, 'loading the web app offline');
    const off = await tab.evaluate(`(() => { const h = window.__SL; if (!h) return null; h.begin(0, 'demo'); h.ff(1e9); const S = h.G.S;
      return { worker: !!navigator.serviceWorker.controller, done: !!S.done, coins: S.coins }; })()`);
    const missing = await tab.evaluate(MISSING_FONTS);
    const fonts = !missing.length ? 'fonts cached'
      : 'fonts missing: ' + missing.join(', ') + (missingOnline.length ? ', missing online too: is fonts.googleapis.com reachable?' : '');
    line('web offline', !!off && off.worker && off.done && off.coins === 7 && !missing.length,
      !off ? 'window.__SL is missing' : (off.worker ? 'served by the service worker' : 'no service worker') + ', demo ' + LEVELS[0].name
        + ' ' + (off.done ? 'DONE' : 'DIED') + ' coins=' + off.coins + ', ' + fonts);
  } finally {
    await stop(server);
  }
}

async function run(cdp, errors) {
  let failed = false;
  const line = (name, ok, detail) => { if (!ok) failed = true; console.log('  ' + name + ': ' + (ok ? 'OK' : 'FAIL') + (detail ? ' ' + detail : '')); };

  // Use the about:blank tab the browser opened, found by its URL. A second
  // tab can leave the page hidden, and the game pauses a run when the page is
  // hidden. Headless Edge 158 can list its own edge://sync-confirmation-dialog/
  // first, a page 0x0 when listed, and the game played there in a 500x320
  // window or in none, no frame drawn (#27, 2026-12-07).
  const { targetInfos } = await cdp.send('Target.getTargets');
  const tab = targetInfos.find((t) => t.type === 'page' && t.url === 'about:blank');
  if (!tab) throw new Error('the browser opened no about:blank tab: ' + (targetInfos.filter((t) => t.type === 'page').map((t) => t.url).join(', ') || 'no tab at all'));
  const { send, evaluate, nextLoad } = await attach(cdp, tab.targetId, errors);
  await send('Emulation.setFocusEmulationEnabled', { enabled: true });
  await send('Page.addScriptToEvaluateOnNewDocument', { source: EAR });
  const load = nextLoad();
  const nav = await send('Page.navigate', { url: pathToFileURL(INDEX).href });
  if (nav.errorText) throw new Error('could not open index.html: ' + nav.errorText);
  await within(load, STEP_MS, 'loading index.html');

  const boot = await evaluate(`(() => {
    const h = window.__SL;
    if (!h) return { hook: false };
    return { hook: ['G', 'begin', 'LV', 'ff'].every((k) => k in h), tracks: h.LV.length, mode: h.G.mode,
      menu: !document.getElementById('menu').classList.contains('hidden'),
      cards: document.querySelectorAll('#cards .card').length };
  })()`);
  line('boot', boot.hook && boot.tracks === LEVELS.length && boot.mode === 'menu' && boot.menu && boot.cards === LEVELS.length,
    boot.hook ? 'tracks=' + boot.tracks + ' mode=' + boot.mode + ' cards=' + boot.cards : 'window.__SL is missing or incomplete');
  if (!boot.hook) return false;

  // The title and the track select by real key presses and a real touch, each
  // step with the state it must leave: the screen showing, the track in front
  // and the mode. The first wrong step ends the line.
  const keyEvent = (type, code, text) => send('Input.dispatchKeyEvent', { type, code, key: text || code,
    windowsVirtualKeyCode: { Enter: 13, Escape: 27, Space: 32, ArrowLeft: 37, ArrowUp: 38, ArrowRight: 39, KeyP: 80, KeyR: 82, KeyW: 87, KeyX: 88 }[code] });
  const key = async (code, text) => { await keyEvent('rawKeyDown', code, text); await keyEvent('keyUp', code, text); };
  const centre = (selector) => evaluate(`(() => { const r = document.querySelector('${selector}').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
  const swipe = async (dx) => {
    const { x, y } = await centre('#cards .card.on');
    await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
    for (let i = 1; i <= 5; i++) await send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + dx * i / 5, y }] });
    await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  };
  const readMenu = `(() => { const G = window.__SL.G, shown = ['menu', 'tracks', 'hud'].filter((id) => !document.getElementById(id).classList.contains('hidden'));
    return shown.join('+') + ' ' + [...document.querySelectorAll('#cards .card')].findIndex((c) => c.classList.contains('on')) + ' ' + G.li + ' ' + G.mode; })()`;
  const steps = [
    ['Enter on the title', () => key('Enter'), 'tracks 0 0 menu'],
    ['left at the first track', () => key('ArrowLeft'), 'tracks 0 0 menu'],
    ['right', () => key('ArrowRight'), 'tracks 1 1 menu'],
    ['left', () => key('ArrowLeft'), 'tracks 0 0 menu'],
    ['a swipe left', () => swipe(-200), 'tracks 1 1 menu'],
    ['a swipe right', () => swipe(200), 'tracks 0 0 menu'],
    ['a second swipe left', () => swipe(-200), 'tracks 1 1 menu'],
    ['Space on the second track', () => key('Space', ' '), 'hud 1 1 play'],
  ];
  let wrong = '';
  for (const [what, act, wantMenu] of steps) {
    await act();
    const got = await evaluate(readMenu);
    if (got !== wantMenu) { wrong = what + ' left "' + got + '", not "' + wantMenu + '" (screen, card, track, mode)'; break; }
  }
  if (!wrong) {
    // Back from a run to the track it played, Escape to the title, and Play returns to that track.
    await evaluate(`document.getElementById('pmenu').click()`);
    const back = await evaluate(readMenu);
    await key('Escape');
    const title = await evaluate(readMenu);
    await key('Enter');
    const again = await evaluate(readMenu);
    if (back !== 'tracks 1 1 menu' || !title.startsWith('menu ') || again !== 'tracks 1 1 menu') wrong = 'after a run: "' + back + '", Escape "' + title + '", Enter "' + again + '"';
  }
  line('menus', !wrong, wrong || 'keys and swipes change track, Space plays, Play returns to the last track');

  // One evaluate per track, so no animation frame runs between begin and the read.
  const want = expectedRuns();
  for (let i = 0; i < want.length; i++) {
    const got = await evaluate(`(() => {
      const h = window.__SL; h.begin(${i}, 'demo'); h.ff(1e9);
      const S = h.G.S; return { done: !!S.done, dead: !!S.dead, coins: S.coins, tick: S.tick };
    })()`);
    const w = want[i];
    const same = got.done === w.done && got.dead === w.dead && got.coins === w.coins && got.tick === w.tick;
    line('demo ' + w.name, same && got.done && got.coins === 7,
      (got.done ? 'DONE' : 'DIED') + ' coins=' + got.coins + ' tick=' + got.tick + (same ? '' : ', but Node has ' + (w.done ? 'DONE' : 'DIED') + ' coins=' + w.coins + ' tick=' + w.tick));
  }

  // A real run on the frame loop: back to the menu, press Play, touch nothing.
  // Returns whether it died and respawned, and the line's detail.
  async function playToDeath() {
    await evaluate(`(() => { window.__SL.begin(0, 'menu'); document.querySelector('#cards .card [data-a="play"]').click(); })()`);
    const readPlay = '(() => { const G = window.__SL.G; return { mode: G.mode, attempts: G.attempts, paused: G.paused, x: G.S.x, time: G.time, hidden: document.hidden }; })()';
    let play = await evaluate(readPlay);
    const began = play.mode === 'play' && play.attempts === 1;
    const t0 = Date.now();
    while (began && play.attempts < 2 && Date.now() - t0 < PLAY_MS) {
      await sleep(100);
      play = await evaluate(readPlay);
    }
    return [began && play.attempts >= 2,
      !began ? 'the Play button left mode=' + play.mode + ' attempts=' + play.attempts
        : play.attempts >= 2 ? 'died and respawned in ' + ((Date.now() - t0) / 1000).toFixed(1) + 's'
        : 'no death within ' + PLAY_MS / 1000 + 's: mode=' + play.mode + ' paused=' + play.paused + ' x=' + play.x.toFixed(1) + ' clock=' + play.time.toFixed(1) + 's hidden=' + play.hidden];
  }
  line('play', ...(await playToDeath()));

  // getImageData throws on a canvas 0 wide or tall, which would stop every
  // later line printing: report it as a canvas with no colours instead.
  const painted = await evaluate(`(() => {
    const c = document.getElementById('cv');
    if (!c.width || !c.height) return { w: c.width, h: c.height, colours: 0 };
    const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    const seen = new Set();
    for (let i = 0; i < d.length; i += 4 * 101) if (d[i + 3]) seen.add(d[i] << 16 | d[i + 1] << 8 | d[i + 2]);
    return { w: c.width, h: c.height, colours: seen.size };
  })()`);
  line('canvas', painted.colours > 1, painted.w + 'x' + painted.h + ' colours=' + painted.colours);

  // The lines from here to reduced motion each take steps: what must come of
  // one, how to do it, what the page then reads, waited for, and what must
  // hold at that moment too. The first step to go wrong ends its line. A run
  // is played on the frame loop, so, as for the play line, a browser that
  // hides the page fails it: the detail says hidden=true.
  const page = (expression) => evaluate(`(() => { ${READ} return ${expression}; })()`);
  const walk = async (steps, also) => {
    for (const [what, act, seen, holds] of steps) {
      await act();
      const t0 = Date.now();
      let got = '';
      while (!(got = await page(`(${seen}) ? ((${holds || true}) ? 'yes' : 'no') : ''`)) && Date.now() - t0 < PLAY_MS) await sleep(50);
      if (got !== 'yes') return 'not so: ' + what + '. The page has ' + (await page(STATE + (also ? ` + ' ' + ${also}` : '')));
    }
    return '';
  };
  // A real mouse click, so a button something else covers does not answer.
  const press = async (id) => {
    const { x, y } = await centre('#' + id);
    for (const type of ['mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 });
  };
  // Press a card's Play or Practice, then swap in a level of the test's own or
  // fast-forward the track's, in one script, so no frame runs in between.
  const start = (button, track, then) => evaluate(`(() => { const h = window.__SL, G = h.G; h.begin(${track}, 'menu');
    document.querySelector('#cards .card.on [data-a="${button}"]').click(); ${then} })()`);
  const startOn = (button, level) => start(button, 0, `G.L = SL.buildLevel(${JSON.stringify(level)}); G.S = SL.newState(G.L); G.S.ev = [];`);
  const skipTo = (x) => evaluate(`(() => { const G = window.__SL.G; while (G.S.x < ${x}) SL.step(G.L, G.S, false); })()`);
  // Keep the run as it stands, for a later step to compare: every start makes a new state.
  const mark = () => evaluate('window.__was = { S: window.__SL.G.S, tick: window.__SL.G.S.tick }');

  const jumps = [['Space', ' '], ['ArrowUp'], ['KeyW', 'w'], ['KeyX', 'x']].flatMap(([code, text]) => [
    [code + ' held jumps', () => keyEvent('rawKeyDown', code, text), 'G.hold && !S.P[0].ground'],
    [code + ' let go lands', () => keyEvent('keyUp', code, text), '!G.hold && S.P[0].ground']]);
  const keysWrong = await walk([
    ['Play starts a run', () => startOn('play', FLAT), `G.mode === 'play' && S.tick > 0`],
    ...jumps,
    ['R starts the next attempt', async () => { await mark(); await key('KeyR', 'r'); }, `G.attempts === 2 && S !== was.S && text('att') === 'Attempt 2'`],
  ]);
  line('keys', !keysWrong, keysWrong || 'Space, Up, W and X jump, R restarts');

  // The music alone: nothing on FLAT makes a sound of its own, and the last
  // run's music, which stopMusic() takes 400 ms to let go, is heard out first.
  const audioWrong = await walk([
    ['the menu is silent', async () => { await evaluate(`window.__SL.begin(0, 'menu')`); await sleep(500); }, 'peak() < 0.001'],
    ['Play starts a run', () => startOn('play', FLAT), `G.mode === 'play' && S.tick > 0`],
    ['the music sounds', () => {}, `sound === 'running' && peak() > 0.01`],
  ], `'peak=' + peak().toFixed(3)`);
  line('audio', !audioWrong, audioWrong || 'the music reaches the speakers');

  // Sound is held to its state only where the page made some: none is the audio line's to report.
  const pauseWrong = await walk([
    ['Play starts a run', () => startOn('play', FLAT), `G.mode === 'play' && S.tick > 0 && sound !== 'suspended'`],
    ['the pause button pauses the run and its sound', () => press('bpause'), `G.paused && shown('pause') && sound !== 'running'`],
    ['a paused run stands still', async () => { await mark(); await sleep(300); }, 'true', 'S === was.S && S.tick === was.tick'],
    ['Resume goes on with the same run and its sound', () => press('presume'), `!G.paused && !shown('pause') && S.tick !== was.tick && sound !== 'suspended'`, 'S === was.S && G.attempts === 1'],
    ['Escape pauses the run and its sound', () => key('Escape'), `G.paused && shown('pause') && sound !== 'running'`],
    ['P resumes both', async () => { await mark(); await key('KeyP', 'p'); }, `!G.paused && !shown('pause') && S.tick !== was.tick && sound !== 'suspended'`, 'S === was.S'],
  ]);
  line('pause', !pauseWrong, pauseWrong || 'button, Escape and P stop the run and its sound, and go on with it');

  const practiceWrong = await walk([
    ['Practice starts a practice run', () => startOn('prac', SPIKED), `G.mode === 'play' && G.practice && shown('pracrow') && text('att') === 'Practice 1'`, 'G.cps.length === 0'],
    ['a checkpoint drops by itself', () => skipTo(20), 'G.cps.length === 1'],
    ['Drop checkpoint adds one', () => press('bcp'), 'G.cps.length === 2'],
    ['Undo checkpoint takes it back', () => press('bcpx'), 'G.cps.length === 1'],
    ['a death goes back to the checkpoint', () => skipTo(SPIKE - 2), `G.attempts === 2 && text('att') === 'Practice 2'`, `G.cps.length === 1 && S !== G.cps[0].S && !S.dead && S.x >= 20 && S.x < ${SPIKE - 2}`],
    ['Undo checkpoint takes the last one', () => press('bcpx'), 'G.cps.length === 0'],
    ['a death with no checkpoint goes back to the start', () => skipTo(SPIKE - 2), 'G.attempts === 3', 'S.x < 20'],
    ['on a phone held sideways neither button covers the player',
      async () => { await send('Emulation.setDeviceMetricsOverride', PHONE); await startOn('prac', FLAT); },
      `innerWidth === ${PHONE.width} && G.practice && shown('pracrow') && ${CUBE} > 0.2`,
      `['bcp', 'bcpx'].every((id) => $(id).getBoundingClientRect().right <= ${PLAYER}.left)`],
  ], `'buttons end at ' + ['bcp', 'bcpx'].map((id) => Math.round($(id).getBoundingClientRect().right)) + ', player starts at ' + Math.round(${PLAYER}.left)`);
  await send('Emulation.clearDeviceMetricsOverride');
  line('practice', !practiceWrong, practiceWrong || 'checkpoints drop, undo and bring a run back, their buttons clear of the player on a phone held sideways');

  // The demo's own presses up to the end of the track, then its finish line on
  // the frame loop, past every hazard, so the finish is handled as a player's is.
  const final = LEVELS.length - 1, finish = 'h.ff(G.L.W);';
  // The third track's run ends with the first and third coins alone, a gap its
  // card must keep in the middle.
  const card = `document.querySelector('#cards .card.on .coins')`;
  const clearWrong = await walk([
    ['the first track clears, its three coins counted', () => start('play', 0, finish), `shown('done')`,
      `text('dtitle') === 'TRACK CLEAR' && text('dsub') === G.L.name + ' is done, with every coin.' && text('datt') === '1' && text('dcoin') === '3/3' && /^\\d+\\.\\ds$/.test(text('dtime'))`],
    ['Next track plays the second', () => press('dnext'), `!shown('done') && G.mode === 'play' && G.li === 1 && G.attempts === 1`],
    ['the last track clears, with no Next track', () => start('play', final, finish), `shown('done')`, `!shown('dnext') && text('dcoin') === '3/3'`],
    ['Back to tracks shows its card, at 100% with three coins', () => press('dmenu'), `!shown('done') && shown('tracks') && G.mode === 'menu' && G.li === ${final}`,
      `/Best 100%/.test(document.querySelector('#cards .card.on').textContent) && ${card}.textContent === '●●●'`],
    ['a clear that missed the second coin counts two', () => start('play', 2, `${finish} G.S.coins = 5;`), `shown('done')`, `text('dcoin') === '2/3'`],
    ['its card shows the gap and names the two coins', () => press('dmenu'), `shown('tracks') && G.mode === 'menu' && G.li === 2`,
      `${card}.textContent === '●○●' && ${card}.getAttribute('aria-label') === '2 of 3 coins: first and third'`],
    ['in a run of that track the two kept coins are outlines and the missed one solid',
      async () => { await start('play', 2, ''); await evaluate(COINS_SEEN); }, 'window.__coins', `window.__coins === 'outline solid outline'`],
    ['watching the track, all three are solid',
      async () => { await evaluate(`window.__SL.begin(2, 'demo')`); await evaluate(COINS_SEEN); }, 'window.__coins', `window.__coins === 'solid solid solid'`],
  ], `'clear screen: ' + ['dtitle', 'dsub', 'datt', 'dcoin', 'dtime'].map(text).join(' | ') + ' ; card: ' + (${card} ? ${card}.textContent : 'none') + ' ; coins drawn: ' + window.__coins`);
  line('clear', !clearWrong, clearWrong || 'the clear screen counts the coins, goes on to the next track and back to the cards, each coin in its place, and a kept coin is an outline in the track');

  const guideWrong = await walk([
    ['Escape shows the title', async () => { await evaluate(`window.__SL.begin(0, 'menu')`); await key('Escape'); }, `shown('menu') && !shown('tracks')`],
    ['Field guide opens it', () => press('bguide'), `shown('guide') && !shown('menu')`],
    ['every entry has its words and its picture', () => {}, 'true', `(() => { const all = [...document.querySelectorAll('#gbody .gi')];
      return all.length > 0 && all.every((e) => { const c = e.querySelector('canvas'); return e.querySelector('b').textContent && e.querySelector('span').textContent
        && c.getContext('2d').getImageData(0, 0, c.width, c.height).data.some((v) => v); }); })()`],
    ['Close goes back to the title', () => press('gclose'), `!shown('guide') && shown('menu')`],
    ['Field guide opens it again', () => press('bguide'), `shown('guide') && !shown('menu')`],
    ['Escape goes back to the title', () => key('Escape'), `!shown('guide') && shown('menu')`],
  ]);
  line('guide', !guideWrong, guideWrong || 'the Field guide opens, every entry drawn, and closes by button and Escape');

  // Reduced motion, switched on and off under the running page. The run without
  // it shows that MOVED still sees each kind.
  const movedUnder = async (value) => {
    await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value }] });
    return evaluate(MOVED);
  };
  // MOVED reads the canvas as the line above does, and throws on an empty one too.
  if (!painted.w || !painted.h) line('reduced motion', false, 'not checked: the canvas is ' + painted.w + 'x' + painted.h);
  else {
    const free = await movedUnder('no-preference'), calm = await movedUnder('reduce');
    await send('Emulation.setEmulatedMedia', { features: [] });
    line('reduced motion', free.length === 5 && calm.length === 0, calm.length ? 'still moving with it on: ' + calm.join('; ')
      : free.length < 5 ? 'moving with it off, only: ' + (free.join('; ') || 'nothing') : 'stops ' + free.join('; '));
  }

  // The artifact host may refuse storage, so every localStorage use must sit
  // inside try/catch: reload with it throwing on any touch, and the page must
  // still boot and play, its errors counted by the line below.
  await send('Page.addScriptToEvaluateOnNewDocument', { source: `Object.defineProperty(window, 'localStorage', { configurable: true,
    get() { throw new DOMException('storage refused by smoke.js', 'SecurityError'); } });` });
  const reloaded = nextLoad();
  await send('Page.reload', { ignoreCache: true });
  await within(reloaded, STEP_MS, 'reloading index.html with storage refused');
  const refused = await evaluate(`(() => { let threw = false; try { localStorage; } catch (e) { threw = true; }
    const h = window.__SL; return { threw, mode: h ? h.G.mode : 'no window.__SL' }; })()`);
  if (!refused.threw || refused.mode !== 'menu') line('storage refused', false, 'threw=' + refused.threw + ' mode=' + refused.mode);
  else { const [ok, detail] = await playToDeath(); line('storage refused', ok, 'booted to the menu, then ' + detail); }

  await webApp(cdp, errors, line);

  line('page errors', errors.length === 0, errors.length ? errors.length + '\n    ' + errors.join('\n    ') : 'none');
  return !failed;
}

async function main() {
  if (!fs.existsSync(INDEX)) throw new Error('index.html is missing. Run: npm run build');
  if (!fs.existsSync(path.join(DIST, 'index.html'))) throw new Error('dist/ is missing. Run: npm run build');
  const exe = findBrowser();
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'shiftline-smoke-'));
  const child = spawn(exe, ['--headless=new', '--remote-debugging-port=0', '--user-data-dir=' + profile, '--no-first-run',
    '--no-default-browser-check', '--disable-gpu', '--mute-audio', '--window-size=1280,720',
    // Keep the page visible and its frames running: a hidden page pauses the run.
    '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding', '--disable-background-timer-throttling',
    '--disable-features=CalculateNativeWinOcclusion', 'about:blank'], { stdio: 'ignore' });
  // A failed spawn emits 'error', never 'exit', and Node dies on an unheard 'error'.
  const exited = new Promise((resolve) => {
    child.once('exit', resolve);
    child.once('error', (e) => { console.error('could not start ' + exe + ': ' + e.message); resolve(); });
  });
  let cdp;
  try {
    cdp = await connect(await within(devtoolsUrl(profile, child), STEP_MS, 'starting ' + exe));
    const { product } = await cdp.send('Browser.getVersion');
    console.log('== smoke: ' + product);
    const errors = [];
    return await run(cdp, errors);
  } finally {
    if (cdp) { await cdp.send('Browser.close').catch(() => {}); cdp.close(); }
    if (child.exitCode === null) { await Promise.race([exited, sleep(3000)]); if (child.exitCode === null) child.kill(); await exited; }
    // The browser can hold files in its profile for a moment after it exits.
    try { fs.rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch (e) { console.error('left the temporary profile at ' + profile + ': ' + e.message); }
  }
}

if (require.main === module) main().then((ok) => { process.exitCode = ok ? 0 : 1; }, (e) => { console.error('smoke test failed: ' + e.message); process.exitCode = 1; });

module.exports = { findBrowser };  // android/store.js takes its pictures in the same browser
