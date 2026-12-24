# Listing Shiftline on Google Play

What to paste, upload and answer in Play Console, in the order it asks.
Everything down to the closed test was run on the owner's account on
2026-12-23. The rest comes from Google's help pages, read 2026-12-22 and
linked where used. The owner's choices are from the same day (#33): the
app keeps its ID, `io.github.wardawgmalvicious.shiftline`, Play gets the
sideload key, and the account is a new personal one.

## Before the first upload

1. **Make the account**: a
   [personal one](https://support.google.com/googleplay/android-developer/answer/13628312),
   US$25 once. **Google Play shows your legal name, your country and a
   developer email address to everyone**, so give it an address you are
   willing to publish. The developer name can differ from your own.
2. **Prove you have a phone**, Android 10 or later, by the
   [Play Console app](https://support.google.com/googleplay/android-developer/answer/14316361).
3. **Make the upload key**, once. It signs what you send to Google, and
   Google can reset it if you lose it:

   ```powershell
   npm run aab:key
   ```

4. **Put the privacy policy online**: a push to `main` deploys it. Open
   [the page](https://wardawgmalvicious.github.io/shiftline/privacy.html)
   and check that it loads. A browser that has played the web app may
   show the game there once: load it again.
5. **Build from `main` with nothing uncommitted**, since the build number
   is the commit count and Play refuses one it has seen:

   ```powershell
   npm run aab
   ```

   ```powershell
   npm run store
   ```

   The first makes `android/out/shiftline.aab`, the second the images in
   `android/out/store/`.

## Create the app

| Field | Answer |
| --- | --- |
| App name | `Shiftline` |
| Package name | `io.github.wardawgmalvicious.shiftline`, which Play never lets you change |
| Default language | English |
| App or game | Game |
| Free or paid | Free |
| Contact email | One you are willing to publish |

The category, Arcade, comes later, under **Grow users > Store presence >
Store settings**.

## Give Play the sideload key, before anyone installs

A phone updates an app only from the same key, so a copy installed from
Play before this step can never take a later update.

1. In **Test and release > Testing > Internal testing**, make a release.
   **Change the key before you upload a bundle to it**: after a change,
   Google says,
   [an uploaded version cannot be used](https://support.google.com/googleplay/android-developer/answer/9859348)
   and has to be uploaded again (read 2026-12-23). Invite nobody yet.
2. On the **Play app signing** page, choose **Change key**, then to
   provide a copy of your own key, and follow the page's steps. It gives
   you Google's PEPK tool, which encrypts the key for the upload. The key
   is `~/.shiftline/release.p12`, its alias `shiftline`. Give the page's
   optional last step the certificate of `upload.p12`, not a new key.
   [Google allows this](https://support.google.com/googleplay/android-developer/answer/9842756)
   only until the first open test or production release.
3. **Turn down the release page's app bundle enhancements**, which the
   next section covers, then upload `shiftline.aab`. If Play says its
   build number is taken, commit something, then build again.
4. **Try it on one phone first**. With the sideloaded app on it
   (`README.md`, "Android app") and some of a track cleared, install from
   the internal test's link, from a bundle built after that APK. The app
   should update and keep the progress, as build 126 did on the owner's
   phone (2026-12-23). Google's page does not promise this, so if a phone
   refuses, stop and find out why before you invite anyone. The version in
   the corner of the title says which build it has.

## App bundle enhancements

Play offers these on the release page, and Shiftline takes none of them.
What each does is from Google's pages, read 2026-12-23.

| Offer | Answer | Why |
| --- | --- | --- |
| [App strings translation](https://support.google.com/googleplay/android-developer/answer/9844778) | Skip | It translates `strings.xml`, which the app does not have: its text is in the page |
| [Play Games Sidekick](https://developer.android.com/games/pgs/play-games-sidekick) | Off | It lays a button, videos and Play offers over a game played by tapping anywhere, and the listing says no ads |
| [Automatic protection](https://support.google.com/googleplay/android-developer/answer/10183279) | Off | It adds Google's checks to the app, which can stop it running or send the player to Google Play |

**Sidekick can stay on for later uploads**: see that it is off under
**Test and release > Advanced settings > Play Games Sidekick** too.

## Play Games Services and Play Integrity

**Skip both for now** (the owner's choice, 2026-12-24). Neither is needed
to publish, and either can be added after launch. From Google's pages,
read that day.

| Offer | Answer | Why |
| --- | --- | --- |
| [Play Games Services](https://developer.android.com/games/pgs/overview), under **Grow users > Play Games Services** | Not yet | Its library [signs the player in at launch](https://developer.android.com/games/pgs/android/android-signin) and [collects analytics](https://developer.android.com/games/pgs/data-collection), and the listing says no account and that progress stays on the phone |
| [Play Integrity](https://developer.android.com/google/play/integrity/overview) | No | It tells a game's own server whether a request came from the real app, and Shiftline has no server, account or purchase to protect |

**What reopens Play Games Services**: the app is in production and the
owner wants achievements, or the game has an endless mode for a
leaderboard to rank. Adding it changes the store listing, the Data safety
answers and `web/privacy.html`. Its cloud saves are no reason alone:
Android's own [backup](https://developer.android.com/identity/data/autobackup)
is on for the app, though a restore from it is untested (2026-12-24).

## Store listing

**Short description** (80 characters at most):

```text
One button, ten forms, six tracks. A musical auto-runner that plays offline.
```

**Full description** (4,000 at most):

```text
Shiftline is a one-button auto-runner. Tap or hold anywhere to jump, fly, flip, bounce, float and zap through six tracks set to their own synthesized music.

The gates change what you are, so the same tap never means the same thing for long. A cube jumps. A rocket climbs while you hold. A wheel rolls onto the ceiling, a wave dives, a crawler zaps straight across the gap, a spring never stops bouncing, a parasol floats down for as long as you hold. Other gates change your speed, your size and which way is down, mirror the track, or add an upside-down twin that copies every tap.

SIX TRACKS
First Light, Overclock, Kaleidoscope, Undertow, Rebound and Hangtime, from easy to expert. Each has three coins hidden off the safe line.

LEARN A TRACK
Practice mode drops checkpoints as you go, and lets you place your own. Or watch a full clear, every coin included, to see how it is done.

YOUR PHONE, NOT OURS
No ads, no purchases and no account. The game asks for no permissions and plays with the network off. Your progress stays on your phone.

Made for playing in landscape.
```

**Images**, from `android/out/store/`, at the
[sizes Play asks for](https://support.google.com/googleplay/android-developer/answer/9866151):

| Slot | File |
| --- | --- |
| App icon | `icon-512.png` |
| Feature graphic | `feature-1024x500.png` |
| Phone screenshots | `screenshot-1-rocket.png` to `screenshot-8-dash.png`, in order |

## App content

| Question | Answer |
| --- | --- |
| Privacy policy | `https://wardawgmalvicious.github.io/shiftline/privacy.html` |
| Ads | No |
| Sign-in details | None needed: every part of the app is open |
| Target age | 13 to 15, 16 to 17, and 18 and over |
| Data safety: collects or shares user data | No |
| Advertising ID | No: the app has no ad code and asks for no permission |
| Government app | No |
| Financial features | None: the form is required all the same |
| Health apps | None: the form is required all the same |

- **A target age under 13 brings in Google's
  [Families policy](https://support.google.com/googleplay/android-developer/answer/9867159)**,
  so the table leaves those ages out. Google says 13 to 15 and 16 to 17
  may also count as children in some countries: choose 18 and over alone
  to stay clear of it. Anyone can still install the game.
- **The saves are not "collected" data**: Google
  [does not count](https://support.google.com/googleplay/android-developer/answer/10787469)
  what an app keeps on the phone.
- **Content rating** is a questionnaire, and its contact email goes to the
  rating authorities. Its answers are below.
- **The policy also has to be inside the app**. It is at the foot of the
  Field guide, put there by `android/build.js` from `web/privacy.html`,
  so change the wording only in that file.

### Content rating

**Violence is a yes, though the game has no people or blood.** Google
[counts](https://support.google.com/googleplay/android-developer/answer/11066426)
avoiding deliberate hazards, and a crash on a spike or blade bursts the
player's shape into squares.

| Question | Answer |
| --- | --- |
| Category | Game |
| Violence, blood or gory images | Yes: against anything other than humans |
| Setting | Fantastical |
| Pixelated or childlike style | No |
| Reactions to violence | Unrealistic |
| How it is presented | Often, from a distant perspective |
| Blood or gore | None |
| Every other question | No |

These gave Everyone in North America, PEGI 7 in Europe and 7+ in most
other countries (2026-12-23). Answer again if a change to the game changes
an answer.

## The closed test

[A new personal account](https://support.google.com/googleplay/android-developer/answer/14151465)
must have **12 testers opted in for 14 days in a row** before it can ask
for production.

- **Find more than 12.** Someone who leaves before the 14 days are up
  does not count, and rejoining starts their count again.
- **Each needs a phone on Android 13 or later**, the oldest the app
  installs on, and a Google account.
- **A tester in the internal test must leave it first**, or Play will not
  offer them the closed one.
- **Write down what they say**: the production form asks how you found
  testers, how they played and what they reported.

Under **Test and release > Testing > Closed testing**, make a release from
the same bundle, add the testers by email list or Google Group, and send
them the opt-in link. After the 14 days, **Apply for production** appears
on the dashboard. Google says its review usually takes seven days or
less.

## Each update

Type `/release-android` in a Claude Code session in the main checkout.
The skill, `.claude/skills/release-android/SKILL.md`, takes a pushed
`main` to a checked `android/out/shiftline.aab`, the upload key's
password coming from Proton Pass. It then redraws the store images, says
which differ from the ones on Play, drafts the release notes, and stops
there. By hand that is `npm test`, `npm run aab`, then `npm run store`,
on a `main` with nothing uncommitted and nothing left to push. Then, in
Play Console:

1. Under **Test and release > Testing > Internal testing**, choose
   **Create new release**, at the top right, turn down its app bundle
   enhancements as above, and upload the bundle. **Play refuses a build
   number it has seen, even from an upload that was never released**, as
   it did build 125 (2026-12-23): commit something, push, and build
   again.
2. Paste the skill's release notes, language tags and all, over what the
   box at the foot of the page opens with. By hand, write between the
   tags what a player would notice since the last release. Google allows
   [500 characters a language](https://support.google.com/googleplay/android-developer/answer/9859348)
   and no promotion (read 2026-12-24). **Left as it opens, the box gives
   the release no notes, and no warning says so** (2026-12-24).
3. Choose **Next** and read the warnings. "No deobfuscation file" can be
   ignored.
4. Publish. An internal release had no review step (2026-12-23).
5. Update the app on a phone, and read the version in the corner of its
   title.

Then bring the store listing up to date: upload the images the skill
says have changed, and paste the text under "Store listing" above where
that has. Publishing a release does not do this, and the change waits
until you send it from the **Publishing overview** page, since Google
[does not send changes for review by itself](https://support.google.com/googleplay/android-developer/answer/9859751).
Read `web/privacy.html` again if what the app saves or sends has changed.
Tell the skill's session which of these you have done, the release and
each image by name, so that the next release compares with what Play has.
