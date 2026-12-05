'use strict';
// Checks that every simulation state and player field is handled in the three
// places CLAUDE.md's invariant 2 names: cloneState() and the twin spawn inside
// step() in core.js, and key() in solver.js. Prints three lines, each must say
// OK; exits non-zero otherwise. A field may stay out of key() only with an
// entry in NOT_KEYED below giving its reason.
const SL = require('./core.js'), LEVELS = require('./levels.js');
const { key } = require('./solver.js');

// Fields cloneState() resets rather than copies.
const RESET_BY_CLONE = { ev: null, pend: 0 };

// State fields key() leaves out, each with its reason. A field here that no
// longer exists fails the check, so the list stays current.
const NOT_KEYED = {
  dead: 'solve() never keys a dead state: it skips it first',
  done: 'solve() returns on a finished state before keying',
  cause: 'set only on a death, and dead states are never keyed',
  ev: "the renderer's event buffer; cloneState() sets it to null",
  pend: 'zero between steps: step() resets it after the twin spawn',
  pad: 'fixed for a whole search: solve() sets it once on the root state',
  mirror: 'read only by ui.js for drawing; core.js never branches on it',
  x: 'not in key() when this check was added (2026-12-04); reason unrecorded, the owner to decide in issue #5',
  used: 'not in key() when this check was added (2026-12-04); reason unrecorded, the owner to decide in issue #5 (coins, in S.coins, are keyed)',
};

// A value of the same type that differs from v by enough to survive key()'s
// rounding (y * 25, vy * 2, rt * 50).
function bump(v) {
  if (typeof v === 'number') return v + 1;
  if (typeof v === 'boolean') return !v;
  if (v === null) return 'set';
  if (v instanceof Uint8Array) { const c = v.slice(); c[0] ^= 1; return c; }
  throw new Error('checkstate.js has no way to change a field of type ' + Object.prototype.toString.call(v) + ': add one to bump()');
}
function same(a, b) {
  if (a instanceof Uint8Array && b instanceof Uint8Array) return a.length === b.length && a.every((x, i) => x === b[i]);
  return a === b;
}
const sorted = (o) => Object.keys(o).sort().join(',');

const L = SL.buildLevel(LEVELS[0]);
const problems = { cloneState: [], twin: [], key: [] };

// 1. cloneState(): every field copied, nothing shared.
{
  const S = SL.newState(L), stateFields = Object.keys(S).filter((f) => f !== 'P');
  for (const f of stateFields) S[f] = bump(S[f]);
  const playerFields = Object.keys(S.P[0]);
  for (const f of playerFields) S.P[0][f] = bump(S.P[0][f]);
  const C = SL.cloneState(S);
  if (sorted(C) !== sorted(S)) problems.cloneState.push('state fields differ: newState has ' + sorted(S) + ', cloneState returns ' + sorted(C));
  for (const f of stateFields) {
    const want = f in RESET_BY_CLONE ? RESET_BY_CLONE[f] : S[f];
    if (!same(C[f], want)) problems.cloneState.push('S.' + f + ' not copied');
  }
  if (C.used === S.used) problems.cloneState.push('S.used shared, not copied');
  if (C.P === S.P || C.P[0] === S.P[0]) problems.cloneState.push('S.P shared, not copied');
  if (sorted(C.P[0]) !== sorted(S.P[0])) problems.cloneState.push('player fields differ: newState has ' + sorted(S.P[0]) + ', cloneState returns ' + sorted(C.P[0]));
  for (const f of playerFields) if (!same(C.P[0][f], S.P[0][f])) problems.cloneState.push('P.' + f + ' not copied');
  console.log('cloneState: ' + (problems.cloneState.length ? 'FAIL ' + problems.cloneState.join('; ') : 'OK ' + stateFields.length + ' state fields, ' + playerFields.length + ' player fields'));
}

// 2. Twin spawn: the second player gets every field the first has. The run
// starts left of the level, where nothing can trigger, so S.pend set by hand
// survives to the end of the step.
{
  const S = SL.newState(L);
  S.pend = 1;
  SL.step(L, S, false);
  if (S.P.length !== 2) problems.twin.push('no twin spawned (P.length ' + S.P.length + ')');
  else if (sorted(S.P[1]) !== sorted(S.P[0])) problems.twin.push('twin fields ' + sorted(S.P[1]) + ' differ from player fields ' + sorted(S.P[0]));
  console.log('twin spawn: ' + (problems.twin.length ? 'FAIL ' + problems.twin.join('; ') : 'OK ' + Object.keys(S.P[0]).length + ' player fields'));
}

// 3. key(): changing any one field changes the key, bar NOT_KEYED.
{
  const S0 = SL.newState(L), k0 = key(S0);
  const stateFields = Object.keys(S0).filter((f) => f !== 'P');
  let keyed = 0;
  for (const f of stateFields) {
    const S = SL.cloneState(S0); S.ev = S0.ev; S.pend = S0.pend;
    S[f] = bump(S0[f]);
    const changes = key(S) !== k0;
    if (f in NOT_KEYED) { if (changes) problems.key.push('S.' + f + ' is keyed now: drop it from NOT_KEYED'); }
    else if (!changes) problems.key.push('S.' + f + ' does not change key(): add it to key() in solver.js, or to NOT_KEYED with its reason');
    else keyed++;
  }
  for (const f of Object.keys(NOT_KEYED)) if (!stateFields.includes(f)) problems.key.push('NOT_KEYED names S.' + f + ', which newState() no longer has');
  for (const f of Object.keys(S0.P[0])) {
    const S = SL.cloneState(S0);
    S.P[0][f] = bump(S0.P[0][f]);
    if (key(S) === k0) problems.key.push('P.' + f + ' does not change key(): add it to key() in solver.js');
    else keyed++;
  }
  console.log('key(): ' + (problems.key.length ? 'FAIL ' + problems.key.join('; ') : 'OK ' + keyed + ' fields keyed, ' + Object.keys(NOT_KEYED).length + ' left out by NOT_KEYED'));
}

const failed = Object.values(problems).reduce((n, p) => n + p.length, 0);
if (failed) { console.error(failed + ' problem(s) found'); process.exitCode = 1; }
