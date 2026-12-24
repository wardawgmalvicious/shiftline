'use strict';
// Depth-first search over inputs, shared by solve.js (the verifier) and
// mkdemo.js (the demo recorder).
const SL = require('./core.js');

// Hash of the state the search treats as "already visited". A new state or
// player field in core.js must be added here, or the search silently prunes
// states that differ. x and used never differed across a merge on the three
// tracks (2026-12-06, issue #5), but keying them stops a future part-height
// speed gate, or a ring or pad one path left live, from pruning a real path.
function key(S) {
  let k = S.tick + '|' + (S.hold ? 1 : 0) + S.speed + '|' + S.coins + '|' + Math.round(S.x * 1000) + '|' + S.used.join('') + '|';
  for (const p of S.P) k += Math.round(p.y * 25) + ',' + Math.round(p.vy * 2) + ',' + p.g + p.mode + (p.mini ? 1 : 0) + (p.ground ? 1 : 0) + (p.buf ? 1 : 0) + (p.dash ? 1 : 0) + Math.round(p.rt * 50) + ';';
  return k;
}

// Searches for a full clear of level L, choosing hold or release every K ticks.
//   K          ticks between decisions
//   phase      ticks of no input before the first decision
//   pad        safety margin in blocks: inflates hazard and crash boxes and
//              reduces the landing tolerance
//   needCoins  a run that passes a coin without collecting it counts as dead
//   maxNodes   search budget
// Returns { ok: true, inputs, nodes } with one boolean per decision, or
// { ok: false, best, cause, mode, nodes } describing the furthest death.
function solve(L, { K, phase = 0, pad = 0, needCoins = false, maxNodes = Infinity }) {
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
    stack.push({ S, next: 0, order: (m === SL.SHIP || m === SL.WAVE || m === SL.PARASOL) ? (S.hold ? [true, false] : [false, true]) : [false, true] });
    if (nodes > maxNodes) break;
  }
  return { ok: false, best, cause, nodes, mode: SL.MODE_NAMES[bestMode] };
}

module.exports = { key, solve };
