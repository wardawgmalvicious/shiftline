# Shiftline handoff

What is open after the scaffolding session of 2026-12-04. The invariants
and the level DSL are in `CLAUDE.md`; the commands and file map are in
`README.md`.

## State

The repo builds with Node alone; `npm test` also needs an installed
Chrome, Chromium or Edge. `npm test` passes: 3 state-field lines `OK`, 15
verifier lines `OK`, three demos `DONE coins=7`, ten smoke lines `OK`.
The scaffolding changed no gameplay: `build.js` writes an `index.html`
byte-identical to the one the original `build.py` wrote from the same
sources (checked 2026-12-04).

The published artifact is this repo's build (checked 2026-12-04). Its
served page at version `1796396083-30dd` is byte-identical to a fresh
`index.html` once the block the host injects on line 3, from
`<!-- frame-runtime -->` to `<!-- /frame-runtime -->`, is removed. The
nine files imported in `bf0ca11` are byte-identical to the chat session's
`shiftline-src.zip`. Repeat the artifact comparison before any republish;
publishing is out of scope until the owner asks.

The web app, `dist/`, deploys to GitHub Pages from `pages.yml` on every
push to `main`, at `https://wardawgmalvicious.github.io/shiftline/`
(added 2026-12-06, issue #2). Its first deploy waits on the two one-time
steps `README.md`'s Deploy section names: the repo made public, and
Pages' source set to GitHub Actions. Adding it left `index.html`
byte-identical.

## Decisions the owner has not made

None open. Decided 2026-12-04: GitHub hosts the repo, and `npm test` runs
the build and the browser smoke test after the verifier. Decided
2026-12-06 (issue #2): the game is also an installable web app, hosted
on GitHub Pages from this repo, made public, rather than from a separate
public repo; `smoke.js` checks it installable and played offline. An
APK, Bubblewrap around the web app, stays open for later.

## Backlog candidates: none approved, ask before starting any

- Slopes, the largest mechanic missing versus the genre.
- More tracks; a difficulty pass on the existing three after hand-play
  notes.
- Level editor; moving objects and color triggers; player color or icon
  choice.
- Split `ui.js` into render, audio, input and menus modules, still inlined
  into one file at build time.

## Never verified

- Hand-play feel beyond the owner's own play.
- Performance and audio on a real phone.
- The installed web app on a real Android phone: Chrome's install offer,
  full screen in landscape, a start with the network off, best scores
  kept between visits, and the pause when it is sent to the background.
  `smoke.js` checks installability and an offline start in a desktop
  headless browser only.
- The web fonts: the chat session's headless check had no network, so
  fallback fonts rendered.

## Known rough edges

- The smoke test, `smoke.js`, checks boot, the three demo replays, one
  no-input attempt from the Play button, a painted canvas, the web app's
  installability and offline start, and page errors.
  It presses no key, plays no audio, and does not cover practice mode,
  pause, the field guide or the track-clear screen.
- The game pauses a run when the page is hidden. Headless Edge 158 hid the
  page in about 1 smoke run in 6 until `smoke.js` reused the browser's
  first tab and passed the anti-backgrounding flags; 30 of 30 runs then
  passed (2026-12-04). A `play: FAIL` line showing `paused=true
  hidden=true` is that, not a game bug.
- That first page target is not always the tab the browser opened: in
  headless Edge 158 it was `edge://sync-confirmation-dialog/`, listed
  before the `about:blank` tab, and it answered no installability
  question (2026-12-06). The play checks still pass in it; the web app
  checks take a tab of their own.
- The web app's offline line needs fonts.googleapis.com reachable when
  it runs: the service worker caches the fonts from there.
- Gate badges always draw at mid-height; the row a gate symbol sits on is
  ignored for everything except warp gates.
- Crawler teleport checks hazards only at the destination, not along the
  path.
- Rings and gates fire once per attempt. In twin mode, form, size and
  gravity gates apply to both players, with the twin getting the opposite
  gravity.
- The renderer scans every object each frame. Fine at about 300 objects
  per track; revisit if tracks grow.
- A separate
  [explainer film](https://claude.ai/artifact/Dgh5hy5566PZxmEzQge7bS)
  redraws the game in SVG and shares no code. It goes stale if forms or
  visuals change.

## What the verifier proves

Per track, five searches: `fine` (a decision every 4 ticks, no margin);
three `coarse+margin` runs (a decision every 12 ticks, 50 ms, at phases 0,
4 and 8, with every hazard and crash box inflated by 0.05 blocks and the
landing tolerance reduced); `coins` (a decision every 8 ticks, margin
0.03, all three coins required). Passing all five means the track is
beatable with human-scale timing windows. It does not prove the track is
fun or fairly paced.
