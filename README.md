# Shiftline

An original one-button auto-runner in the Geometry Dash genre: nine
forms, five tracks, synthesized music. A personal project, free to
play and not sold.

The game ships as one self-contained `index.html`, published as an
installable web app at
[wardawgmalvicious.github.io/shiftline](https://wardawgmalvicious.github.io/shiftline/).
On Android it installs to the home screen, opens full screen in
landscape and starts with the network off: checked by hand in Edge on
a Pixel 11 Pro on 2026-12-06, and on every build, for the install and
the offline start, by a desktop headless browser. After a deploy, the
installed app's first launch still shows the page it had cached and the
next launch shows the new one, so a check on the phone opens it twice.

Played in an Edge tab on the same phone on 2026-12-08, the three
tracks the game then had ran smoothly with no stutter seen, the music
started on the first tap and kept time with the track, and the effects
played. The fourth track, Undertow, and the title screen and track
select, all new on 2026-12-22, were first tried by hand that day, on the
same phone in the Android app below. Not yet checked by hand: Chrome on
Android, whether it offers the install and the installed app behaves as
it does from Edge; and iOS, Safari's Add to Home Screen, the same
checks, and whether it honours the manifest's landscape lock.

## Build and play

Needs Node 22 or later. There are no dependencies, so no install step.
`npm test` also needs an installed Chrome, Chromium or Edge.

```powershell
npm run build
Start-Process index.html
```

## Check

```powershell
npm test
```

`npm test` checks that every state and player field `newState()`
creates is copied, or reset, by `cloneState()`, that a spawned twin has
every player field, and that each field changes the solver's key unless
`NOT_KEYED` in `checkstate.js` excuses it (3 lines, each must say
`OK`). It then runs
the level verifier (25 lines, each must say `OK`), checks that the
recorded demos in `demos.js` match what `mkdemo.js` generates,
builds `index.html` and the web app in `dist/`, and runs the browser
smoke test on both. It exits
non-zero on any failure. After a change to `core.js` or `levels.js`,
run `npm run demos` first to re-record the demos.

The verifier runs five searches per track: `fine`, a decision every 4
ticks with no margin; three `coarse+margin` runs, a decision every 12
ticks (50 ms) at phases 0, 4 and 8, with every hazard and crash box
inflated by 0.05 blocks and the landing tolerance reduced; and `coins`,
a decision every 8 ticks with margin 0.03, all three coins required.

Passing means every track is beatable with human-scale timing windows and
all coins are reachable, and that the built page boots, replays each demo
to the same tick as Node, and runs a played attempt without a page error;
that a run answers its keys, plays its music, pauses and resumes, and
goes back to practice checkpoints, and that the clear screen and the
Field guide open;
and that the browser finds the web app installable, and that once its
service worker has cached it, it starts and replays a demo with the
network off, fonts included. The fonts are fetched from
fonts.googleapis.com, so that line fails without a network.
It does not mean a track is fun or fairly paced.

Headless Edge 158 with a network loaded Chakra Petch 500 and 700 and
Syncopate 700 on the built `index.html` and on `dist/` served on
localhost: `document.fonts.check` was `true` for both, the menu
screenshot drew the title in Syncopate, and `dist/` again with the
network off, after one online visit, still had all three faces
(2026-12-06, a scratch probe, not a `smoke.js` line).

Headless checks run with no safe-area insets, where a phone's camera
cutout adds one. `Emulation.setSafeAreaInsetsOverride`, a DevTools
protocol call Edge 158 takes, emulates it: with a 48px left inset the
menu fix of `a9948da` still scrolled at 720×360, which no probe without
the inset showed (2026-12-06, a scratch probe).

The smoke test fails with `no Chrome, Chromium or Edge found` when it
finds no browser. Point it at one:

```powershell
$env:SHIFTLINE_BROWSER = 'C:\path\to\chrome.exe'; npm test
```

A `play: FAIL` line showing `paused=true` and `hidden=true` is the
browser hiding the page, which pauses the run, not a game bug.
Headless Edge 158 did so in about 1 run in 6 until `smoke.js` kept to
the browser's first tab and turned off its backgrounding; 30 of 30
runs then passed (2026-12-04). The `keys`, `audio`, `pause`, `practice`
and `clear` lines play runs too, so `hidden=true` in one of theirs is the
same.

## Deploy

`.github/workflows/pages.yml` deploys `dist/` to GitHub Pages on every
push to `main`, once `npm test` passes on the same commit. It needs the
repo public, as GitHub Free serves Pages only from a public repo, and
Pages' source set to GitHub Actions, once:

```powershell
gh repo edit wardawgmalvicious/shiftline --visibility public --accept-visibility-change-consequences
gh api -X POST repos/wardawgmalvicious/shiftline/pages -f build_type=workflow
```

An installed copy fetches a new deploy in the background on its next
start, and shows it on the start after.

## Android app

`npm run apk` builds `android/out/shiftline.apk`, the same page in a
full-screen WebView for Android 13 or later. The page and its fonts are
inside it, so the app asks for no permission, not even the network, and
plays offline from its first launch. It keeps its own saves, apart from
the web app's, and updates only when a newer APK is installed over it.

The build runs the JDK's and the Android SDK's own tools, with no
Gradle. It needs a network, for the fonts, and once per machine:

- **JDK 17**: `JAVA_HOME`, else `~/Android/jdk-17`.
- **The Android SDK**, `platforms/android-36` and
  `build-tools/36.0.0`: `ANDROID_HOME`, else `~/Android/Sdk`. The
  zips `platform-36_r02.zip` and `build-tools_r36_windows.zip`, from
  `https://dl.google.com/android/repository/`, unpack to those two
  folders once renamed.
- **A signing key**, which this makes, asking for a password:

```powershell
npm run apk:key
```

The key goes to `~/.shiftline/release.p12`, or where
`SHIFTLINE_KEYSTORE` says, and never into this public repo. **Back it
up with its password**: Android installs an update only when the same key
signed it, so losing either means uninstalling the app, saves and all.
Then build, giving that password:

```powershell
npm run apk
```

To install, copy the APK to the phone, open it, and allow the app that
opened it to install unknown apps. The build number is the commit count,
so an APK from an older commit will not install over a newer one.
Google is phasing in a check that an app's developer is verified. It
does not cover sideloaded apps yet; from the global rollout in 2027 a
phone needs a one-time "advanced flow" setup to install an app like this
one, or an install by `adb`, unless the app is registered, which a free
limited distribution account allows for up to 50 devices
([Google's FAQ](https://developer.android.com/developer-verification/guides/faq),
read 2026-12-22).

**A phone with Advanced Protection on refuses an APK opened on it, but
takes one from `adb`**
([Google's help](https://support.google.com/accounts/answer/9764949),
read 2026-12-22). Unpack
`https://dl.google.com/android/repository/platform-tools-latest-windows.zip`
into the SDK folder, turn on USB debugging in the phone's developer
options, plug it in unlocked, and allow this computer when it asks:

```powershell
& "$HOME\Android\Sdk\platform-tools\adb.exe" install -r android\out\shiftline.apk
```

`npm run aab` builds the same app as `android/out/shiftline.aab`, the
app bundle Google Play takes in place of an APK, and `npm run store`
draws the listing's images into `android/out/store/`.
[android/listing.md](android/listing.md) holds the listing's text and the
steps in Play Console. The bundle needs two more things, once per
machine:

- **bundletool**, Google's own: `bundletool-all-1.18.3.jar` from
  [its releases](https://github.com/google/bundletool/releases/tag/1.18.3),
  in `~/Android/bundletool/`, or where `BUNDLETOOL` says.
- **An upload key**, apart from the signing key, which `npm run aab:key`
  makes at `~/.shiftline/upload.p12`, or where
  `SHIFTLINE_UPLOAD_KEYSTORE` says.

A build asks for its key's password, unless a variable holds it:
`SHIFTLINE_UPLOAD_KEYSTORE_PASS` for the bundle, `SHIFTLINE_KEYSTORE_PASS`
for the APK. The build then hands the signing tool the variable's name,
never its value. A release is built that way by the `release-android`
skill, typed as `/release-android` in a Claude Code session: it refuses
a `main` that is not pushed, has Proton Pass fill the variable for the
one build command, and checks the bundle it made
([its steps](.claude/skills/release-android/SKILL.md)).

Google's docs say the SDK's own `aapt2` cannot make a bundle. The one in
`build-tools/36.0.0` can: on 2026-12-22 bundletool accepted the bundle,
and the APK it made from it had the same page, code and icon as
`npm run apk`'s. Google Play took build 126 on 2026-12-23, and its
internal test updated a sideloaded copy, saves kept.

Checked on 2026-12-22 without a phone: the APK's signature and
alignment, and its page played with the network off in a desktop
headless browser, fonts, all four demos and the Back button's handler
included. The same day, on a Pixel 11 Pro with Android 17 and Advanced
Protection on, it installed by `adb`, started, filled the screen clear
of the camera cutout and played well by hand. Not yet confirmed there
one by one: that it saves between launches, pauses a run when left, and
answers Back.

## Files

| File | Role |
| --- | --- |
| `core.js` | Deterministic simulation, no DOM: level parser, physics for the 9 forms, gates, rings, pads, slopes, collisions. Runs unchanged in Node and the browser. |
| `levels.js` | The five tracks, in a small DSL. |
| `ui.js` | Canvas renderer, Web Audio music and effects, input, menus, practice mode, field guide. |
| `shell.html` | Markup and CSS, with four placeholders the build fills. |
| `demos.js` | Generated by `mkdemo.js`: one recorded full clear per track, for Watch mode and the menu backdrop. |
| `build.js` | Writes `index.html`, refusing a `core.js` that reads a clock, a random source or the page, and a page that breaks the artifact host's host, dialog, network, download or safe-area rules; then writes the web app, `dist/`. |
| `web/manifest.webmanifest` | The web app's manifest: name, icons, full screen, landscape. |
| `web/sw.js` | The web app's service worker: caches the page, its icons and its fonts, so it starts offline. |
| `web/icons.js` | Draws the web app's PNG icons, the cube form above a floor line. |
| `web/privacy.html` | The privacy policy, a page of the web app; `android/build.js` puts its text in the Android app too. |
| `android/build.js` | Builds and signs the Android app, as an APK (`npm run apk`) or a bundle for Google Play (`npm run aab`), and makes the key for each (`npm run apk:key`, `npm run aab:key`). |
| `android/MainActivity.java` | The Android app's one screen, a WebView. Its manifest and resources sit beside it. |
| `android/store.js` | Draws the Google Play listing's icon, feature graphic and screenshots from the game itself (`npm run store`). |
| `android/listing.md` | The Google Play listing's text, its form answers and the steps to publish. |
| `checkstate.js` | Checks that every state and player field is copied or reset by `cloneState()` and given to the twin, and keyed by the solver unless its `NOT_KEYED` list excuses it (`npm run fields`). |
| `solver.js` | Input search shared by `solve.js` and `mkdemo.js`. |
| `solve.js` | Level verifier (`npm run verify`). |
| `mkdemo.js` | Demo recorder (`npm run demos`). |
| `diag.js` | Sanity check that doing nothing, or holding forever, dies early. |
| `rhythm.js` | Searches a track with a Spring gate for a clear on whole bounces, and counts the bounces it must cut short (`npm run rhythm`). It asserts nothing. |
| `smoke.js` | Browser smoke test of the built `index.html` (`npm run smoke`), over the DevTools protocol with no dependencies: its menus, a run's keys, music, pause and practice checkpoints, the clear screen and the Field guide, its canvas also checked under reduced motion and a run played with `localStorage` refused; then of `dist/`, served on localhost, installable and played offline. |

`CLAUDE.md` holds the invariants and the level DSL reference.
