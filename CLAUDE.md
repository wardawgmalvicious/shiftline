# Shiftline

An original one-button auto-runner. The deliverable is one self-contained
`index.html`, built from the sources here; the same page, made an
installable web app in `dist/`, is deployed to GitHub Pages. Node 22 or
later, zero dependencies; the smoke test also needs an installed Chrome,
Chromium or Edge.

## Commands

| Command | What it does |
| --- | --- |
| `npm test` | The single entry point for the game's checks, and what `test.yml` runs in CI (`pre-commit.yml` also runs the hooks there: gitleaks, actionlint, zizmor): the state-field check, the verifier, a check that `demos.js` matches what `mkdemo.js` generates, the build, then the smoke test. Non-zero on any failure. |
| `npm run fields` | `checkstate.js`: three lines, each must say `OK`. Checks invariant 2: every state and player field is copied by `cloneState()`, given to the twin, and changes `key()`, bar the fields its `NOT_KEYED` list excuses with a reason. |
| `npm run build` | `build.js` inlines `core.js`, `levels.js`, `demos.js` and `ui.js` into `shell.html` and writes `index.html` (ignored by git, byte-reproducible). It refuses a `core.js` that breaks invariant 1 in the ways that invariant lists, and a page that breaks invariant 4's host, dialog, network, download or safe-area rules. It then writes `dist/`, the web app (ignored by git), from `index.html` and `web/`. |
| `npm run verify` | `solve.js`: a header and five lines per track; the five must say `OK`. `node solve.js 1` runs one track by 0-based index (`1` is the second). |
| `npm run demos` | `mkdemo.js` regenerates `demos.js`; every track must print `DONE coins=7`. On failure it leaves `demos.js` untouched. |
| `npm run diag` | Prints where no input and always-hold end on every track. It asserts nothing, always exits 0, and `npm test` does not run it: read its output. |
| `npm run rhythm` | `rhythm.js` searches each track with a Spring gate for a clear in which the Spring decides once a bounce, and prints the fewest bounces that clear cuts short, then its line by section: Rebound's says two. Like `diag` it asserts nothing, always exits 0, and `npm test` does not run it: read its output. `npm run rhythm -- 4 --coins --pad 0.1` takes a track's index, every coin and a wider safety margin. |
| `npm run smoke` | `smoke.js` loads the `index.html` on disk in a headless browser, then serves `dist/` on localhost: twenty-one lines, each must say `OK`, one of them the menus by key and swipe, six a run's keys, music, pause and practice checkpoints, the clear screen and the Field guide, one the canvas under reduced motion, one a run with `localStorage` refused, two the web app installable and played offline. Run `npm run build` first. It fails with `no Chrome, Chromium or Edge found` when none is installed; set `SHIFTLINE_BROWSER` to the executable. Its `web offline` line needs fonts.googleapis.com, so it fails with no network. `smoke.js` names the fonts `shell.html` loads: change both together. |
| `npm run apk` | `android/build.js` builds and signs `android/out/shiftline.apk` (ignored by git), the page in a WebView. Needs a JDK, the Android SDK, a signing key and a network: `README.md`, "Android app". `npm test` and CI do not run it, so run it after a change to `android/`, or to `shell.html`'s font links or element ids. `npm run apk:key` makes the key, once. |
| `npm run aab` | The same app as `android/out/shiftline.aab`, the bundle Google Play takes, signed with a key of its own that `npm run aab:key` makes, once. Needs bundletool too. A release is the `release-android` skill's, which only the owner starts, by typing `/release-android`: it refuses a `main` that is not pushed, takes the key's password from Proton Pass and checks the bundle. Never build one to upload unasked. |
| `npm run store` | `android/store.js` draws the Play listing's images into `android/out/store/` in a headless browser: run it after a change to how the game looks. `android/listing.md` holds the listing's text and the steps in Play Console. |

`solver.js` is the search both `solve.js` and `mkdemo.js` use. `demos.js`
is generated: never edit it by hand.

There is no JavaScript linter or formatter, by choice (#22, 2026-12-07):
a one-off run of ESLint's recommended rules over `core.js`, `levels.js`,
`ui.js` and `web/` found no bug, every inlined script but the data files
`levels.js` and `demos.js` runs in strict mode, and the verifier and
smoke test already run the code. Adding one is the owner's call.

## Invariants: do not break these

1. **`core.js` stays DOM-free and deterministic**: no `Math.random`, no
   clocks, only basic arithmetic and `Math.floor/ceil/round/abs/min/max`.
   The demos and the solver depend on Node and every browser producing
   identical runs. `build.js` refuses any other `Math.` call and any
   clock, timer, random or page global in `core.js`.
2. **Simulation state is plain data, copied by hand.** A new state or
   player field must be added in all of: `cloneState()` in `core.js`, the
   twin spawn inside `step()` in `core.js`, and `key()` in `solver.js`.
   Miss one and the solver and practice checkpoints silently go wrong;
   `checkstate.js`, run by `npm test`, catches it. The field must also be
   created in `newState()` or `newPlayer()`: `checkstate.js` walks real
   runs and refuses a field first set mid-run.
3. **Any change to `core.js` or `levels.js` invalidates `demos.js`.** Run
   `npm run demos`, then `npm test`, and do not ship unless all 30
   verifier lines are `OK` and all six demos print `DONE coins=7`.
4. **The deliverable is one self-contained `index.html`.** It keeps the
   rules of the claude.ai artifact host it was first published on:
   scripts inline or from cdnjs, jsdelivr or unpkg only;
   fonts through fonts.googleapis.com; no remote images; no `fetch` to
   other hosts; no `alert`, `confirm` or `prompt`; no downloads;
   `localStorage` only inside `try/catch` (key `shiftline.v1`); audio may
   start only from a user gesture (a click, one a menu key makes
   included, or the canvas's `pointerdown`);
   `viewport-fit=cover` needs the safe-area padding already in
   `shell.html`. `build.js` refuses a page that breaks the hosts, dialog,
   network, download or safe-area rules. Its scan is plain text over all
   of `index.html`, comments, CSS and UI strings included: `fetch`,
   `WebSocket`, `alert(`, `.download` or an `https://` URL to another
   host (a GitHub link) fails the build even in a comment. `smoke.js`
   plays the page with `localStorage` refused; nothing
   checks the audio rule. **`dist/` is the web app; `index.html` stays
   the bare page**: `build.js` copies `index.html` with a manifest link, a
   theme colour and the service worker's registration added outside the
   game's scripts, and writes the manifest, `web/sw.js`, the privacy
   policy and the icons `web/icons.js` draws beside it. The service
   worker's cache name is a hash `build.js` fills in: never bump it by
   hand, but list any new `dist/` file in `SHELL` in `web/sw.js`. **The
   Android app is a third copy**, by `android/build.js`: `index.html`
   with its fonts inlined, since the app has no network permission, and
   `androidBack()` added, which maps the phone's Back to the page's
   Escape key by the ids of its screens. A new screen Escape does not
   leave needs a line there. It also puts the version in a corner of the
   title, and `web/privacy.html`'s text at the foot of the Field guide,
   since Google Play wants the policy inside the app: a change to what
   the game saves or sends changes that file.
   Never commit a signing key, and never change the app's package name
   or the URL its page loads from: either one loses every player's saves.
5. **The game is original work**: own name, art, levels and synthesized
   music. Do not copy Geometry Dash levels, icons, names, sounds or music.
6. **`ui.js` exposes `window.__SL = { G, begin, LV, ff }`** as a test
   hook; `ff(x)` fast-forwards the current demo to world x. `smoke.js`
   drives the page through it.
7. **A line that exists only for Node ends with `// @node-only`**, as the
   `module.exports` lines in `core.js` and `levels.js` do. The build
   blanks marked lines and fails on an unmarked `module.exports` or
   `require(`.
8. **Source files are LF.** `.gitattributes` pins it; the build refuses
   CRLF, and the `demos.js` check compares bytes.

## Level DSL (`levels.js`)

`sec(width, hue, rows, labels)`. `rows` maps `'y'` or `'y0-y1'` to
space-separated tokens; a token is one symbol followed by a column or a
column range. Digit symbols read oddly: `'73'` is symbol `7` at column 3,
`'680'` is symbol `6` at column 80. `labels` are `[x, y, 'TEXT']`. The
corridor is 10 blocks tall, rows 0 (floor) to 9. `hue` is a number, or a
list where the section uses colour triggers: its own hue first, then one
for each `c`, left to right.

| Symbols | Meaning |
| --- | --- |
| `#` | block |
| `A` `Z` | slope standing on its bottom edge: climbing to the right, dropping |
| `a` `z` | slope hanging from its top edge: dropping to the right, climbing |
| `^` `v` | spike up, spike hanging |
| `,` `;` | small spike up, small spike hanging |
| `S` `s` | large blade, small blade |
| `J` `j` | moving blade: large, small |
| `$` | coin |
| `y` `p` `r` `b` `g` `k` `d` | rings: yellow, pink, red, blue, green, black, dash |
| `Y` `P` `R` `B` | floor pads: yellow, pink, red, blue |
| `1` `2` `3` `4` | ceiling pads: yellow, pink, red, blue |
| `C` `H` `O` `U` `W` `M` `X` `G` `L` `Q` | form gates: cube, rocket, wheel, saucer, wave, mech, crawler, glider, spring, parasol |
| `D` `F` | gravity normal, gravity flipped |
| `5` `6` `7` `8` `9` | speed gates: half, normal, double, triple, warp |
| `m` `n` | mini, full size |
| `I` `i` | mirror on, off |
| `T` `t` | twin on, off |
| `E` `e` | warp entry, warp exit |
| `c` | colour trigger |

Level options on the level object: `name`, `tag`, `bpm`, `root`, `prog`,
`lead` (music), `speed0`, `mode0`.

`tag` is the track's difficulty: a step of `STEPS` in `ui.js`, which the
track's card shows as the word and a meter filled up to that step. The
names, and each track's step, are the owner's choice, not a measure's
(2026-12-23, #34). A step may stand empty, and `God` is always the last:
a new step goes in below it, which moves no save and changes no run. A
`tag` that `STEPS` lacks fails the smoke test's `page errors` line.

A slope is half a block, cut corner to corner at 45 degrees; `a` and `z`
are `A` and `Z` turned top to bottom, for a player on the ceiling. The
cut carries a player's feet, and a flying form's head, at the pace it
climbs or drops, so a player run off the top of a climb keeps that pace
and flies, higher at a faster speed gate; a jump from a slope is the
plain jump, so a cube or mech whose jump is no faster than the climb
under it makes none and rides on to the top (the owner's choice,
2026-12-07), and a wheel flipped on a climb leaves at the climb's
pace. Grounded feet follow a cut that drops away from them. A
slope's square side is a wall, so running into it is a crash, and the
wave crashes on touching a slope at all, as on a block. A slope is a
grid cell, not an object: `L.grid` holds 1 for a block and 2 to 5 for
`A`, `Z`, `a`, `z`, and slopes add no state field.

Every gate but the warp entry `E` spans the whole corridor, so the game
ignores the row its symbol sits on, and its badge draws at mid-height;
`E` spans its own row and the rows above and below it, and `e` places
the warp's exit: each `E` takes the `e` nearest it by column, anywhere
in the level, and moves only the player who touches it, only in y
(`buildLevel()` in `core.js`). Rings, pads, gates and coins each fire
once per attempt; a ring fires only on a fresh press, one no jump, flip
or other ring has spent, so holding through a jump does not fire the
next ring. In twin mode, form, size and gravity gates
apply to both players, the twin taking the opposite gravity.

The crawler's tap, `spiderTP()` in `core.js`, moves it to the far
surface in one tick and flips its gravity, and only its landing is
tested for a hazard, so a spike or blade between the two surfaces
cannot kill it. The zap stays instant (the owner's choice, 2026-12-08,
#9): a hazard in the gap is something to zap past, never a wall the
crawler must time its tap around. When that was decided, both crawler
sections held hazards only on the floor and on the block above, the
zap's two ends, so testing the path instead would have changed no run.

The Spring, gate `L`, never rests (the owner's choices, 2026-12-23:
this form out of four movement ideas, then the cut-short rule after
playing it with and without). It bounces the tick after it lands, at
the cube's jump with the button down and half that pace with it up: a
low hop is 50 ticks and a high bounce 100, at every speed. Letting go
within about 25 ticks of leaving the ground, while a high bounce still
climbs faster than a low hop leaves, trims it to that pace. `p.rt`, the
mech's timer, marks a high bounce not yet trimmed, and a ring, a pad
and a form gate clear it, so the form adds no state field. Whole
bounces from one start land on one grid of points. A climb fixes the
start: a low hop leaves no faster than a climb at normal speed or
above, so with the button up the Spring rides a slope to its top and is
thrown from there, as a cube whose jump is too slow does. Rebound is
built on that grid, as the comment above it in `levels.js` says: move a
hazard there and run `npm run rhythm`, which must still find a clear
with two bounces cut short, the two the track is built to need.

The Spring keeps a tap (the owner's choice, 2026-12-24, #47): a press
made in the air waits for the next landing, which is a high bounce even
if the button is up again by then, and one letting go cannot trim. A
press still down at the landing is trimmed as before, so a short tap
that spans it comes out short: of 80 ms taps, 62% reach nine tenths of
full height and none does nothing. The kept press is `p.buf`, which
letting go clears in every other form (`step()`), so `p.buf` with the
button up means the Spring alone: a ring asks for the button as well, a
form gate drops a press the button has let go, a gate into the Spring
drops even one still held, and a practice respawn drops the
checkpoint's. Each bounce marks the beat in `ui.js`, by a tick, or a
rising note for a high one, and a squash of the coil.

The Parasol, gate `Q`, floats (the owner's choices, 2026-12-24, #39:
the fall's pace, the fresh press, a float with no end, and one that
follows a ring or a pad too). It jumps as the cube does, but only on a
press made while it stands on a surface. With the button down in the
air its fall is held to `FLOAT` in `core.js`, 3.5 blocks a second, an
eighth of the cube's fastest; the climb is untouched, so a jump is as
high held or not. At normal speed a jump let go at once is 99 ticks and
4.3 blocks, and one held to the ground 200 ticks and 8.7. A press made
in the air opens the canopy and is spent once it slows the fall, or on
landing, so it neither jumps on touching down nor fires a ring later:
both take a new press. `p.buf`, the unspent press, carries all of it,
so the form adds no state field. Hangtime is built on those two jumps,
as the comment above it in `levels.js` says. `solver.js` tries a
Parasol's current input first, as it does a rocket's and a wave's, so
a demo holds a float through instead of fluttering.

A moving blade, `J` or `j`, is the blade `S` or `s` sliding up and down
(the owner's choices, 2026-12-22, #26: blades, up and down): two blocks
either side of its cell at a constant pace, a round trip every 480
ticks, leaving its cell upward at tick 0. `sawY()` in `core.js` gives
its height from `S.tick` alone, and the hazard test and `render()` in
`ui.js` both read it, so the picture and the collision agree and a
mover adds no state field. It never leaves its columns, so `L.col`
lists it as it does a fixed blade. Its row must be 2 to 7, which keeps
its centre in the corridor; any other row is a parse error that fails
`npm run verify`. Every speed and size gate spans the corridor, so a
player reaches a column on the same tick in every attempt and finds
the mover at the same height: to change that height, move the blade a
column, which is 240 ticks divided by the speed in blocks a second,
about 19 at double speed. `ui.js` draws the rail it slides on.

A colour trigger `c` changes drawing alone: the background eases to its
hue as the player nears its column, as it does at a section's start. It
is invisible, its row is ignored, and it is no object: `buildLevel()`
turns it into an entry of `L.hues`, which only `ui.js` reads, so it
cannot change a run and needs no state. `c` takes one cell like any
symbol, so put it on a row whose cell at that column is empty. A section
whose triggers and listed hues differ in number, or with two triggers in
one column, is a parse error that fails `npm run verify`.

Three coins a track are hard-coded beyond `levels.js`: `smoke.js`
requires `coins === 7`, and `ui.js` counts and draws three. No code
fixes the number of tracks: `ui.js` sizes its save arrays and the menu
from `levels.js`, and fills out a save made when there were fewer. The
text does: a new track also changes the count in `shell.html`,
`web/manifest.webmanifest`, `README.md`, this file and the pull request
template. It goes last, since a save holds its tracks by position, and
the track select lists it there even where it is easier than the one
before it (the owner's choice, 2026-12-23, #34).

## Working agreements

- Scaffolding and tooling changes must not change how the game plays: the
  inlined game code in `index.html` stays the same unless the owner
  approved a gameplay change.
- New mechanics, tracks, tests and refactors are the owner's call: ask
  before starting one. The board holds the candidates, the open
  decisions and the known defects as issues;
  `.claude/rules/handoff-briefs.md` prints it.
- A change to the cube's look also needs `web/icons.js`, which redraws
  the cube for the web app's and the Android app's icons.
- While `calm.matches` in `ui.js`, the device's reduced-motion setting,
  the canvas drops the shake, the particles, the backdrop's drift, the
  pulses, the mirror gate's sweep and the Spring's squash; the track's
  scroll, the player, the blades, the coins, the trails and the colours
  keep moving (the owner's choices, 2026-12-23, #30, and 2026-12-24, #47). Ask which side a new effect falls on.
  `smoke.js` sees only what its own `MOTION_LEVEL` draws, so a new effect
  needs its cue there too.
- The repo is hosted on GitHub. `.github/workflows/test.yml` runs
  `npm test` on every pull request and every push to `main`, and
  `pages.yml` runs it on every push to `main`, then deploys `dist/` to
  GitHub Pages; keep `npm test` the one command each calls. The repo
  requires SHA-pinned actions (`sha_pinning_required` in
  `.github/repo-settings.json`): a new `uses:` must pin a full commit
  SHA, or Actions refuses the run.
- Commits are conventional and scoped by area (`fix(ui):`, `feat(web):`,
  `test(smoke):`), with a lowercase, imperative subject.
