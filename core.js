/* ===== SHIFTLINE core: deterministic simulation, no DOM ===== */
var SL = (function () {
  'use strict';
  var DT = 1 / 240, CEIL = 10, GH = 10;
  var SPEEDS = [8.4, 10.4, 12.9, 15.6, 19.2];
  var CUBE = 0, SHIP = 1, BALL = 2, UFO = 3, WAVE = 4, ROBOT = 5, SPIDER = 6, SWING = 7, SPRING = 8, PARASOL = 9;
  var MODE_NAMES = ['Cube', 'Rocket', 'Wheel', 'Saucer', 'Wave', 'Mech', 'Crawler', 'Glider', 'Spring', 'Parasol'];
  var MODE_CH = { C: CUBE, H: SHIP, O: BALL, U: UFO, W: WAVE, M: ROBOT, X: SPIDER, G: SWING, L: SPRING, Q: PARASOL };
  var SPEED_CH = { '5': 0, '6': 1, '7': 2, '8': 3, '9': 4 };
  var ORB_CH = { y: 'yellow', p: 'pink', r: 'red', b: 'blue', g: 'green', k: 'black', d: 'dash' };
  var PAD_CH = { Y: ['yellow', 0], P: ['pink', 0], R: ['red', 0], B: ['blue', 0], '1': ['yellow', 1], '2': ['pink', 1], '3': ['red', 1], '4': ['blue', 1] };
  var PORTAL_CH = 'CHOUWMXGLQDF56789mnIiTtE';
  // A slope is half a block, cut corner to corner at 45 degrees. Its grid value says which half is solid: 2 (A) and
  // 3 (Z) stand on their bottom edge, A's cut climbing to the right and Z's dropping; 4 (a) and 5 (z) hang from
  // their top edge, a's cut dropping to the right and z's climbing. A block is 1.
  var SLOPE_CH = { A: 2, Z: 3, a: 4, z: 5 };
  var G_CUBE = 100, JV = 20.9;
  // The parasol's fastest fall with the button down, in blocks a second: a jump held all the way down is about twice
  // as long as the cube's.
  var FLOAT = 3.5;
  // A moving blade (J, j) slides up and down: MOVE_A blocks either side of its cell at a constant pace, MOVE_P ticks
  // the round trip. Where it is depends on the tick alone, so it adds no state.
  var MOVE_A = 2, MOVE_P = 480;

  function err(L, msg) { (L.errors = L.errors || []).push(msg); }
  function buildLevel(def) {
    var L = { name: def.name, def: def, objs: [], texts: [], hues: [], exits: [], nTrig: 0, coins: 0, slopes: 0 };
    var W = 0, cells = [];
    def.sections.forEach(function (sec, si) {
      var rows = sec.rows, w = sec.w || 0, ri, c;
      // hue is a number or a list: the section's own hue, then one for each colour trigger 'c', left to right.
      // A trigger is no object: it becomes an entry of L.hues, which only the renderer reads, so it cannot change a run.
      var hs = sec.hue == null ? [] : [].concat(sec.hue), hueCols = [], k;
      for (ri = 0; ri < rows.length; ri++) w = Math.max(w, rows[ri].length);
      if (hs.length) L.hues.push({ x: W, hue: hs[0] });
      if (sec.text) sec.text.forEach(function (t) { L.texts.push({ x: W + t[0], y: t[1], s: t[2] }); });
      for (ri = 0; ri < rows.length; ri++) {
        var y = rows.length - 1 - ri, row = rows[ri];
        for (c = 0; c < row.length; c++) { var ch = row[c]; if (ch === 'c') hueCols.push(c); else if (ch !== '.' && ch !== ' ') cells.push([W + c, y, ch]); }
      }
      hueCols.sort(function (a, b) { return a - b; });
      var want = Math.max(0, hs.length - 1);
      if (hueCols.length !== want) err(L, 'section ' + si + ' has ' + hueCols.length + ' colour triggers for ' + want + ' hues after its own');
      for (k = 0; k < hueCols.length && k + 1 < hs.length; k++) {
        if (k && hueCols[k] === hueCols[k - 1]) err(L, 'section ' + si + ' has two colour triggers at column ' + hueCols[k]);
        L.hues.push({ x: W + hueCols[k], hue: hs[k + 1] });
      }
      W += w;
    });
    L.W = W; L.endX = W + 6; L.grid = new Uint8Array(W * GH); L.col = [];
    for (var i = 0; i < W; i++) L.col.push([]);
    cells.forEach(function (c) { place(L, c[0], c[1], c[2]); });
    L.objs.forEach(function (o) {
      if (o.k === 'portal' && o.kind === 'E') {
        var best = null;
        L.exits.forEach(function (e) { if (!best || Math.abs(e.x - o.x) < Math.abs(best.x - o.x)) best = e; });
        o.ty = best ? best.y + 0.5 : o.y + 0.5; o.tx = best ? best.x : o.x;
      }
      if (o.x0 === undefined) return;
      for (var c = Math.max(0, Math.floor(o.x0)); c <= Math.min(W - 1, Math.floor(o.x1)); c++) L.col[c].push(o);
    });
    return L;
  }

  function place(L, x, y, ch) {
    var o;
    if (ch === '#') { if (y < GH) L.grid[x * GH + y] = 1; return; }
    if (SLOPE_CH[ch]) { if (y < GH) { L.grid[x * GH + y] = SLOPE_CH[ch]; L.slopes++; } return; }
    if (ch === '^') o = { k: 'spike', d: 1, x: x, y: y, x0: x + 0.36, x1: x + 0.64, y0: y, y1: y + 0.6 };
    else if (ch === 'v') o = { k: 'spike', d: -1, x: x, y: y, x0: x + 0.36, x1: x + 0.64, y0: y + 0.4, y1: y + 1 };
    else if (ch === ',') o = { k: 'spike', d: 1, small: 1, x: x, y: y, x0: x + 0.38, x1: x + 0.62, y0: y, y1: y + 0.3 };
    else if (ch === ';') o = { k: 'spike', d: -1, small: 1, x: x, y: y, x0: x + 0.38, x1: x + 0.62, y0: y + 0.7, y1: y + 1 };
    else if (ch === 'S' || ch === 's' || ch === 'J' || ch === 'j') {
      var r = ch === 'S' || ch === 'J' ? 1.3 : 0.65;
      o = { k: 'saw', cx: x + 0.5, cy: y + 0.5, r: r, hr: r * 0.8, x0: x + 0.5 - r, x1: x + 0.5 + r };
      if (ch === 'J' || ch === 'j') {
        o.mv = 1;
        if (o.cy - MOVE_A < 0 || o.cy + MOVE_A > CEIL) err(L, 'moving blade at ' + x + ',' + y + ' leaves the corridor: its row must be ' + MOVE_A + ' to ' + (CEIL - MOVE_A - 1));
      }
    } else if (ORB_CH[ch]) o = { k: 'orb', kind: ORB_CH[ch], cx: x + 0.5, cy: y + 0.5, id: L.nTrig++, x0: x - 0.1, x1: x + 1.1, y0: y - 0.1, y1: y + 1.1 };
    else if (PAD_CH[ch]) {
      var f = PAD_CH[ch][1];
      o = { k: 'pad', kind: PAD_CH[ch][0], flip: f, x: x, y: y, id: L.nTrig++, x0: x + 0.1, x1: x + 0.9, y0: f ? y + 0.7 : y, y1: f ? y + 1 : y + 0.3 };
    } else if (PORTAL_CH.indexOf(ch) >= 0) o = { k: 'portal', kind: ch, x: x, y: y, id: L.nTrig++, x0: x + 0.2, x1: x + 0.8, y0: ch === 'E' ? y - 1 : 0, y1: ch === 'E' ? y + 2 : CEIL };
    else if (ch === 'e') { L.exits.push({ x: x, y: y }); o = { k: 'exit', x: x, y: y }; }
    else if (ch === '$') o = { k: 'coin', cx: x + 0.5, cy: y + 0.5, id: L.nTrig++, idx: L.coins++, x0: x, x1: x + 1, y0: y, y1: y + 1 };
    else { err(L, 'unknown char ' + ch + ' at ' + x + ',' + y); return; }
    L.objs.push(o);
  }

  function newPlayer(mode) { return { y: 0.5, vy: 0, g: 1, mode: mode || 0, mini: false, ground: true, buf: false, rt: 0, dash: false }; }
  function newState(L) {
    return { tick: 0, x: -9, speed: L.def.speed0 == null ? 1 : L.def.speed0, mirror: false, hold: false, dead: false, done: false,
      coins: 0, used: new Uint8Array(L.nTrig), P: [newPlayer(L.def.mode0)], ev: null, cause: null, pad: 0, pend: 0 };
  }
  function cloneState(S) {
    return { tick: S.tick, x: S.x, speed: S.speed, mirror: S.mirror, hold: S.hold, dead: S.dead, done: S.done, coins: S.coins,
      used: S.used.slice(), P: S.P.map(function (p) { return { y: p.y, vy: p.vy, g: p.g, mode: p.mode, mini: p.mini, ground: p.ground, buf: p.buf, rt: p.rt, dash: p.dash }; }),
      ev: null, cause: S.cause, pad: S.pad, pend: 0 };
  }
  function ev(S, a, b, c, d) { if (S.ev) S.ev.push([a, b, c, d]); }
  function die(S, cause, pi) { S.dead = true; S.cause = cause; S.deadP = pi; ev(S, 'die', pi); }

  function jumpScale(p) {
    var s = 1;
    if (p.mode === SHIP || p.mode === UFO || p.mode === SWING) s = 0.62; else if (p.mode === BALL) s = 0.8;
    if (p.mini) s *= 0.8;
    return s;
  }
  function applyOrb(S, p, o) {
    var s = jumpScale(p); p.ground = false; p.rt = 0; p.dash = false;
    switch (o.kind) {
      case 'yellow': p.vy = p.g * JV * s; break;
      case 'pink': p.vy = p.g * JV * 0.72 * s; break;
      case 'red': p.vy = p.g * JV * 1.36 * s; break;
      case 'blue': p.g = -p.g; p.vy = -p.g * 7; break;
      case 'green': p.g = -p.g; p.vy = p.g * JV * 0.9 * s; break;
      case 'black': p.vy = -p.g * 24; break;
      case 'dash': p.dash = true; p.vy = 0; break;
    }
    ev(S, 'orb', o.cx, o.cy, o.kind);
  }
  function applyPad(S, p, o) {
    var s = jumpScale(p); p.ground = false; p.rt = 0;
    switch (o.kind) {
      case 'yellow': p.vy = p.g * 28 * s; break;
      case 'pink': p.vy = p.g * 17.5 * s; break;
      case 'red': p.vy = p.g * 34.5 * s; break;
      case 'blue': p.g = -p.g; p.vy = -p.g * 8; break;
    }
    ev(S, 'pad', o.x + 0.5, o.y + 0.5, o.kind);
  }
  function applyPortal(L, S, p, o) {
    var k = o.kind, i, q;
    if (MODE_CH[k] !== undefined) {
      for (i = 0; i < S.P.length; i++) {
        q = S.P[i];
        // The spring alone keeps a press the button has let go: it takes that press neither from the form before it,
        // whose button may have been a rocket's thrust, nor into the form after it.
        if (q.mode !== MODE_CH[k] && (!S.hold || MODE_CH[k] === SPRING)) q.buf = false;
        q.mode = MODE_CH[k]; q.rt = 0; q.dash = false;
        if (q.vy > 11) q.vy = 11; if (q.vy < -11) q.vy = -11;
      }
    } else if (k === 'D' || k === 'F') {
      var v = k === 'D' ? 1 : -1;
      for (i = 0; i < S.P.length; i++) { q = S.P[i]; var ng = i === 0 ? v : -v; if (q.g !== ng) { q.g = ng; q.vy *= 0.5; q.ground = false; } }
    } else if (SPEED_CH[k] !== undefined) S.speed = SPEED_CH[k];
    else if (k === 'm' || k === 'n') { for (i = 0; i < S.P.length; i++) S.P[i].mini = k === 'm'; }
    else if (k === 'I' || k === 'i') S.mirror = k === 'I';
    else if (k === 'T') S.pend = 1;
    else if (k === 't') S.pend = -1;
    else if (k === 'E') { ev(S, 'tp', S.x, p.y, o.ty); p.y = o.ty; }
    ev(S, 'portal', o.x + 0.5, o.y + 0.5, k);
  }
  function trigger(L, S, p, o) {
    var k = o.k;
    if (k === 'coin') { S.used[o.id] = 1; S.coins |= 1 << o.idx; ev(S, 'coin', o.cx, o.cy); }
    else if (k === 'orb') { if (!p.buf || !S.hold) return; S.used[o.id] = 1; p.buf = false; applyOrb(S, p, o); }
    else if (k === 'pad') { S.used[o.id] = 1; applyPad(S, p, o); }
    else if (k === 'portal') { S.used[o.id] = 1; applyPortal(L, S, p, o); }
  }
  function cell(L, c, r) { return c >= 0 && c < L.W && r >= 0 && r < GH ? L.grid[c * GH + r] : 0; }
  // Where the cut of slope t in cell (c, r) meets a body spanning x0 to x1: its highest point under the body for a
  // standing slope, its lowest point over the body for a hanging one.
  function slopeY(t, c, r, x0, x1) {
    var a = Math.max(x0, c) - c, b = Math.min(x1, c + 1) - c;
    return t === 2 ? r + b : t === 3 ? r + 1 - a : t === 4 ? r + 1 - b : r + a;
  }
  // How fast that point climbs as the body crosses the cell at vx: not at all while the body spans the cut's high end.
  function slopeV(t, c, x0, x1, vx) {
    return t === 2 ? (x1 < c + 1 ? vx : 0) : t === 3 ? (x0 > c ? -vx : 0) : t === 4 ? (x1 < c + 1 ? -vx : 0) : (x0 > c ? vx : 0);
  }
  // Does the box x0..x1, y0..y1 reach into the solid half of slope t in cell (c, r)?
  function inSlope(t, c, r, x0, x1, y0, y1) {
    if (x1 <= c || x0 >= c + 1 || y1 <= r || y0 >= r + 1) return false;
    var a = Math.max(x0, c) - c, b = Math.min(x1, c + 1) - c, lo = Math.max(y0, r) - r, hi = Math.min(y1, r + 1) - r;
    return t === 2 ? lo < b : t === 3 ? lo < 1 - a : t === 4 ? hi > 1 - b : hi > a;
  }

  function spiderTP(L, S, p, half) {
    // The far surface is the first face past the body's leading edge e: a block's, a slope's flat edge, or its cut.
    var x = S.x, cols = [Math.floor(x - 0.3), Math.floor(x + 0.3)], y0 = p.y, t, r, i, e, v, s;
    if (p.g === 1) {
      t = CEIL; e = p.y + half - 1e-6;
      for (i = 0; i < 2; i++) for (r = Math.floor(e); r < GH; r++) {
        v = cell(L, cols[i], r); if (!v) continue;
        s = v > 3 ? slopeY(v, cols[i], r, x - 0.3, x + 0.3) : r;
        if (s >= e) { t = Math.min(t, s); break; }
      }
      p.y = t - half;
    } else {
      t = 0; e = p.y - half + 1e-6;
      for (i = 0; i < 2; i++) for (r = Math.floor(e); r >= 0; r--) {
        v = cell(L, cols[i], r); if (!v) continue;
        s = v === 2 || v === 3 ? slopeY(v, cols[i], r, x - 0.3, x + 0.3) : r + 1;
        if (s <= e) { t = Math.max(t, s); break; }
      }
      p.y = t + half;
    }
    p.g = -p.g; p.vy = 0; p.ground = true;
    ev(S, 'tp', x, y0, p.y);
  }

  // The height of blade o's centre at tick t. A moving blade leaves its cell upward at tick 0, turns MOVE_A above it,
  // passes it again half a round trip in and turns MOVE_A below it. The hazard test and the renderer both read this,
  // so the picture and the collision agree.
  function sawY(o, t) {
    if (!o.mv) return o.cy;
    return o.cy + MOVE_A * (1 - Math.abs((t + MOVE_P / 4) % MOVE_P - MOVE_P / 2) / (MOVE_P / 4));
  }

  function hitsHazard(o, x, y, hh, t) {
    if (o.k === 'spike') return x + hh > o.x0 && x - hh < o.x1 && y + hh > o.y0 && y - hh < o.y1;
    var dx = Math.max(Math.abs(x - o.cx) - hh, 0), dy = Math.max(Math.abs(y - sawY(o, t)) - hh, 0);
    return dx * dx + dy * dy < o.hr * o.hr;
  }

  function stepPlayer(L, S, p, vx, pi) {
    var x = S.x, hold = S.hold, size = p.mini ? 0.6 : 1, half = size / 2;
    var c0 = Math.floor(x - half), c1 = Math.floor(x + half), c, i, list, o, g, r;
    // 1. triggers at current position
    for (c = c0; c <= c1; c++) {
      if (c < 0 || c >= L.W) continue; list = L.col[c];
      for (i = 0; i < list.length; i++) {
        o = list[i]; if (o.id === undefined || S.used[o.id]) continue;
        if (x + half <= o.x0 || x - half >= o.x1 || p.y + half <= o.y0 || p.y - half >= o.y1) continue;
        trigger(L, S, p, o);
      }
    }
    size = p.mini ? 0.6 : 1; half = size / 2; g = p.g;
    // 2. input actions
    if (p.dash && !hold) p.dash = false;
    // Feet on a climbing slope move at its pace, and a jump that leaves no faster is caught again the same tick, so
    // no jump is made: the body rides on to the top, where the slope throws it. On flat ground the pace is 0.
    var climb = p.ground ? p.vy * g : 0, jv, high;
    if (!p.dash) switch (p.mode) {
      case CUBE: jv = JV * (p.mini ? 0.8 : 1); if (p.ground && hold && jv - G_CUBE * DT > climb) { p.vy = g * jv; p.ground = false; p.buf = false; ev(S, 'jump', pi); } break;
      case ROBOT: jv = 12.4 * (p.mini ? 0.85 : 1); if (p.ground && hold && jv - G_CUBE * DT > climb) { p.vy = g * jv; p.rt = 0.2; p.ground = false; p.buf = false; ev(S, 'jump', pi); } break;
      // A wheel flipped on a climb leaves at the climb's pace: at its own 5 the slope would overtake and crush it.
      case BALL: if (p.ground && p.buf) { p.g = g = -g; p.vy = -g * Math.max(5, climb); p.ground = false; p.buf = false; ev(S, 'flip', pi); } break;
      case UFO: if (p.buf) { p.vy = g * (p.mini ? 10 : 12.5); p.buf = false; p.ground = false; ev(S, 'jump', pi); } break;
      case SPIDER: if (p.ground && p.buf) { spiderTP(L, S, p, half); g = p.g; p.buf = false; } break;
      case SWING: if (p.buf) { p.g = g = -g; p.vy *= 0.45; p.buf = false; ev(S, 'flip', pi); } break;
      // The spring never rests: it bounces the tick after it lands, the cube's jump if the button is down and half
      // that pace if not, which is half the time in the air and a quarter of the height. A high bounce can be
      // trimmed: let go while it still climbs faster than a low hop leaves and it drops to that pace, so a bounce is
      // anything from a low hop to a high one. p.rt marks a high bounce not yet trimmed; a ring, a pad and a form
      // gate clear it, so letting go trims none of theirs. A press made in the air is kept for the next landing, which
      // is a high bounce even if the button is up again by then, and one there is nothing left to trim.
      case SPRING:
        high = hold || p.buf; jv = JV * (high ? 1 : 0.5) * (p.mini ? 0.8 : 1);
        if (p.ground && jv - G_CUBE * DT > climb) { p.vy = g * jv; p.rt = hold ? 1 : 0; p.ground = false; p.buf = false; ev(S, 'jump', pi, high); }
        else if (p.rt > 0 && !hold) { if (p.vy * g > jv) p.vy = g * jv; p.rt = 0; }
        break;
      // The parasol jumps as the cube does, but only on a press made on the ground: in the air the button is its canopy.
      case PARASOL: jv = JV * (p.mini ? 0.8 : 1); if (p.ground && p.buf && jv - G_CUBE * DT > climb) { p.vy = g * jv; p.ground = false; p.buf = false; ev(S, 'jump', pi); } break;
    }
    // 3. integrate
    var fall;
    if (p.dash) p.vy = 0;
    else switch (p.mode) {
      case CUBE: case SPIDER: case SPRING: p.vy -= g * G_CUBE * DT; if (-p.vy * g > 28) p.vy = -g * 28; break;
      // With the button down in the air the parasol falls no faster than FLOAT, whatever threw it; its climb is the
      // cube's, and so is its fall with the button up. Opening the canopy spends the press, so it fires no ring after.
      case PARASOL:
        p.vy -= g * G_CUBE * DT; fall = hold && !p.ground ? FLOAT : 28;
        if (-p.vy * g > fall) { p.vy = -g * fall; if (fall === FLOAT) p.buf = false; }
        break;
      case ROBOT: if (p.rt > 0 && hold) p.rt -= DT; else { p.rt = 0; p.vy -= g * G_CUBE * DT; } if (-p.vy * g > 28) p.vy = -g * 28; break;
      case SHIP: p.vy += (hold ? g * 32 : -g * 28) * DT * (p.mini ? 1.25 : 1); if (p.vy > 12.5) p.vy = 12.5; if (p.vy < -12.5) p.vy = -12.5; break;
      case BALL: p.vy -= g * 60 * DT; if (-p.vy * g > 20) p.vy = -g * 20; break;
      case UFO: p.vy -= g * 50 * DT; if (-p.vy * g > 14) p.vy = -g * 14; break;
      case WAVE: p.vy = (hold ? g : -g) * vx * (p.mini ? 2 : 1); break;
      case SWING: p.vy -= g * 42 * DT; if (p.vy > 11) p.vy = 11; if (p.vy < -11) p.vy = -11; break;
    }
    p.y += p.vy * DT;
    // 4. collide
    var was = p.ground;
    p.ground = false;
    if (p.y - half < 0) { p.y = half; if (p.vy < 0) p.vy = 0; if (g === 1) p.ground = true; }
    if (p.y + half > CEIL) { p.y = CEIL - half; if (p.vy > 0) p.vy = 0; if (g === -1) p.ground = true; }
    var headOK = p.mode === SHIP || p.mode === UFO || p.mode === SWING;
    var cc0 = Math.floor(x - half + 1e-6), cc1 = Math.floor(x + half - 1e-6);
    var r0 = Math.floor(p.y - half + 1e-6), r1 = Math.floor(p.y + half - 1e-6);
    for (c = cc0; c <= cc1; c++) {
      if (c < 0 || c >= L.W) continue;
      for (r = r0; r <= r1; r++) {
        if (r < 0 || r >= GH || L.grid[c * GH + r] !== 1) continue;
        var top = r + 1, bot = r;
        if (p.y - half >= top - 1e-6 || p.y + half <= bot + 1e-6) continue;
        if (p.mode === WAVE) {
          var wh = size * 0.22 + S.pad;
          if (x + wh > c && x - wh < c + 1 && p.y + wh > bot && p.y - wh < top) return die(S, 'block', pi);
          continue;
        }
        var feetPen = g === 1 ? top - (p.y - half) : (p.y + half) - bot;
        var headPen = g === 1 ? (p.y + half) - bot : top - (p.y - half);
        var vrel = p.vy * g, tol = 0.34 * size + Math.abs(p.vy) * DT - S.pad;
        if (vrel <= 1e-6 && feetPen <= tol) { p.y = g === 1 ? top + half : bot - half; p.vy = 0; p.ground = true; continue; }
        if (headOK && vrel >= -1e-6 && headPen <= tol) { p.y = g === 1 ? bot - half : top + half; p.vy = 0; continue; }
        var ih = 0.15 * size + S.pad;
        if (x + ih > c && x - ih < c + 1 && p.y + ih > bot && p.y - ih < top) return die(S, 'block', pi);
      }
    }
    // A slope's cut carries the side of the body that meets it, the feet or a flying form's head, at the pace the cut
    // climbs or drops under the body, so a body run off the top of a climb keeps that pace and flies. Feet that were
    // grounded follow a cut dropping away from them. Then a body still in a slope's solid half crashes; the wave
    // crashes on touching one, as on a block.
    if (L.slopes) {
      var xa = x - half, xb = x + half, near = vx * DT + 1e-3, t, up, sy, sv, pen, sh, pass, hit = 0, fp = 0, fy = 0, fv = 0, hp = 0, hy = 0, hv = 0;
      for (pass = p.mode === WAVE ? 1 : 0; pass < 2; pass++) {
        sh = (p.mode === WAVE ? size * 0.22 : size * 0.15) + S.pad;
        r0 = Math.max(0, Math.floor(p.y - half + 1e-6) - 1); r1 = Math.min(GH - 1, Math.floor(p.y + half - 1e-6) + 1);
        for (c = Math.max(0, cc0); c <= cc1 && c < L.W; c++) for (r = r0; r <= r1; r++) {
          t = L.grid[c * GH + r]; if (t < 2) continue;
          if (pass) { if (inSlope(t, c, r, x - sh, x + sh, p.y - sh, p.y + sh)) return die(S, 'slope', pi); continue; }
          up = t < 4; sy = slopeY(t, c, r, xa, xb); sv = slopeV(t, c, xa, xb, vx);
          pen = up ? sy - (p.y - half) : p.y + half - sy; tol = 0.34 * size + Math.abs(p.vy - sv) * DT - S.pad;
          if (up === (g === 1)) {
            // Landing needs feet past the cut and closing on it. Following needs neither: in the tick a drop begins,
            // gravity can sink the feet a hair past a cut that is already falling away faster than they are.
            if (pen <= tol && (pen > 0 && (p.vy - sv) * g <= 1e-6 || was && p.vy * g <= 1e-6 && sv * g < 0 && pen >= -near)) {
              if (!(hit & 1) || pen > fp) { hit |= 1; fp = pen; fy = sy; fv = sv; }
            }
          } else if (headOK && pen > 0 && (sv - p.vy) * g <= 1e-6 && pen <= tol) {
            if (!(hit & 2) || pen > hp) { hit |= 2; hp = pen; hy = sy; hv = sv; }
          }
        }
        if (hit & 1) { p.y = fy + g * half; p.vy = fv; p.ground = true; }
        if (hit & 2) { p.y = hy - g * half; p.vy = hv; }
        if (hit) p.y = Math.max(half, Math.min(CEIL - half, p.y));
        hit = 0;
      }
    }
    // A landing spends a press the parasol made in the air, so a float held down to the ground lands and runs.
    if (p.mode === PARASOL && p.ground && !was) p.buf = false;
    // 5. hazards
    var hh = (p.mode === WAVE ? size * 0.22 : size * 0.4) + S.pad;
    for (c = c0; c <= c1; c++) {
      if (c < 0 || c >= L.W) continue; list = L.col[c];
      for (i = 0; i < list.length; i++) {
        o = list[i];
        if ((o.k === 'spike' || o.k === 'saw') && hitsHazard(o, x, p.y, hh, S.tick)) return die(S, o.k, pi);
      }
    }
  }

  function step(L, S, hold) {
    if (S.dead || S.done) return;
    var i;
    // Letting go drops a press not yet spent, but for the spring's, which waits for its landing.
    if (hold !== S.hold) { for (i = 0; i < S.P.length; i++) { if (hold || S.P[i].mode !== SPRING) S.P[i].buf = hold; } S.hold = hold; }
    S.tick++;
    var vx = SPEEDS[S.speed];
    S.x += vx * DT;
    for (i = 0; i < S.P.length; i++) { stepPlayer(L, S, S.P[i], vx, i); if (S.dead) return; }
    if (S.pend === 1 && S.P.length === 1) {
      var a = S.P[0];
      S.P.push({ y: CEIL - a.y, vy: -a.vy, g: -a.g, mode: a.mode, mini: a.mini, ground: a.ground, buf: a.buf, rt: a.rt, dash: a.dash });
    } else if (S.pend === -1 && S.P.length === 2) S.P.pop();
    S.pend = 0;
    if (S.x >= L.endX) { S.done = true; ev(S, 'done'); }
  }

  return { DT: DT, CEIL: CEIL, GH: GH, MOVE_A: MOVE_A, SPEEDS: SPEEDS, MODE_NAMES: MODE_NAMES, MODE_CH: MODE_CH, SPEED_CH: SPEED_CH,
    CUBE: CUBE, SHIP: SHIP, BALL: BALL, UFO: UFO, WAVE: WAVE, ROBOT: ROBOT, SPIDER: SPIDER, SWING: SWING, SPRING: SPRING, PARASOL: PARASOL,
    buildLevel: buildLevel, newState: newState, cloneState: cloneState, step: step, sawY: sawY };
})();
if (typeof module !== 'undefined') module.exports = SL; // @node-only
