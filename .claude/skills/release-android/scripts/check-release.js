'use strict';
// Checks a release of the Android app on either side of its one build
// command, for the release-android skill. `before` says whether this checkout
// may build a bundle to upload. `after` reads the bundle on disk and says
// whether it is the one this commit builds: a build that fails leaves the last
// signed bundle where it was, and Google Play refuses a build number it has
// seen. It builds, signs and uploads nothing, and reads no password: of the
// reference file it reads one variable's name and the shape of its value.
// Run it from the root of the main checkout:
//   node check-release.js before   the branch, the tree, the push, the key, the tools, the reference
//   node check-release.js after    the bundle's build number, version, package and signature
// Exits 0 when every check says OK; 1 when one says FAIL; 2 when nothing was
// checked: the working directory is no Shiftline checkout, or package.json or
// android/build.js no longer has the shape paths() reads.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

// The working directory, never this file's folder: the release is the
// checkout's the session stands in, wherever the skill was loaded from.
const ROOT = process.cwd();
const source = (file) => fs.readFileSync(path.join(ROOT, file), 'utf8');

class ShapeError extends Error {}

// Google Play knows the app by this ID for good (CLAUDE.md, invariant 4), so
// it is written here, apart from the manifest it is checked against.
const PACKAGE = 'io.github.wardawgmalvicious.shiftline';
const BRANCH = 'main';
const PASS = 'SHIFTLINE_UPLOAD_KEYSTORE_PASS';

// What this script takes from package.json and android/build.js, each as the
// source text that says it. A build that moves a file or renames a variable
// stops this with exit 2, where it would otherwise check the wrong thing.
const WORDING = [
  ['package.json', '"aab": "node android/build.js --bundle"'],
  ['android/build.js', "const OUT = path.join(__dirname, 'out')"],
  ['android/build.js', "AAB = path.join(OUT, 'shiftline.aab')"],
  ['android/build.js', "const keystore = (env, file) => path.resolve(process.env[env] || path.join(os.homedir(), '.shiftline', file));"],
  ['android/build.js', "app: { file: keystore('SHIFTLINE_KEYSTORE', 'release.p12')"],
  ['android/build.js', "upload: { file: keystore('SHIFTLINE_UPLOAD_KEYSTORE', 'upload.p12'), pass: '" + PASS + "'"],
  ['android/build.js', "const JDK = process.env.JAVA_HOME || path.join(os.homedir(), 'Android', 'jdk-17');"],
  ['android/build.js', "const BUNDLETOOL = path.resolve(process.env.BUNDLETOOL || path.join(os.homedir(), 'Android', 'bundletool', 'bundletool-all-' + BUNDLETOOL_VERSION + '.jar'));"],
  ['android/build.js', "const versionCode = git('rev-list', '--count', 'HEAD')"],
  ['android/build.js', "return version + '+' + git('rev-parse', '--short', 'HEAD') + (git('status', '--porcelain') ? '-edited' : '');"],
  ['android/build.js', "['-storepass:env', key.pass]"],
];

// The files and tools the build uses, by the rules WORDING pins.
function paths() {
  for (const [file, text] of WORDING) if (!source(file).includes(text)) throw new ShapeError(file + ' no longer contains ' + text);
  const tool = /const BUNDLETOOL_VERSION = '([^']+)';/.exec(source('android/build.js'));
  if (!tool) throw new ShapeError("android/build.js has no const BUNDLETOOL_VERSION = '...';");
  const home = os.homedir(), exe = process.platform === 'win32' ? '.exe' : '';
  const keystore = (env, file) => path.resolve(process.env[env] || path.join(home, '.shiftline', file));
  const jdk = process.env.JAVA_HOME || path.join(home, 'Android', 'jdk-17');
  return {
    aab: path.join(ROOT, 'android', 'out', 'shiftline.aab'),
    key: keystore('SHIFTLINE_UPLOAD_KEYSTORE', 'upload.p12'),
    sideloadKey: keystore('SHIFTLINE_KEYSTORE', 'release.p12'),
    jdk: (name) => path.join(jdk, 'bin', name + exe),
    bundletool: path.resolve(process.env.BUNDLETOOL || path.join(home, 'Android', 'bundletool', 'bundletool-all-' + tool[1] + '.jar')),
    // Beside the keys and outside the repo: it names a vault and an item.
    reference: path.join(home, '.shiftline', 'upload.env'),
    // The owner's wrapper, which runs pass-cli as a token that reaches one vault.
    wrapper: path.join(home, 'scripts', 'pass-agent.ps1'),
  };
}

function run(exe, args) {
  return execFileSync(exe, args, { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
}
const git = (...args) => run('git', args);
const firstLine = (e) => String((e && e.stderr) || (e && e.message) || e).trim().split(/\r?\n/)[0];

// The build number and the version name android/build.js gives a clean tree.
function expected() {
  return { code: git('rev-list', '--count', 'HEAD'), name: JSON.parse(source('package.json')).version + '+' + git('rev-parse', '--short', 'HEAD') };
}

let checks = 0, failed = 0;
function check(name, ok, detail) {
  checks += 1;
  if (!ok) failed += 1;
  console.log('  ' + name + ': ' + (ok ? 'OK' : 'FAIL') + (detail ? ' ' + detail : ''));
  return ok;
}

// The branch, the tree and the push. `after` reads the remote as last
// fetched, since `before` fetched it and a build changes neither.
function tree(fetch) {
  const branch = git('rev-parse', '--abbrev-ref', 'HEAD');
  check('branch', branch === BRANCH, branch === BRANCH ? branch
    : 'on ' + branch + ': a release builds from ' + BRANCH + ' in the main checkout, whose commits the build number counts');
  const dirty = git('status', '--porcelain').split('\n').filter(Boolean);
  check('committed', !dirty.length, dirty.length ? dirty.length + ' uncommitted path(s): the build marks such a version -edited and builds it anyway' : 'nothing uncommitted');
  const remote = 'origin/' + BRANCH;
  if (fetch) {
    try { git('fetch', '--quiet', 'origin', BRANCH); } catch (e) {
      return check('pushed', false, 'git fetch origin ' + BRANCH + ' failed, so the remote was not read: ' + firstLine(e));
    }
  }
  let behind, ahead;
  try { [behind, ahead] = git('rev-list', '--left-right', '--count', remote + '...HEAD').split(/\s+/).map(Number); } catch (e) {
    return check('pushed', false, remote + ' did not read: ' + firstLine(e));
  }
  return check('pushed', !behind && !ahead, !behind && !ahead ? 'HEAD is ' + remote
    : [ahead && ahead + ' commit(s) not pushed, and the push is the owner\'s', behind && behind + ' commit(s) behind ' + remote].filter(Boolean).join('; '));
}

// The dotenv lines pass-cli reads: KEY=VALUE, the value perhaps in quotes.
// The value is never printed, so a password put there by mistake stays out
// of the transcript.
function reference(file) {
  if (!fs.existsSync(file)) return check('reference', false, 'no ' + file + '. Write it once, one line: ' + PASS + '=pass://<vault>/<item>/password');
  // Spaces and tabs alone: trim() would also take a byte-order mark off.
  const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/).map((line) => line.replace(/^[ \t]+|[ \t]+$/g, '')).filter((line) => line && !line.startsWith('#'));
  // pass-cli prints a line with no `=` whole, outside its masking, and skips a
  // name it cannot take, as `export NAME` or one behind a byte-order mark,
  // leaving the variable unset (pass-cli 2.8.2, 2026-12-23). Neither may reach it.
  if (lines.some((line) => !/^[A-Za-z_][A-Za-z0-9_]*[ \t]*=/.test(line))) {
    return check('reference', false, file + ' has a line that is not NAME=value, which pass-cli would print or skip. Keep the one ' + PASS
      + ' line, in UTF-8 with no byte-order mark; if the password itself is there, delete the file and change the password');
  }
  const values = lines.map((line) => /^([A-Za-z_][A-Za-z0-9_]*)[ \t]*=[ \t]*(.*)$/.exec(line))
    .filter((m) => m[1] === PASS).map((m) => m[2].replace(/^(["'])(.*)\1$/, '$2'));
  if (!values.length) return check('reference', false, file + ' has no ' + PASS + '=... line');
  const ok = values.length === 1 && /^pass:\/\/[^/]+\/[^/]+\/[^/]+$/.test(values[0]);
  return check('reference', ok, ok ? file + ' gives ' + PASS + ' a pass:// reference'
    : file + ' gives ' + PASS + ' ' + (values.length > 1 ? values.length + ' values' : 'a value that is no pass://<vault>/<item>/<field> reference')
      + '. If the password itself is in that file, delete the file and change the password');
}

function before(p) {
  tree(true);
  check('package', source('android/AndroidManifest.xml').includes('package="' + PACKAGE + '"'),
    'AndroidManifest.xml ' + (source('android/AndroidManifest.xml').includes('package="' + PACKAGE + '"') ? 'names ' : 'no longer names ') + PACKAGE);
  const real = (file) => { const r = fs.realpathSync.native(file); return process.platform === 'win32' ? r.toLowerCase() : r; };
  const hasKey = fs.existsSync(p.key), sideload = hasKey && fs.existsSync(p.sideloadKey) && real(p.key) === real(p.sideloadKey);
  check('upload key', hasKey && !sideload, !hasKey ? 'no key at ' + p.key + ' (README.md, "Android app")'
    : sideload ? p.key + ' is the sideload key\'s file: a bundle takes the upload key' : p.key);
  const missing = [p.jdk('java'), p.jdk('jarsigner'), p.jdk('keytool'), p.bundletool].filter((file) => !fs.existsSync(file));
  check('tools', !missing.length, missing.length ? 'missing ' + missing.join(', ') + ' (README.md, "Android app")' : 'the JDK\'s java, jarsigner and keytool, and bundletool');
  reference(p.reference);
  check('environment', !process.env[PASS], process.env[PASS] ? PASS + ' is already set in this shell: unset it, so the reference file is the password\'s one source' : PASS + ' is unset here');
  check('pass-cli route', fs.existsSync(p.wrapper), fs.existsSync(p.wrapper) ? p.wrapper : 'no ' + p.wrapper + ': this machine has no agent route to Proton Pass');
  const want = expected();
  console.log('  build number: ' + want.code);
  console.log('  version: ' + want.name);
  console.log('RESULT: ' + (failed ? 'STOP, ' + failed + ' of ' + checks + ' checks failed: build nothing' : 'OK, this checkout may build ' + want.code + ' (' + want.name + ')'));
}

function after(p) {
  tree(false);
  const want = expected();
  if (!check('bundle', fs.existsSync(p.aab), fs.existsSync(p.aab) ? p.aab + ', ' + fs.statSync(p.aab).size + ' bytes' : 'no ' + p.aab)) {
    console.log('RESULT: STOP, there is no bundle: the build failed or never ran');
    return;
  }
  // What Play will read, out of the file itself and not the build's last line.
  const held = (name, xpath, wanted, why) => {
    let got;
    try { got = run(p.jdk('java'), ['-jar', p.bundletool, 'dump', 'manifest', '--bundle=' + p.aab, '--xpath=' + xpath]); } catch (e) {
      return check(name, false, 'bundletool could not read it: ' + firstLine(e));
    }
    return check(name, got === wanted, got === wanted ? got : 'the bundle holds ' + got + ', and this commit builds ' + wanted + why(got));
  };
  held('build number', '/manifest/@android:versionCode', want.code, () => ': the build failed or never ran, and an older bundle is still there');
  held('version', '/manifest/@android:versionName', want.name, (got) => (got.endsWith('-edited') ? ': it was built from an uncommitted tree' : ''));
  held('package', '/manifest/@package', PACKAGE, () => ': never change it (CLAUDE.md, invariant 4)');
  let verified;
  try { verified = run(p.jdk('jarsigner'), ['-verify', p.aab]); } catch (e) { verified = firstLine(e); }
  check('signature', /^jar verified\.$/m.test(verified), /^jar verified\.$/m.test(verified) ? 'jarsigner verified it' : 'jarsigner says: ' + (verified.split(/\r?\n/).find((l) => l.trim()) || 'nothing'));
  let cert = '', unread = '';
  try { cert = run(p.jdk('keytool'), ['-printcert', '-jarfile', p.aab]); } catch (e) { unread = firstLine(e); }
  const signers = cert.split(/^Signer #\d+:/m).length - 1, sha = /SHA256: ([0-9A-F:]+)/.exec(cert);
  check('signer', signers === 1 && !!sha, unread ? 'keytool could not read it: ' + unread
    : signers === 1 && sha ? 'one certificate, SHA-256 ' + sha[1] : 'keytool read ' + signers + ' signer(s) and ' + (sha ? 'a' : 'no') + ' SHA-256 fingerprint');
  console.log('RESULT: ' + (failed ? 'STOP, ' + failed + ' of ' + checks + ' checks failed: this bundle is not the release'
    : 'OK, the bundle is build ' + want.code + ', version ' + want.name + ', signed and whole: the upload is the owner\'s'));
}

function main() {
  const args = process.argv.slice(2);
  if (args.length !== 1 || !['before', 'after'].includes(args[0])) { console.error('usage: node check-release.js before|after'); return 2; }
  const absent = ['package.json', 'android/build.js', 'android/AndroidManifest.xml'].filter((file) => !fs.existsSync(path.join(ROOT, file)));
  if (absent.length) { console.error(ROOT + ' is not the root of a Shiftline checkout: it has no ' + absent.join(', ') + '. Run this from that root.'); return 2; }
  let p;
  try { p = paths(); } catch (e) {
    if (!(e instanceof ShapeError)) throw e;
    console.error('cannot read the build\'s paths and names: ' + e.message);
    console.error('The build changed shape, and nothing was checked: WORDING and paths() in ' + __filename + ' no longer match it.');
    return 2;
  }
  console.log('== release-android: ' + args[0] + ' the build, in ' + ROOT);
  (args[0] === 'before' ? before : after)(p);
  return failed ? 1 : 0;
}

// Exit 1 is for a failed check alone: anything thrown means nothing was checked.
try { process.exitCode = main(); } catch (e) { console.error('check-release.js could not run: ' + firstLine(e)); process.exitCode = 2; }
