'use strict';
// Inlines the four game scripts into shell.html and writes index.html, then
// the web app GitHub Pages serves, in dist/. index.html is byte-reproducible:
// same sources in, same bytes out. So is dist/, bar the icons' PNG bytes,
// which also depend on Node's zlib.
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { png } = require('./web/icons.js');

// A source line ending in this marker exists only for Node (the solver and
// demo tools). The build blanks it, keeping the line break.
const MARKER = '// @node-only';
const SLOTS = { '/*CORE*/': 'core.js', '/*LEVELS*/': 'levels.js', '/*DEMOS*/': 'demos.js', '/*UI*/': 'ui.js' };

function read(file) {
  const text = fs.readFileSync(path.join(__dirname, file), 'utf8');
  if (text.includes('\r')) throw new Error(file + ' has CRLF line endings; the build needs LF');
  return text;
}

// core.js must run identically in Node and every browser, or the demos and
// the solver drift from the game: basic arithmetic and these Math functions
// only, and nothing that reads a clock, a random source, the page or the host.
const CORE_MATH = new Set(['floor', 'ceil', 'round', 'abs', 'min', 'max']);
const CORE_BANNED = /\b(Date|performance|crypto|Intl|document|window|navigator|globalThis|self|location|localStorage|sessionStorage|innerWidth|innerHeight|devicePixelRatio|screen|matchMedia|process|setTimeout|setInterval|setImmediate|requestAnimationFrame|requestIdleCallback|queueMicrotask)\b/g;

function checkCore(file, src) {
  const found = [];
  src.split('\n').forEach((line, i) => {
    const code = line.replace(/\/\*.*?\*\//g, '').replace(/\/\/.*$/, '');
    for (const m of code.matchAll(/\bMath\.(\w+)/g)) if (!CORE_MATH.has(m[1])) found.push((i + 1) + ': Math.' + m[1]);
    for (const m of code.matchAll(CORE_BANNED)) found.push((i + 1) + ': ' + m[1]);
  });
  if (found.length) throw new Error(file + ' must stay deterministic and DOM-free; found ' + found.join(', '));
}

// The artifact host's rules for the built page (CLAUDE.md, invariant 4): only
// these hosts, no blocking dialogs, no network calls, no downloads, and
// viewport-fit=cover only beside the safe-area padding. What a scan cannot
// see, localStorage inside try/catch, smoke.js checks in a browser instead.
const PAGE_HOSTS = new Set(['fonts.googleapis.com', 'fonts.gstatic.com', 'cdnjs.cloudflare.com', 'cdn.jsdelivr.net', 'unpkg.com']);
const SCRIPT_HOSTS = new Set(['cdnjs.cloudflare.com', 'cdn.jsdelivr.net', 'unpkg.com']);
const PAGE_BANNED = [
  [/(^|[^\w.$])(alert|confirm|prompt)\s*\(|\bwindow\.(alert|confirm|prompt)\b/, 'a blocking dialog (alert, confirm or prompt)'],
  [/\b(fetch|XMLHttpRequest|WebSocket|EventSource|sendBeacon)\b/, 'a network call'],
  [/\bdownload\s*=|<a\b[^>]*\bdownload\b|\.download\b|\bcreateObjectURL\b/i, 'a download'],
];

function checkPage(html) {
  const found = [];
  for (const m of html.matchAll(/\bhttps?:\/\/([^/"'\s)>]+)/g)) if (!PAGE_HOSTS.has(m[1])) found.push('a URL on ' + m[1]);
  for (const m of html.matchAll(/\b(?:src|href)\s*=\s*["']?\/\/([^/"'\s>]+)|url\(\s*["']?\/\/([^/"'\s)]+)/gi)) found.push('a protocol-relative URL on ' + (m[1] || m[2]));
  for (const m of html.matchAll(/<script\b[^>]*\bsrc\s*=\s*["']?([^"'\s>]+)/gi)) {
    const host = (/^https:\/\/([^/]+)/.exec(m[1]) || [])[1];
    if (!SCRIPT_HOSTS.has(host)) found.push('a script from ' + m[1]);
  }
  for (const [re, what] of PAGE_BANNED) { const m = re.exec(html); if (m) found.push(what + ' at line ' + html.slice(0, m.index).split('\n').length); }
  if (/viewport-fit\s*=\s*cover/.test(html) && !/env\(safe-area-inset-/.test(html)) found.push('viewport-fit=cover without env(safe-area-inset-*) padding');
  if (found.length) throw new Error('index.html breaks the artifact host\'s rules: ' + found.join(', '));
  return html;
}

function browserSource(file) {
  const src = read(file).split('\n').map((line) => (line.trimEnd().endsWith(MARKER) ? '' : line)).join('\n');
  if (/module\.exports|require\(/.test(src)) throw new Error(file + ' has Node-only code on a line without ' + MARKER);
  if (/<\/script/i.test(src)) throw new Error(file + ' contains "</script", which would end its inline script early');
  if (file === 'core.js') checkCore(file, src);
  return src;
}

function build() {
  const shell = read('shell.html');
  for (const tag of Object.keys(SLOTS)) {
    const count = shell.split(tag).length - 1;
    if (count !== 1) throw new Error('shell.html must contain ' + tag + ' exactly once, found ' + count);
  }
  // One pass with a function replacer: inlined code is never rescanned for
  // placeholders, and "$" sequences in it are not treated as patterns.
  return checkPage(shell.replace(/\/\*(?:CORE|LEVELS|DEMOS|UI)\*\//g, (tag) => '\n' + browserSource(SLOTS[tag])));
}

// The web app: index.html with these added around the game's scripts, which
// stay byte-identical, beside the manifest, the service worker and the
// icons. The artifact host takes index.html alone, so none of this goes in it.
const WEB_HEAD = '<link rel="manifest" href="manifest.webmanifest">\n'
  + '<meta name="theme-color" content="#120c2b">\n'
  + '<link rel="icon" href="icon-192.png" sizes="192x192">\n'
  + '<link rel="apple-touch-icon" href="icon-192.png">\n'
  // The installed app opens full screen, where the Full screen button does
  // nothing. display-mode matches fullscreen under the Fullscreen API too,
  // where the button must stay to exit it, and only then is html :fullscreen.
  + '<style>@media (display-mode:fullscreen){html:not(:fullscreen) #bfull{display:none!important}}</style>\n';
const WEB_FOOT = '<script>if (\'serviceWorker\' in navigator) addEventListener(\'load\', function () { navigator.serviceWorker.register(\'sw.js\').catch(function () {}); });</script>\n';

function fill(file, text, slot, value) {
  const count = text.split(slot).length - 1;
  if (count !== 1) throw new Error(file + ' must contain ' + slot + ' exactly once for the web build, found ' + count);
  return text.replace(slot, () => value);
}

function buildWeb(html) {
  const font = /<link href="(https:\/\/fonts\.googleapis\.com\/css2\?[^"]+)" rel="stylesheet">/.exec(html);
  if (!font) throw new Error('index.html links no Google Fonts stylesheet for the service worker to cache');
  const page = fill('index.html', fill('index.html', html, '</title>\n', '</title>\n' + WEB_HEAD), '</body>', WEB_FOOT + '</body>');
  const manifest = read('web/manifest.webmanifest');
  JSON.parse(manifest);
  // A new cache name for each change to what the web build is made from, so
  // an installed app drops the old copy on its next start.
  const sources = read('web/sw.js'), privacy = read('web/privacy.html');
  const version = crypto.createHash('sha256').update([page, manifest, sources, read('web/icons.js'), privacy].join('\0')).digest('hex').slice(0, 12);
  const sw = fill('web/sw.js', fill('web/sw.js', sources, '\'__VERSION__\'', JSON.stringify(version)), '\'__FONT_CSS__\'', JSON.stringify(font[1]));
  return [
    ['index.html', Buffer.from(page, 'utf8')],
    ['privacy.html', Buffer.from(privacy, 'utf8')],
    ['manifest.webmanifest', Buffer.from(manifest, 'utf8')],
    ['sw.js', Buffer.from(sw, 'utf8')],
    ['icon-192.png', png(192, false)],
    ['icon-512.png', png(512, false)],
    ['icon-maskable-512.png', png(512, true)],
  ];
}

if (require.main === module) {
  const html = Buffer.from(build(), 'utf8');
  fs.writeFileSync(path.join(__dirname, 'index.html'), html);
  console.log('built index.html, ' + html.length + ' bytes');
  const dist = path.join(__dirname, 'dist');
  fs.rmSync(dist, { recursive: true, force: true });
  fs.mkdirSync(dist);
  const files = buildWeb(html.toString('utf8'));
  for (const [name, bytes] of files) fs.writeFileSync(path.join(dist, name), bytes);
  console.log('built dist/, the web app: ' + files.map(([name]) => name).join(', '));
}

module.exports = { build, buildWeb };
