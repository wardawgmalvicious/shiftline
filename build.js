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
const CORE_BANNED = /\b(Date|performance|crypto|document|window|navigator|globalThis|self|process|setTimeout|setInterval|requestAnimationFrame|queueMicrotask)\b/g;

function checkCore(file, src) {
  const found = [];
  src.split('\n').forEach((line, i) => {
    const code = line.replace(/\/\*.*?\*\//g, '').replace(/\/\/.*$/, '');
    for (const m of code.matchAll(/\bMath\.(\w+)/g)) if (!CORE_MATH.has(m[1])) found.push((i + 1) + ': Math.' + m[1]);
    for (const m of code.matchAll(CORE_BANNED)) found.push((i + 1) + ': ' + m[1]);
  });
  if (found.length) throw new Error(file + ' must stay deterministic and DOM-free; found ' + found.join(', '));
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
  return shell.replace(/\/\*(?:CORE|LEVELS|DEMOS|UI)\*\//g, (tag) => '\n' + browserSource(SLOTS[tag]));
}

if (require.main === module) {
  const html = Buffer.from(build(), 'utf8');
  fs.writeFileSync(path.join(__dirname, 'index.html'), html);
  console.log('built index.html, ' + html.length + ' bytes');
}

module.exports = { build };
