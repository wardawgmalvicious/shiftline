/* ===== SHIFTLINE UI: rendering, audio, input, menus ===== */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var cv = $('cv'), ctx = cv.getContext('2d');
  var INK = '#120c2b', PAPER = '#fff1d6', CORAL = '#ff5a3c', SUN = '#ffc531', MINT = '#37d6a4';
  var ORBCOL = { yellow: '#ffc531', pink: '#ff7ac8', red: '#ff3b30', blue: '#3fa9ff', green: '#3ddc6e', black: '#120c2b', dash: '#b48bff' };
  var HINTS = ['TAP TO JUMP', 'HOLD TO CLIMB', 'TAP TO SWITCH SIDES', 'TAP TO HOP', 'HOLD UP, LET GO DOWN', 'HOLD FOR HEIGHT', 'TAP TO ZAP ACROSS', 'TAP TO FLIP GRAVITY', 'HOLD HIGH, LET GO EARLY TO CUT IT SHORT', 'TAP TO JUMP, HOLD TO FLOAT DOWN'];
  /* The difficulty scale, easiest first: a track's tag in levels.js names its step. God stays last, so a new step goes in below it. */
  var STEPS = ['Easy', 'Medium', 'Hard', 'Expert', 'Fierce', 'Brutal', 'Merciless', 'Epic', 'Mythic', 'God'];
  var SPEEDTXT = ['HALF SPEED', 'NORMAL SPEED', 'DOUBLE SPEED', 'TRIPLE SPEED', 'WARP SPEED'];
  var VW = 0, VH = 0, DPR = 1, U = 30, baseY = 0, anchor = 7, camX = 0;
  var LV = SL_LEVELS.map(SL.buildLevel);
  var DEMOS = SL_DEMOS.map(function (d) { var t = 0; return d.map(function (g) { t += g * 8; return t; }); });
  var KEY = 'shiftline.v1';
  var store = { best: [], coins: [], prac: [], muted: false, colour: 'Sun' };
  try { var raw = JSON.parse(localStorage.getItem(KEY) || 'null'); if (raw && raw.best) store = raw; } catch (e) {}
  /* One entry per track: a save made before a track was added is shorter, so fill it out with zeros. */
  ['best', 'coins', 'prac'].forEach(function (k) { var a = Array.isArray(store[k]) ? store[k] : (store[k] = []); while (a.length < LV.length) a.push(0); });
  /* The track last played, where the title's Play opens: a save from before it was kept opens on the first. */
  if (!LV[store.last]) store.last = 0;
  function save() { try { localStorage.setItem(KEY, JSON.stringify(store)); } catch (e) {} }
  /* The player's colours: a name, a body and an accent, which every form and the trail are drawn from.
     skin holds the pair in use, the player's then the twin's: the twin wears Mint, or Sun beside a Mint player. */
  var PAL_SUN = { name: 'Sun', body: SUN, accent: CORAL }, PAL_MINT = { name: 'Mint', body: MINT, accent: PAPER };
  var PALS = [PAL_SUN, { name: 'Coral', body: CORAL, accent: SUN }, PAL_MINT, { name: 'Sky', body: '#3fa9ff', accent: PAPER },
    { name: 'Violet', body: '#b48bff', accent: SUN }, { name: 'Pink', body: '#ff7ac8', accent: PAPER }];
  var skin = [PAL_SUN, PAL_MINT];

  var G = { mode: 'menu', paused: false, li: 0, L: LV[0], S: null, practice: false, attempts: 1, cps: [], hold: false,
    acc: 0, deadT: -1, doneT: -1, shown: false, di: 0, dhold: false, time: 0, hue: 222, mir: 1, shake: 0, lastCp: 0, respT: 0, quick: 0, runT: 0 };
  /* What only the picture needs of each player: its turn, its trail and the tick it last bounced as the Spring,
     from which the coil's squash is drawn for SQUASH ticks. hopT is the tick a bounce last sounded. */
  var SQUASH = 27, vis = [{ rot: 0, trail: [], hop: -SQUASH }, { rot: 0, trail: [], hop: -SQUASH }], hopT = -1;
  var parts = [], bolts = [], ptrs = {}, keys = {};
  var shapes = [];
  (function () { var s = 7; function rnd() { s = (s * 16807) % 2147483647; return s / 2147483647; }
    for (var i = 0; i < 16; i++) shapes.push({ x: rnd() * 70, y: 1 + rnd() * 8, r: 1.2 + rnd() * 2.6, k: i % 3, par: 0.12 + rnd() * 0.2, a: rnd() * 6 }); })();
  var dotPat = null;
  /* The device's reduced-motion setting, read each frame, so a change mid-run counts. With it on the canvas drops
     what only decorates: the shake, the particles, the backdrop's drift, the pulses, the mirror gate's sweep and the
     Spring's squash. The track's scroll, the player, the blades, the trails and the colours stay. The CSS has its own
     rule in shell.html. */
  var calm = window.matchMedia('(prefers-reduced-motion: reduce)');

  function hsl(h, s, l, a) { return 'hsla(' + (((h % 360) + 360) % 360).toFixed(0) + ',' + s + '%,' + l + '%,' + (a == null ? 1 : a) + ')'; }

  /* ---------- audio ---------- */
  var AC = null, master = null, sfxBus = null, noiseBuf = null, mus = null;
  var SCALE = [0, 2, 3, 5, 7, 8, 10];
  function audioInit() {
    if (AC) { if (AC.state === 'suspended' && !G.paused) AC.resume().catch(function () {}); return; }
    try {
      var C = window.AudioContext || window.webkitAudioContext; if (!C) return;
      AC = new C(); master = AC.createGain(); master.gain.value = store.muted ? 0 : 0.8;
      var comp = AC.createDynamicsCompressor(); master.connect(comp); comp.connect(AC.destination);
      sfxBus = AC.createGain(); sfxBus.gain.value = 0.5; sfxBus.connect(master);
      noiseBuf = AC.createBuffer(1, AC.sampleRate, AC.sampleRate);
      var d = noiseBuf.getChannelData(0); for (var i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    } catch (e) { AC = null; }
  }
  function midi(n) { return 440 * Math.pow(2, (n - 69) / 12); }
  function deg(root, d) { var n = ((d % 7) + 7) % 7; return root + SCALE[n] + 12 * Math.floor(d / 7); }
  function tone(t, f, dur, type, vol, out, f2) {
    var o = AC.createOscillator(), g = AC.createGain(); o.type = type; o.frequency.setValueAtTime(f, t);
    if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(out); o.start(t); o.stop(t + dur + 0.03);
  }
  function noise(t, dur, vol, type, freq, out) {
    var s = AC.createBufferSource(), f = AC.createBiquadFilter(), g = AC.createGain(); s.buffer = noiseBuf; f.type = type; f.frequency.value = freq;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(out); s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.02);
  }
  function startMusic(def) {
    stopMusic(); if (!AC) return;
    var bus = AC.createGain(); bus.gain.value = 0.5; bus.connect(master);
    var lp = AC.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2400; lp.connect(bus);
    var bl = AC.createBiquadFilter(); bl.type = 'lowpass'; bl.frequency.value = 520; bl.Q.value = 3; bl.connect(bus);
    mus = { def: def, bus: bus, lp: lp, bl: bl, t0: AC.currentTime + 0.06, step: 0, sd: 60 / def.bpm / 4 };
    mus.timer = setInterval(sched, 25); sched();
  }
  function stopMusic() {
    if (!mus) return; clearInterval(mus.timer); var b = mus.bus;
    try { b.gain.setTargetAtTime(0, AC.currentTime, 0.03); } catch (e) {}
    setTimeout(function () { try { b.disconnect(); } catch (e) {} }, 400); mus = null;
  }
  function sched() {
    if (!mus || !AC || AC.state !== 'running') return;
    while (mus.t0 + mus.step * mus.sd < AC.currentTime + 0.14) {
      var t = mus.t0 + mus.step * mus.sd; if (t > AC.currentTime - 0.03) playStep(mus, mus.step, Math.max(t, AC.currentTime)); mus.step++;
    }
  }
  var BASSP = [1, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 1, 0, 1, 0, 0], ARP = [0, 2, 4, 7, 4, 2, 4, 7, 0, 2, 4, 9, 7, 4, 2, 4], MEL = [4, 7, 5, 4, 2, 4, 0, 2];
  function playStep(m, i, t) {
    var d = m.def, bar = Math.floor(i / 16), s = i % 16, ch = d.prog[bar % d.prog.length], brk = bar % 16 === 15;
    if (s % 4 === 0 && (bar >= 1 || s === 0) && !brk) tone(t, 150, 0.2, 'sine', 0.9, m.bus, 42);
    if (bar >= 3 && (s === 4 || s === 12)) { noise(t, 0.13, 0.32, 'highpass', 1600, m.bus); tone(t, 190, 0.09, 'triangle', 0.25, m.bus, 120); }
    if (bar >= 2 && s % 2 === 1) noise(t, 0.035, 0.11, 'highpass', 7500, m.bus);
    if (brk && s >= 8) noise(t, 0.05, 0.05 + s * 0.012, 'highpass', 3000, m.bus);
    if (BASSP[s]) tone(t, midi(deg(d.root, ch)), m.sd * 1.7, 'sawtooth', 0.3, m.bl);
    if (bar >= 1 && (bar % 8 < 4 ? s % 2 === 0 : true)) tone(t, midi(deg(d.root + 24, ch + ARP[s])), m.sd * 0.95, d.lead, 0.055, m.lp);
    if (bar >= 4 && s % 4 === 2) tone(t, midi(deg(d.root + 36, ch + MEL[(bar * 4 + (s >> 2)) % 8])), m.sd * 3, 'triangle', 0.1, m.bus);
  }
  function sfx(k) {
    if (!AC || AC.state !== 'running' || G.mode === 'menu') return; var t = AC.currentTime;
    if (k === 'die') { noise(t, 0.35, 0.7, 'lowpass', 1800, sfxBus); tone(t, 320, 0.3, 'sawtooth', 0.35, sfxBus, 50); }
    else if (k === 'orb') tone(t, 880, 0.09, 'triangle', 0.4, sfxBus, 1400);
    else if (k === 'pad') tone(t, 420, 0.12, 'square', 0.18, sfxBus, 980);
    else if (k === 'portal') { noise(t, 0.22, 0.25, 'bandpass', 1400, sfxBus); tone(t, 220, 0.2, 'sine', 0.35, sfxBus, 700); }
    else if (k === 'coin') { tone(t, 1320, 0.08, 'square', 0.16, sfxBus); tone(t + 0.07, 1760, 0.14, 'square', 0.16, sfxBus); }
    else if (k === 'low') tone(t, 300, 0.05, 'triangle', 0.22, sfxBus, 220);
    else if (k === 'high') tone(t, 330, 0.13, 'triangle', 0.4, sfxBus, 760);
    else if (k === 'zap') tone(t, 1600, 0.07, 'sawtooth', 0.2, sfxBus, 300);
    else if (k === 'done') [0, 4, 7, 12].forEach(function (n, i) { tone(t + i * 0.09, midi(69 + n), 0.3, 'triangle', 0.35, sfxBus); });
  }
  function pulse() {
    if (mus && AC && AC.state === 'running') { var b = (AC.currentTime - mus.t0) / (mus.sd * 4); if (b < 0) return 0; return Math.pow(1 - (b % 1), 3); }
    var bb = G.time * G.L.def.bpm / 60; return Math.pow(1 - (bb % 1), 3) * 0.6;
  }
  function setMuted(m) { store.muted = m; save(); if (master) master.gain.value = m ? 0 : 0.8; var s = 'Sound: ' + (m ? 'off' : 'on'); $('bsound').textContent = s; $('psound').textContent = s; }

  /* ---------- flow ---------- */
  function show(id, on) { $(id).classList.toggle('hidden', !on); if (on && FIT.indexOf(id) >= 0) queueFit(); }
  /* The title, track, pause and finish screens never scroll: where the CSS still leaves one taller than the
     window, zoom its content down to the largest scale that fits, found by halving, down to half size. The
     guide scrolls. */
  var FIT = ['menu', 'tracks', 'pause', 'done'], fitQ = 0;
  function queueFit() { if (!fitQ) fitQ = requestAnimationFrame(function () { fitQ = 0; fit(); }); }
  function fit() {
    FIT.forEach(function (id) {
      var sc = $(id), w = sc.firstElementChild;
      if (sc.classList.contains('hidden')) return;
      var fits = function () { return sc.scrollHeight <= sc.clientHeight; };
      w.style.zoom = '';
      if (fits()) return;
      var lo = 0.5, hi = 1;
      for (var i = 0; i < 7; i++) { var m = (lo + hi) / 2; w.style.zoom = m; if (fits()) lo = m; else hi = m; }
      w.style.zoom = lo;
    });
  }
  function resetVis() { vis[0].trail.length = 0; vis[1].trail.length = 0; vis[0].rot = 0; vis[1].rot = 0; vis[0].hop = vis[1].hop = -SQUASH; hopT = -1; bolts.length = 0; }
  function spawn(fresh) {
    var cp = G.cps.length ? G.cps[G.cps.length - 1] : null;
    if (G.mode === 'play' && G.practice && cp && !fresh) {
      G.S = SL.cloneState(cp.S); G.runT = cp.runT;
      // A press the Spring had kept when the checkpoint dropped is not this attempt's.
      if (!G.hold) G.S.P.forEach(function (p) { p.buf = false; });
    }
    else { G.S = SL.newState(G.L); G.cps.length = 0; G.runT = 0; if (G.mode !== 'menu' && (fresh || !G.practice)) startMusic(G.L.def); }
    G.S.ev = []; G.acc = 0; G.deadT = -1; G.doneT = -1; G.shown = false; G.di = 0; G.dhold = false; G.lastCp = G.S.tick; G.respT = 0;
    resetVis(); hud();
  }
  /* Menu mode is two screens over a running demo, home being the one in use: the title, 'menu', whose demo
     goes on to the next track, and the track select, 'tracks', whose demo repeats the track in front, G.li. */
  var home = 'menu';
  function demoOver() { if (home === 'menu') { G.li = (G.li + 1) % LV.length; G.L = LV[G.li]; } spawn(true); }
  function begin(li, mode, practice) {
    G.li = li; G.L = LV[li]; G.mode = mode; G.practice = !!practice; G.attempts = 1; G.cps.length = 0; G.paused = false; G.hold = false; ptrs = {}; keys = {};
    if (mode === 'play' && store.last !== li) { store.last = li; save(); }
    show('menu', mode === 'menu' && home === 'menu'); show('tracks', mode === 'menu' && home === 'tracks'); show('hud', mode !== 'menu'); show('pause', false); show('done', false); show('guide', false);
    show('demorow', mode === 'demo'); show('pracrow', mode === 'play' && G.practice); show('bpause', mode === 'play');
    $('pprac').textContent = 'Practice mode: ' + (G.practice ? 'on' : 'off');
    if (mode === 'menu') { stopMusic(); buildCards(); }
    parts.length = 0; toastT = 0; $('toast').classList.remove('on'); lastPct = -1; spawn(true);
  }
  function toTracks(li) { home = 'tracks'; begin(li, 'menu', false); }
  function toMenu() { toTracks(G.li); }
  function toTitle() { home = 'menu'; show('tracks', false); show('menu', true); }
  function pause(on) {
    if (G.mode !== 'play' || (on && (G.S.done))) return;
    G.paused = on; show('pause', on); G.hold = false; ptrs = {}; keys = {};
    if (AC) { if (on) AC.suspend().catch(function () {}); else AC.resume().catch(function () {}); }
  }
  var toastT = 0;
  function toast(s) { if (G.mode === 'menu') return; var el = $('toast'); el.textContent = s; el.classList.add('on'); toastT = 1.5; }
  function hud() {
    $('att').textContent = (G.mode === 'demo' ? 'Demo' : (G.practice ? 'Practice ' : 'Attempt ') + G.attempts);
  }
  var lastPct = -1;
  function pct() { return Math.max(0, Math.min(100, Math.floor((G.S.x + 9) / (G.L.endX + 9) * 100))); }
  function dropCp() { if (G.S.dead || G.S.done) return; G.cps.push({ S: SL.cloneState(G.S), runT: G.runT }); if (G.cps.length > 60) G.cps.shift(); G.lastCp = G.S.tick; }

  function handleEvents() {
    var S = G.S, ev = S.ev, i, e, p;
    for (i = 0; i < ev.length; i++) {
      e = ev[i];
      switch (e[0]) {
        case 'jump':
          p = S.P[e[1]];
          // The Spring's beat, to press on: heard once when the twin bounces on the same tick.
          if (p && p.mode === SL.SPRING) { vis[e[1]].hop = S.tick; if (hopT !== S.tick) { hopT = S.tick; sfx(e[2] ? 'high' : 'low'); } }
          if (p) burst(S.x - 0.3, p.y - 0.5 * p.g, PAPER, 3, 3); break;
        case 'flip': p = S.P[e[1]]; if (p) burst(S.x, p.y, PAPER, 4, 4); break;
        case 'orb': burst(e[1], e[2], e[3] === 'black' ? PAPER : ORBCOL[e[3]], 10, 7); sfx('orb'); break;
        case 'pad': burst(e[1], e[2], ORBCOL[e[3]], 10, 7); sfx('pad'); break;
        case 'coin': burst(e[1], e[2], SUN, 14, 8); sfx('coin'); break;
        case 'tp': bolts.push({ x: e[1], y0: e[2], y1: e[3], t: 0.2 }); vis[0].trail.length = 0; vis[1].trail.length = 0; sfx('zap'); break;
        case 'portal':
          sfx('portal'); var k = e[3];
          if (SL.MODE_CH[k] !== undefined) { toast(SL.MODE_NAMES[SL.MODE_CH[k]].toUpperCase() + ': ' + HINTS[SL.MODE_CH[k]]); vis[0].trail.length = 0; vis[1].trail.length = 0; }
          else if (SL.SPEED_CH[k] !== undefined) toast(SPEEDTXT[SL.SPEED_CH[k]]);
          else toast({ D: 'GRAVITY NORMAL', F: 'GRAVITY FLIPPED', m: 'MINI', n: 'FULL SIZE', I: 'MIRROR', i: 'MIRROR OFF', T: 'TWIN', t: 'SOLO', E: 'WARP' }[k]);
          for (var q = 0; q < S.P.length; q++) burst(S.x, S.P[q].y, PAPER, 8, 6);
          break;
        case 'die':
          var j = S.P[e[1]] ? e[1] : 0; p = S.P[j]; burst(S.x, p.y, skin[j].body, 18, 12); burst(S.x, p.y, skin[j].accent, 14, 9); G.shake = 0.35; G.deadT = 0; sfx('die');
          if (G.mode === 'play') {
            if (!G.practice) { stopMusic(); var pc = pct(); if (pc > store.best[G.li]) { store.best[G.li] = pc; save(); } }
            else { if (G.respT < 0.6 && G.cps.length) { if (++G.quick >= 2) { G.cps.pop(); G.quick = 0; toast('BAD CHECKPOINT REMOVED'); } } else G.quick = 0; }
          }
          break;
        case 'done':
          G.doneT = 0; sfx('done');
          for (var c = 0; c < 5; c++) burst(S.x + 1 + c, 2 + c * 1.5, [SUN, CORAL, MINT, PAPER][c % 4], 12, 10);
          if (G.mode === 'play') {
            if (G.practice) store.prac[G.li] = 1; else { store.best[G.li] = 100; store.coins[G.li] |= S.coins; }
            save();
          }
          break;
      }
    }
    ev.length = 0;
  }
  function burst(x, y, col, n, sp) {
    if (parts.length > 260) return;
    for (var i = 0; i < n; i++) { var a = Math.random() * 6.283, v = sp * (0.3 + Math.random() * 0.7); parts.push({ x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, l: 0.35 + Math.random() * 0.35, m: 0.7, c: col, s: 0.1 + Math.random() * 0.14 }); }
  }
  function showDone() {
    G.shown = true; var S = G.S, n = 0, i;
    for (i = 0; i < 3; i++) if (S.coins & (1 << i)) n++;
    $('dtitle').textContent = G.practice ? 'PRACTICE CLEAR' : 'TRACK CLEAR';
    $('dsub').textContent = G.practice ? 'Checkpoints carried you through. Now try it in one run.' : G.L.name + ' is done' + (n === 3 ? ', with every coin.' : '.');
    $('datt').textContent = G.attempts; $('dcoin').textContent = n + '/' + G.L.coins; $('dtime').textContent = G.runT.toFixed(1) + 's';
    show('dnext', G.li < LV.length - 1); show('done', true); stopMusic();
  }

  function update(dt) {
    G.time += dt;
    if (toastT > 0) { toastT -= dt; if (toastT <= 0) $('toast').classList.remove('on'); }
    if (G.paused) return;
    var L = G.L, S = G.S, n = 0, hold, tg;
    if (S.dead) {
      G.deadT += dt;
      if (G.deadT > 0.8) { if (G.mode === 'menu') demoOver(); else { G.attempts++; spawn(false); } }
    } else if (S.done) {
      G.doneT += dt;
      if (G.mode === 'menu' && G.doneT > 1) demoOver();
      else if (G.mode === 'demo' && G.doneT > 1.4) toMenu();
      else if (G.mode === 'play' && G.doneT > 0.9 && !G.shown) showDone();
    } else {
      G.acc += dt; G.respT += dt; G.runT += dt;
      while (G.acc >= SL.DT && n < 24) {
        G.acc -= SL.DT; n++;
        if (G.mode === 'play') hold = G.hold;
        else { tg = DEMOS[G.li]; while (G.di < tg.length && tg[G.di] <= S.tick) { G.dhold = !G.dhold; G.di++; } hold = G.dhold; }
        SL.step(L, S, hold);
        if (S.ev.length) handleEvents();
        if (S.dead || S.done) break;
      }
      if (n >= 24) G.acc = 0;
      if (G.mode === 'play' && G.practice && !S.dead && !S.done && S.tick - G.lastCp > 600) {
        var p0 = S.P[0], fly = p0.mode === SL.SHIP || p0.mode === SL.UFO || p0.mode === SL.WAVE || p0.mode === SL.SWING;
        if (S.tick - G.lastCp > 1100 || p0.ground || (fly && p0.y > 2.5 && p0.y < 7.5)) dropCp();
      }
    }
    // visuals
    var vx = SL.SPEEDS[S.speed], i, p, v, tgt;
    for (i = 0; i < S.P.length; i++) {
      p = S.P[i]; v = vis[i];
      if (S.dead) break;
      switch (p.mode) {
        case SL.CUBE: if (p.ground && !p.dash) { tgt = Math.round(v.rot / 1.5708) * 1.5708; v.rot += (tgt - v.rot) * Math.min(1, dt * 24); } else v.rot += p.g * 7.4 * dt; break;
        case SL.BALL: v.rot += p.g * vx * 2 * dt; break;
        case SL.WAVE: v.rot = -Math.atan2(p.vy, vx); break;
        case SL.SHIP: case SL.UFO: case SL.SWING: tgt = -Math.atan2(p.vy, vx) * (p.mode === SL.UFO ? 0.3 : 0.75); v.rot += (tgt - v.rot) * Math.min(1, dt * 16); break;
        default: v.rot = 0;
      }
      if (p.mode === SL.WAVE || p.dash) { v.trail.push(S.x, p.y); if (v.trail.length > 400) v.trail.splice(0, 2); }
      else if (v.trail.length) v.trail.splice(0, Math.min(v.trail.length, 8));
      if (p.mode === SL.SHIP && S.hold && Math.random() < 0.5) parts.push({ x: S.x - 0.6, y: p.y, vx: -4 - Math.random() * 3, vy: (Math.random() - 0.5) * 2, l: 0.3, m: 0.3, c: skin[i].accent, s: 0.12 });
    }
    for (i = parts.length - 1; i >= 0; i--) { p = parts[i]; p.l -= dt; if (p.l <= 0) { parts.splice(i, 1); continue; } p.x += p.vx * dt; p.y += p.vy * dt; p.vy -= 14 * dt; }
    for (i = bolts.length - 1; i >= 0; i--) { bolts[i].t -= dt; if (bolts[i].t <= 0) bolts.splice(i, 1); }
    if (G.shake > 0) G.shake -= dt;
    // hue + mirror easing
    var hs = L.hues, th = hs.length ? hs[0].hue : 222;
    for (i = 0; i < hs.length; i++) if (hs[i].x <= S.x + 2) th = hs[i].hue;
    var dh = ((th - G.hue + 540) % 360) - 180; G.hue += dh * Math.min(1, dt * 3);
    var mt = S.mirror ? -1 : 1; G.mir += (mt - G.mir) * (calm.matches ? 1 : Math.min(1, dt * 9)); if (Math.abs(mt - G.mir) < 0.01) G.mir = mt;
    if (G.mode !== 'menu') { var pc = pct(); if (pc !== lastPct) { lastPct = pc; $('barfill').style.width = pc + '%'; $('pct').textContent = pc + '%'; } }
  }

  /* ---------- drawing ---------- */
  function X(wx) { return (wx - camX) * U; }
  function Y(wy) { return baseY - wy * U; }
  function rr(c, x, y, w, h, r) {
    c.beginPath(); c.moveTo(x + r, y); c.lineTo(x + w - r, y); c.quadraticCurveTo(x + w, y, x + w, y + r); c.lineTo(x + w, y + h - r);
    c.quadraticCurveTo(x + w, y + h, x + w - r, y + h); c.lineTo(x + r, y + h); c.quadraticCurveTo(x, y + h, x, y + h - r); c.lineTo(x, y + r); c.quadraticCurveTo(x, y, x + r, y); c.closePath();
  }
  function drawForm(c, mode, s, A, B, t, hold, ground) {
    var lw = Math.max(1.5, s * 0.075), i, a; c.lineWidth = lw; c.strokeStyle = INK; c.lineJoin = 'round'; c.lineCap = 'round';
    switch (mode) {
      case 0:
        rr(c, -s / 2, -s / 2, s, s, s * 0.14); c.fillStyle = A; c.fill(); c.stroke();
        c.beginPath(); c.moveTo(0, -s * 0.28); c.lineTo(s * 0.28, 0); c.lineTo(0, s * 0.28); c.lineTo(-s * 0.28, 0); c.closePath(); c.fillStyle = B; c.fill(); c.stroke();
        c.fillStyle = INK; c.fillRect(-s * 0.06, -s * 0.06, s * 0.12, s * 0.12); break;
      case 1:
        if (hold) { c.beginPath(); c.moveTo(-s * 0.4, -s * 0.16); c.lineTo(-s * (0.72 + 0.14 * Math.sin(t * 40)), 0); c.lineTo(-s * 0.4, s * 0.16); c.closePath(); c.fillStyle = B; c.fill(); c.stroke(); }
        c.beginPath(); c.moveTo(s * 0.6, 0); c.lineTo(-s * 0.08, -s * 0.36); c.lineTo(-s * 0.5, -s * 0.36); c.lineTo(-s * 0.34, 0); c.lineTo(-s * 0.5, s * 0.36); c.lineTo(-s * 0.08, s * 0.36); c.closePath(); c.fillStyle = A; c.fill(); c.stroke();
        c.beginPath(); c.arc(s * 0.1, 0, s * 0.13, 0, 7); c.fillStyle = B; c.fill(); c.stroke(); break;
      case 2:
        c.beginPath(); c.arc(0, 0, s * 0.5, 0, 7); c.fillStyle = A; c.fill(); c.stroke();
        c.beginPath(); for (i = 0; i < 3; i++) { a = i * 2.0944; c.moveTo(0, 0); c.lineTo(Math.cos(a) * s * 0.5, Math.sin(a) * s * 0.5); } c.stroke();
        c.beginPath(); c.arc(0, 0, s * 0.2, 0, 7); c.fillStyle = B; c.fill(); c.stroke(); break;
      case 3:
        c.beginPath(); c.arc(0, -s * 0.02, s * 0.3, Math.PI, 0); c.closePath(); c.fillStyle = B; c.fill(); c.stroke();
        c.beginPath(); c.ellipse(0, s * 0.12, s * 0.56, s * 0.2, 0, 0, 7); c.fillStyle = A; c.fill(); c.stroke();
        c.fillStyle = INK; for (i = -1; i <= 1; i++) c.fillRect(i * s * 0.27 - s * 0.04, s * 0.09, s * 0.08, s * 0.08); break;
      case 4:
        c.beginPath(); c.moveTo(s * 0.5, 0); c.lineTo(-s * 0.45, -s * 0.42); c.lineTo(-s * 0.2, 0); c.lineTo(-s * 0.45, s * 0.42); c.closePath(); c.fillStyle = A; c.fill(); c.stroke();
        c.beginPath(); c.moveTo(s * 0.22, 0); c.lineTo(-s * 0.1, -s * 0.14); c.lineTo(-s * 0.1, s * 0.14); c.closePath(); c.fillStyle = B; c.fill(); break;
      case 5:
        a = ground ? Math.sin(t * 24) * s * 0.12 : 0;
        c.lineWidth = lw * 1.9; c.beginPath(); c.moveTo(-s * 0.18, s * 0.1); c.lineTo(-s * 0.2 + a, s * 0.46); c.moveTo(s * 0.18, s * 0.1); c.lineTo(s * 0.2 - a, s * 0.46); c.stroke(); c.lineWidth = lw;
        rr(c, -s * 0.38, -s * 0.5, s * 0.76, s * 0.64, s * 0.1); c.fillStyle = A; c.fill(); c.stroke();
        c.fillStyle = B; c.fillRect(-s * 0.04, -s * 0.34, s * 0.36, s * 0.17); c.strokeRect(-s * 0.04, -s * 0.34, s * 0.36, s * 0.17); break;
      case 6:
        a = ground ? Math.sin(t * 30) * s * 0.05 : 0;
        c.lineWidth = lw * 1.5; c.beginPath();
        for (i = -1; i <= 1; i += 2) { c.moveTo(i * s * 0.14, s * 0.02); c.lineTo(i * s * 0.34, -s * 0.24); c.lineTo(i * s * 0.44 + a * i, s * 0.47); c.moveTo(i * s * 0.1, s * 0.1); c.lineTo(i * s * 0.2, -s * 0.06); c.lineTo(i * s * 0.26 - a * i, s * 0.47); }
        c.stroke(); c.lineWidth = lw;
        c.beginPath(); c.ellipse(0, s * 0.08, s * 0.3, s * 0.23, 0, 0, 7); c.fillStyle = A; c.fill(); c.stroke();
        c.beginPath(); c.arc(s * 0.12, s * 0.04, s * 0.09, 0, 7); c.fillStyle = B; c.fill(); c.stroke(); break;
      case 7:
        c.beginPath(); c.moveTo(-s * 0.08, -s * 0.1); c.lineTo(-s * 0.56, -s * 0.5); c.lineTo(-s * 0.3, 0); c.lineTo(-s * 0.56, s * 0.5); c.lineTo(-s * 0.08, s * 0.1); c.closePath(); c.fillStyle = B; c.fill(); c.stroke();
        c.beginPath(); c.moveTo(s * 0.52, 0); c.lineTo(0, -s * 0.36); c.lineTo(-s * 0.3, 0); c.lineTo(0, s * 0.36); c.closePath(); c.fillStyle = A; c.fill(); c.stroke();
        c.fillStyle = INK; c.beginPath(); c.arc(s * 0.08, 0, s * 0.07, 0, 7); c.fill(); break;
      case 8:
        // A head on a coil. One arrow on the head for a low hop, two while the button is down or a tap is kept: the
        // next bounce is high.
        c.lineWidth = lw * 1.5; c.beginPath(); c.moveTo(-s * 0.26, s * 0.08); c.lineTo(s * 0.26, s * 0.2); c.lineTo(-s * 0.26, s * 0.32); c.lineTo(s * 0.26, s * 0.44);
        c.moveTo(-s * 0.36, s * 0.47); c.lineTo(s * 0.36, s * 0.47); c.stroke(); c.lineWidth = lw;
        rr(c, -s * 0.42, -s * 0.5, s * 0.84, s * 0.58, s * 0.12); c.fillStyle = A; c.fill(); c.stroke();
        c.fillStyle = B;
        for (i = 0; i < (hold ? 2 : 1); i++) { a = -s * (0.08 + 0.18 * i); c.beginPath(); c.moveTo(-s * 0.2, a); c.lineTo(0, a - s * 0.18); c.lineTo(s * 0.2, a); c.closePath(); c.fill(); c.stroke(); }
        break;
      case 9:
        // A body under a parasol on a shaft. The canopy is open while the button is down in the air, which is when
        // it slows the fall, and furled the rest of the time.
        c.beginPath(); c.moveTo(0, -s * 0.2); c.lineTo(0, 0); c.stroke();
        c.beginPath();
        if (hold && !ground) {
          c.ellipse(0, -s * 0.2, s * 0.56, s * 0.32, 0, Math.PI, 0);
          for (i = 2; i >= 0; i--) { a = s * (i * 1.12 / 3 - 0.56); c.quadraticCurveTo(a + s * 0.56 / 3, -s * 0.31, a, -s * 0.2); }
        } else { c.moveTo(0, -s * 0.52); c.lineTo(s * 0.12, -s * 0.1); c.lineTo(-s * 0.12, -s * 0.1); }
        c.closePath(); c.fillStyle = B; c.fill(); c.stroke();
        rr(c, -s * 0.32, -s * 0.02, s * 0.64, s * 0.52, s * 0.1); c.fillStyle = A; c.fill(); c.stroke();
        c.fillStyle = INK; c.fillRect(s * 0.06, s * 0.14, s * 0.12, s * 0.12);
        break;
    }
  }
  function spikePath(c, x, y, u, d, small) {
    var h = small ? 0.46 : 0.94;
    if (d === 1) { c.moveTo(x + 0.06 * u, y); c.lineTo(x + 0.5 * u, y - h * u); c.lineTo(x + 0.94 * u, y); }
    else { c.moveTo(x + 0.06 * u, y - u); c.lineTo(x + 0.5 * u, y - u + h * u); c.lineTo(x + 0.94 * u, y - u); }
    c.closePath();
  }
  /* A slope's solid half, the cell's top-left corner at (x, y): grid values 2 to 5, as core.js gives them.
     e widens it past its two square edges, never past its cut. Each is wound the way rect() winds, clockwise:
     in one path, two shapes wound opposite ways leave their overlap unfilled, a hairline at every block beside a slope. */
  function slopePath(c, t, x, y, u, e) {
    var right = t === 2 || t === 4, low = t < 4, kx = right ? x + u : x, ky = low ? y + u : y, sx = right ? e : -e, sy = low ? e : -e;
    var px = right ? x : x + u, qy = low ? y : y + u;
    if (right === low) { c.moveTo(kx, qy); c.lineTo(kx + sx, qy); c.lineTo(kx + sx, ky + sy); c.lineTo(px, ky + sy); c.lineTo(px, ky); }
    else { c.moveTo(px, ky); c.lineTo(px, ky + sy); c.lineTo(kx + sx, ky + sy); c.lineTo(kx + sx, qy); c.lineTo(kx, qy); }
    c.closePath();
  }
  /* The cell edges each grid value fills whole: 1 left, 2 right, 4 bottom, 8 top. An edge is outlined only where
     the cell beyond it leaves it bare. */
  var FACE = [0, 15, 6, 5, 10, 9];
  function face(L, c, r, bit) { return c >= 0 && c < L.W && r >= 0 && r < 10 && (FACE[L.grid[c * 10 + r]] & bit) > 0; }
  function drawSaw(c, x, y, r, rot) {
    var n = r > 30 ? 12 : 9, i, a; if (r < 14) n = 8;
    c.beginPath();
    for (i = 0; i < n * 2; i++) { a = rot + i * Math.PI / n; var rad = i % 2 ? r * 0.76 : r; if (i) c.lineTo(x + Math.cos(a) * rad, y + Math.sin(a) * rad); else c.moveTo(x + Math.cos(a) * rad, y + Math.sin(a) * rad); }
    c.closePath(); c.fillStyle = PAPER; c.fill(); c.strokeStyle = INK; c.lineWidth = Math.max(1.5, r * 0.09); c.stroke();
    c.beginPath(); c.arc(x, y, r * 0.42, 0, 7); c.fillStyle = INK; c.fill();
    c.beginPath(); c.arc(x, y, r * 0.16, 0, 7); c.fillStyle = CORAL; c.fill();
  }
  // The rail a moving blade slides on, from y0 to y1: it shows the player how far the blade travels.
  function drawRail(c, x, y0, y1, u) {
    c.lineCap = 'round'; c.beginPath(); c.moveTo(x, y0); c.lineTo(x, y1);
    c.strokeStyle = INK; c.lineWidth = Math.max(3, u * 0.26); c.stroke();
    c.strokeStyle = PAPER; c.lineWidth = Math.max(1, u * 0.07); c.setLineDash([u * 0.16, u * 0.24]); c.stroke();
    c.setLineDash([]); c.lineCap = 'butt';
  }
  function drawOrb(c, x, y, u, kind, t, used) {
    var col = ORBCOL[kind], pu = 0.5 + 0.06 * Math.sin(t * 7);
    c.globalAlpha = used ? 0.3 : 1; c.lineWidth = Math.max(1.5, u * 0.07);
    c.beginPath(); c.arc(x, y, u * pu, 0, 7); c.strokeStyle = kind === 'black' ? PAPER : col; c.stroke();
    c.beginPath(); c.arc(x, y, u * 0.33, 0, 7); c.fillStyle = col; c.fill(); c.strokeStyle = kind === 'black' ? PAPER : INK; c.stroke();
    c.strokeStyle = kind === 'black' ? PAPER : INK; c.beginPath();
    if (kind === 'blue' || kind === 'green') { c.moveTo(x, y - u * 0.17); c.lineTo(x, y + u * 0.17); c.moveTo(x - u * 0.1, y - u * 0.07); c.lineTo(x, y - u * 0.18); c.lineTo(x + u * 0.1, y - u * 0.07); c.moveTo(x - u * 0.1, y + u * 0.07); c.lineTo(x, y + u * 0.18); c.lineTo(x + u * 0.1, y + u * 0.07); }
    else if (kind === 'black') { c.moveTo(x - u * 0.12, y - u * 0.04); c.lineTo(x, y + u * 0.12); c.lineTo(x + u * 0.12, y - u * 0.04); }
    else if (kind === 'dash') { c.moveTo(x - u * 0.12, y - u * 0.12); c.lineTo(x, y); c.lineTo(x - u * 0.12, y + u * 0.12); c.moveTo(x + u * 0.02, y - u * 0.12); c.lineTo(x + u * 0.14, y); c.lineTo(x + u * 0.02, y + u * 0.12); }
    c.stroke(); c.globalAlpha = 1;
  }
  function drawPad(c, x, y, u, kind, flip, used) {
    // x,y = screen of cell's bottom-left corner
    c.save(); c.translate(x + u / 2, flip ? y - u : y); if (flip) c.scale(1, -1);
    c.globalAlpha = used ? 0.45 : 1;
    c.beginPath(); c.moveTo(-u * 0.42, 0); c.lineTo(-u * 0.3, -u * 0.22); c.lineTo(u * 0.3, -u * 0.22); c.lineTo(u * 0.42, 0); c.closePath();
    c.fillStyle = ORBCOL[kind]; c.fill(); c.strokeStyle = INK; c.lineWidth = Math.max(1.5, u * 0.07); c.stroke();
    c.beginPath(); c.moveTo(-u * 0.14, -u * 0.34); c.lineTo(0, -u * 0.48); c.lineTo(u * 0.14, -u * 0.34); c.strokeStyle = ORBCOL[kind]; c.stroke();
    c.restore();
  }
  function portalColor(k) {
    if (SL.MODE_CH[k] !== undefined) return SUN; if (SL.SPEED_CH[k] !== undefined) return CORAL;
    return { D: MINT, F: '#3fa9ff', m: '#ff7ac8', n: '#ff7ac8', I: '#6fe3ff', i: '#6fe3ff', T: '#ff9d3c', t: '#ff9d3c', E: '#b48bff' }[k];
  }
  function drawBadge(c, k, x, y, u, t) {
    var s = u * 1.2, i, n; rr(c, x - s / 2, y - s / 2, s, s, s * 0.18); c.fillStyle = portalColor(k); c.fill(); c.strokeStyle = INK; c.lineWidth = Math.max(1.5, u * 0.08); c.stroke();
    c.save(); c.translate(x, y); c.strokeStyle = INK; c.fillStyle = INK; c.lineWidth = Math.max(1.5, u * 0.09); c.lineJoin = 'round'; c.lineCap = 'round';
    if (SL.MODE_CH[k] !== undefined) drawForm(c, SL.MODE_CH[k], u * 0.78, PAPER, CORAL, t, k === 'Q', false);  // the parasol's badge shows it open
    else if (SL.SPEED_CH[k] !== undefined) {
      n = SL.SPEED_CH[k]; c.beginPath();
      if (n === 0) { c.moveTo(u * 0.12, -u * 0.26); c.lineTo(-u * 0.14, 0); c.lineTo(u * 0.12, u * 0.26); }
      else for (i = 0; i < n; i++) { var ox = (i - (n - 1) / 2) * u * 0.24; c.moveTo(ox - u * 0.1, -u * 0.26); c.lineTo(ox + u * 0.12, 0); c.lineTo(ox - u * 0.1, u * 0.26); }
      c.stroke();
    } else if (k === 'D' || k === 'F') {
      var d = k === 'D' ? 1 : -1; c.beginPath(); c.moveTo(0, -u * 0.3 * d); c.lineTo(0, u * 0.3 * d); c.moveTo(-u * 0.2, u * 0.08 * d); c.lineTo(0, u * 0.32 * d); c.lineTo(u * 0.2, u * 0.08 * d); c.stroke();
    } else if (k === 'm' || k === 'n') { var q = k === 'm' ? 0.26 : 0.6; c.strokeRect(-u * q / 2, -u * q / 2, u * q, u * q); if (k === 'm') { c.setLineDash([u * 0.08, u * 0.1]); c.strokeRect(-u * 0.32, -u * 0.32, u * 0.64, u * 0.64); c.setLineDash([]); } }
    else if (k === 'I' || k === 'i') { c.beginPath(); c.moveTo(-u * 0.08, -u * 0.26); c.lineTo(-u * 0.34, 0); c.lineTo(-u * 0.08, u * 0.26); c.closePath(); c.moveTo(u * 0.08, -u * 0.26); c.lineTo(u * 0.34, 0); c.lineTo(u * 0.08, u * 0.26); c.closePath(); if (k === 'I') c.fill(); c.stroke(); }
    else if (k === 'T' || k === 't') { c.fillRect(-u * 0.14, -u * 0.36, u * 0.28, u * 0.28); if (k === 'T') c.fillRect(-u * 0.14, u * 0.08, u * 0.28, u * 0.28); else c.strokeRect(-u * 0.14, u * 0.08, u * 0.28, u * 0.28); }
    c.restore();
  }
  function drawWarp(c, x, y, u, t, exit) {
    c.lineWidth = Math.max(2, u * 0.14); c.strokeStyle = '#b48bff'; if (exit) c.setLineDash([u * 0.3, u * 0.2]);
    c.beginPath(); c.ellipse(x, y, u * 0.42, u * 1.45, 0, 0, 7); c.stroke(); c.setLineDash([]);
    c.lineWidth = Math.max(1, u * 0.05); c.strokeStyle = PAPER; c.beginPath(); c.ellipse(x, y, u * 0.2, u * (0.9 + 0.2 * Math.sin(t * 6)), 0, 0, 7); c.stroke();
  }
  /* A spinning coin. One the save already holds is its outline alone, gold edged in ink, with nothing inside. */
  function drawCoin(c, x, y, u, t, kept) {
    var w = Math.abs(Math.cos(t * 3)) * 0.34 + 0.08;
    c.beginPath(); c.ellipse(x, y, u * w, u * 0.38, 0, 0, 7);
    if (kept) {
      c.strokeStyle = INK; c.lineWidth = Math.max(3, u * 0.17); c.stroke();
      c.strokeStyle = SUN; c.lineWidth = Math.max(1.5, u * 0.08); c.stroke();
      return;
    }
    c.fillStyle = SUN; c.fill(); c.strokeStyle = INK; c.lineWidth = Math.max(1.5, u * 0.07); c.stroke();
    c.beginPath(); c.ellipse(x, y, u * w * 0.45, u * 0.18, 0, 0, 7); c.stroke();
  }

  function render() {
    var L = G.L, S = G.S, t = G.time, h = G.hue, still = calm.matches, pu = still ? 0 : pulse(), i, c, r, o;
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    camX = S.x - anchor;
    var VB = VW / U, yTop = Y(10), bgX = still ? 0 : camX, bgT = still ? 0 : t;  // where the backdrop is, and the clock it and the pulses run on
    var g = ctx.createLinearGradient(0, yTop, 0, baseY); g.addColorStop(0, hsl(h, 62, 36)); g.addColorStop(1, hsl(h + 30, 66, 23));
    ctx.fillStyle = g; ctx.fillRect(0, 0, VW, VH);
    ctx.save();
    if (G.shake > 0 && !still) ctx.translate((Math.random() - 0.5) * G.shake * 24, (Math.random() - 0.5) * G.shake * 24);
    if (G.mir !== 1) { ctx.translate(VW / 2, 0); ctx.scale(G.mir === 0 ? 0.001 : G.mir, 1); ctx.translate(-VW / 2, 0); }
    // parallax shapes
    ctx.lineWidth = Math.max(2, U * 0.12);
    for (i = 0; i < shapes.length; i++) {
      var sh = shapes[i], px = (((sh.x - bgX * sh.par) % 70) + 70) % 70 - 6, sx = px * U, sy = Y(sh.y), rad = sh.r * U * (1 + 0.07 * pu);
      ctx.strokeStyle = hsl(h + 40, 80, 62, 0.2); ctx.fillStyle = hsl(h - 20, 70, 50, 0.16);
      ctx.save(); ctx.translate(sx, sy); ctx.rotate(sh.a + bgT * 0.05 * (i % 2 ? 1 : -1));
      if (sh.k === 0) ctx.strokeRect(-rad / 2, -rad / 2, rad, rad); else if (sh.k === 1) { ctx.beginPath(); ctx.arc(0, 0, rad / 2, 0, 7); ctx.fill(); } else { ctx.beginPath(); ctx.moveTo(0, -rad / 2); ctx.lineTo(rad / 2, rad / 2); ctx.lineTo(-rad / 2, rad / 2); ctx.closePath(); ctx.stroke(); }
      ctx.restore();
    }
    // halftone
    if (dotPat) { var off = (bgX * 0.4 * U) % 22; ctx.save(); ctx.translate(-off, yTop % 22); ctx.fillStyle = dotPat; ctx.globalAlpha = 0.5 + 0.3 * pu; ctx.fillRect(off - 22, -(yTop % 22) + yTop, VW + 44, baseY - yTop); ctx.restore(); }
    // bands
    var band = hsl(h + 10, 55, 11);
    ctx.fillStyle = band; ctx.fillRect(-VW, baseY, VW * 3, VH - baseY + 40); ctx.fillRect(-VW, -40, VW * 3, yTop + 40);
    ctx.strokeStyle = PAPER; ctx.lineWidth = Math.max(2, U * 0.09);
    ctx.beginPath(); ctx.moveTo(-VW, baseY); ctx.lineTo(VW * 2, baseY); ctx.moveTo(-VW, yTop); ctx.lineTo(VW * 2, yTop); ctx.stroke();
    ctx.globalAlpha = 0.35; ctx.lineWidth = Math.max(1, U * 0.05); ctx.beginPath();
    var c0 = Math.floor(camX) - 2, c1 = Math.ceil(camX + VB) + 2;
    for (c = c0; c <= c1; c++) { var hx = X(c); ctx.moveTo(hx, baseY + U * 0.2); ctx.lineTo(hx - U * 0.4, baseY + U * 0.6); ctx.moveTo(hx, yTop - U * 0.2); ctx.lineTo(hx - U * 0.4, yTop - U * 0.6); }
    ctx.stroke(); ctx.globalAlpha = 1;
    // portals behind blocks
    for (i = 0; i < L.objs.length; i++) {
      o = L.objs[i]; if (o.k !== 'portal' || o.kind === 'E') continue; if (o.x < c0 - 1 || o.x > c1 + 1) continue;
      var pcx = X(o.x + 0.5), col = portalColor(o.kind), used = S.used[o.id];
      ctx.globalAlpha = used ? 0.18 : 0.42; ctx.fillStyle = col; ctx.fillRect(pcx - U * 0.28, yTop, U * 0.56, baseY - yTop);
      ctx.globalAlpha = used ? 0.4 : 1; ctx.strokeStyle = PAPER; ctx.lineWidth = Math.max(1.5, U * 0.06);
      ctx.beginPath(); ctx.moveTo(pcx - U * 0.28, yTop); ctx.lineTo(pcx - U * 0.28, baseY); ctx.moveTo(pcx + U * 0.28, yTop); ctx.lineTo(pcx + U * 0.28, baseY); ctx.stroke();
      ctx.globalAlpha = 1;
    }
    // blocks and slopes
    var gv, fc;
    ctx.fillStyle = INK; ctx.beginPath();
    for (c = Math.max(0, c0); c <= Math.min(L.W - 1, c1); c++) for (r = 0; r < 10; r++) {
      gv = L.grid[c * 10 + r];
      if (gv === 1) ctx.rect(X(c) - 0.5, Y(r + 1) - 0.5, U + 1, U + 1); else if (gv) slopePath(ctx, gv, X(c), Y(r + 1), U, 0.5);
    }
    ctx.fill();
    ctx.strokeStyle = PAPER; ctx.lineWidth = Math.max(1.5, U * 0.075); ctx.lineCap = 'square'; ctx.beginPath();
    for (c = Math.max(0, c0); c <= Math.min(L.W - 1, c1); c++) for (r = 0; r < 10; r++) {
      gv = L.grid[c * 10 + r]; if (!gv) continue;
      var bx = X(c), by = Y(r + 1); fc = FACE[gv];
      if (fc & 8 && r < 9 && !face(L, c, r + 1, 4)) { ctx.moveTo(bx, by); ctx.lineTo(bx + U, by); }
      if (fc & 4 && r > 0 && !face(L, c, r - 1, 8)) { ctx.moveTo(bx, by + U); ctx.lineTo(bx + U, by + U); }
      if (fc & 1 && !face(L, c - 1, r, 2)) { ctx.moveTo(bx, by); ctx.lineTo(bx, by + U); }
      if (fc & 2 && !face(L, c + 1, r, 1)) { ctx.moveTo(bx + U, by); ctx.lineTo(bx + U, by + U); }
      if (gv === 2 || gv === 5) { ctx.moveTo(bx, by + U); ctx.lineTo(bx + U, by); } else if (gv > 1) { ctx.moveTo(bx, by); ctx.lineTo(bx + U, by + U); }
    }
    ctx.stroke(); ctx.lineCap = 'butt';
    // spikes (batched)
    ctx.beginPath();
    for (i = 0; i < L.objs.length; i++) { o = L.objs[i]; if (o.k === 'spike' && o.x >= c0 && o.x <= c1) spikePath(ctx, X(o.x), Y(o.y), U, o.d, o.small); }
    ctx.fillStyle = PAPER; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = Math.max(1.5, U * 0.07); ctx.lineJoin = 'round'; ctx.stroke();
    // other objects
    for (i = 0; i < L.objs.length; i++) {
      o = L.objs[i]; var ox = o.cx !== undefined ? o.cx : o.x; if (ox < c0 - 2 || ox > c1 + 2) continue;
      if (o.k === 'saw') {
        if (o.mv) drawRail(ctx, X(o.cx), Y(o.cy - SL.MOVE_A), Y(o.cy + SL.MOVE_A), U);
        drawSaw(ctx, X(o.cx), Y(SL.sawY(o, S.tick)), o.r * U, t * 5);
      }
      else if (o.k === 'orb') drawOrb(ctx, X(o.cx), Y(o.cy), U, o.kind, bgT, S.used[o.id]);
      else if (o.k === 'pad') drawPad(ctx, X(o.x), Y(o.y), U, o.kind, o.flip, S.used[o.id]);
      else if (o.k === 'coin') {
        // Watching and the title's demo play runs that take every coin: only a run of the player's own shows what is kept.
        if (!S.used[o.id]) drawCoin(ctx, X(o.cx), Y(o.cy), U, t, G.mode === 'play' && !!(store.coins[G.li] & (1 << o.idx)));
      }
      else if (o.k === 'exit') drawWarp(ctx, X(o.x + 0.5), Y(o.y + 0.5), U, bgT, true);
      else if (o.k === 'portal') {
        if (o.kind === 'E') drawWarp(ctx, X(o.x + 0.5), Y(o.y + 0.5), U, bgT, false);
        else { ctx.globalAlpha = S.used[o.id] ? 0.45 : 1; ctx.save(); ctx.translate(X(o.x + 0.5), Y(5)); if (G.mir < 0) ctx.scale(-1, 1); drawBadge(ctx, o.kind, 0, 0, U, t); ctx.restore(); ctx.globalAlpha = 1; }
      }
    }
    // checkpoints
    if (G.mode === 'play' && G.practice) for (i = 0; i < G.cps.length; i++) {
      var cp = G.cps[i].S, cxs = X(cp.x), cys = Y(cp.P[0].y);
      ctx.beginPath(); ctx.moveTo(cxs, cys - U * 0.3); ctx.lineTo(cxs + U * 0.22, cys); ctx.lineTo(cxs, cys + U * 0.3); ctx.lineTo(cxs - U * 0.22, cys); ctx.closePath(); ctx.fillStyle = MINT; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.stroke();
    }
    // finish
    var fx = X(L.W + 3);
    if (fx < VW + U) { for (r = 0; r < 20; r++) for (c = 0; c < 2; c++) { ctx.fillStyle = (r + c) % 2 ? INK : PAPER; ctx.fillRect(fx + c * U * 0.5, Y(10) + r * U * 0.5, U * 0.5 + 0.5, U * 0.5 + 0.5); } }
    // labels
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.font = '700 ' + Math.round(U * 0.62) + 'px "Chakra Petch","Trebuchet MS",sans-serif';
    for (i = 0; i < L.texts.length; i++) {
      var tx = L.texts[i]; if (tx.x < c0 - 16 || tx.x > c1 + 1) continue;
      ctx.save(); ctx.translate(X(tx.x), Y(tx.y));
      if (G.mir < 0) { ctx.scale(-1, 1); ctx.textAlign = 'right'; } else ctx.textAlign = 'left';
      ctx.fillStyle = INK; ctx.fillText(tx.s, U * 0.07, U * 0.07); ctx.fillStyle = PAPER; ctx.fillText(tx.s, 0, 0); ctx.restore();
    }
    // bolts
    for (i = 0; i < bolts.length; i++) {
      var b = bolts[i], bxs = X(b.x), y0 = Y(b.y0), y1 = Y(b.y1), k;
      ctx.globalAlpha = Math.min(1, b.t * 6); ctx.strokeStyle = PAPER; ctx.lineWidth = Math.max(2, U * 0.14); ctx.beginPath(); ctx.moveTo(bxs, y0);
      for (k = 1; k < 6; k++) ctx.lineTo(bxs + ((k * 37 + i * 11) % 9 - 4) * U * 0.06, y0 + (y1 - y0) * k / 6);
      ctx.lineTo(bxs, y1); ctx.stroke(); ctx.globalAlpha = 1;
    }
    // players
    if (!S.dead) for (i = 0; i < S.P.length; i++) {
      var p = S.P[i], v = vis[i], s = (p.mini ? 0.6 : 1) * U, A = skin[i].body, B = skin[i].accent;
      if (v.trail.length > 3) {
        ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(X(v.trail[0]), Y(v.trail[1]));
        for (c = 2; c < v.trail.length; c += 2) ctx.lineTo(X(v.trail[c]), Y(v.trail[c + 1]));
        ctx.lineTo(X(S.x), Y(p.y));
        ctx.strokeStyle = INK; ctx.lineWidth = s * 0.34; ctx.stroke(); ctx.strokeStyle = A; ctx.lineWidth = s * 0.2; ctx.stroke(); ctx.lineCap = 'butt';
      }
      ctx.save(); ctx.translate(X(S.x), Y(p.y)); ctx.rotate(v.rot);
      if (p.g === -1 && p.mode !== SL.CUBE && p.mode !== SL.BALL && p.mode !== SL.WAVE) ctx.scale(1, -1);
      // The Spring squashes onto its feet as it bounces.
      c = p.mode === SL.SPRING && !still ? 0.3 * Math.max(0, 1 - (S.tick - v.hop) / SQUASH) : 0;
      if (c > 0) { ctx.translate(0, s * 0.5 * c); ctx.scale(1 + 0.6 * c, 1 - c); }
      drawForm(ctx, p.mode, s, A, B, t, S.hold || p.buf, p.ground);
      ctx.restore();
    }
    // particles
    if (!still) for (i = 0; i < parts.length; i++) { var q = parts[i], ps = q.s * U * Math.max(0.2, q.l / q.m); ctx.fillStyle = q.c; ctx.globalAlpha = Math.min(1, q.l * 4); ctx.fillRect(X(q.x) - ps / 2, Y(q.y) - ps / 2, ps, ps); }
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  /* ---------- menus ---------- */
  /* A track's difficulty: its word, and a rising block for each step of the scale, lit up to the track's own.
     The smoke test fails on a console error, so a tag the scale lacks does not ship. */
  function difficulty(tag) {
    var at = STEPS.indexOf(tag) + 1, n = STEPS.length, h = '', k;
    if (!at) console.error('levels.js: no step of the difficulty scale is called ' + tag);
    for (k = 1; k <= n; k++) h += '<i' + (k <= at ? ' class="on"' : '') + ' style="height:' + (20 + 80 * k / n) + '%"></i>';
    return '<span class="step"><span>' + tag + '</span><span class="rise" role="img" aria-label="Step ' + at + ' of ' + n + '">' + h + '</span></span>';
  }
  function buildCards() {
    var box = $('cards'), dots = $('dots'); box.innerHTML = ''; dots.innerHTML = '';
    LV.forEach(function (L, i) {
      /* A dot for each coin in its place, filled where the save has it: a coin missed leaves its own gap. */
      var marks = '', kept = [], k;
      for (k = 0; k < 3; k++) {
        if (store.coins[i] & (1 << k)) { marks += '●'; kept.push(['first', 'second', 'third'][k]); } else marks += '○';
      }
      var said = kept.length + ' of 3 coins' + (kept.length ? ': ' + kept.join(', ').replace(/, (?=\w+$)/, ' and ') : '');
      var d = document.createElement('div'); d.className = 'card';
      d.innerHTML = '<div class="meta"><span class="num">TRACK 0' + (i + 1) + '</span>' + difficulty(L.def.tag) + '</div>' +
        '<div class="name">' + L.name.toUpperCase() + '</div>' +
        '<div class="pbar" role="img" aria-label="Best ' + store.best[i] + ' percent"><i style="width:' + store.best[i] + '%"></i></div>' +
        '<div class="meta"><span>Best ' + store.best[i] + '%' + (store.prac[i] ? ' / practice clear' : '') + '</span><span class="coins" role="img" aria-label="' + said + '">' + marks + '</span></div>' +
        '<div class="acts"><button class="btn pri" data-a="play">Play</button><button class="btn" data-a="prac">Practice</button><button class="btn" data-a="demo">Watch</button></div>';
      d.addEventListener('click', function (e) {
        var a = e.target && e.target.getAttribute && e.target.getAttribute('data-a'); if (!a || i !== G.li || swipeClick(e)) return;
        audioInit(); if (AC && AC.state === 'suspended') AC.resume().catch(function () {});
        begin(i, a === 'demo' ? 'demo' : 'play', a === 'prac');
      });
      box.appendChild(d); dots.appendChild(document.createElement('i'));
    });
    front();
  }
  /* Bring track G.li's card to the front. The others are inert: Tab and clicks pass them by. */
  function front() {
    var box = $('cards'), dots = $('dots'), i;
    box.style.setProperty('--i', G.li);
    for (i = 0; i < LV.length; i++) {
      box.children[i].classList.toggle('on', i === G.li); box.children[i].inert = i !== G.li;
      dots.children[i].className = i === G.li ? 'on' : '';
    }
    dots.setAttribute('aria-label', 'Track ' + (G.li + 1) + ' of ' + LV.length + ': ' + G.L.name);
    $('tprev').style.visibility = G.li > 0 ? '' : 'hidden'; $('tnext').style.visibility = G.li < LV.length - 1 ? '' : 'hidden';
  }
  function playButton() { return $('cards').children[G.li].querySelector('[data-a="play"]'); }
  /* Move the track select to track n, if there is one, and start its demo. Focus inside the card left
     behind follows to the new one's Play. */
  function pick(n) {
    if (!LV[n] || n === G.li) return;
    var held = $('cards').contains(document.activeElement);
    G.li = n; G.L = LV[n]; parts.length = 0; spawn(true); front();
    if (held) playButton().focus({ preventScroll: true });
  }
  function icon(draw) {
    var c = document.createElement('canvas'); c.width = 88; c.height = 88; var x = c.getContext('2d'); x.translate(44, 44); draw(x, 34); return c;
  }
  /* The menu's swatches, a cube per palette. The pick is saved by name: a save from before there was one,
     or one naming a palette since removed, wears Sun. */
  function setSkin(name) {
    var p = PAL_SUN, sw = $('swatches').children, i;
    for (i = 0; i < PALS.length; i++) if (PALS[i].name === name) p = PALS[i];
    skin[0] = p; skin[1] = p === PAL_MINT ? PAL_SUN : PAL_MINT;
    for (i = 0; i < sw.length; i++) sw[i].setAttribute('aria-pressed', PALS[i] === p ? 'true' : 'false');
  }
  function buildSwatches() {
    var box = $('swatches');
    PALS.forEach(function (p) {
      var b = document.createElement('button'); b.className = 'sw'; b.title = p.name; b.setAttribute('aria-label', 'Player colour: ' + p.name);
      b.appendChild(icon(function (x, u) { drawForm(x, 0, u * 1.7, p.body, p.accent, 0, false, false); }));
      b.addEventListener('click', function (e) { e.stopPropagation(); store.colour = p.name; save(); setSkin(p.name); });
      box.appendChild(b);
    });
    setSkin(store.colour);
  }
  function buildGuide() {
    var body = $('gbody');
    function secn(title, items) {
      var s = document.createElement('div'); s.className = 'gsec'; var h3 = document.createElement('h3'); h3.textContent = title; s.appendChild(h3);
      var l = document.createElement('div'); l.className = 'glist';
      items.forEach(function (it) { var d = document.createElement('div'); d.className = 'gi'; d.appendChild(icon(it[2])); var tx = document.createElement('div'); tx.innerHTML = '<b>' + it[0] + '</b><span>' + it[1] + '</span>'; d.appendChild(tx); l.appendChild(d); });
      s.appendChild(l); body.appendChild(s);
    }
    function form(m) { return function (x, u) { drawForm(x, m, u * 1.5, SUN, CORAL, 0, m === 1 || m === 9, false); }; }
    function badge(k) { return function (x, u) { drawBadge(x, k, 0, 0, u * 1.5, 0); }; }
    function orb(k) { return function (x, u) { drawOrb(x, 0, 0, u * 1.6, k, 0, false); }; }
    function pad(k) { return function (x, u) { drawPad(x, -u * 0.9, u * 0.6, u * 1.8, k, false, false); }; }
    secn('Forms', [
      ['Cube', 'Tap to jump. Hold to keep jumping.', form(0)], ['Rocket', 'Hold to climb. Let go to sink.', form(1)],
      ['Wheel', 'Tap to roll onto the other side.', form(2)], ['Saucer', 'Every tap is a hop, even in mid-air.', form(3)],
      ['Wave', 'Hold to rise, let go to dive. Blocks are fatal.', form(4)], ['Mech', 'Hold longer to jump higher.', form(5)],
      ['Crawler', 'Tap to zap straight to the far surface.', form(6)], ['Glider', 'Tap to flip which way you fall.', form(7)],
      ['Spring', 'Never stops bouncing. Hold, or tap in the air, for a high bounce. Let go early to cut it short. Button up, it rides a slope.', form(8)],
      ['Parasol', 'Tap on the ground to jump. Hold in the air to float down slowly, let go to drop.', form(9)]]);
    secn('Gates', [
      ['Form gate', 'Turns you into the form on its badge.', badge('H')], ['Gravity gate', 'Arrow up: fall upward. Arrow down: back to normal.', badge('F')],
      ['Speed gate', 'More chevrons, more speed. One backward chevron is half speed.', badge('8')], ['Size gate', 'Small square shrinks you. Big square restores you.', badge('m')],
      ['Mirror gate', 'Flips the whole track left to right.', badge('I')], ['Twin gate', 'Adds an upside-down twin that copies every tap.', badge('T')],
      ['Warp gate', 'Moves you to the dashed ring.', function (x, u) { x.scale(0.55, 0.55); drawWarp(x, 0, 0, u * 1.3, 0, false); }]]);
    secn('Rings: tap while touching', [
      ['Yellow', 'A fresh jump in mid-air.', orb('yellow')], ['Pink', 'A short hop.', orb('pink')], ['Red', 'A big jump.', orb('red')],
      ['Blue', 'Flips gravity.', orb('blue')], ['Green', 'Flips gravity, then jumps.', orb('green')], ['Black', 'Slams you toward the ground.', orb('black')],
      ['Violet', 'Hold to dash in a straight line.', orb('dash')]]);
    secn('Pads: fire on contact', [
      ['Yellow pad', 'Launches higher than a jump.', pad('yellow')], ['Pink pad', 'A low hop.', pad('pink')], ['Red pad', 'A huge launch.', pad('red')], ['Blue pad', 'Flips gravity.', pad('blue')]]);
    secn('Terrain', [
      ['Slope', 'Carries you up or down. Run off the top of a climb and you fly.', function (x, u) { x.beginPath(); slopePath(x, 2, -u * 0.8, -u * 0.8, u * 1.6, 0); x.fillStyle = INK; x.fill(); x.strokeStyle = PAPER; x.lineWidth = 3; x.lineJoin = 'round'; x.stroke(); }]]);
    secn('Hazards and pickups', [
      ['Spike', 'Light triangles end the run.', function (x, u) { x.beginPath(); spikePath(x, -u * 0.8, u * 0.7, u * 1.6, 1, false); x.fillStyle = PAPER; x.fill(); x.strokeStyle = INK; x.lineWidth = 3; x.stroke(); }],
      ['Blade', 'Spinning discs end the run too.', function (x, u) { drawSaw(x, 0, 0, u, 0.3); }],
      ['Moving blade', 'Slides up and down its rail. Watch which way it is headed.', function (x, u) { drawRail(x, 0, -u * 0.95, u * 0.95, u * 0.8); drawSaw(x, 0, -u * 0.35, u * 0.6, 0.3); }],
      ['Coin', 'Three per track, off the safe line. Kept when you finish, and shown as an outline from then on.',
        function (x, u) { drawCoin(x, -u * 0.6, 0, u * 1.3, 0.2); drawCoin(x, u * 0.6, 0, u * 1.3, 0.2, true); }]]);
  }

  /* ---------- input ---------- */
  function setHold() { var n = 0, k; for (k in ptrs) n++; for (k in keys) n++; G.hold = n > 0; }
  cv.addEventListener('pointerdown', function (e) {
    e.preventDefault();
    if (G.mode === 'demo') { toMenu(); return; }
    if (G.mode !== 'play' || G.paused) return;
    audioInit(); ptrs[e.pointerId] = 1; setHold();
  });
  function up(e) { delete ptrs[e.pointerId]; setHold(); }
  window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
  cv.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  document.addEventListener('gesturestart', function (e) { e.preventDefault(); });
  window.addEventListener('keydown', function (e) {
    var c = e.code;
    if (G.mode === 'menu') { menuKey(e, c); return; }
    if (c === 'Space' || c === 'ArrowUp' || c === 'KeyW' || c === 'KeyX') {
      if (G.mode === 'play' && !G.paused) { e.preventDefault(); if (!e.repeat) { keys[c] = 1; setHold(); } }
      else if (G.mode === 'demo') toMenu();
    } else if (c === 'Escape' || c === 'KeyP') { if (G.mode === 'play') pause(!G.paused); else if (G.mode === 'demo') toMenu(); }
    else if (c === 'KeyR' && G.mode === 'play' && !G.paused) { G.attempts++; spawn(true); }
  });
  window.addEventListener('keyup', function (e) { delete keys[e.code]; setHold(); });
  window.addEventListener('blur', function () { ptrs = {}; keys = {}; G.hold = false; });
  document.addEventListener('visibilitychange', function () { if (document.hidden && G.mode === 'play' && !G.S.done) pause(true); });
  function on(id, fn) { $(id).addEventListener('click', function (e) { e.stopPropagation(); fn(); }); }
  /* The menu's keys: left and right change track, Space or Enter presses Play, Escape goes back. A focused
     button keeps its own Space and Enter. */
  function menuKey(e, c) {
    var f = document.activeElement, guide = !$('guide').classList.contains('hidden');
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    if (c === 'Escape') { if (e.repeat) return; if (guide) closeGuide(); else if (home === 'tracks') toTitle(); else showColours(false); }
    else if (guide) return;
    else if (c === 'ArrowLeft' || c === 'ArrowRight') { if (home === 'tracks') { e.preventDefault(); pick(G.li + (c === 'ArrowLeft' ? -1 : 1)); } }
    else if ((c === 'Space' || c === 'Enter' || c === 'NumpadEnter') && !(f && f.tagName === 'BUTTON')) {
      e.preventDefault(); if (!e.repeat) (home === 'tracks' ? playButton() : $('bplay')).click();
    }
  }
  /* Swipes on the track select, by finger or mouse: the cards follow the pointer, at a third of its pace
     past either end, and one let go over SWIPE px away changes track. A mouse let go over a button also
     clicks it, so swipeClick() says which clicks to drop; a key's click has no detail and is never one. */
  var SWIPE = 40, swipe = null, swiped = false;
  function swipeClick(e) { return swiped && e.detail > 0; }
  $('tracks').addEventListener('pointerdown', function (e) { if (e.isPrimary && e.button === 0) { swipe = { id: e.pointerId, x: e.clientX }; swiped = false; } });
  window.addEventListener('pointermove', function (e) {
    if (!swipe || e.pointerId !== swipe.id) return;
    var d = e.clientX - swipe.x, box = $('cards'); if (!swiped && Math.abs(d) < 8) return;
    swiped = true; box.classList.add('drag'); box.style.setProperty('--drag', (LV[G.li + (d < 0 ? 1 : -1)] ? d : d / 3) + 'px');
  });
  function endSwipe(e) {
    if (!swipe || e.pointerId !== swipe.id) return;
    var d = e.clientX - swipe.x, box = $('cards'); swipe = null; box.classList.remove('drag'); box.style.setProperty('--drag', '0px');
    if (swiped && e.type === 'pointerup' && Math.abs(d) > SWIPE) pick(G.li + (d < 0 ? 1 : -1));
  }
  window.addEventListener('pointerup', endSwipe); window.addEventListener('pointercancel', endSwipe);
  /* A click on a card showing at the side, whose inert card lets it through to here, brings it to the front. */
  $('tracks').addEventListener('click', function (e) {
    var r = $('cards').children[G.li].getBoundingClientRect();
    if (swipeClick(e) || !e.detail || e.clientY < r.top || e.clientY > r.bottom) return;
    if (e.clientX < r.left) pick(G.li - 1); else if (e.clientX > r.right) pick(G.li + 1);
  });
  /* An arrow clicked by mouse takes no focus, so Space after it still plays. */
  ['tprev', 'tnext'].forEach(function (id) { $(id).addEventListener('mousedown', function (e) { e.preventDefault(); }); });
  on('tprev', function () { pick(G.li - 1); });
  on('tnext', function () { pick(G.li + 1); });
  on('tback', toTitle);
  on('bplay', function () { toTracks(store.last); });
  function showColours(open) { show('swatches', open); $('bcolour').setAttribute('aria-expanded', open ? 'true' : 'false'); queueFit(); }
  on('bcolour', function () { showColours($('swatches').classList.contains('hidden')); });
  function closeGuide() { show('guide', false); show('menu', true); }
  on('bpause', function () { pause(true); });
  on('presume', function () { pause(false); });
  on('prestart', function () { pause(false); G.attempts++; spawn(true); });
  on('pprac', function () { var p = !G.practice, li = G.li; if (AC) AC.resume().catch(function () {}); begin(li, 'play', p); });
  on('pmenu', function () { if (AC) AC.resume().catch(function () {}); toMenu(); });
  on('psound', function () { setMuted(!store.muted); });
  on('bsound', function () { audioInit(); setMuted(!store.muted); });
  on('bguide', function () { show('guide', true); show('menu', false); });
  on('gclose', closeGuide);
  on('bcp', function () { dropCp(); toast('CHECKPOINT'); });
  on('bcpx', function () { if (G.cps.length) { G.cps.pop(); toast('CHECKPOINT REMOVED'); } });
  on('dnext', function () { begin(Math.min(LV.length - 1, G.li + 1), 'play', G.practice); });
  on('dagain', function () { begin(G.li, 'play', false); });
  on('dmenu', toMenu);
  var de = document.documentElement;
  if (de.requestFullscreen && document.fullscreenEnabled) {
    show('bfull', true);
    on('bfull', function () { try { var p = document.fullscreenElement ? document.exitFullscreen() : de.requestFullscreen(); if (p && p.catch) p.catch(function () {}); } catch (e) {} });
  }

  /* ---------- boot ---------- */
  function resize() {
    DPR = Math.min(window.devicePixelRatio || 1, 2); VW = window.innerWidth; VH = window.innerHeight;
    cv.width = Math.round(VW * DPR); cv.height = Math.round(VH * DPR);
    U = Math.min(VH / 12.4, VW / 14); baseY = Math.round(VH / 2 + 5 * U); anchor = Math.max(3.2, Math.min(VW / U * 0.3, 8));
    var pc = document.createElement('canvas'); pc.width = pc.height = 22; var px = pc.getContext('2d'); px.fillStyle = 'rgba(18,12,43,0.22)'; px.beginPath(); px.arc(11, 11, 3.2, 0, 7); px.fill();
    dotPat = ctx.createPattern(pc, 'repeat');
  }
  window.addEventListener('resize', resize);
  window.addEventListener('resize', queueFit);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(queueFit);
  // A face first used by a later screen, as Chakra Petch 500 on the finish screen, loads after that screen was fitted.
  if (document.fonts && document.fonts.addEventListener) document.fonts.addEventListener('loadingdone', queueFit);
  var last = 0;
  function frame(ts) {
    var dt = Math.min(0.05, (ts - last) / 1000 || 0); last = ts;
    update(dt); render(); requestAnimationFrame(frame);
  }
  function start() {
    resize(); setMuted(!!store.muted); buildGuide(); buildSwatches();
    begin(0, 'menu', false);
    requestAnimationFrame(frame);
  }
  start();
  window.__SL = { G: G, begin: begin, LV: LV, ff: function (x) { var tg = DEMOS[G.li], S = G.S; while (S.x < x && !S.dead && !S.done) { while (G.di < tg.length && tg[G.di] <= S.tick) { G.dhold = !G.dhold; G.di++; } SL.step(G.L, S, G.dhold); S.ev.length = 0; } } };
})();
