/* Pipeline checks: version consistency, secret scan, no-ads/no-tracker, privacy invariants.
   Run: node scripts/check.js */
'use strict';
const fs = require('fs'); const path = require('path');
const root = path.join(__dirname, '..');
let fail = 0;
function check(cond, msg) { console.log((cond ? 'OK  ' : 'FAIL') + ' ' + msg); if (!cond) fail++; }
function read(p) { return fs.readFileSync(path.join(root, p), 'utf8'); }
function walk(dir, out) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name === '.git' || e.name === 'node_modules') continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (/\.(js|html|css|json|md|yml|webmanifest|svg)$/.test(e.name)) out.push(p);
  }
  return out;
}
const version = read('VERSION').trim();
const vjson = JSON.parse(read('version.json'));
const core = read('js/core.js');
check(version === vjson.version, 'VERSION == version.json (' + version + ')');
check(core.includes("VERSION = '" + version + "'"), 'core VERSION matches');
for (const lang of ['zh-Hant', 'zh-Hans', 'en'])
  check(!!(vjson.notes && vjson.notes[lang]), 'version notes ' + lang);

const files = walk(root, []);
const secretRe = /(sk-[A-Za-z0-9]{20,}|ghp_[A-Za-z0-9]{20,}|AKIA[0-9A-Z]{16}|-----BEGIN [A-Z ]*PRIVATE KEY-----|xox[baprs]-[A-Za-z0-9-]{10,})/;
const trackerRe = /(googletagmanager|google-analytics|adsbygoogle|doubleclick|facebook\.net\/.*fbevents|hotjar|mixpanel|segment\.io)/i;
let secrets = [], trackers = [];
for (const f of files) {
  const txt = fs.readFileSync(f, 'utf8');
  if (secretRe.test(txt)) secrets.push(path.relative(root, f));
  if (trackerRe.test(txt) && !f.endsWith('check.js')) trackers.push(path.relative(root, f));
}
check(secrets.length === 0, 'secret scan clean' + (secrets.length ? ': ' + secrets.join(',') : ''));
check(trackers.length === 0, 'no ads/trackers (child-related, never ads)' +
  (trackers.length ? ': ' + trackers.join(',') : ''));

const app = read('js/app.js');
check(!/fetch\(\s*['"]https?:/.test(app), 'app makes no external fetch calls');
check(app.includes("fetch('version.json'"), 'only same-origin version check');
check(app.includes('tutorcentrehub.agentkeys.v1'), 'AI keys in separate local slot');
check(core.includes('stripSecrets'), 'export strips secrets');
const sw = read('sw.js');
check(sw.includes('location.origin'), 'service worker same-origin only');
for (const f of ['index.html', 'manifest.webmanifest', 'sw.js', 'icon.svg',
                 'README.md', 'README.zh-CN.md', 'README.en.md', 'CHANGELOG.md',
                 'docs/PRODUCT-COMPARISON.md', 'docs/PLATFORM-RECOMMENDATION.md',
                 'docs/PRIVACY.md', 'docs/NAME-AND-DESIGN.md', 'docs/USER-GUIDE.md',
                 '.github/workflows/ci.yml'])
  check(fs.existsSync(path.join(root, f)), 'exists ' + f);
const manifest = JSON.parse(read('manifest.webmanifest'));
check(manifest.display === 'standalone' && manifest.icons.length >= 3, 'PWA manifest');
console.log(fail ? ('\n' + fail + ' FAILURES') : '\nALL CHECKS PASS');
process.exit(fail ? 1 : 0);
