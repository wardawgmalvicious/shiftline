---
name: release-android
model: inherit
effort: xhigh
# typed only: it ends in a bundle other people can install, so the owner alone starts one (#35, 2026-12-23).
disable-model-invocation: true
argument-hint: "[commit of the last uploaded build]"
allowed-tools: Bash(node "${CLAUDE_SKILL_DIR}/scripts/check-release.js" *)
description: "Builds Shiftline's Android release for Google Play, from a pushed main to a checked android/out/shiftline.aab, and stops before the upload. Refuses a checkout that is off main, uncommitted or not pushed, since the build number is the commit count and Play refuses one it has seen. Runs verify-shiftline, then the one build command under pass-cli run, which takes the upload key's password from Proton Pass by a pass:// reference kept outside the repo, so it is never typed, shown to the session or saved. Reads the build number, the version, the package and the signature back out of the bundle itself, since a failed build leaves the last bundle in place. Uploads and publishes nothing: the Play Console steps are the owner's, in android/listing.md."
when_to_use: "Typed by the owner as /release-android when a new build should go to Google Play. Not for the sideload APK, npm run apk, whose key and prompt are the owner's; not for Play Console's forms, the store listing or a first release, which are android/listing.md's and the android plugin's google-play skill's."
---

# Release Android: a checked bundle for Google Play

A release is one file, `android/out/shiftline.aab`, built from a pushed
`main` and signed with the upload key. This skill takes it that far and
stops. It checks the checkout, runs the tests, builds with the key's
password supplied by Proton Pass, and reads the bundle back to see that
it is the one this commit builds. **It uploads and publishes nothing**
(the owner's choices, 2026-12-23, #35): the Play Console steps are
`android/listing.md`'s, § "Each update".

**Past this file**: pass-cli's own pages, by `curl -sL`, which answers
HTML, `https://protonpass.github.io/pass-cli/commands/contents/run/` and
`https://protonpass.github.io/pass-cli/commands/contents/secret-references/`;
Play's rules are the android plugin's `google-play` skill's. A live page
that contradicts a line here wins: say so, act on the page, and route
the fix by `capture-learning`, bar a dated measured line that names the
page it overrules and the call that measured it, which a page changed
since its date sends back to re-measure. An observed claim is cited or
marked pending a doc check, and stands, marked observed, only where no
page covers it.

## 1. What the machine needs, once

Each is the owner's to set up. Step 2 names a missing key, reference
file, wrapper, bundletool or JDK signing tool; a missing Android SDK, or
an item the token cannot read, shows only when step 4 runs.

- **The build's tools and the upload key**: `README.md`, "Android app".
- **The password where an agent token can read it.** A session never
  runs bare `pass-cli`, which acts as the whole account wherever one is
  signed in. It goes through `~/scripts/pass-agent.ps1`, the owner's
  wrapper, which signs pass-cli in as an agent token, so it reaches only
  what that token was granted. So the upload key's password is an item
  in a vault the token reaches, or one granted to it alone, by `pass-cli
  agent access grant` with `--item-title`, under the owner's own login
  (pass-cli docs, commands/agent, read 2026-12-23).
- **The reference**, one line in `~/.shiftline/upload.env`, beside the
  keys and outside the repo:

  ```text
  SHIFTLINE_UPLOAD_KEYSTORE_PASS=pass://<vault>/<item>/password
  ```

  `pass-cli run` resolves a `pass://` reference in a file given by
  `--env-file` into that variable, for the one program it starts, and
  masks the value in that program's output
  (pass-cli docs, commands/contents/run, read 2026-12-23).
  `android/build.js` then hands jarsigner the variable's name, never its
  value. The file names a vault and an item, so it is never committed,
  and a session neither opens nor quotes it: the check below reads it.

## 2. Check the checkout

From the root of the main checkout, never a worktree:

```bash
node "${CLAUDE_SKILL_DIR}/scripts/check-release.js" before
```

It fetches `origin/main`, then prints a line per check, the build number,
the version and a `RESULT:` line. **Go on only from `RESULT: OK`, exit
0.** On exit 1, build nothing, and say which check failed:

| `FAIL` on | Whose it is |
| --- | --- |
| `branch`, `committed` | This session's to report: a release builds what `main` holds, and the build marks an uncommitted tree `-edited` and builds it anyway |
| `pushed` | The owner's: quote the line, which says whether `main` is ahead, behind or the remote was not read. Where it is ahead, name the commits, `git log origin/main..main --oneline`. Never push or pull |
| `upload key`, `tools`, `reference`, `pass-cli route` | The owner's, by step 1 |
| `environment` | The variable is already set in this shell, so the file would not be its one source: unset it |
| `package` | Nobody's to work round: the app's ID never changes (`CLAUDE.md`, invariant 4) |

**Exit 2 is the checker's own failure**, not the checkout's: it is not
at a Shiftline root, or `package.json` or `android/build.js` changed
shape and the script no longer knows where the build puts things. Read
what it names and report it; nothing was checked.

**The build number is the commit count**, and Play refuses one it has
seen, even from an upload that was never released
(`android/listing.md`). So a second bundle after an upload takes a new
commit on `main`, pushed, and this skill from the top.

## 3. Run the tests

Run the `verify-shiftline` skill, from the same root. `npm test` does not
build the Android app, but the app is the page it tests. Go on only from
its exit 0: a failure it calls the machine's, a missing browser or no
route to the web fonts, is still not a pass, and whether to release on
one is the owner's call.

## 4. Build

One command, by the Bash tool, from the same root:

```bash
PROTON_PASS_AGENT_REASON='Shiftline release: sign the upload bundle' pwsh -NoProfile -File ~/scripts/pass-agent.ps1 run --env-file ~/.shiftline/upload.env -- node android/build.js --bundle
```

- **It names `node android/build.js --bundle`, which is what `npm run
  aab` runs**, because `pass-cli run` cannot start `npm` on Windows:
  `Failed to execute command: npm`, then `program not found`, exit 1,
  where `node` started (observed 2026-12-23, pass-cli 2.8.2).
- **The reason is for the owner**, who reads it in `pass-cli agent
  monitor` beside what the token read.
- **A good build ends** `jar signed.`, bundletool's listing of the
  bundle, then `built <path>, <bytes> bytes, version <version> (<build
  number>)`, exit 0, with no prompt and no password in its output
  (observed 2026-12-23, pass-cli 2.8.2). It needs the network, for the
  page's fonts.

| It prints | Means | So |
| --- | --- | --- |
| `Error: Failed to resolve secrets`, then `Could not find vault` or `Could not find item with name`, exit 1 | The reference names a vault or an item the token cannot reach, and the build never started (observed 2026-12-23, pass-cli 2.8.2) | The owner's, by step 1 |
| `Error: Failed to load environment variables`, then `Failed to read env file`, exit 1 | No reference file at that path (observed 2026-12-23, pass-cli 2.8.2) | Step 2 again |
| `pass-agent:` and a reason, exit 2 | The wrapper found no pass-cli or no stored token, or could not sign in, by its own notes | The owner's: quote the line |
| `android build failed:` and a reason, exit 1 | The build's own failure: a tool, the network, or jarsigner refusing the password | Quote it whole, and try no other password |

**With no route to Proton Pass**, a failed `pass-cli route` check or a
`pass-agent:` stop, the build is the owner's to run in a terminal of
their own, where jarsigner asks for the password:

```powershell
npm run aab
```

Step 5 then checks that bundle the same way.

## 5. Check the bundle

```bash
node "${CLAUDE_SKILL_DIR}/scripts/check-release.js" after
```

**It reads the file, not the build's last line.** A build that fails
leaves the last signed bundle where it was, and Play refuses that one,
its build number taken. So bundletool
reads the build number, the version and the package out of the bundle,
jarsigner verifies its signature and keytool reads its one signer's
certificate, none of which needs a password. A copy of build 128 beside
a checkout at build 137 read `FAIL the bundle holds 128, and this commit
builds 137` (observed 2026-12-23, bundletool 1.18.3).

**Hand over a bundle only from `RESULT: OK`, exit 0.** On exit 1 say
which check failed, and that the file in `android/out/` is not the
release.

## 6. Report, and stop

Give both `RESULT:` lines and `verify-shiftline`'s, then the bundle's
path, its size, its build number, its version and its signer's SHA-256,
for the owner to hold against "Upload key" on Play Console's App signing
page, a comparison nobody has made yet (2026-12-24). That page shows no
fingerprint, only a button that copies it
(observed 2026-12-24, 2.1.355), so a session driving a browser leaves
the comparison to the owner, whose clipboard it is.
Then say what is left, all of it the owner's:

- **The upload**, by `android/listing.md`, § "Each update".
- **`npm run store`**, where the game looks different since the last
  upload, and **a read of `web/privacy.html`**, where what the app saves
  or sends has changed. Given a commit as the skill's argument, the part
  after `+` in the version an installed copy shows in the corner of its
  title, list what changed since that build, and decide neither for the
  owner:

  ```bash
  git diff --stat <commit>..HEAD -- shell.html ui.js levels.js web/ android/AndroidManifest.xml android/MainActivity.java android/build.js android/res
  ```

  The `android/` files count for the policy: it says the app has no
  permission to use the network, which the manifest decides. With a
  browser on the Internal testing page, take the commit from there
  rather than ask for it: "Latest release" gives that version whole, as
  `128 (0.1.0+1a1d3d6)` (observed 2026-12-24, 2.1.355).

**Asked in words, that day, to do the upload too**, a session may drive
a browser as far as an internal testing release and no further. It
uploads this bundle alone, then drafts release notes from what changed
since the last release and enters them in the draft, by
`android/listing.md`'s step for them. It reads the release page's
warnings and its button back, quotes the notes whole, and publishes only
after a yes that names the build number. The closed test and production
stay by hand.

## 7. Bounds

- **No password reaches the session.** Never ask for one, never pass
  `--no-masking`, never run `pass-cli item view` on the key's item, and
  never put a password on a command line or in a file. Given one anyway,
  leave it unused and say it is now one to change.
- **Nothing secret reaches the repo**, which is public: no key, no
  password, no reference file. The keys and the reference stay in
  `~/.shiftline/`.
- **The sideload key is not this skill's.** It signs what `npm run apk`
  builds and must never change, so run neither that nor a `:key` script
  here.
- **Never change the package name or the URL the app's page loads
  from**: either loses every player's saves (`CLAUDE.md`, invariant 4).
- **Build nothing after a failed step 2, and hand over nothing after a
  failed step 5.**
- **Never push, and never commit to make a build number.** Both are the
  owner's.
