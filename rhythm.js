'use strict';
// The Spring's rhythm line. For each track with a Spring gate, searches for a clear in which
// the Spring decides once a bounce, and prints the fewest bounces such a clear cuts short.
// `npm test` proves that some clear exists, deciding every few ticks; a Spring track is laid
// out for whole bounces to clear it (CLAUDE.md, "The Spring, gate `L`"), and only this checks
// that. It asserts nothing, always exits 0, and `npm test` does not run it: read its output.
//   node rhythm.js             every track with a Spring gate
//   node rhythm.js 4           one track by index
//   --pad 0.1                  safety margin in blocks, as solver.js takes it (default 0.05)
//   --coins                    the clear must collect every coin
//   --max 3                    the most cut-short bounces to allow (default 3)
//   --trims 3,6,9,12,15,18,21  ticks after leaving the ground at which a cut-short bounce lets go
//   --beat                     also print where in a half-beat each section's bounces start
// In a section's line, `H@12.3` is the bounce that starts at column 12.3: L is a low hop, the
// button up; H a high bounce, the button down; T9 the button down, let go 9 ticks after leaving
// the ground. `ride` is a slope the Spring rides with the button up, decided every 4 ticks.
// Every other form decides hold or release every 8 ticks.
const SL = require('./core.js'), LEVELS = require('./levels.js');
const { key } = require('./solver.js');

const VALUED = ['--pad', '--max', '--trims'], o = { only: -1 };
for (let i = 2; i < process.argv.length; i++) {
  const a = process.argv[i];
  if (VALUED.includes(a)) o[a.slice(2)] = process.argv[++i];
  else if (a.startsWith('--')) o[a.slice(2)] = true;
  else o.only = +a;
}
const PAD = +(o.pad ?? 0.05), MAX_CUT = +(o.max ?? 3), MAX_NODES = 4e6;
const WHOLE = ['L', 'H'], CUTS = String(o.trims ?? '3,6,9,12,15,18,21').split(',').map((n) => 'T' + +n);

function where(def, x) {
  let w = 0, i = 0;
  for (; i < def.sections.length - 1 && x >= w + def.sections[i].w; i++) w += def.sections[i].w;
  return { sec: i, col: x - w };
}

// One decision from S0, on a copy: 8 ticks of any other form, or the Spring to its next landing.
// A Spring that has not left the ground after 4 ticks is riding a slope, and decides again.
function move(L, coins, S0, a) {
  const S = SL.cloneState(S0);
  if (S.P[0].mode !== SL.SPRING) for (let i = 0; i < 8 && !S.dead && !S.done; i++) SL.step(L, S, a === 'H');
  else {
    const held = a === 'L' ? 0 : a === 'H' ? Infinity : +a.slice(1) + 1;   // ticks the button stays down
    let t = 0, left = false;
    while (!S.dead && !S.done) {
      SL.step(L, S, t < held); t++;
      const p = S.P[0];
      if (p.mode !== SL.SPRING) break;
      if (!p.ground) left = true; else if (left || t > 3) break;
    }
  }
  if (o.coins && !S.dead) for (const c of coins) if (S.x > c.cx + 2 && !(S.coins & (1 << c.idx))) { S.dead = true; S.cause = 'missed coin'; }
  return S;
}

// Depth first, the low hop tried before the high bounce, with at most maxCut bounces cut short.
function search(L, coins, maxCut) {
  const S0 = SL.newState(L); S0.pad = PAD;
  const seen = new Set(), stack = [{ S: S0, cut: 0, acts: null, i: 0 }];
  let far = -1, cause = '', nodes = 0;
  while (stack.length && nodes < MAX_NODES) {
    const top = stack[stack.length - 1];
    if (!top.acts) top.acts = top.S.P[0].mode === SL.SPRING && top.cut < maxCut ? WHOLE.concat(CUTS) : WHOLE;
    if (top.i >= top.acts.length) { stack.pop(); continue; }
    const a = top.acts[top.i++], S = move(L, coins, top.S, a), cut = top.cut + (a[0] === 'T' ? 1 : 0);
    nodes++;
    if (S.done) return { line: stack.map((f) => ({ a: f.acts[f.i - 1], S: f.S })) };
    if (S.dead) { if (S.x > far) { far = S.x; cause = S.cause; } continue; }
    const k = key(S) + '#' + cut;
    if (seen.has(k)) continue;
    seen.add(k); stack.push({ S, cut, acts: null, i: 0 });
  }
  return { far, cause, gaveUp: stack.length > 0 };
}

LEVELS.forEach((def, li) => {
  if (o.only >= 0 && li !== o.only) return;
  const L = SL.buildLevel(def), coins = L.objs.filter((ob) => ob.k === 'coin');
  const tag = def.name + ', margin ' + PAD + (o.coins ? ', every coin' : '') + ': ';
  if (SL.newState(L).P[0].mode !== SL.SPRING && !L.objs.some((ob) => ob.k === 'portal' && ob.kind === 'L')) {
    if (o.only >= 0) console.log(def.name + ': no Spring gate');
    return;
  }
  let r = null, n = 0;
  for (; n <= MAX_CUT; n++) {
    r = search(L, coins, n);
    if (r.line) break;
    const at = where(def, r.far);
    console.log(tag + 'no clear with ' + n + ' cut short' + (r.gaveUp ? ', and the search gave up' : '') +
      ', furthest sec ' + at.sec + ' col ' + at.col.toFixed(1) + ' (' + r.cause + ')');
  }
  if (!r.line) return;
  console.log(tag + 'a clear with ' + n + ' cut short');
  const half = 7200 / def.bpm, rows = def.sections.map(() => ({ line: [], beat: [] }));
  r.line.forEach((m, i) => {
    if (m.S.P[0].mode !== SL.SPRING) return;
    const next = r.line[i + 1], at = where(def, m.S.x), row = rows[at.sec];
    const ride = !!next && next.S.P[0].mode === SL.SPRING && next.S.P[0].ground && next.S.tick - m.S.tick <= 4;
    const prev = row.line[row.line.length - 1];
    if (ride && prev && prev.startsWith('ride')) return;
    row.line.push((ride ? 'ride' : m.a) + '@' + at.col.toFixed(1));
    const q = (m.S.tick % half).toFixed(0);
    if (!ride && row.beat[row.beat.length - 1] !== q) row.beat.push(q);
  });
  rows.forEach((row, i) => {
    if (!row.line.length) return;
    console.log('  sec ' + i + ': ' + row.line.join(' '));
    if (o.beat) console.log('    bounces start at tick ' + row.beat.join(', ') + ' of a ' + half.toFixed(0) + '-tick half-beat');
  });
});
