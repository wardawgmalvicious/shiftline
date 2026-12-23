'use strict';
// Builds the Android app: the page build.js makes, in a WebView
// (MainActivity.java). It runs the JDK's and the Android SDK's own tools, and
// bundletool for a bundle, so there is no Gradle and nothing to npm install.
//   node android/build.js                      android/out/shiftline.apk, to sideload
//   node android/build.js --bundle             android/out/shiftline.aab, to upload to Google Play
//   node android/build.js --new-key            makes the app's signing key, once
//   node android/build.js --new-key --bundle   makes the upload key, once
// Each build asks for its key's password. JAVA_HOME names the JDK, else
// ~/Android/jdk-17; ANDROID_HOME names the SDK, else ~/Android/Sdk; BUNDLETOOL
// names bundletool's jar, else the one in ~/Android/bundletool. KEYS names the
// variables that name a key's file and give its password in place of the
// prompt. The keys live outside the repo, which is public.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const { build } = require('../build.js');
const { png } = require('../web/icons.js');
const { version } = require('../package.json');

const PLATFORM = 'android-36', BUILD_TOOLS = '36.0.0';
// 33, Android 13, is the first with OnBackInvokedDispatcher, so one path
// handles Back on every version the app installs on.
const MIN_SDK = '33', TARGET_SDK = '36';
const BUNDLETOOL_VERSION = '1.18.3';
const ALIAS = 'shiftline';

const EXE = process.platform === 'win32' ? '.exe' : '';
// A build clears WORK alone, so one that fails, or makes the other file, leaves
// the last signed app where it was.
const OUT = path.join(__dirname, 'out'), WORK = path.join(OUT, 'work');
const APK = path.join(OUT, 'shiftline.apk'), AAB = path.join(OUT, 'shiftline.aab');
// The app's own key signs what a phone installs. The upload key only proves to
// Google Play who sent a bundle, so Play can reset it if it is lost.
// Absolute, since the tools run from other folders than this script does.
const keystore = (env, file) => path.resolve(process.env[env] || path.join(os.homedir(), '.shiftline', file));
const KEYS = {
  app: { file: keystore('SHIFTLINE_KEYSTORE', 'release.p12'), pass: 'SHIFTLINE_KEYSTORE_PASS', make: 'npm run apk:key' },
  upload: { file: keystore('SHIFTLINE_UPLOAD_KEYSTORE', 'upload.p12'), pass: 'SHIFTLINE_UPLOAD_KEYSTORE_PASS', make: 'npm run aab:key' },
};
const JDK = process.env.JAVA_HOME || path.join(os.homedir(), 'Android', 'jdk-17');
const SDK = process.env.ANDROID_HOME || path.join(os.homedir(), 'Android', 'Sdk');
const ANDROID_JAR = path.join(SDK, 'platforms', PLATFORM, 'android.jar');
const BUNDLETOOL = path.resolve(process.env.BUNDLETOOL || path.join(os.homedir(), 'Android', 'bundletool', 'bundletool-all-' + BUNDLETOOL_VERSION + '.jar'));

const jdk = (name) => path.join(JDK, 'bin', name + EXE);
const tool = (...parts) => path.join(SDK, 'build-tools', BUILD_TOOLS, ...parts);

function need(files, what) {
  const missing = files.filter((f) => !fs.existsSync(f));
  if (missing.length) throw new Error('missing ' + what + ' (README.md, "Android app"): ' + missing.join(', '));
}

// The terminal is the tools' own, so keytool, apksigner and jarsigner can ask it
// for the password and no command line or file ever holds one.
function run(exe, args, cwd) {
  execFileSync(exe, args, { stdio: 'inherit', cwd: cwd || __dirname });
}

function git(...args) {
  return execFileSync('git', args, { cwd: __dirname, encoding: 'utf8' }).trim();
}

async function get(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(url + ': HTTP ' + res.status);
  return Buffer.from(await res.arrayBuffer());
}

// What Back does, for MainActivity.java: the page's own Escape key, bar the
// finish screen, which has none, and the title, where Back leaves the app.
const BACK = `<script>
window.androidBack = function () {
  function shown(id) { return !document.getElementById(id).classList.contains('hidden'); }
  if (shown('menu') && !shown('swatches')) return false;
  if (shown('done')) { document.getElementById('dmenu').click(); return true; }
  ['keydown', 'keyup'].forEach(function (type) { window.dispatchEvent(new KeyboardEvent(type, { code: 'Escape', key: 'Escape' })); });
  return true;
};
// The page pauses only a played run when hidden: end a demo too, or its music plays on.
document.addEventListener('visibilitychange', function () {
  if (document.hidden && !document.getElementById('demorow').classList.contains('hidden')) window.androidBack();
});
</script>
`;

// Google Play wants the privacy policy inside the app as well as at a URL: what
// web/privacy.html says, its links as plain text, since the app has no network.
function policy() {
  const main = /<main>\n([\s\S]*?)<\/main>/.exec(fs.readFileSync(path.join(__dirname, '..', 'web', 'privacy.html'), 'utf8'));
  if (!main) throw new Error('web/privacy.html has no <main> to take the policy from');
  return '<div class="gsec">\n' + main[1].replace(/<a\b[^>]*>|<\/a>/g, '').replace(/<(\/?)h1>/g, '<$1h3>').replace(/<p>/g, '<p class="note">') + '</div>\n';
}

// The version the phone's settings show, naming the commit the app was built from.
function versionName() {
  return version + '+' + git('rev-parse', '--short', 'HEAD') + (git('status', '--porcelain') ? '-edited' : '');
}

// It is in a corner of the title too, so a tester can say which build they
// have. Far enough in to clear a screen's rounded corner, and gone while the
// colours are open, which reach it on a small phone.
const VERSION_CSS = '#ver{position:absolute;right:calc(28px + env(safe-area-inset-right));bottom:calc(12px + env(safe-area-inset-bottom));margin:0;font-size:12px;opacity:.75}\n'
  + '#menu:has(#swatches:not(.hidden)) #ver{display:none}\n';

// build.js's page with its web fonts inlined, since the app may not use the
// network, the version on its title, the privacy policy at the foot of its
// Field guide and androidBack(). The game's scripts stay byte-identical.
async function androidPage(name = versionName()) {
  const html = build();
  const links = /<link rel="preconnect"[^>]*>\n<link href="(https:\/\/fonts\.googleapis\.com\/css2\?[^"]+)" rel="stylesheet">/.exec(html);
  if (!links) throw new Error('index.html no longer links its Google Fonts stylesheet as this build expects');
  // Node's fetch names no browser, so Google Fonts answers with one whole
  // TrueType file a face, its licence in its name table.
  let css = (await get(links[1])).toString('utf8');
  const files = css.match(/https:\/\/fonts\.gstatic\.com\/[^)'"\s]+/g) || [];
  if (!files.length) throw new Error('no font files in ' + links[1]);
  const bytes = await Promise.all(files.map(get));
  files.forEach((url, i) => { css = css.replace(url, () => 'data:font/ttf;base64,' + bytes[i].toString('base64')); });
  const guide = '<div id="gbody"></div>\n';
  if (html.split(guide).length !== 2) throw new Error('index.html has no one Field guide to put the privacy policy in');
  const menuEnd = '</div>\n\n<div id="tracks"';
  if (html.split(menuEnd).length !== 2) throw new Error('index.html has no title screen just before its track select to put the version in');
  // The app is always full screen, so it needs no button for it.
  const page = html.replace(links[0], () => '<style>\n' + css + '#bfull{display:none!important}\n' + VERSION_CSS + '</style>')
    .replace(menuEnd, () => '  <p id="ver">Version ' + name + '</p>\n' + menuEnd)
    .replace(guide, () => guide + policy()).replace('</body>', () => BACK + '</body>');
  const url = /https?:\/\/[^\s"')]+/.exec(page);
  if (url) throw new Error('the app has no network, but its page names ' + url[0]);
  if (!page.includes(BACK)) throw new Error('index.html has no </body> to put androidBack() before');
  return page;
}

// The app compiled into WORK and not yet signed: classes.dex, and an APK without
// it, for a bundle in the protobuf form bundletool takes.
async function compileApp(bundle, key) {
  need([jdk('java'), jdk('javac')].concat(bundle ? [jdk('jar'), jdk('jarsigner')] : []), 'a JDK');
  need([ANDROID_JAR, tool('aapt2' + EXE), tool('lib', 'd8.jar')].concat(bundle ? [] : [tool('aapt' + EXE), tool('zipalign' + EXE), tool('lib', 'apksigner.jar')]), 'the Android SDK');
  if (bundle) need([BUNDLETOOL], 'bundletool');
  if (!fs.existsSync(key.file)) throw new Error('no signing key at ' + key.file + '. Make one, once: ' + key.make);

  // Android refuses an update whose versionCode is lower than the installed
  // one's, and the commit count only rises along main.
  const versionCode = git('rev-list', '--count', 'HEAD'), name = versionName();

  // The page needs the network for its fonts: fail before clearing the last build.
  const page = await androidPage(name);
  fs.rmSync(WORK, { recursive: true, force: true });
  const res = path.join(WORK, 'res'), assets = path.join(WORK, 'assets'), gen = path.join(WORK, 'gen'), classes = path.join(WORK, 'classes');
  fs.cpSync(path.join(__dirname, 'res'), res, { recursive: true });
  [assets, gen, classes, path.join(res, 'drawable-nodpi')].forEach((dir) => fs.mkdirSync(dir, { recursive: true }));
  fs.writeFileSync(path.join(res, 'drawable-nodpi', 'icon_art.png'), png(512, true));
  fs.writeFileSync(path.join(assets, 'index.html'), page);

  const resZip = path.join(WORK, 'res.zip'), linked = path.join(WORK, 'linked.apk');
  run(tool('aapt2' + EXE), ['compile', '--dir', res, '-o', resZip]);
  run(tool('aapt2' + EXE), ['link', ...(bundle ? ['--proto-format'] : []), '-o', linked, '-I', ANDROID_JAR,
    '--manifest', path.join(__dirname, 'AndroidManifest.xml'), '-A', assets, '--java', gen,
    '--min-sdk-version', MIN_SDK, '--target-sdk-version', TARGET_SDK, '--version-code', versionCode, '--version-name', name, resZip]);
  const pkg = path.join('io', 'github', 'wardawgmalvicious', 'shiftline');
  run(jdk('javac'), ['-Xlint:all', '-Werror', '--release', '11', '-encoding', 'UTF-8', '-classpath', ANDROID_JAR, '-d', classes,
    path.join(__dirname, 'MainActivity.java'), path.join(gen, pkg, 'R.java')]);
  const compiled = fs.readdirSync(path.join(classes, pkg)).map((f) => path.join(classes, pkg, f));
  run(jdk('java'), ['-cp', tool('lib', 'd8.jar'), 'com.android.tools.r8.D8', '--release', '--lib', ANDROID_JAR, '--min-api', MIN_SDK, '--output', WORK, ...compiled]);
  return { linked, version: name + ' (' + versionCode + ')' };
}

function built(file, version) {
  console.log('built ' + file + ', ' + fs.statSync(file).size + ' bytes, version ' + version);
}

async function buildApk() {
  const key = KEYS.app, { linked, version } = await compileApp(false, key), aligned = path.join(WORK, 'aligned.apk');
  run(tool('aapt' + EXE), ['add', linked, 'classes.dex'], WORK);
  run(tool('zipalign' + EXE), ['-f', '4', linked, aligned]);

  const pass = process.env[key.pass] ? ['--ks-pass', 'env:' + key.pass] : [];
  run(jdk('java'), ['-jar', tool('lib', 'apksigner.jar'), 'sign', '--ks', key.file, '--ks-key-alias', ALIAS, ...pass, '--out', APK, aligned]);
  run(jdk('java'), ['-jar', tool('lib', 'apksigner.jar'), 'verify', '--min-sdk-version', MIN_SDK, APK]);
  built(APK, version);
}

// Google Play takes a new app only as a bundle, from which it makes and signs
// the APKs phones install.
async function buildBundle() {
  const key = KEYS.upload, { linked, version } = await compileApp(true, key);
  const base = path.join(WORK, 'base'), zip = path.join(WORK, 'base.zip'), unsigned = path.join(WORK, 'unsigned.aab');
  fs.mkdirSync(base);
  run(jdk('jar'), ['--extract', '--file', linked], base);
  // A bundle's module keeps its manifest and code in folders of their own.
  for (const [dir, name, at] of [['manifest', 'AndroidManifest.xml', base], ['dex', 'classes.dex', WORK]]) {
    fs.mkdirSync(path.join(base, dir));
    fs.renameSync(path.join(at, name), path.join(base, dir, name));
  }
  run(jdk('jar'), ['--create', '--no-manifest', '--file', zip, '-C', base, '.']);
  run(jdk('java'), ['-jar', BUNDLETOOL, 'build-bundle', '--modules=' + zip, '--output=' + unsigned]);

  // apksigner cannot sign a bundle.
  const pass = process.env[key.pass] ? ['-storepass:env', key.pass] : [];
  run(jdk('jarsigner'), ['-keystore', key.file, ...pass, '-sigalg', 'SHA256withRSA', '-digestalg', 'SHA-256', '-signedjar', AAB, unsigned, ALIAS]);
  run(jdk('java'), ['-jar', BUNDLETOOL, 'validate', '--bundle=' + AAB]);
  built(AAB, version);
}

function newKey(key) {
  need([jdk('keytool')], 'a JDK');
  if (fs.existsSync(key.file)) throw new Error('a key is already at ' + key.file + ': ' + (key === KEYS.app ? 'an app signed with a new one cannot update an app signed with it' : 'Google Play refuses a bundle signed with a new one until you reset the upload key there'));
  fs.mkdirSync(path.dirname(key.file), { recursive: true });
  const pass = process.env[key.pass] ? ['-storepass:env', key.pass] : [];
  run(jdk('keytool'), ['-genkeypair', '-storetype', 'PKCS12', '-keystore', key.file, '-alias', ALIAS,
    '-keyalg', 'RSA', '-keysize', '4096', '-validity', '10950', '-dname', 'CN=Shiftline', ...pass]);
  console.log('made ' + key.file + '. ' + (key === KEYS.app ? 'Back it up with its password: without both, no later build can update an installed app.' : 'Keep its password: each upload to Google Play needs both.'));
}

async function main(args) {
  const bundle = args.includes('--bundle'), unknown = args.filter((a) => a !== '--new-key' && a !== '--bundle');
  if (unknown.length) throw new Error('unknown argument ' + unknown[0] + '; it takes --bundle and --new-key');
  if (args.includes('--new-key')) newKey(bundle ? KEYS.upload : KEYS.app);
  else await (bundle ? buildBundle() : buildApk());
}

if (require.main === module) main(process.argv.slice(2)).catch((e) => { console.error('android build failed: ' + e.message); process.exitCode = 1; });

module.exports = { androidPage, OUT };
