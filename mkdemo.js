'use strict';
// Demo recorder. Solves each track collecting every coin, replays the result
// under real physics, and writes demos.js. Reports DONE or DIED per track on
// stderr and exits non-zero if any track has no clean, all-coin replay.
//   node mkdemo.js           regenerate demos.js (left untouched on failure)
//   node mkdemo.js --check   write nothing; fail if demos.js is out of date
const fs = require('fs');
const path = require('path');
const SL = require('./core.js'), LEVELS = require('./levels.js');
const { solve } = require('./solver.js');

const K = 8;       // ticks between decisions; demos.js stores gaps in this unit
const PAD = 0.04;  // safety margin while searching, so the demo path is not frame-perfect
const OUT = path.join(__dirname, 'demos.js');

function generate() {
  const out = [];
  let ok = true;
  LEVELS.forEach((def) => {
    const L = SL.buildLevel(def);
    const r = solve(L, { K, pad: PAD, needCoins: true });
    if (!r.ok) {
      console.error(def.name, 'NO SOLUTION, furthest x=' + r.best.toFixed(1) + ' ' + r.cause);
      ok = false; out.push([]); return;
    }
    const tog = []; let prev = false;
    r.inputs.forEach((h, j) => { if (h !== prev) { tog.push(j * K); prev = h; } });
    // verify replay with real physics (pad 0)
    const S = SL.newState(L); let di = 0, hold = false;
    while (!S.dead && !S.done) { while (di < tog.length && tog[di] <= S.tick) { hold = !hold; di++; } SL.step(L, S, hold); }
    const allCoins = S.coins === (1 << L.coins) - 1;
    console.error(def.name, 'toggles', tog.length, 'replay', S.done ? 'DONE coins=' + S.coins + (allCoins ? '' : ' MISSED COINS') : 'DIED at ' + S.x.toFixed(1) + ' ' + S.cause);
    if (!S.done || !allCoins) ok = false;
    // delta-encode
    out.push(tog.map((t, i) => (i ? t - tog[i - 1] : t) / K));
  });
  return { ok, text: '/* recorded demo runs: gaps between input toggles, in units of 8 ticks */\nvar SL_DEMOS = ' + JSON.stringify(out) + ';\n' };
}

if (require.main === module) {
  const check = process.argv.includes('--check');
  const { ok, text } = generate();
  if (!ok) {
    console.error('demo generation failed; demos.js not ' + (check ? 'checked' : 'written'));
    process.exitCode = 1;
  } else if (!check) {
    fs.writeFileSync(OUT, text);
  } else if (!fs.existsSync(OUT) || !Buffer.from(text, 'utf8').equals(fs.readFileSync(OUT))) {
    console.error('demos.js is STALE: it does not match what mkdemo.js generates. Run: npm run demos');
    process.exitCode = 1;
  } else {
    console.error('demos.js is up to date');
  }
}

module.exports = { generate };
