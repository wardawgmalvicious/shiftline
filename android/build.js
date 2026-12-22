'use strict';
// Builds the Android app, android/out/shiftline.apk: the page build.js makes,
// in a WebView (MainActivity.java). It runs the JDK's and the Android SDK's own
// tools, so there is no Gradle and nothing to npm install.
//   node android/build.js             builds and signs; asks for the key's password
//   node android/build.js --new-key   makes the signing key, once
// JAVA_HOME names the JDK, else ~/Android/jdk-17; ANDROID_HOME names the SDK,
// else ~/Android/Sdk. SHIFTLINE_KEYSTORE names the signing key, else
// ~/.shiftline/release.p12. SHIFTLINE_KEYSTORE_PASS, when set, gives its
// password in place of the prompt. The key lives outside the repo, which is public.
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
const ALIAS = 'shiftline', PASS_ENV = 'SHIFTLINE_KEYSTORE_PASS';

const EXE = process.platform === 'win32' ? '.exe' : '';
const OUT = path.join(__dirname, 'out');
const APK = path.join(OUT, 'shiftline.apk');
// Absolute, since the tools run from other folders than this script does.
const KEYSTORE = path.resolve(process.env.SHIFTLINE_KEYSTORE || path.join(os.homedir(), '.shiftline', 'release.p12'));
const JDK = process.env.JAVA_HOME || path.join(os.homedir(), 'Android', 'jdk-17');
const SDK = process.env.ANDROID_HOME || path.join(os.homedir(), 'Android', 'Sdk');
const ANDROID_JAR = path.join(SDK, 'platforms', PLATFORM, 'android.jar');

const jdk = (name) => path.join(JDK, 'bin', name + EXE);
const tool = (...parts) => path.join(SDK, 'build-tools', BUILD_TOOLS, ...parts);

function need(files, what) {
  const missing = files.filter((f) => !fs.existsSync(f));
  if (missing.length) throw new Error('missing ' + what + ' (README.md, "Android app"): ' + missing.join(', '));
}

// The terminal is the tools' own, so keytool and apksigner can ask it for the
// password and no command line or file ever holds one.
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

// build.js's page with its web fonts inlined, since the app may not use the
// network, the privacy policy at the foot of its Field guide and androidBack().
// The game's scripts stay byte-identical.
async function androidPage() {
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
  // The app is always full screen, so it needs no button for it.
  const page = html.replace(links[0], () => '<style>\n' + css + '#bfull{display:none!important}\n</style>').replace(guide, () => guide + policy()).replace('</body>', () => BACK + '</body>');
  const url = /https?:\/\/[^\s"')]+/.exec(page);
  if (url) throw new Error('the app has no network, but its page names ' + url[0]);
  if (!page.includes(BACK)) throw new Error('index.html has no </body> to put androidBack() before');
  return page;
}

async function buildApk() {
  need([jdk('java'), jdk('javac')], 'a JDK');
  need([ANDROID_JAR, tool('aapt' + EXE), tool('aapt2' + EXE), tool('zipalign' + EXE), tool('lib', 'd8.jar'), tool('lib', 'apksigner.jar')], 'the Android SDK');
  if (!fs.existsSync(KEYSTORE)) throw new Error('no signing key at ' + KEYSTORE + '. Make one, once: npm run apk:key');

  // Android refuses an update whose versionCode is lower than the installed
  // one's, and the commit count only rises along main.
  const versionCode = git('rev-list', '--count', 'HEAD');
  const versionName = version + '+' + git('rev-parse', '--short', 'HEAD') + (git('status', '--porcelain') ? '-edited' : '');

  // The page needs the network for its fonts: fail before clearing the last build.
  const page = await androidPage();
  fs.rmSync(OUT, { recursive: true, force: true });
  const res = path.join(OUT, 'res'), assets = path.join(OUT, 'assets'), gen = path.join(OUT, 'gen'), classes = path.join(OUT, 'classes');
  fs.cpSync(path.join(__dirname, 'res'), res, { recursive: true });
  [assets, gen, classes, path.join(res, 'drawable-nodpi')].forEach((dir) => fs.mkdirSync(dir, { recursive: true }));
  fs.writeFileSync(path.join(res, 'drawable-nodpi', 'icon_art.png'), png(512, true));
  fs.writeFileSync(path.join(assets, 'index.html'), page);

  const resZip = path.join(OUT, 'res.zip'), unaligned = path.join(OUT, 'unaligned.apk'), aligned = path.join(OUT, 'aligned.apk');
  run(tool('aapt2' + EXE), ['compile', '--dir', res, '-o', resZip]);
  run(tool('aapt2' + EXE), ['link', '-o', unaligned, '-I', ANDROID_JAR, '--manifest', path.join(__dirname, 'AndroidManifest.xml'), '-A', assets, '--java', gen,
    '--min-sdk-version', MIN_SDK, '--target-sdk-version', TARGET_SDK, '--version-code', versionCode, '--version-name', versionName, resZip]);
  const pkg = path.join('io', 'github', 'wardawgmalvicious', 'shiftline');
  run(jdk('javac'), ['-Xlint:all', '-Werror', '--release', '11', '-encoding', 'UTF-8', '-classpath', ANDROID_JAR, '-d', classes,
    path.join(__dirname, 'MainActivity.java'), path.join(gen, pkg, 'R.java')]);
  const compiled = fs.readdirSync(path.join(classes, pkg)).map((f) => path.join(classes, pkg, f));
  run(jdk('java'), ['-cp', tool('lib', 'd8.jar'), 'com.android.tools.r8.D8', '--release', '--lib', ANDROID_JAR, '--min-api', MIN_SDK, '--output', OUT, ...compiled]);
  run(tool('aapt' + EXE), ['add', unaligned, 'classes.dex'], OUT);
  run(tool('zipalign' + EXE), ['-f', '4', unaligned, aligned]);

  const pass = process.env[PASS_ENV] ? ['--ks-pass', 'env:' + PASS_ENV] : [];
  run(jdk('java'), ['-jar', tool('lib', 'apksigner.jar'), 'sign', '--ks', KEYSTORE, '--ks-key-alias', ALIAS, ...pass, '--out', APK, aligned]);
  run(jdk('java'), ['-jar', tool('lib', 'apksigner.jar'), 'verify', '--min-sdk-version', MIN_SDK, APK]);
  console.log('built ' + APK + ', ' + fs.statSync(APK).size + ' bytes, version ' + versionName + ' (' + versionCode + ')');
}

function newKey() {
  need([jdk('keytool')], 'a JDK');
  if (fs.existsSync(KEYSTORE)) throw new Error('a key is already at ' + KEYSTORE + ': an app signed with a new one cannot update an app signed with it');
  fs.mkdirSync(path.dirname(KEYSTORE), { recursive: true });
  const pass = process.env[PASS_ENV] ? ['-storepass:env', PASS_ENV] : [];
  run(jdk('keytool'), ['-genkeypair', '-storetype', 'PKCS12', '-keystore', KEYSTORE, '-alias', ALIAS,
    '-keyalg', 'RSA', '-keysize', '4096', '-validity', '10950', '-dname', 'CN=Shiftline', ...pass]);
  console.log('made ' + KEYSTORE + '. Back it up with its password: without both, no later build can update an installed app.');
}

const arg = process.argv[2];
Promise.resolve().then(() => {
  if (arg && arg !== '--new-key') throw new Error('unknown argument ' + arg + '; the only one is --new-key');
  return arg ? newKey() : buildApk();
}).catch((e) => { console.error('android build failed: ' + e.message); process.exitCode = 1; });
