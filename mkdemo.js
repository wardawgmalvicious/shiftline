const SL = require('./core.js'), LEVELS = require('./levels.js');
function key(S) { let k = S.tick + '|' + (S.hold ? 1 : 0) + S.speed + '|' + S.coins + '|'; for (const p of S.P) k += Math.round(p.y * 25) + ',' + Math.round(p.vy * 2) + ',' + p.g + p.mode + (p.mini ? 1 : 0) + (p.ground ? 1 : 0) + (p.buf ? 1 : 0) + (p.dash ? 1 : 0) + Math.round(p.rt * 50) + ';'; return k; }
function solve(L, K) {
  const S0 = SL.newState(L), coinObjs = L.objs.filter(o => o.k === 'coin');
  const stack = [{ S: S0, next: 0, order: [false, true] }], seen = new Set();
  while (stack.length) {
    const top = stack[stack.length - 1];
    if (top.next >= 2) { stack.pop(); continue; }
    const hold = top.order[top.next++], S = SL.cloneState(top.S);
    // safety margin while searching, so the demo path is not frame-perfect
    S.pad = 0.04;
    for (let i = 0; i < K && !S.dead && !S.done; i++) SL.step(L, S, hold);
    if (!S.dead) for (const c of coinObjs) if (S.x > c.cx + 2 && !(S.coins & (1 << c.idx))) S.dead = true;
    if (S.done) return stack.map(f => f.order[f.next - 1]);
    if (S.dead) continue;
    const k = key(S); if (seen.has(k)) continue; seen.add(k);
    const m = S.P[0].mode;
    stack.push({ S, next: 0, order: (m === SL.SHIP || m === SL.WAVE || m === SL.SWING && false) ? (S.hold ? [true, false] : [false, true]) : [false, true] });
  }
  return null;
}
const out = [];
LEVELS.forEach((def) => {
  const L = SL.buildLevel(def), K = 8, inp = solve(L, K);
  const tog = []; let prev = false;
  inp.forEach((h, j) => { if (h !== prev) { tog.push(j * K); prev = h; } });
  // verify replay with real physics (pad 0)
  const S = SL.newState(L); let di = 0, hold = false;
  while (!S.dead && !S.done) { while (di < tog.length && tog[di] <= S.tick) { hold = !hold; di++; } SL.step(L, S, hold); }
  console.error(def.name, 'toggles', tog.length, 'replay', S.done ? 'DONE coins=' + S.coins : 'DIED at ' + S.x.toFixed(1) + ' ' + S.cause);
  // delta-encode
  out.push(tog.map((t, i) => (i ? t - tog[i - 1] : t) / K));
});
require('fs').writeFileSync('demos.js', '/* recorded demo runs: gaps between input toggles, in units of 8 ticks */\nvar SL_DEMOS = ' + JSON.stringify(out) + ';\n');
