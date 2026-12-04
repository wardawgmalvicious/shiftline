const SL = require('./core.js'), LEVELS = require('./levels.js');
function key(S) {
  let k = S.tick + '|' + (S.hold ? 1 : 0) + S.speed + '|' + S.coins + '|';
  for (const p of S.P) k += Math.round(p.y * 25) + ',' + Math.round(p.vy * 2) + ',' + p.g + p.mode + (p.mini ? 1 : 0) + (p.ground ? 1 : 0) + (p.buf ? 1 : 0) + (p.dash ? 1 : 0) + Math.round(p.rt * 50) + ';';
  return k;
}
function solve(L, K, phase, pad, needCoins, maxNodes) {
  const S0 = SL.newState(L); S0.pad = pad;
  for (let i = 0; i < phase; i++) SL.step(L, S0, false);
  const coinObjs = L.objs.filter(o => o.k === 'coin');
  const stack = [{ S: S0, next: 0, order: [false, true] }], seen = new Set();
  let best = -99, cause = '', nodes = 0, bestMode = 0;
  while (stack.length) {
    const top = stack[stack.length - 1];
    if (top.next >= 2) { stack.pop(); continue; }
    const hold = top.order[top.next++];
    const S = SL.cloneState(top.S);
    for (let i = 0; i < K && !S.dead && !S.done; i++) SL.step(L, S, hold);
    nodes++;
    if (needCoins && !S.dead) for (const c of coinObjs) if (S.x > c.cx + 2 && !(S.coins & (1 << c.idx))) { S.dead = true; S.cause = 'missed coin'; }
    if (S.done) return { ok: true, inputs: stack.map(f => f.order[f.next - 1]), nodes };
    if (S.dead) { if (S.x > best) { best = S.x; cause = S.cause; bestMode = S.P[0].mode; } continue; }
    const k = key(S); if (seen.has(k)) continue; seen.add(k);
    const m = S.P[0].mode;
    stack.push({ S, next: 0, order: (m === SL.SHIP || m === SL.WAVE) ? (S.hold ? [true, false] : [false, true]) : [false, true] });
    if (nodes > maxNodes) break;
  }
  return { ok: false, best, cause, nodes, mode: SL.MODE_NAMES[bestMode] };
}
function where(L, x) { let w = 0, i = 0; for (const s of L.def.sections) { if (x < w + s.w) return 'sec ' + i + ' col ' + (x - w).toFixed(1); w += s.w; i++; } return 'end'; }
const only = process.argv[2] ? +process.argv[2] : -1;
LEVELS.forEach((def, li) => {
  if (only >= 0 && li !== only) return;
  const L = SL.buildLevel(def);
  if (L.errors) console.log('ERRORS', L.errors);
  console.log('== ' + def.name + ' W=' + L.W + ' coins=' + L.coins);
  const cfgs = [[4, 0, 0, false, 'fine'], [12, 0, 0.05, false, 'coarse+margin p0'], [12, 4, 0.05, false, 'coarse+margin p4'], [12, 8, 0.05, false, 'coarse+margin p8'], [8, 0, 0.03, true, 'coins']];
  for (const [K, ph, pad, coins, label] of cfgs) {
    const r = solve(L, K, ph, pad, coins, 3e6);
    console.log('  ' + label + ': ' + (r.ok ? 'OK nodes=' + r.nodes + ' time=' + (r.inputs.length * K / 240).toFixed(1) + 's' : 'FAIL at x=' + r.best.toFixed(1) + ' (' + where(L, r.best) + ') cause=' + r.cause + ' mode=' + r.mode + ' nodes=' + r.nodes));
  }
});
