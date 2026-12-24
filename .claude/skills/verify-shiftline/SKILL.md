---
name: verify-shiftline
model: inherit
# effort: unpinned. It fires beside other work, and a pin would govern that turn.
disable-model-invocation: false
allowed-tools: Bash(node "${CLAUDE_SKILL_DIR}/scripts/check-lines.js" *)
description: "Runs npm test and checks that every line its scripts should print is there and says OK or DONE. npm test fails only on a line that printed, so a check that stops printing, such as a track's demo line dropped from the smoke test's loop, passes it unseen. Reads the expected lines from the scripts' own source and the track count from levels.js, reports each script's count against the expected one, and quotes any FAIL line whole. Says when a failure is the machine's, a missing browser or no route to the web fonts, and fixes nothing."
when_to_use: "Use before a commit or a landing, after any change to core.js, levels.js, ui.js, shell.html, build.js or web/, and when asked to 'verify' or 'check it', or whether the tests pass. Use it even where npm test has already exited 0, since that exit code is the thing it does not trust."
---

# Verify Shiftline: count the lines `npm test` prints

`npm test` exits non-zero only on a failure some script reported, such as
a `FAIL` line, a stale `demos.js`, a missing browser or a crash, and no
script counts the lines it should print. A check that stops printing, a
loop that skips a track or a return ahead of a line, leaves `npm test` at
exit 0. The script here runs `npm test` and holds its output against the
lines the code says it should print.

## 1. Run it

From the root of the checkout or worktree whose code changed:

```bash
node "${CLAUDE_SKILL_DIR}/scripts/check-lines.js"
```

It prints `npm test`'s output whole, then a line opening
`== verify-shiftline:`, a table and a `RESULT:` line. A run takes about
85 seconds with six tracks, most of it the verifier's search
(observed 2026-12-24, Node 26.15), and writes what `npm test` writes:
`index.html` and `dist/`.

- **It checks the working directory**, which the `== verify-shiftline:`
  line names, wherever the skill itself was loaded from. In a worktree,
  run it from the worktree's root, so the code checked is the code
  changed.
- **Exit 0**: every expected line is there and says `OK` or `DONE`, and
  `npm test` exited 0. **Exit 1**: a line is missing, failed, repeated
  or unexpected, `npm test` exited non-zero, or `levels.js` would not
  load, which the script names; nothing ran then. **Exit 2**: nothing
  was checked, because the working directory is no Shiftline checkout,
  the log could not be read, or a script's source changed shape; step
  4 covers the last.
- **`demos.js is STALE`** is invariant 3 of `CLAUDE.md` doing its work.
  Where this session made the `core.js` or `levels.js` change behind it,
  run `npm run demos`, commit `demos.js` with that change, and run this
  again. Otherwise name `npm run demos` as the fix and change nothing: a
  regenerated `demos.js` that is not committed passes here while the
  committed one still fails CI.
- `--log <file>` checks a saved `npm test 2>&1` output, a CI log say,
  in place of a run. The expected lines still come from the working
  directory, so run it on a checkout of the commit the log ran on, or a
  check added or removed since reads as `MISSING` or `UNEXPECTED`. A log
  holds no exit code, and the `RESULT:` line says so.

## 2. Where the expected lines come from

No count is written in the script, or here, because a written count
drifts: the PR template still said 8 smoke lines when `smoke.js`
printed 10 (commit `e529598` corrected it). The table's last column
says how each count was read.

| Script | Expected | Read from |
| --- | --- | --- |
| `checkstate.js` | one line per report | each `console.log('<name>: ' + (` in `checkstate.js` |
| `solve.js` | one line per search, under each track's `==` header | the tracks in `levels.js`, times the entries of `cfgs` in `solve.js` |
| `mkdemo.js --check` | one `replay DONE coins=` line per track, then `demos.js is up to date` | the tracks in `levels.js` |
| `smoke.js` | one line per name; one per track for a name built from a track's | the names passed to `line()` in `smoke.js`, and the tracks in `levels.js` |

`build.js` prints no check line. Its failure shows as `npm test`'s exit
code and every `smoke.js` line missing.

**A count read from the code follows the code**: delete a check from
`smoke.js` and the expected count drops with it, and the run passes
(observed 2026-12-07, on a copy with the `canvas` line deleted). So
hold the table's expected column against the counts the Commands table
in `CLAUDE.md` and `.github/pull_request_template.md` state. Where one
differs, either that file is stale or a check was dropped, and
`git log -p -- <script>` says which: report it, and change neither file
unasked.

## 3. Report

Give the `RESULT:` line, then every script's count against its expected
one as two numbers, a passing script's too, and under a script every
problem the run printed for it:

- **`npm test exited`**, the first problem whenever the exit is not 0:
  quote the line that stopped the run, such as `demos.js is STALE`,
  `smoke test failed:` or an `Error:`, ahead of the `MISSING` lines it
  caused. It is among the output's last lines, which the problem repeats,
  bar `solve.js`'s `ERRORS`, higher up, just above its track's `==`
  header.
- **`FAILED`**: quote the line whole, with the lines that run on from
  it, as `smoke.js`'s page errors do. A clipped line loses the
  position, the cause or the error the reader needs.
- **`MISSING`**: name each line. With `npm test` at exit 0 this is the
  defect the skill exists for, and it is in the script that should have
  printed the line, not in the game.
- **`REPEATED`** and **`UNEXPECTED`**: a line printed twice, or one the
  code gave no reason to expect.

```text
verify-shiftline: PROBLEMS, 31 of 32 expected lines OK, npm test exited 0
- checkstate.js: 3 of 3
- solve.js: 15 of 15
- mkdemo.js --check: 4 of 4
- smoke.js: 9 of 10. MISSING: demo Kaleidoscope
```

Report, and fix nothing: a change to a test or to the game is the
owner's call (`CLAUDE.md`, Working agreements). Anything short of exit 0
is not a pass, whatever `npm test` itself exited with.

## 4. Failures that are not the game's

Two failures come from where the run happens. Say which one it is,
report `smoke.js` as not verified here, and let the other scripts'
counts stand. Neither is a bug to chase, and neither is a pass.

- **No browser.** `smoke test failed: no Chrome, Chromium or Edge
  found`, and every `smoke.js` line missing: the smoke test needs an
  installed Chrome, Chromium or Edge, which a sandbox may lack.
  `SHIFTLINE_BROWSER` names the executable where one is installed
  somewhere `smoke.js` does not look.
- **No network.** `web offline: FAIL` whose detail ends `missing online
  too: is fonts.googleapis.com reachable?`: that line needs the web
  fonts from fonts.googleapis.com, and they loaded neither online nor
  off. Without `missing online too` the fonts loaded online and were
  lost offline, which is a real failure of the service worker's cache.

**Exit 2 naming a script is the checker's own failure**, not the
game's: that script's source changed shape, a renamed `cfgs`, a
reworded line, or a `test` script in `package.json` that no longer
runs the five commands in their order. Read it and report what
changed. Bringing `derive()` and `WORDING` in `check-lines.js` in line
with it changes a check, so it is the owner's call like any other.
Until it is made, count that script's lines by hand from `npm test`'s
output, and say the count was by hand.
