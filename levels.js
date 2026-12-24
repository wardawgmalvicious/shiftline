/* ===== SHIFTLINE levels ===== */
var SL_LEVELS = (function () {
  function ln(w, spec) {
    var a = []; for (var i = 0; i < w; i++) a.push('.');
    spec.split(/\s+/).forEach(function (t) {
      if (!t) return;
      var ch = t[0], m = t.slice(1).split('-'), s = +m[0], e = m.length > 1 ? +m[1] : s;
      for (var i = s; i <= e; i++) a[i] = ch;
    });
    return a;
  }
  // rows: { 'y' | 'y0-y1': 'spec' }  spec tokens = symbol + col or col range
  // hue: a number, or [hue, h1, h2, ...] where each colour trigger 'c' in rows takes the next of h1, h2, ..., left to right
  function sec(w, hue, rows, text) {
    var grid = [], y, k;
    for (y = 0; y < 10; y++) grid.push(ln(w, ''));
    for (k in rows) {
      var m = String(k).split('-'), y0 = +m[0], y1 = m.length > 1 ? +m[1] : y0, src = ln(w, rows[k]);
      for (y = y0; y <= y1; y++) for (var c = 0; c < w; c++) if (src[c] !== '.') grid[y][c] = src[c];
    }
    var out = []; for (y = 9; y >= 0; y--) out.push(grid[y].join(''));
    return { w: w, hue: hue, rows: out, text: text };
  }
  var L1 = { name: 'First Light', tag: 'Easy', bpm: 156, root: 45, prog: [0, 5, 2, 6], lead: 'square', sections: [
    sec(78, 222, { 0: '^10 ^20-21 #31 #39-43 ^50-51 #58-60 ^66-68', 1: '#42-43' }, [[2, 4, 'TAP TO JUMP']]),
    sec(64, [200, 140], { 0: 'Y7 #11-12 ^22-27 P35 ^36 ^43-52', 1: '#11-12 c22 y25 y45 y50', 2: '#11-12' }, [[3, 6, 'PADS LAUNCH YOU'], [24, 4, 'TAP ON A RING']]),
    sec(74, 268, { 1: 'H2 C70', '7-9': '#14-16 #46-49', '0-2': '#14-16', '5-7': '#30-32', '0-3': '#40-42', '0-1': '#46-49', '4-6': '#56-58', 7: '$60' }, [[5, 5, 'HOLD TO CLIMB']]),
    sec(56, 320, { 1: 'F3 D50', 9: 'v19 v29-30 v40-41' }, [[8, 5, 'GRAVITY FLIPS']]),
    sec(74, 150, { 1: 'O2 D69 C70', '4-5': '#6-66', '6-9': '#6', 3: 'v18-19 v32-34 v46-47 v59-60', 0: '^22-24 ^28-29 ^41-43 ^51-53 ^63-65' }, [[7, 7, 'TAP TO SWITCH SIDES']]),
    sec(76, 35, { 1: 'U2 C74', '6-9': '#12-14', '0-4': '#26-28', '0-2': '#43-45 #58-60', '7-9': '#43-45 #67-70', 3: '#58-60', '0-1': '#67-70', 6: '$32' }, [[4, 8, 'TAP TO HOP']]),
    sec(90, [0, 222], { 0: '72 ^10-11 ^18-20 #28-31 ^35-36 Y39 ^43-47 ^54-56 ^63 ^69-71 680', 2: '#42-47 c80', 3: '$61' }, [[4, 4, 'FASTER'] ])
  ] };
  var L2 = { name: 'Overclock', tag: 'Medium', bpm: 168, root: 38, prog: [0, 3, 5, 4], lead: 'sawtooth', sections: [
    sec(64, [190, 330], { 0: '^8-9 s15 ^23-25 R31 ^34-42 s51', 4: 'c31 #35-40', 7: '$38' }, [[26, 6, 'RED PADS FLY HIGH']]),
    sec(74, 85, { 0: 'A8 #9-13 Z14 A20 #21-29 Z30 A36 ^37', 1: 'A21 #22-28 Z29 F42 D64', 2: '^26', 8: 'v56', 9: 'a50 #51-58 z59' }, [[3, 5, 'SLOPES CARRY YOU'], [44, 4, 'UPSIDE DOWN TOO']]),
    sec(72, 28, { 1: 'M2', 0: '^10 ^18-21 ^30 ^49-52 ^63', '0-1': '#43-44 #58-59', '4-5': '#26-33' }, [[4, 6, 'HOLD LONGER, JUMP HIGHER']]),
    sec(78, 300, { '6-9': '#10-14 #36-40', '0-2': '#20-24', 6: 'S28', 4: 's44', 0: '#52-59', 1: 'W2 $38 #53-58', 2: '#54-57', 3: '#55-56', 9: '#63-68', 8: '#64-67', 7: '#65-66' }, [[4, 8, 'HOLD UP, RELEASE DOWN']]),
    sec(80, 130, { 1: 'X2 73', '5-6': '#6-74', '7-9': '#6', 0: '^11-12 ^21-22 ^31-32 ^35-36 ^45-46 ^59-61 ^70', 4: 'v16-17 v26-27 v40-41 v50-51 v55 v65-66' }, [[7, 8, 'TAP TO ZAP ACROSS']]),
    sec(70, 240, { 1: 'D1 H2', 5: 'J14 J50', 2: 'S26', 8: 'S38 $26', '0-2': '#58-60', '7-9': '#58-60' }, [[5, 4, 'DODGE THE BLADES']]),
    sec(66, [345, 265], { 1: 'D2 C3 I6 m32 n60 i62', 0: '^16-17 ^24-26 ,40 ,46-47 ,53', 2: 'c32 #36-57' }, [[8, 7, 'MIRROR'], [34, 7, 'MINI']]),
    sec(64, 15, { 0: 'Y4 ^7-30 Y40 ^46-48 660', 2: '#7-12', 4: 'g14', 9: 'v24-25 430', 3: 'k42' }, [[10, 7, 'GREEN: FLIP + JUMP'], [38, 6, 'BLACK: SLAM DOWN']])
  ] };
  var L3 = { name: 'Kaleidoscope', tag: 'Hard', bpm: 176, root: 40, prog: [0, 1, 5, 6], lead: 'sawtooth', speed0: 2, sections: [
    sec(70, [280, 35], { 0: '^10-12 ^24-37 c46', 1: 'd25 E46', 6: 'e46', 5: '#46-60', '0-3': '#52-55' }, [[16, 5, 'HOLD THE DASH RING'], [42, 9, 'WARP GATE']]),
    sec(80, 170, { 1: '61 G2 $36', '6-9': '#14-16 #58-60', '0-3': '#28-30', '0-1': '#44-46', '7-9': '#44-46', '0-2': '#70-72', '8-9': '#70-72' }, [[4, 7, 'TAP TO FLIP GRAVITY']]),
    sec(80, 55, { 1: 'C1 D2 T4 t74', 0: '^14 ^30-31 ^52-53 ^66', 9: 'v22 v40-42 v52-53 v60' }, [[6, 5, 'TWO OF YOU, ONE TAP']]),
    sec(84, 310, { 1: 'W2', 3: '83', '6-9': '#14-17 #44-47', '0-3': '#28-31', 5: 'S38', '0-2': '#60-61', '8-9': '#60-61', 4: '$52' }, [[4, 8, 'TRIPLE SPEED']]),
    sec(90, 0, { 1: 'H2', 3: '93', '6-9': '#20-23', '0-3': '#44-47', '0-1': '#68-71', '8-9': '#68-71', 8: '$33' }, [[5, 8, 'WARP SPEED']]),
    sec(70, 200, { 1: 'U2', 3: '73', '0-3': '#20-22', '5-9': '#34-36', '0-2': '#48-50', '7-9': '#48-50', '0-4': '#60-62' }),
    sec(56, 28, { 1: 'M2', 0: '^10-11 ^20-24 ^44', '0-1': '#32-33', '3-4': '#40-48' }),
    sec(64, 150, { 1: 'O2 D62', '4-5': '#6-60', '6-9': '#6', 0: '^14-16 ^30-32 ^46-48', 3: 'v22-24 v38-40 v54-56' }),
    sec(70, 130, { 1: 'X2 D3', 3: '84', '5-6': '#6-64', '7-9': '#6', 0: '^12-14 ^24-26 ^36-38 ^47-49 ^58-60', 4: 'v18-20 v30-32 v42-43 v53-54' }),
    sec(70, [345, 280], { 1: 'D2 C3', 3: '74', 0: '^14-16 ^26-31 ^42-44 ^52-54', 2: 'y28 c48' }, [[6, 6, 'LAST STRETCH']])
  ] };
  var L4 = { name: 'Undertow', tag: 'Expert', bpm: 138, root: 41, prog: [0, 6, 5, 4], lead: 'triangle', sections: [
    sec(60, 205, { 0: '^12 ^20-21 ^30-33 ^44-49', 1: '53 p32', 2: 'p46 p48' }, [[24, 5, 'TAP ON PINK: LOW HOP']]),
    sec(72, 190, { 0: 'B8 ^14-34 ^52 ^58-66', 9: 'v20 v28-29 v38-47', 7: 'b38', 2: 'b58' }, [[4, 4, 'BLUE FLIPS GRAVITY']]),
    sec(70, 285, { 9: '19 v10-11 228 v29 345 v52-53 155', '8-9': '#58-63', 7: '$46 v61' }, [[4, 5, 'PADS ON THE CEILING TOO']]),
    sec(64, 20, { 1: 'D2', 2: 'r18 v42-48', 3: '#42-48', '0-3': '#22-29', 4: '^26', 0: 'p44 ^45 ^54-55' }, [[8, 5, 'RED RINGS FLY HIGH'], [36, 5, 'STAY LOW']]),
    sec(80, 160, { 1: 'H2 C76', '0-1': '#14-16', '5-9': '#14-16', '0-4': '#28-30', '8-9': '#28-30', 0: '#42-44 ,18-26 ,46-54', '4-9': '#42-44', '0-3': '#56-58', '7-9': '#56-58', 9: ';18-26 ;32-40 ;60-70', 8: '$36' }, [[5, 6, 'THREAD THE GAPS']]),
    sec(76, 320, { 1: '62', 0: '^12-41 ^49-53 ^62-67', 2: 'y14 p18 r21 R48 y64', 6: 'b25', 9: 'v33-34 v43-58', 7: 'p31 b40', 5: '$33', '0-1': '#42-48' }, [[4, 5, 'ONE TAP PER RING']]),
    sec(92, [205, 40], { 1: '72', 0: 'B10 ^13-18 ^35 B42 ^45-50 ^67-68 R74 ^76-80', 9: 'v19 426 v29-34 v51-52 458 v61-66', 5: 'c58' }, [[4, 5, 'RIPTIDE']])
  ] };
  // The Spring's track. A low hop is 50 ticks and a high bounce left whole 100, half a beat and a beat at 144 a
  // minute, so from a fixed start whole bounces land on one grid of points, 13/6 of a block apart at normal speed.
  // The form gate fixes that start, and so does each ramp, which carries a Spring with the button up and throws it
  // from its top. Each phrase starts at one, timed to land on the beat, and its hazards sit on its grid so that whole
  // bounces clear it. Two beats need a bounce cut short, a double, a gap, then a single: '^44-45 ^48' in the third
  // section and '^51-52 ^56' in the seventh. A hazard moved a column leaves its grid: check the phrase again.
  var L5 = { name: 'Rebound', tag: 'Hard', bpm: 144, root: 43, prog: [0, 4, 5, 3], lead: 'square', sections: [
    sec(64, 210, { 0: '^12 ^22-23 #32-34 ^44', 1: 'L52' }, [[40, 6, 'SPRING: IT NEVER STOPS']]),
    sec(72, 150, { 0: '^21 ^34 ^45-46 ^60-62', 3: '$27' }, [[2, 5, 'LET GO: LOW HOP'], [14, 5, 'HOLD: HIGH BOUNCE']]),
    sec(67, 30, { 3: '#6-17 #22-32', 2: 'v6-17 v22-32', 0: '^19 ^34-35 ^44-45 ^48' }, [[4, 6, 'STAY LOW'], [36, 6, 'LET GO EARLY: SHORTER']]),
    sec(66, 265, { 0: 'A8 Z9 ^23-25 ^30-31 #38-56', 1: '#45-56', 2: '#51-56', 6: '$54' }, [[2, 5, 'LET GO ON A RAMP'], [34, 7, 'CLIMB']]),
    sec(64, 190, { 1: 'W2 L60', '0-3': '#12-15 #36-39', '6-9': '#24-27 #48-51' }, [[5, 8, 'CATCH YOUR BREATH']]),
    sec(72, 300, { 0: 'A6 Z7 ^18-42 ^52-53 ^64-66', 1: 'F14 D46', 9: 'v24 v30-31 v41-43' }, [[17, 6, 'CEILINGS BOUNCE TOO']]),
    sec(84, 0, { 1: '72 680', 0: 'A11 Z12 ^22-24 ^32 ^35-38 ^51-52 ^56 s65 ^73', 3: 'S28 $47' }, [[14, 6, 'FASTER, FARTHER']]),
    sec(80, 55, { 1: 'D2 T4 t72', 0: 'A10 Z11 ^19 ^32-33 ^45 ^64-66', 9: 'a10 z11 v26-27 v38-40 v46 v54-55' }, [[14, 5, 'TWO OF YOU, ONE BOUNCE']]),
    sec(66, 340, { 1: 'm4 v19-20 v27-28 v36-37 n40', 2: '#19-20 #27-28 #36-37', 0: 'A8 Z9 ^15 ^23-24 ^32 R47 ^49-52' }, [[10, 5, 'MINI BOUNCES LOW'], [42, 5, 'LAST LEAP']])
  ] };
  // The Parasol's track. A jump let go at once is 99 ticks and 4.3 blocks, and one held to the ground 200 ticks and
  // 8.7 blocks: a beat and two beats at 144 a minute, so each takeoff sits on a beat. Held, a fall loses a block of
  // height in about three of travel at normal speed. Each phrase kills a float held too long and one never opened:
  // a low roof after a jump in the second section, a short strip to land on after the fourth's first pad, a gap in a
  // wall after its red pad, and the seventh's blade, which a float dips under and is then caught again. The coins
  // ask for a jump from a ledge's last block and a half, a float let go and caught, and a tap right after a landing.
  // The blade's height as the body passes depends on its column: move it and check that dip again.
  // The last section's second ring takes a fresh press, so the float from the first is let go just before it, and the
  // body drops at once: the ring at 18 and the last spike at 26 leave room to let go for 150 ms and still land clear.
  var L6 = { name: 'Hangtime', tag: 'Hard', bpm: 144, root: 47, prog: [0, 2, 3, 4], lead: 'triangle', sections: [
    sec(64, 200, { 0: '^10 ^18-19 ^27 ^31-32 ^49 ^57-61', 1: 'Q40' }, [[42, 6, 'PARASOL: HOLD IN THE AIR TO FLOAT']]),
    sec(70, 165, { 0: '^10-15 ^28-29 ^41 ^50-54 ^63-64', 1: 'v20-25 v32-36', 2: '#20-25 #32-36' }, [[2, 6, 'HOLD ALL THE WAY'], [19, 6, 'LET GO TO DROP']]),
    sec(72, 45, { 0: 'A6 #7-18 ^19-29 A40 ^41-43 ^49-50 ^57-58', 1: 'A7 #8-18', 5: '$21' }, [[8, 7, 'JUMP OFF THE LEDGE, FLOAT FAR'], [34, 5, 'RAMPS THROW YOU: HOLD']]),
    sec(66, 300, { 0: 'Y11 ^12-17 ^24-26 R32 ^33-38 #39-40 ^41-44 ^55-56', 1: '#39-40', '5-9': '#39-40' }, [[2, 6, 'PAD: HOLD, THEN LET GO'], [27, 8, 'DROP INTO THE GAP, HOLD AGAIN']]),
    sec(64, 20, { 1: 'H2 Q60', '0-3': '#14-17 #38-41', '6-9': '#26-29 #50-53' }, [[5, 8, 'A BREATHER']]),
    sec(76, 270, { 1: 'F3 D50', 9: 'v16-20 v38-39', 8: '^25-31', 7: '#25-31', 0: '^52-64', 3: '$60' }, [[6, 4, 'HOLD: FALL UP SLOWLY'], [22, 5, 'STAY ON THE CEILING'], [44, 4, 'HOLD TO FLOAT DOWN']]),
    sec(84, 0, { 1: '72 680', 0: '^12 ^21-27 Y37 ^38-45 ^59-61', 2: '$33', 4: 'j44' }, [[5, 5, 'FASTER: FLOATS GO FARTHER'], [34, 8, 'DIP UNDER THE BLADE']]),
    sec(80, 55, { 1: 'D2 T4 t76', 0: '^14-18 ^40-41 ^53 ^66-70', 9: 'v27-31 v45-46 v57 v66-70' }, [[6, 5, 'TWO PARASOLS, ONE BUTTON']]),
    sec(70, 330, { 0: '^8-26 R37 ^38-54', 1: 'y10 y18' }, [[1, 6, 'TAP THE RING, HOLD AGAIN'], [31, 6, 'LAST FLOAT']])
  ] };
  return [L1, L2, L3, L4, L5, L6];
})();
if (typeof module !== 'undefined') module.exports = SL_LEVELS; // @node-only
