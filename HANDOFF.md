# Shiftline handoff

What is open after the scaffolding session of 2026-12-04. The invariants
and the level DSL are in `CLAUDE.md`; the commands and file map are in
`README.md`.

## State

The repo builds with Node alone; `npm test` also needs an installed
Chrome, Chromium or Edge. `npm test` passes: 15 verifier lines `OK`, three
demos `DONE coins=7`, seven smoke lines `OK`. The scaffolding changed no
gameplay: `build.js` writes an `index.html` byte-identical to the one the
original `build.py` wrote from the same sources (checked 2026-12-04).

The published artifact is this repo's build (checked 2026-12-04). Its
served page at version `1796396083-30dd` is byte-identical to a fresh
`index.html` once the block the host injects on line 3, from
`<!-- frame-runtime -->` to `<!-- /frame-runtime -->`, is removed. The
nine files imported in `bf0ca11` are byte-identical to the chat session's
`shiftline-src.zip`. Repeat the artifact comparison before any republish;
publishing is out of scope until the owner asks.

## Decisions the owner has not made

- **Where the repo lives**: GitHub or Azure DevOps. Until then there is no
  remote, no push and no CI config. `npm test` is the single entry point
  either host will call.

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
- The web fonts: the chat session's headless check had no network, so
  fallback fonts rendered.

## Known rough edges

- The smoke test, `smoke.js`, checks boot, the three demo replays, one
  no-input attempt from the Play button, a painted canvas and page errors.
  It presses no key, plays no audio, and does not cover practice mode,
  pause, the field guide or the track-clear screen.
- The game pauses a run when the page is hidden. Headless Edge 158 hid the
  page in about 1 smoke run in 6 until `smoke.js` reused the browser's
  first tab and passed the anti-backgrounding flags; 30 of 30 runs then
  passed (2026-12-04). A `play: FAIL` line showing `paused=true
  hidden=true` is that, not a game bug.
- Gate badges always draw at mid-height; the row a gate symbol sits on is
  ignored for everything except warp gates.
- Crawler teleport checks hazards only at the destination, not along the
  path.
- Rings and gates fire once per attempt. In twin mode, form, size and
  gravity gates apply to both players, with the twin getting the opposite
  gravity.
- The renderer scans every object each frame. Fine at about 300 objects
  per track; revisit if tracks grow.
- The solver's visited-state hash, `key()` in `solver.js`, leaves out which
  rings and gates have fired. That can only prune a real solution, never
  invent one: every path it reports was simulated in full.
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
