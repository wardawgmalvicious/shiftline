'use strict';
// Inlines the four game scripts into shell.html and writes index.html.
// Output is byte-reproducible: same sources in, same bytes out.
const fs = require('fs');
const path = require('path');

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

if (require.main === module) {
  const html = Buffer.from(build(), 'utf8');
  fs.writeFileSync(path.join(__dirname, 'index.html'), html);
  console.log('built index.html, ' + html.length + ' bytes');
}

module.exports = { build };
