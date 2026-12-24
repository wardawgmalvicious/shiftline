'use strict';
// Makes the images a Google Play listing needs, in android/out/store/: the
// icon, the feature graphic and the phone screenshots, at the sizes Play asks
// for (listing.md). The pictures are the app's own page playing its recorded
// demos in a headless browser, stopped at the places SHOTS names, so make them
// again after a change to how the game looks.
//   node android/store.js
// The browser is the one smoke.js finds; SHIFTLINE_BROWSER names another.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const { pathToFileURL } = require('url');
const { androidPage, OUT } = require('./build.js');
const { findBrowser } = require('../smoke.js');
const { png } = require('../web/icons.js');

const DIR = path.join(OUT, 'store');
// Each picture's name, its track by 0-based index and the player's column in it.
// Play shows them in the order uploaded, and takes eight at most.
const SHOTS = [['rocket', 3, 300], ['rings', 3, 380], ['twin', 2, 190], ['wave', 1, 250], ['wheel', 0, 300], ['crawler', 2, 630], ['saucer', 0, 380], ['dash', 2, 30]];
// The feature graphic's moment has the player low, clear of the name.
const FEATURE = [0, 60];
const TITLE = `<div style="position:fixed;inset:108px 0 auto;text-align:center">
<h1 style="font-size:96px">SHIFT<span>LINE</span></h1>
<p style="margin:20px 0 0;font-size:30px;font-weight:700;letter-spacing:.04em">One button. Eight forms.</p></div>`;

// Plays the demo up to the column on a clock of its own, frame by frame, with
// seeded sparks and this machine's reduced-motion setting ignored, so the same
// sources draw the same picture.
const CLOCK = `<script>
(function () {
  var seed = 7, next = null;
  Math.random = function () { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  window.matchMedia = function () { return { matches: false }; };
  window.requestAnimationFrame = function (f) { next = f; return 1; };
  window.playTo = function (track, x) {
    var h = window.__SL, t = 0;
    h.begin(track, 'demo'); h.ff(x - 12); next(t);
    while (h.G.S.x < x && !h.G.S.dead && !h.G.S.done) { t += 1000 / 60; next(t); }
    // The browser may size its window after this, which clears the canvas: draw the same moment again.
    window.addEventListener('resize', function () { next(t); });
  };
})();
</script>
`;

// The page's controls as a played run shows them, since a demo's say it is one.
function pose(track, x, css, extra) {
  return `<style>*{transition:none!important}${css}</style>${extra}
<script>
Promise.all(['500 16px "Chakra Petch"', '700 16px "Chakra Petch"', '700 16px "Syncopate"'].map(function (f) { return document.fonts.load(f); })).then(function () {
  playTo(${track}, ${x});
  document.getElementById('att').textContent = 'Attempt 1';
  document.getElementById('bpause').classList.remove('hidden');
});
</script>
`;
}

function shoot(exe, profile, page, body, file, width, height, scale) {
  const html = path.join(profile, 'page.html');
  fs.writeFileSync(html, page.replace('<canvas id="cv"', () => CLOCK + '<canvas id="cv"').replace('</body>', () => body + '</body>'));
  execFileSync(exe, ['--headless=new', '--user-data-dir=' + path.join(profile, 'browser'), '--no-first-run', '--no-default-browser-check', '--disable-gpu', '--mute-audio',
    '--hide-scrollbars', '--force-device-scale-factor=' + scale, '--window-size=' + width / scale + ',' + height / scale, '--virtual-time-budget=2000',
    '--screenshot=' + file, pathToFileURL(html).href], { stdio: 'ignore', timeout: 60000 });
  const made = fs.readFileSync(file), size = made.readUInt32BE(16) + 'x' + made.readUInt32BE(20);
  if (size !== width + 'x' + height) throw new Error(file + ' came out ' + size + ', not ' + width + 'x' + height);
  console.log('made ' + file + ', ' + size + ', colour type ' + made[25] + ', ' + made.length + ' bytes');
}

async function main() {
  const exe = findBrowser(), page = await androidPage();
  fs.rmSync(DIR, { recursive: true, force: true });
  fs.mkdirSync(DIR, { recursive: true });
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'shiftline-store-'));
  try {
    fs.writeFileSync(path.join(DIR, 'icon-512.png'), png(512, false, true));
    shoot(exe, profile, page, pose(...FEATURE, '#hud{display:none!important}', TITLE), path.join(DIR, 'feature-1024x500.png'), 1024, 500, 1);
    // A phone's own size, 768x432 at 2.5 pixels a point, so the controls look as big as they do in the hand.
    SHOTS.forEach(([name, track, x], i) => shoot(exe, profile, page, pose(track, x, '#demorow{display:none!important}', ''), path.join(DIR, 'screenshot-' + (i + 1) + '-' + name + '.png'), 1920, 1080, 2.5));
  } finally {
    // A browser still closing can hold its profile: never let that hide the error that ended the run.
    try { fs.rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch (e) { console.error('left the temporary profile at ' + profile + ': ' + e.message); }
  }
}

main().catch((e) => { console.error('store images failed: ' + e.message); process.exitCode = 1; });
