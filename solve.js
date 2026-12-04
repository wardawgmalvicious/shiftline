'use strict';
// Level verifier. Prints five lines per track; exits non-zero if any line is
// FAIL or a level has parse errors.
//   node solve.js      all tracks
//   node solve.js 1    one track by index
const SL = require('./core.js'), LEVELS = require('./levels.js');
const { solve } = require('./solver.js');

function where(L, x) { let w = 0, i = 0; for (const s of L.def.sections) { if (x < w + s.w) return 'sec ' + i + ' col ' + (x - w).toFixed(1); w += s.w; i++; } return 'end'; }
const only = process.argv[2] ? +process.argv[2] : -1;
let failed = 0;
LEVELS.forEach((def, li) => {
  if (only >= 0 && li !== only) return;
  const L = SL.buildLevel(def);
  if (L.errors) { console.log('ERRORS', L.errors); failed++; }
  console.log('== ' + def.name + ' W=' + L.W + ' coins=' + L.coins);
  const cfgs = [[4, 0, 0, false, 'fine'], [12, 0, 0.05, false, 'coarse+margin p0'], [12, 4, 0.05, false, 'coarse+margin p4'], [12, 8, 0.05, false, 'coarse+margin p8'], [8, 0, 0.03, true, 'coins']];
  for (const [K, phase, pad, needCoins, label] of cfgs) {
    const r = solve(L, { K, phase, pad, needCoins, maxNodes: 3e6 });
    if (!r.ok) failed++;
    console.log('  ' + label + ': ' + (r.ok ? 'OK nodes=' + r.nodes + ' time=' + (r.inputs.length * K / 240).toFixed(1) + 's' : 'FAIL at x=' + r.best.toFixed(1) + ' (' + where(L, r.best) + ') cause=' + r.cause + ' mode=' + r.mode + ' nodes=' + r.nodes));
  }
});
if (failed) { console.error(failed + ' check(s) failed'); process.exitCode = 1; }
