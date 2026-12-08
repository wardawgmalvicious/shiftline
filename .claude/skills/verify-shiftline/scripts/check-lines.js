'use strict';
// Runs `npm test` and checks that every line its scripts should print is
// there and says OK or DONE. npm test fails only on a line that printed: each
// script sets its exit code from its own lines and none counts them, so a
// check that stops printing passes unseen. The expected lines are read out of
// the scripts' source and the tracks out of levels.js; no count is written
// here, since a written count drifts.
// Run it from the root of the checkout or worktree to check:
//   node check-lines.js             run npm test there and check its output
//   node check-lines.js --log FILE  check a saved `npm test 2>&1` output instead
// Exits 0 when every expected line is there and OK; 1 when one is missing,
// failed, repeated or unexpected, npm test exited non-zero, or levels.js would
// not load; 2 when the working directory is no Shiftline checkout, the log
// cannot be read, or a script's source no longer has the shape derive() reads.
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

// The working directory, never this file's folder: a session in a worktree
// may load the skill from the main checkout, and must still check the
// worktree's code.
const ROOT = process.cwd();
const source = (file) => fs.readFileSync(path.join(ROOT, file), 'utf8');

class ShapeError extends Error {}
class LoadError extends Error {}
function need(ok, file, what) { if (!ok) throw new ShapeError(file + ': ' + what); }
const unique = (list) => [...new Set(list)];

const MKDEMO = 'mkdemo.js --check';
const UP_TO_DATE = 'demos.js is up to date';

// The output lines parse() knows by their wording, each tied to the source
// text that prints it, so a reworded line stops this script with exit 2
// rather than reading as a check that went missing.
const WORDING = [
  ['package.json', '"test": "node checkstate.js && node solve.js && node mkdemo.js --check && node build.js && node smoke.js"'],
  ['solve.js', "'== ' + def.name + ' W=' + L.W + ' coins=' + L.coins"],
  ['solve.js', "'  ' + label + ': ' + (r.ok ? 'OK "],
  ['mkdemo.js', "def.name, 'toggles', tog.length, 'replay', S.done ? 'DONE coins=' + S.coins"],
  ['mkdemo.js', "'" + UP_TO_DATE + "'"],
  ['smoke.js', "'== smoke: '"],
  ['smoke.js', "'  ' + name + ': ' + (ok ? 'OK' : 'FAIL')"],
  ['smoke.js', "errors.join('\\n    ')"],
];

// A GitHub Actions log stamps each line, and `gh run view --log` puts the
// job and the step, tab-separated, ahead of the stamp.
const CI_PREFIX = /^(?:[^\t]*\t[^\t]*\t)?\uFEFF?\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?Z /;

// The lines each script should print, read from the code.
function derive() {
  for (const [file, text] of WORDING) need(source(file).includes(text), file, 'no longer contains ' + text);
  // A levels.js that throws is the game's defect, and the one thing here that
  // runs the game's code. The stack names the file and line, which a syntax
  // error's message alone does not; this file's and Node's frames are dropped.
  let levels;
  try { levels = require(path.join(ROOT, 'levels.js')); } catch (e) {
    throw new LoadError(String((e && e.stack) || e).split('\n').filter((l) => !/^\s+at .*\bnode:/.test(l) && !l.includes(__filename)).join('\n').trimEnd());
  }
  const tracks = levels.map((def) => def.name);
  need(tracks.length > 0 && tracks.every((name) => typeof name === 'string' && name), 'levels.js', 'exports no named tracks');

  // checkstate.js: one line per console.log('<name>: ' + (... 'FAIL ' ... : 'OK ' ...)).
  const fields = [...source('checkstate.js').matchAll(/console\.log\('([^']+): ' \+ \(/g)].map((m) => m[1]);
  need(fields.length > 0, 'checkstate.js', "has no console.log('<name>: ' + ( report line");

  // solve.js: one line per entry of cfgs under each track's header. An
  // entry's label is its last element.
  const cfgs = /\bconst cfgs = \[(.*)\];/.exec(source('solve.js'));
  need(cfgs, 'solve.js', 'has no one-line `const cfgs = [...];`');
  const searches = [...cfgs[1].matchAll(/'([^']+)'\s*\]/g)].map((m) => m[1]);
  need(searches.length > 0 && searches.length === cfgs[1].split('[').length - 1, 'solve.js', 'cfgs has an entry that does not end in a quoted label');

  // smoke.js: one line per name passed to line(). A quoted name prints once,
  // however many calls share it; a quoted prefix joined to a value, as
  // 'demo ' + w.name is, prints once per track with the track's name.
  const smoke = source('smoke.js');
  const calls = [...smoke.matchAll(/\bline\('([^']*)'\s*([,+])/g)];
  need(calls.length > 0 && calls.length === smoke.split(/\bline\(/).length - 1, 'smoke.js', 'has a line( call whose name does not open with a quoted string');
  const once = unique(calls.filter((m) => m[2] === ',').map((m) => m[1]));
  const perTrack = unique(calls.filter((m) => m[2] === '+').map((m) => m[1]));

  return {
    tracks,
    scripts: [
      { name: 'checkstate.js', expect: fields, how: fields.length + ' report lines in checkstate.js' },
      { name: 'solve.js', expect: tracks.flatMap((t) => searches.map((s) => t + ' / ' + s)),
        how: tracks.length + ' tracks x ' + searches.length + ' entries of cfgs in solve.js' },
      { name: MKDEMO, expect: tracks.map((t) => t + ' replay').concat(UP_TO_DATE),
        how: tracks.length + ' tracks, 1 replay line each, + "' + UP_TO_DATE + '"' },
      { name: 'smoke.js', expect: once.concat(perTrack.flatMap((p) => tracks.map((t) => p + t))),
        how: once.length + ' names passed to line() in smoke.js + ' + tracks.length + ' tracks x ' + perTrack.length + ' per-track name(s)' },
    ],
  };
}

// The check lines in npm test's output, by script. checkstate.js prints
// first and under no header; solve.js prints a header per track and smoke.js
// one for its run; mkdemo.js's lines are known by their wording, and
// package.json's test script, pinned in WORDING, sets the order.
function parse(text) {
  const seen = { 'checkstate.js': [], 'solve.js': [], [MKDEMO]: [], 'smoke.js': [] };
  let script = 'checkstate.js', track = '', last = null;
  for (const logged of text.split(/\r?\n/)) {
    const raw = logged.replace(CI_PREFIX, '');
    const add = (name, label, ok) => { last = { label, ok, lines: [raw] }; seen[name].push(last); };
    let m;
    if (raw.startsWith('== smoke: ')) { script = 'smoke.js'; last = null; }
    else if ((m = /^== (.+) W=\d+ coins=\d+$/.exec(raw))) { script = 'solve.js'; track = m[1]; last = null; }
    else if ((m = /^(.+) toggles \d+ replay (.*)$/.exec(raw))) add(MKDEMO, m[1] + ' replay', /^DONE coins=\d+$/.test(m[2]));
    else if (raw === UP_TO_DATE) add(MKDEMO, UP_TO_DATE, true);
    else if ((m = /^ *(.+?): (OK|FAIL)( |$)/.exec(raw))) add(script, script === 'solve.js' ? track + ' / ' + m[1] : m[1], m[2] === 'OK');
    // A failed line's detail can run on, as smoke.js's page errors do.
    else if (last && !last.ok && /^\s{4}/.test(raw)) last.lines.push(raw);
    else last = null;
  }
  return seen;
}

// The last lines of npm test's output, where a script that stopped it says
// why, without Node's stack frames and version footer.
// Enough lines for a crash's file, source line, caret and error, or a failing
// script's last report lines.
const ENDING_LINES = 8;
const ending = (text) => text.split(/\r?\n/).filter((l) => l.trim() && !/^\s+at |^Node\.js v/.test(l)).slice(-ENDING_LINES);

// Prints the table and the problems; returns whether everything is in order.
// exit is npm test's exit code, or null when the output came from a log.
function report(expected, seen, exit, text) {
  const problems = [];
  let total = 0, good = 0;
  const rows = [['script', 'expected', 'OK', 'expected count read from']];
  for (const { name, expect, how } of expected.scripts) {
    const got = seen[name];
    const ok = expect.filter((label) => got.some((e) => e.label === label && e.ok)).length;
    total += expect.length; good += ok;
    rows.push([name, String(expect.length), String(ok), how]);
    if (!got.length) problems.push('MISSING ' + name + ': all ' + expect.length + ' lines, it printed none');
    else for (const label of expect) {
      const n = got.filter((e) => e.label === label).length;
      if (n === 0) problems.push('MISSING ' + name + ': ' + label);
      else if (n > 1) problems.push('REPEATED ' + name + ': ' + label + ', printed ' + n + ' times');
    }
    for (const e of got) {
      if (!e.ok) problems.push('FAILED ' + name + ', ' + e.label + ':\n' + e.lines.join('\n'));
      else if (!expect.includes(e.label)) problems.push('UNEXPECTED ' + name + ', a line derive() does not expect:\n' + e.lines.join('\n'));
    }
  }
  // Ahead of the MISSING lines: whatever stopped the run caused them.
  if (exit !== null && exit !== 0) problems.unshift(['npm test exited ' + exit + '. Quote the line that stopped it ahead of any MISSING line it caused. Its output ends:', ...ending(text)].join('\n'));

  const width = rows[0].map((_, i) => Math.max(...rows.map((r) => r[i].length)));
  console.log('tracks in levels.js: ' + expected.tracks.length + ' (' + expected.tracks.join(', ') + ')');
  for (const r of rows) console.log(r.map((cell, i) => (i === 1 || i === 2 ? cell.padStart(width[i]) : cell.padEnd(width[i]))).join('  ').trimEnd());
  for (const p of problems) console.log(p);
  const exited = exit === null ? 'npm test\'s exit code is not in a log' : 'npm test exited ' + exit;
  const fine = !problems.length;
  console.log('RESULT: ' + (fine ? 'OK, all ' + total + ' expected lines are there' : 'PROBLEMS, ' + good + ' of ' + total + ' expected lines OK') + ', ' + exited);
  return fine;
}

function main() {
  const args = process.argv.slice(2);
  const fromLog = args.length === 2 && args[0] === '--log';
  if (args.length && !fromLog) { console.error('usage: node check-lines.js [--log FILE]'); return 2; }
  const absent = ['package.json', 'levels.js', 'checkstate.js', 'solve.js', 'mkdemo.js', 'smoke.js'].filter((file) => !fs.existsSync(path.join(ROOT, file)));
  if (absent.length) { console.error(ROOT + ' is not the root of a Shiftline checkout: it has no ' + absent.join(', ') + '. Run this from that root.'); return 2; }
  let expected;
  try { expected = derive(); } catch (e) {
    if (e instanceof LoadError) {
      console.error('levels.js would not load, a defect in the game and not in this checker, so nothing ran:\n' + e.message);
      return 1;
    }
    if (!(e instanceof ShapeError)) throw e;
    console.error('cannot read the expected lines: ' + e.message);
    console.error('That script changed shape, and nothing ran: derive() and WORDING in ' + __filename + ' no longer match it.');
    return 2;
  }
  let text, exit = null;
  if (fromLog) {
    try { text = fs.readFileSync(args[1], 'utf8'); } catch (e) { console.error('cannot read the log ' + args[1] + ': ' + e.message); return 2; }
  } else {
    // One shell command, so both streams arrive in the order they were
    // written: mkdemo.js reports on stderr, the others on stdout.
    const run = spawnSync('npm test 2>&1', { cwd: ROOT, shell: true, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'], maxBuffer: 64 * 1024 * 1024 });
    if (run.error) throw run.error;
    text = run.stdout;
    exit = run.status === null ? 'on signal ' + run.signal : run.status;
    process.stdout.write(text.endsWith('\n') || !text ? text : text + '\n');
  }
  console.log('== verify-shiftline: ' + (fromLog ? 'the log ' + args[1] + ', against ' : 'npm test in ') + ROOT);
  return report(expected, parse(text), exit, text) ? 0 : 1;
}

// Exit 1 is for a finding alone: anything thrown means nothing was checked.
try { process.exitCode = main(); } catch (e) { console.error('check-lines.js could not run: ' + e.message); process.exitCode = 2; }
